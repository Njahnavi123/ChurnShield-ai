export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000';

export const DEMO_TICKETS = {
  criticalEnterprise: {
    customer_name: 'Rohan Sharma',
    plan_type: 'Enterprise',
    tenure_months: 2,
    monthly_charges: 349,
    failed_payments: 3,
    support_tickets_30d: 5,
    complaint_text:
      'We were double-charged $349 on this month’s invoice despite 3 failed retry alerts, and this is our 5th ticket in 30 days with no resolution. If this isn’t refunded and resolved immediately by a manager today, we are cancelling and switching our entire team to a competitor.',
  },
  silentChurn: {
    customer_name: 'Ananya Rao',
    plan_type: 'Basic',
    tenure_months: 14,
    monthly_charges: 29,
    failed_payments: 0,
    support_tickets_30d: 1,
    complaint_text:
      'Hi team, thanks for the support over the past year. Could you politely guide me on how to export all of our historical project data and records to CSV, and also confirm the steps to downgrade our workspace plan before the next billing cycle?',
  },
};

export const COPILOT_STARTER_PROMPTS = [
  'Can an Enterprise customer get an instant refund for a double charge?',
  'How should we handle repeated data export or downgrade requests?',
  'Summarize our analyzed tickets today and who needs immediate follow-up.',
];

export const INITIAL_FORM_STATE = {
  customer_name: '',
  plan_type: 'Pro',
  tenure_months: 6,
  monthly_charges: 99,
  failed_payments: 0,
  support_tickets_30d: 1,
  complaint_text: '',
};

export const MODEL_META = {
  baseline_keyword_rules: {
    label: 'Baseline Keyword Rules',
    shortLabel: 'Keyword Rules',
    description: 'Manual regex and static phrase matching without account signals.',
    accent: 'slate',
  },
  tabular_only_ml: {
    label: 'Tabular-Only ML',
    shortLabel: 'Tabular ML',
    description: 'Gradient/tree classifier on tenure, charges, payment failures & tickets.',
    accent: 'sky',
  },
  hybrid_multimodal_ml: {
    label: 'Hybrid Multimodal ML',
    shortLabel: 'Hybrid ML',
    description: 'Fuses NLP sentiment & urgency embeddings with tabular account telemetry.',
    accent: 'indigo',
  },
};

export const BENCHMARK_METRICS = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'precision', label: 'Precision' },
  { key: 'recall', label: 'Recall' },
  { key: 'f1_score', label: 'F1 Score' },
  { key: 'roc_auc', label: 'ROC-AUC' },
];
