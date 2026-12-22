import React from 'react';
import {
  Award,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Grid2x2,
} from 'lucide-react';
import { BENCHMARK_METRICS, MODEL_META } from '../lib/constants.js';
import { normalizeConfusionMatrix, toPercent } from '../lib/format.js';

const ORDERED_MODELS = [
  'baseline_keyword_rules',
  'tabular_only_ml',
  'hybrid_multimodal_ml',
];

function getBarColor(modelKey) {
  if (modelKey === 'hybrid_multimodal_ml') {
    return 'bg-gradient-to-r from-indigo-500 to-violet-600';
  }
  if (modelKey === 'tabular_only_ml') {
    return 'bg-sky-500';
  }
  return 'bg-slate-400';
}

export default function BenchmarksTab({
  metricsData,
  isLoading,
  error,
  onRetry,
}) {
  const benchmarks = metricsData?.benchmarks || metricsData || null;

  const modelKeys = benchmarks
    ? ORDERED_MODELS.filter((k) => benchmarks[k]).concat(
        Object.keys(benchmarks).filter(
          (k) =>
            !ORDERED_MODELS.includes(k) &&
            benchmarks[k] &&
            typeof benchmarks[k] === 'object' &&
            ('accuracy' in benchmarks[k] || 'f1_score' in benchmarks[k])
        )
      )
    : [];

  const hybrid = benchmarks?.hybrid_multimodal_ml || null;
  const baseline = benchmarks?.baseline_keyword_rules || null;
  const confusionMatrix = normalizeConfusionMatrix(hybrid?.confusion_matrix);

  const f1Delta =
    hybrid && baseline
      ? (toPercent(hybrid.f1_score) - toPercent(baseline.f1_score)).toFixed(1)
      : null;
  const recallDelta =
    hybrid && baseline
      ? (toPercent(hybrid.recall) - toPercent(baseline.recall)).toFixed(1)
      : null;

  const totalMatrixSamples = confusionMatrix
    ? confusionMatrix.tn +
      confusionMatrix.fp +
      confusionMatrix.fn +
      confusionMatrix.tp
    : 0;

  if (isLoading && !benchmarks) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-xs">
        <RefreshCw className="h-8 w-8 animate-spin text-indigo-500" />
        <p className="mt-3 text-sm font-semibold text-slate-800">
          Loading ML model benchmarks…
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Fetching evaluation metrics from GET /api/metrics
        </p>
      </div>
    );
  }

  if (error && !benchmarks) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-rose-900">
              Unable to load model benchmarks
            </h3>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
            <p className="mt-2 text-xs text-rose-600">
              Make sure your FastAPI backend is running at{' '}
              <code className="rounded bg-rose-100 px-1 py-0.5 font-mono">
                http://127.0.0.1:8000
              </code>{' '}
              and exposes <code className="font-mono">GET /api/metrics</code>.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Metrics Fetch
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!benchmarks || modelKeys.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
        <h3 className="mt-3 text-sm font-semibold text-slate-800">
          No benchmark payload returned yet
        </h3>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Load /api/metrics
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Error Banner (if refresh failed while stale data present) */}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            Refresh failed: {error}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline hover:text-amber-950 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Winner Callout */}
      {hybrid && (
        <div className="relative overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-sm">
          <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                <Award className="h-3.5 w-3.5 text-amber-300" />
                Top-Performing Production Model
              </div>
              <h2 className="mt-3 text-xl font-bold tracking-tight text-white">
                Hybrid Multimodal ML — Deployed Triage Engine
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                Combines NLP complaint text &amp; sentiment urgency signals with structured account telemetry (plan tier, tenure, failed payments, 30-day ticket velocity) to catch both explosive billing escalations and polite &ldquo;silent churn&rdquo; data-export requests.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:shrink-0">
              <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                  F1 Score
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {toPercent(hybrid.f1_score).toFixed(1)}%
                </p>
                {f1Delta !== null && (
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-300">
                    {Number(f1Delta) >= 0 ? '+' : ''}
                    {f1Delta} pts vs rules
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                  ROC-AUC
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {toPercent(hybrid.roc_auc).toFixed(1)}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  Ranking quality
                </p>
              </div>

              <div className="col-span-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm sm:col-span-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                  Recall
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">
                  {toPercent(hybrid.recall).toFixed(1)}%
                </p>
                {recallDelta !== null && (
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-300">
                    {Number(recallDelta) >= 0 ? '+' : ''}
                    {recallDelta} pts vs rules
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" />
              Model Benchmark Comparison Table
            </h3>
            <p className="text-xs text-slate-500">
              Side-by-side evaluation across all classification metrics from{' '}
              <code className="font-mono text-slate-700">GET /api/metrics</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3">Model</th>
                {BENCHMARK_METRICS.map((m) => (
                  <th key={m.key} className="px-4 py-3 text-right">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modelKeys.map((key) => {
                const row = benchmarks[key];
                const meta = MODEL_META[key] || {
                  label: key.replace(/_/g, ' '),
                  description: 'Evaluated benchmark model',
                };
                const isWinner = key === 'hybrid_multimodal_ml';

                return (
                  <tr
                    key={key}
                    className={
                      isWinner
                        ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-200'
                        : 'hover:bg-slate-50/80'
                    }
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5">
                          {isWinner ? (
                            <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                          ) : (
                            <span className="mt-1.5 block h-2 w-2 rounded-full bg-slate-300" />
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                isWinner ? 'text-indigo-950' : 'text-slate-900'
                              }`}
                            >
                              {meta.label}
                            </span>
                            {isWinner && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                <Sparkles className="h-2.5 w-2.5" />
                                Best
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {meta.description}
                          </p>
                          <code className="mt-0.5 inline-block font-mono text-[10px] text-slate-400">
                            {key}
                          </code>
                        </div>
                      </div>
                    </td>

                    {BENCHMARK_METRICS.map((m) => {
                      const val = toPercent(row?.[m.key]);
                      return (
                        <td
                          key={m.key}
                          className="px-4 py-4 text-right align-middle"
                        >
                          <span
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              isWinner ? 'text-indigo-900' : 'text-slate-700'
                            }`}
                          >
                            {val.toFixed(1)}%
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Horizontal Metric Bars + Confusion Matrix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Horizontal Progress Bars per Metric */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Metric-by-Metric Progress Comparison
              </h3>
              <p className="text-xs text-slate-500">
                Visual delta across accuracy, precision, recall, F1 score, and ROC-AUC
              </p>
            </div>
            <div className="hidden items-center gap-3 text-[11px] font-medium text-slate-600 sm:flex">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
                Rules
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                Tabular
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                Hybrid
              </span>
            </div>
          </div>

          <div className="space-y-5">
            {BENCHMARK_METRICS.map((metric) => (
              <div key={metric.key} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {metric.label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {metric.key}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {modelKeys.map((key) => {
                    const val = toPercent(benchmarks[key]?.[metric.key]);
                    const isWinner = key === 'hybrid_multimodal_ml';
                    const shortLabel =
                      MODEL_META[key]?.shortLabel || key.replace(/_/g, ' ');
                    return (
                      <div key={key} className="grid grid-cols-12 items-center gap-2">
                        <span
                          className={`col-span-3 truncate text-xs sm:col-span-3 ${
                            isWinner
                              ? 'font-semibold text-indigo-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {shortLabel}
                        </span>
                        <div className="col-span-7 h-3 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${getBarColor(
                              key
                            )}`}
                            style={{ width: `${val}%` }}
                          />
                        </div>
                        <span
                          className={`col-span-2 text-right font-mono text-xs tabular-nums ${
                            isWinner
                              ? 'font-bold text-indigo-800'
                              : 'font-medium text-slate-600'
                          }`}
                        >
                          {val.toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Confusion Matrix + Rationale */}
        <section className="flex flex-col gap-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Grid2x2 className="h-4 w-4 text-indigo-600" />
                  Confusion Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  <code className="font-mono text-slate-600">
                    hybrid_multimodal_ml
                  </code>{' '}
                  holdout predictions
                  {totalMatrixSamples > 0 ? ` (n=${totalMatrixSamples})` : ''}
                </p>
              </div>
            </div>

            {confusionMatrix ? (
              <div>
                <div className="mb-2 grid grid-cols-2 pl-20 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <span>Predicted: Retain</span>
                  <span>Predicted: Churn</span>
                </div>

                <div className="space-y-2">
                  {/* Row 1: Actual Retain */}
                  <div className="flex items-stretch gap-2">
                    <div className="flex w-18 shrink-0 items-center justify-end pr-1 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Actual: Retain
                    </div>
                    <div className="grid flex-1 grid-cols-2 gap-2">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          TN — True Neg
                        </span>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">
                          {confusionMatrix.tn}
                        </p>
                        <p className="mt-0.5 text-[11px] text-emerald-700/80">
                          Correctly retained
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                          FP — False Pos
                        </span>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-amber-900">
                          {confusionMatrix.fp}
                        </p>
                        <p className="mt-0.5 text-[11px] text-amber-700/80">
                          Unnecessary alert
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Actual Churn */}
                  <div className="flex items-stretch gap-2">
                    <div className="flex w-18 shrink-0 items-center justify-end pr-1 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Actual: Churn
                    </div>
                    <div className="grid flex-1 grid-cols-2 gap-2">
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                          FN — False Neg
                        </span>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-rose-900">
                          {confusionMatrix.fn}
                        </p>
                        <p className="mt-0.5 text-[11px] text-rose-700/80">
                          Missed churn risk
                        </p>
                      </div>
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-center">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                          TP — True Pos
                        </span>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-950">
                          {confusionMatrix.tp}
                        </p>
                        <p className="mt-0.5 text-[11px] text-indigo-700/80">
                          Caught at-risk acct
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No confusion matrix values were provided in{' '}
                <code className="font-mono">hybrid_multimodal_ml.confusion_matrix</code>.
              </div>
            )}
          </div>

          {/* Why Multimodal Beats Rules Summary */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">
            <h4 className="flex items-center gap-2 text-sm font-bold text-indigo-950">
              <BrainCircuit className="h-4 w-4 text-indigo-600" />
              Why Multimodal ML Outperforms Keyword Rules
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">
              Manual keyword rules rely on rigid words like &ldquo;cancel&rdquo; or &ldquo;refund,&rdquo; so they frequently misfire on harmless mentions and completely miss <strong>silent churners</strong>—such as polite customers asking to export CSV data or downgrade.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>
                  <strong>NLP text + sentiment urgency</strong> detects frustration, competitor mentions, and polite exit intent.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>
                  <strong>Tabular account signals</strong> (tenure, MRR, failed payments, ticket spikes) calibrate real financial risk.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                <span>
                  Fewer false negatives mean high-value accounts escalate before revenue leaves, with fewer noisy false alarms for managers.
                </span>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
