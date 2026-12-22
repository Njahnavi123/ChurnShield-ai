import React, { useEffect } from 'react';
import {
  ShieldAlert,
  ArrowRight,
  Zap,
  Mic,
  BrainCircuit,
  MailCheck,
  BookOpen,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Activity,
} from 'lucide-react';
import { API_BASE_URL } from '../lib/constants.js';

const STATS = [
  {
    id: 'roc-auc',
    value: '0.824 ROC-AUC',
    detail: 'Hybrid multimodal XGBoost vs 0.581 for keyword rules',
    cardClass:
      'border-indigo-500/25 bg-indigo-950/35 hover:border-indigo-400/50 hover:bg-indigo-950/50',
    accentClass: 'text-indigo-300',
    dotClass: 'bg-indigo-400',
    label: 'Discrimination Score',
  },
  {
    id: 'recall',
    value: '52% churn recall',
    detail: 'vs 28% for account metrics alone',
    cardClass:
      'border-violet-500/25 bg-violet-950/35 hover:border-violet-400/50 hover:bg-violet-950/50',
    accentClass: 'text-violet-300',
    dotClass: 'bg-violet-400',
    label: 'Silent Churn Detection',
  },
  {
    id: 'rag',
    value: 'Handbook-grounded',
    detail: 'Policy verdicts cite exact sections of the v3.0 Support Handbook',
    cardClass:
      'border-emerald-500/25 bg-emerald-950/30 hover:border-emerald-400/50 hover:bg-emerald-950/45',
    accentClass: 'text-emerald-300',
    dotClass: 'bg-emerald-400',
    label: 'Zero-Guesswork Policy',
  },
];

const WORKFLOW_STEPS = [
  {
    title: '01 · Voice & ticket intake',
    description:
      'Ingest support emails, account metrics, or .wav/.mp3 agent recordings via Groq Whisper.',
    icon: Mic,
    iconWrap: 'bg-cyan-500/15 text-cyan-300 ring-cyan-400/25',
  },
  {
    title: '02 · Hybrid ML + handbook guardrails',
    description:
      'Score churn risk with multimodal XGBoost and verify every action against v3.0 policy sections.',
    icon: BrainCircuit,
    iconWrap: 'bg-indigo-500/15 text-indigo-300 ring-indigo-400/25',
  },
  {
    title: '03 · Compliant reply & manager alert',
    description:
      'Draft grounded retention replies and dispatch instant Gmail escalations for critical accounts.',
    icon: MailCheck,
    iconWrap: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/25',
  },
];

export default function LandingPage({ onEnterConsole, onRunCriticalDemo }) {
  // Silent warm-up ping so sleeping free-tier backends start waking immediately.
  useEffect(() => {
    fetch(`${API_BASE_URL}/healthz`, { method: 'GET' }).catch(() => {});
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-slate-950 text-slate-100">
      {/* Ambient Radial Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-40 left-1/2 h-[540px] w-[960px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(99,102,241,0.45), rgba(139,92,246,0.22) 45%, transparent 72%)',
          }}
        />
        <div
          className="absolute top-[28%] -right-32 h-[420px] w-[520px] rounded-full opacity-35 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(34,211,238,0.35), rgba(99,102,241,0.12) 50%, transparent 72%)',
          }}
        />
        <div
          className="absolute bottom-[-120px] -left-24 h-[380px] w-[500px] rounded-full opacity-30 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(139,92,246,0.35), rgba(16,185,129,0.12) 55%, transparent 72%)',
          }}
        />
        {/* Subtle grid texture */}
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(226,232,240,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,232,240,0.6) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-white/10 bg-slate-950/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/60 ring-1 ring-white/20">
                <ShieldAlert className="h-5 w-5 text-white" />
              </div>
              <span className="text-base font-bold tracking-tight text-white">
                ChurnShield AI
              </span>
            </div>

            <span className="hidden rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-200 sm:inline-flex">
              Internal Revenue Retention &amp; Triage Engine
            </span>
          </div>

          <button
            type="button"
            onClick={onEnterConsole}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur transition hover:border-indigo-300/40 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 motion-reduce:transition-none sm:text-sm cursor-pointer"
          >
            Enter Workspace
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile-only pill so the label remains visible at 375px */}
        <div className="px-4 pb-3 sm:hidden">
          <span className="inline-flex rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200">
            Internal Revenue Retention &amp; Triage Engine
          </span>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pt-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy Column */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Multimodal ML + Groq Whisper + Policy RAG
              </div>

              <h1 className="mt-5 bg-gradient-to-r from-white via-indigo-100 to-cyan-200 bg-clip-text text-3xl font-extrabold leading-[1.1] tracking-tight text-transparent sm:text-5xl lg:text-[3.35rem]">
                Catch Silent SaaS Churn Before Customers Cancel.
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Combine XGBoost risk scoring, voice transcription, and
                handbook-grounded AI replies to help support teams rescue
                at-risk accounts faster.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={onEnterConsole}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-950/50 transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none sm:w-auto cursor-pointer"
                >
                  Launch Support Manager Console
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onRunCriticalDemo}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300/30 bg-white/8 px-5 py-3 text-sm font-semibold text-slate-100 backdrop-blur-md transition hover:border-amber-300/55 hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 motion-reduce:transition-none sm:w-auto cursor-pointer"
                >
                  <span>Run Live Critical Demo</span>
                  <Zap className="h-4 w-4 text-amber-300" />
                </button>
              </div>
            </div>

            {/* Right Preview Card Column */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl border border-white/12 bg-slate-900/80 p-5 shadow-2xl shadow-slate-950/80 backdrop-blur-xl transition hover:border-indigo-400/30 motion-reduce:transition-none sm:p-6">
                {/* Preview Card Header */}
                <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-2 w-2 rounded-full bg-rose-400" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Example triage
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                    <Activity className="h-3 w-3 text-cyan-300" />
                    Live Scoring
                  </span>
                </div>

                {/* Account Line */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-bold text-white">
                    Rohan Sharma &middot; Enterprise ($349/mo)
                  </p>
                  <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                    Enterprise
                  </span>
                </div>

                {/* Rose Progress Bar */}
                <div className="mt-4 rounded-xl border border-rose-500/25 bg-rose-950/35 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-200">
                      <AlertTriangle className="h-4 w-4 text-rose-400" />
                      90.6% &middot; Critical churn risk
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-rose-300">
                      &gt;=75% threshold
                    </span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-950/80 ring-1 ring-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-400"
                      style={{ width: '90.6%' }}
                    />
                  </div>
                </div>

                {/* Policy & Escalation Badges */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex items-start gap-2.5 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3.5 py-2.5 text-xs font-semibold text-indigo-100">
                    <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                    <span>
                      Policy: Sections 8.1 &amp; 8.2 &middot; Manager approval required
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-100">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                    <span>Escalation email sent</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stat Strip */}
        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 sm:pb-16 lg:px-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {STATS.map((stat) => (
              <div
                key={stat.id}
                className={`rounded-2xl border p-5 backdrop-blur-sm transition motion-reduce:transition-none ${stat.cardClass}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${stat.dotClass}`} />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    {stat.label}
                  </span>
                </div>
                <p className={`mt-2.5 text-2xl font-extrabold tracking-tight ${stat.accentClass}`}>
                  {stat.value}
                </p>
                <p className="mt-1.5 text-sm leading-snug text-slate-300">
                  {stat.detail}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-slate-400">
            Benchmarks measured on a synthetic 2,000-row dataset.
          </p>
        </section>

        {/* Three Workflow Cards */}
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="group rounded-2xl border border-white/10 bg-slate-900/65 p-5 backdrop-blur-sm transition hover:border-white/25 hover:bg-slate-900/85 motion-reduce:transition-none"
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${step.iconWrap}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-bold text-white">
                    {step.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-slate-950/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <p>Built with React, FastAPI, XGBoost and Groq.</p>
          <a
            href="https://github.com/Njahnavi123/ChurnShield-ai"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-200 transition hover:text-cyan-200 motion-reduce:transition-none"
          >
            View on GitHub
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </footer>
    </div>
  );
}
