import React from 'react';
import {
  ShieldAlert,
  Lock,
  Activity,
  LayoutDashboard,
  MessageSquareText,
  AlertTriangle,
  TrendingUp,
  Layers,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import { API_BASE_URL } from '../lib/constants.js';

const TABS = [
  {
    id: 'triage',
    label: 'Live Ticket Triage',
    subtitle: 'Intake & verdict queue',
    icon: Activity,
  },
  {
    id: 'risk-overview',
    label: 'Risk Overview',
    subtitle: 'Revenue & escalation summary',
    icon: LayoutDashboard,
  },
  {
    id: 'copilot',
    label: 'Policy Copilot',
    subtitle: 'Grounded policy Q&A',
    icon: MessageSquareText,
  },
];

export default function ConsoleHeader({
  activeTab,
  onTabChange,
  kpis,
  backendStatus,
  isRefreshing,
  onRefresh,
  onOverview,
}) {
  const { totalTickets, criticalCount, avgRiskPct } = kpis;
  const criticalRate =
    totalTickets > 0 ? Math.round((criticalCount / totalTickets) * 100) : 0;

  const avgRiskTone =
    avgRiskPct >= 75
      ? { text: 'text-rose-700', bar: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 border-rose-200' }
      : avgRiskPct >= 50
      ? { text: 'text-orange-700', bar: 'bg-orange-500', pill: 'bg-orange-50 text-orange-700 border-orange-200' }
      : avgRiskPct >= 25
      ? { text: 'text-amber-700', bar: 'bg-amber-500', pill: 'bg-amber-50 text-amber-800 border-amber-200' }
      : { text: 'text-emerald-700', bar: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' };

  const statusMeta =
    backendStatus === 'online'
      ? { dot: 'bg-emerald-400', label: 'Backend Connected', ring: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' }
      : backendStatus === 'offline'
      ? { dot: 'bg-rose-400', label: 'Backend Offline', ring: 'border-rose-500/30 bg-rose-500/10 text-rose-200' }
      : { dot: 'bg-amber-400 animate-pulse', label: 'Connecting…', ring: 'border-amber-500/30 bg-amber-500/10 text-amber-200' };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90 shadow-xs">
      {/* Top Internal Console Chrome */}
      <div className="bg-slate-950 text-white">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/50 ring-1 ring-white/20">
                  <ShieldAlert className="h-5 w-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base font-bold tracking-tight text-white">
                      ChurnShield AI
                    </h1>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-300">
                      v1.0
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-300">
                    Internal Support Manager &amp; Customer Success Triage Console
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-amber-200">
                <Lock className="h-3 w-3" />
                INTERNAL USE ONLY — NOT CUSTOMER-FACING
              </span>

              <span className="inline-flex items-center rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200">
                Support Manager &middot; Demo Workspace
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {onOverview && (
                <button
                  type="button"
                  onClick={onOverview}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white cursor-pointer"
                  title="Return to overview landing page"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Overview</span>
                </button>
              )}

              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.ring}`}
                title={`FastAPI endpoint: ${API_BASE_URL}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
                <span>{statusMeta.label}</span>
                <span className="hidden font-mono text-[10px] opacity-75 sm:inline">
                  {API_BASE_URL.replace(/^https?:\/\//, '')}
                </span>
              </div>

              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
                title="Refresh ticket queue and metrics from backend"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Persistent KPI Summary Bar */}
      <div className="border-b border-slate-200/80 bg-slate-50/80">
        <div className="mx-auto max-w-[1440px] px-4 py-3 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Total Tickets Analyzed */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Tickets Analyzed
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold tabular-nums tracking-tight text-slate-900">
                    {totalTickets}
                  </span>
                  <span className="text-xs text-slate-500">in triage queue</span>
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                <Layers className="h-5 w-5" />
              </div>
            </div>

            {/* Critical Escalations (>=75%) */}
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 shadow-xs ${
                criticalCount > 0
                  ? 'border-rose-200 bg-rose-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Critical Escalations (&gt;=75%)
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-bold tabular-nums tracking-tight ${
                      criticalCount > 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {criticalCount}
                  </span>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                      criticalCount > 0
                        ? 'border-rose-200 bg-rose-100 text-rose-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {criticalRate}% of queue
                  </span>
                </div>
              </div>
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${
                  criticalCount > 0
                    ? 'bg-rose-100 text-rose-600 ring-rose-200'
                    : 'bg-slate-100 text-slate-500 ring-slate-200'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>

            {/* Average Churn Risk % */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
              <div className="min-w-0 flex-1 pr-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Average Churn Risk %
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className={`text-2xl font-bold tabular-nums tracking-tight ${avgRiskTone.text}`}>
                    {avgRiskPct.toFixed(1)}%
                  </span>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${avgRiskTone.pill}`}
                  >
                    {totalTickets === 0 ? 'No data' : avgRiskPct >= 75 ? 'Critical' : avgRiskPct >= 50 ? 'High' : avgRiskPct >= 25 ? 'Medium' : 'Low'}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${avgRiskTone.bar}`}
                    style={{ width: `${Math.min(100, Math.max(0, avgRiskPct))}%` }}
                  />
                </div>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 ring-1 ring-slate-200">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <nav
          className="flex gap-1 overflow-x-auto py-0"
          aria-label="Console Navigation"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`group relative flex shrink-0 items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 transition ${
                    isActive
                      ? 'text-indigo-600'
                      : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                />
                <span>{tab.label}</span>
                <span className="hidden text-xs font-normal text-slate-400 lg:inline">
                  {tab.subtitle}
                </span>
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-t-full bg-indigo-600" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
