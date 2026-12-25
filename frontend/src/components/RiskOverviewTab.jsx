import React, { useMemo } from 'react';
import {
  DollarSign,
  Users,
  MailCheck,
  TrendingUp,
  ShieldAlert,
  BookOpen,
  UserCheck,
  ArrowRight,
  Loader2,
  AlertCircle,
  Tag,
  Layers,
  Inbox,
} from 'lucide-react';
import {
  formatCurrency,
  getPlanBadgeStyle,
  getRiskStyles,
} from '../lib/format.js';

const RISK_BANDS = [
  {
    key: 'low',
    label: 'Low',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
    chipClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  {
    key: 'medium',
    label: 'Medium',
    barClass: 'bg-amber-400',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-700',
    chipClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    key: 'high',
    label: 'High',
    barClass: 'bg-orange-500',
    dotClass: 'bg-orange-500',
    textClass: 'text-orange-700',
    chipClass: 'border-orange-200 bg-orange-50 text-orange-800',
  },
  {
    key: 'critical',
    label: 'Critical',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700',
    chipClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
];

const PLAN_ORDER = [
  { key: 'basic', label: 'Basic', barClass: 'bg-slate-600' },
  { key: 'pro', label: 'Pro', barClass: 'bg-indigo-500' },
  { key: 'enterprise', label: 'Enterprise', barClass: 'bg-violet-600' },
];

function getTicketTimestamp(ticket) {
  if (!ticket?.created_at) return null;
  const ms = new Date(ticket.created_at).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function getLatestTicketsByCustomer(tickets) {
  const byCustomer = new Map();

  tickets.forEach((ticket, index) => {
    const rawName = String(ticket.customer_name || 'Unknown Customer').trim();
    const key = rawName.toLowerCase();
    const ts = getTicketTimestamp(ticket);
    const existing = byCustomer.get(key);

    if (!existing) {
      byCustomer.set(key, { ticket, ts, index });
      return;
    }

    // Prefer the newer valid timestamp; if timestamps match or are missing,
    // keep the earlier item in the list (queue order is newest-first).
    if (ts !== null && existing.ts !== null) {
      if (ts > existing.ts) {
        byCustomer.set(key, { ticket, ts, index });
      }
    } else if (ts !== null && existing.ts === null) {
      byCustomer.set(key, { ticket, ts, index });
    }
  });

  return Array.from(byCustomer.values()).map((entry) => entry.ticket);
}

export default function RiskOverviewTab({
  tickets,
  isLoading,
  error,
  onSelectTicketForTriage,
  onGoToTriage,
  onRetry,
}) {
  const analytics = useMemo(() => {
    const total = tickets.length;
    if (total === 0) {
      return {
        total: 0,
        revenueAtRisk: 0,
        atRiskAccountCount: 0,
        escalationEmailsSent: 0,
        avgChurnRisk: 0,
        bandCounts: { low: 0, medium: 0, high: 0, critical: 0 },
        topFactors: [],
        planStats: PLAN_ORDER.map((p) => ({
          ...p,
          count: 0,
          avgRisk: 0,
        })),
        needsAttention: [],
      };
    }

    // De-duplicated latest ticket per customer
    const latestByCustomer = getLatestTicketsByCustomer(tickets);
    const atRiskAccounts = latestByCustomer.filter((t) => {
      const band = String(t.risk_band || '').trim().toLowerCase();
      return band === 'high' || band === 'critical';
    });

    const revenueAtRisk = atRiskAccounts.reduce(
      (sum, t) => sum + (Number(t.monthly_charges) || 0),
      0
    );

    const escalationEmailsSent = tickets.filter(
      (t) => Boolean(t.gmail_alert?.sent)
    ).length;

    const avgChurnRisk =
      tickets.reduce((sum, t) => sum + (Number(t.churn_probability_pct) || 0), 0) /
      total;

    // Risk band distribution
    const bandCounts = { low: 0, medium: 0, high: 0, critical: 0 };
    tickets.forEach((t) => {
      const rawBand = String(t.risk_band || '').trim().toLowerCase();
      if (rawBand in bandCounts) {
        bandCounts[rawBand] += 1;
      } else {
        const pct = Number(t.churn_probability_pct) || 0;
        if (pct >= 75) bandCounts.critical += 1;
        else if (pct >= 50) bandCounts.high += 1;
        else if (pct >= 25) bandCounts.medium += 1;
        else bandCounts.low += 1;
      }
    });

    // Top recurring risk factors (trimmed, case-insensitive)
    const factorMap = new Map();
    tickets.forEach((t) => {
      if (!Array.isArray(t.top_risk_factors)) return;
      t.top_risk_factors.forEach((rawFactor) => {
        const cleaned = String(rawFactor || '').trim();
        if (!cleaned) return;
        const key = cleaned.toLowerCase();
        const existing = factorMap.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          factorMap.set(key, { label: cleaned, count: 1 });
        }
      });
    });

    const topFactors = Array.from(factorMap.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 6);

    // Average risk by plan (Basic, Pro, Enterprise)
    const planBuckets = {
      basic: { count: 0, sum: 0 },
      pro: { count: 0, sum: 0 },
      enterprise: { count: 0, sum: 0 },
    };
    tickets.forEach((t) => {
      const planKey = String(t.plan_type || '').trim().toLowerCase();
      if (planKey in planBuckets) {
        planBuckets[planKey].count += 1;
        planBuckets[planKey].sum += Number(t.churn_probability_pct) || 0;
      }
    });

    const planStats = PLAN_ORDER.map((plan) => {
      const bucket = planBuckets[plan.key];
      return {
        ...plan,
        count: bucket.count,
        avgRisk: bucket.count > 0 ? bucket.sum / bucket.count : 0,
      };
    });

    // Needs attention now: up to 5 tickets with churn_probability >= 60, sorted desc
    const needsAttention = [...tickets]
      .filter((t) => (Number(t.churn_probability_pct) || 0) >= 60)
      .sort(
        (a, b) =>
          (Number(b.churn_probability_pct) || 0) -
          (Number(a.churn_probability_pct) || 0)
      )
      .slice(0, 5);

    return {
      total,
      revenueAtRisk,
      atRiskAccountCount: atRiskAccounts.length,
      escalationEmailsSent,
      avgChurnRisk,
      bandCounts,
      topFactors,
      planStats,
      needsAttention,
    };
  }, [tickets]);

  if (isLoading && tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-xs">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="mt-3 text-sm font-semibold text-slate-900">
          Loading risk overview…
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Aggregating analyzed tickets from GET /api/tickets
        </p>
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="space-y-4">
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              {error}
            </span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="font-semibold underline hover:text-amber-950 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-6 py-16 text-center text-white shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
            <Inbox className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold tracking-tight text-white">
            No tickets analyzed yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-300">
            Analyze a customer complaint or load one of the quick-fill demo tickets in Live Ticket Triage to populate revenue at risk, band distribution, and recurring risk drivers.
          </p>
          <button
            type="button"
            onClick={onGoToTriage}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110 cursor-pointer"
          >
            Go to Live Ticket Triage
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const maxFactorCount =
    analytics.topFactors.length > 0 ? analytics.topFactors[0].count : 1;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            Refresh failed: {error}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="font-semibold underline hover:text-amber-950 cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* 1. KPI Cards (4) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Monthly revenue at risk */}
        <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              Monthly revenue at risk
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums tracking-tight text-white">
            {formatCurrency(analytics.revenueAtRisk)}
          </p>
          <p className="mt-1.5 text-xs text-slate-300">
            Latest High/Critical ticket per customer
          </p>
        </div>

        {/* At-risk accounts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              At-risk accounts
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-200">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums tracking-tight text-slate-900">
            {analytics.atRiskAccountCount}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Unique High &amp; Critical customers
          </p>
        </div>

        {/* Escalation emails sent */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Escalation emails sent
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
              <MailCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums tracking-tight text-slate-900">
            {analytics.escalationEmailsSent}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Tickets with Gmail alert dispatched
          </p>
        </div>

        {/* Average churn risk */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Average churn risk
            </p>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tabular-nums tracking-tight text-slate-900">
            {analytics.avgChurnRisk.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Across {analytics.total} analyzed {analytics.total === 1 ? 'ticket' : 'tickets'}
          </p>
        </div>
      </section>

      {/* 2. Risk Band Distribution */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Layers className="h-4 w-4 text-indigo-600" />
              Risk band distribution
            </h2>
            <p className="text-xs text-slate-500">
              Breakdown of all {analytics.total} analyzed tickets across Low, Medium, High, and Critical bands
            </p>
          </div>
        </div>

        {/* Stacked Horizontal Bar */}
        <div className="mt-5 flex h-7 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200">
          {RISK_BANDS.map((band) => {
            const count = analytics.bandCounts[band.key];
            if (count === 0) return null;
            const pct = (count / analytics.total) * 100;
            return (
              <div
                key={band.key}
                className={`h-full transition-all duration-500 ${band.barClass}`}
                style={{ width: `${pct}%` }}
                title={`${band.label}: ${count} (${pct.toFixed(1)}%)`}
              />
            );
          })}
        </div>

        {/* Legend Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RISK_BANDS.map((band) => {
            const count = analytics.bandCounts[band.key];
            const pct = analytics.total > 0 ? (count / analytics.total) * 100 : 0;
            return (
              <div
                key={band.key}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${band.dotClass}`} />
                  <span className="text-xs font-semibold text-slate-700">
                    {band.label}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className={`text-xl font-bold tabular-nums ${band.textClass}`}>
                    {count}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    {pct.toFixed(1)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3 & 4. Top Recurring Risk Factors + Average Risk by Plan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Top Recurring Risk Factors */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7">
          <div className="mb-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Tag className="h-4 w-4 text-indigo-600" />
              Top recurring risk factors
            </h2>
            <p className="text-xs text-slate-500">
              Most frequent risk drivers across analyzed tickets (case-insensitive tally, top 6)
            </p>
          </div>

          {analytics.topFactors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              No risk factors recorded yet.
            </div>
          ) : (
            <div className="space-y-3.5">
              {analytics.topFactors.map((factor, idx) => {
                const widthPct = Math.max(6, (factor.count / maxFactorCount) * 100);
                return (
                  <div key={`${factor.label}-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-semibold text-slate-800">
                        {factor.label}
                      </span>
                      <span className="shrink-0 rounded-full border border-indigo-100 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-indigo-700">
                        {factor.count} {factor.count === 1 ? 'ticket' : 'tickets'}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-slate-800 via-indigo-600 to-violet-500 transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Average Risk by Plan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="mb-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <TrendingUp className="h-4 w-4 text-indigo-600" />
              Average risk by plan
            </h2>
            <p className="text-xs text-slate-500">
              Mean churn probability and ticket volume per subscription tier
            </p>
          </div>

          <div className="space-y-5">
            {analytics.planStats.map((plan) => (
              <div key={plan.key} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${getPlanBadgeStyle(
                        plan.label
                      )}`}
                    >
                      {plan.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      {plan.count} {plan.count === 1 ? 'ticket' : 'tickets'}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-900">
                    {plan.count > 0 ? `${plan.avgRisk.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${plan.barClass}`}
                    style={{
                      width: `${plan.count > 0 ? Math.max(3, plan.avgRisk) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* 5. Needs Attention Now */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-950 px-5 py-4 text-white sm:px-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              Needs attention now
            </h2>
            <p className="text-xs text-slate-300">
              Top {analytics.needsAttention.length} tickets with churn probability &ge;60%, sorted highest risk first
            </p>
          </div>
          <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-200">
            Click row to open triage
          </span>
        </div>

        {analytics.needsAttention.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              No tickets currently at or above 60% churn risk
            </p>
            <p className="mt-1 text-xs text-slate-500">
              All analyzed tickets are currently below the immediate escalation threshold.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {analytics.needsAttention.map((ticket) => {
              const riskStyles = getRiskStyles(
                ticket.risk_band,
                ticket.churn_probability_pct
              );
              const needsApproval = Boolean(
                ticket.policy_verdict?.requires_manager_approval
              );
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => onSelectTicketForTriage(ticket)}
                  className="group flex w-full flex-col gap-3 px-5 py-4 text-left transition hover:bg-indigo-50/60 sm:flex-row sm:items-center sm:justify-between sm:px-6 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-900">
                        {ticket.customer_name}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getPlanBadgeStyle(
                          ticket.plan_type
                        )}`}
                      >
                        {ticket.plan_type}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${riskStyles.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${riskStyles.dot}`} />
                        {riskStyles.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                        <BookOpen className="h-3 w-3 text-indigo-600" />
                        {ticket.policy_verdict?.badge || 'Policy Review'}
                      </span>

                      {needsApproval && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                          <UserCheck className="h-3 w-3" />
                          Manager approval
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 self-start sm:self-center">
                    <div className="text-left sm:text-right">
                      <p
                        className={`font-mono text-lg font-extrabold tabular-nums ${riskStyles.text}`}
                      >
                        {ticket.churn_probability_pct.toFixed(1)}%
                      </p>
                      <p className="text-[10px] font-medium text-slate-400">
                        churn risk
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
