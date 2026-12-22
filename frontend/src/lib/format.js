/**
 * Normalize probability or metric values that may arrive as 0..1 or 0..100.
 * Returns a percentage number between 0 and 100.
 */
export function toPercent(value, decimals = 1) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const pct = num <= 1 && num >= 0 ? num * 100 : num;
  return Number(Math.max(0, Math.min(100, pct)).toFixed(decimals));
}

export function formatCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function countWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatTimestamp(value) {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRecordingTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getRiskStyles(riskBand, probabilityPct) {
  const band = (riskBand || '').toLowerCase();
  if (band === 'critical' || (!band && probabilityPct >= 75)) {
    return {
      label: riskBand || 'Critical',
      badge: 'bg-rose-50 text-rose-700 border-rose-200 ring-1 ring-inset ring-rose-600/15',
      bar: 'bg-gradient-to-r from-rose-500 to-red-600',
      text: 'text-rose-700',
      dot: 'bg-rose-500',
      softBg: 'bg-rose-50/60 border-rose-200/80',
    };
  }
  if (band === 'high' || (!band && probabilityPct >= 50)) {
    return {
      label: riskBand || 'High',
      badge: 'bg-orange-50 text-orange-700 border-orange-200 ring-1 ring-inset ring-orange-600/15',
      bar: 'bg-gradient-to-r from-amber-500 to-orange-500',
      text: 'text-orange-700',
      dot: 'bg-orange-500',
      softBg: 'bg-orange-50/60 border-orange-200/80',
    };
  }
  if (band === 'medium' || (!band && probabilityPct >= 25)) {
    return {
      label: riskBand || 'Medium',
      badge: 'bg-amber-50 text-amber-800 border-amber-200 ring-1 ring-inset ring-amber-600/15',
      bar: 'bg-gradient-to-r from-yellow-400 to-amber-500',
      text: 'text-amber-700',
      dot: 'bg-amber-500',
      softBg: 'bg-amber-50/60 border-amber-200/80',
    };
  }
  return {
    label: riskBand || 'Low',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-inset ring-emerald-600/15',
    bar: 'bg-gradient-to-r from-emerald-400 to-teal-500',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    softBg: 'bg-emerald-50/60 border-emerald-200/80',
  };
}

export function getPlanBadgeStyle(planType) {
  const plan = (planType || '').toLowerCase();
  if (plan === 'enterprise') {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  if (plan === 'pro') {
    return 'bg-sky-50 text-sky-700 border-sky-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export function normalizeSectionLabel(section) {
  if (typeof section === 'string') return section;
  if (section && typeof section === 'object') {
    return section.title || section.section || section.id || section.name || JSON.stringify(section);
  }
  return String(section);
}

/**
 * Normalizes a ticket analysis object from FastAPI into a consistent shape
 * without dropping any original fields.
 */
export function normalizeTicket(raw, fallbackInput = {}) {
  if (!raw || typeof raw !== 'object') return null;

  const probPct = toPercent(
    raw.churn_probability ?? raw.churn_score ?? raw.probability ?? 0,
    1
  );

  const customer =
    raw.customer && typeof raw.customer === 'object' ? raw.customer : {};
  const policy = raw.policy_verdict || {};
  const gmail = raw.gmail_alert || {};
  const suggestedReply =
    raw.suggested_reply ?? raw.reply ?? raw.draft_reply ?? '';

  const customerName =
    customer.customer_name ?? raw.customer_name ?? fallbackInput.customer_name ?? 'Unknown Customer';

  const derivedRiskBand =
    raw.risk_band ||
    (probPct >= 75
      ? 'Critical'
      : probPct >= 50
      ? 'High'
      : probPct >= 25
      ? 'Medium'
      : 'Low');

  return {
    ...raw,
    id:
      raw.id ??
      raw.ticket_id ??
      `${customerName || 'ticket'}-${raw.created_at || Date.now()}`,
    customer_name: customerName,
    plan_type:
      customer.plan_type ?? raw.plan_type ?? fallbackInput.plan_type ?? 'Basic',
    tenure_months:
      customer.tenure_months ?? raw.tenure_months ?? fallbackInput.tenure_months ?? 0,
    monthly_charges:
      customer.monthly_charges ?? raw.monthly_charges ?? fallbackInput.monthly_charges ?? 0,
    failed_payments:
      customer.failed_payments ?? raw.failed_payments ?? fallbackInput.failed_payments ?? 0,
    support_tickets_30d:
      customer.support_tickets_30d ??
      raw.support_tickets_30d ??
      fallbackInput.support_tickets_30d ??
      0,
    complaint_text:
      raw.complaint_text ??
      customer.complaint_text ??
      fallbackInput.complaint_text ??
      '',
    sentiment_urgency: raw.sentiment_urgency ?? null,
    created_at: raw.created_at ?? raw.timestamp ?? raw.analyzed_at ?? null,
    churn_probability_pct: probPct,
    risk_band: derivedRiskBand,
    policy_verdict: {
      badge: policy.badge ?? raw.policy_badge ?? 'Policy Review',
      sections_cited: Array.isArray(policy.sections_cited)
        ? policy.sections_cited.map(normalizeSectionLabel)
        : [],
      requires_manager_approval: Boolean(policy.requires_manager_approval),
      explanation: policy.explanation ?? '',
    },
    top_risk_factors: Array.isArray(raw.top_risk_factors)
      ? raw.top_risk_factors.map((f) =>
          typeof f === 'string' ? f : f?.factor || f?.label || JSON.stringify(f)
        )
      : [],
    suggested_reply: suggestedReply,
    reply_word_count:
      typeof raw.reply_word_count === 'number'
        ? raw.reply_word_count
        : countWords(suggestedReply),
    gmail_alert: {
      sent: Boolean(gmail.sent),
      status: gmail.status ?? (gmail.sent ? 'Alert sent' : 'No alert dispatched'),
      recipient: gmail.recipient ?? '',
    },
  };
}

export function normalizeConfusionMatrix(cm) {
  if (!cm) return null;
  if (typeof cm === 'object' && !Array.isArray(cm)) {
    return {
      tn: Number(cm.tn ?? cm.true_negative ?? cm.true_negatives ?? 0),
      fp: Number(cm.fp ?? cm.false_positive ?? cm.false_positives ?? 0),
      fn: Number(cm.fn ?? cm.false_negative ?? cm.false_negatives ?? 0),
      tp: Number(cm.tp ?? cm.true_positive ?? cm.true_positives ?? 0),
    };
  }
  if (Array.isArray(cm) && cm.length === 2 && Array.isArray(cm[0]) && Array.isArray(cm[1])) {
    return {
      tn: Number(cm[0][0] ?? 0),
      fp: Number(cm[0][1] ?? 0),
      fn: Number(cm[1][0] ?? 0),
      tp: Number(cm[1][1] ?? 0),
    };
  }
  return null;
}
