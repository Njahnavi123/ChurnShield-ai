import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Upload,
  Zap,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  MailCheck,
  MailWarning,
  BookOpen,
  Sparkles,
  UserCheck,
  Clock,
  DollarSign,
  CreditCard,
  MessageSquare,
  Loader2,
  AlertCircle,
  Tag,
  FileAudio,
  Inbox,
  SendHorizontal,
  EyeOff,
} from 'lucide-react';
import { DEMO_TICKETS } from '../lib/constants.js';
import { analyzeTicket, transcribeAudio } from '../lib/api.js';
import {
  formatCurrency,
  formatRecordingTime,
  formatTimestamp,
  getPlanBadgeStyle,
  getRiskStyles,
} from '../lib/format.js';

export default function LiveTriageTab({
  form,
  onFormChange,
  tickets,
  selectedTicket,
  onSelectTicket,
  onTicketAnalyzed,
  onBackendPing,
  isQueueLoading,
  queueError,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Voice Intake State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState(null); // { type: 'success'|'error'|'info', message }
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const fileInputRef = useRef(null);

  // Copy reply feedback
  const [copiedId, setCopiedId] = useState(null);

  // Clean up microphone stream on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  function updateField(field, value) {
    onFormChange((prev) => ({ ...prev, [field]: value }));
  }

  function applyDemo(demoKey) {
    const preset = DEMO_TICKETS[demoKey];
    if (!preset) return;
    onFormChange({ ...preset });
    setSubmitError('');
    setVoiceStatus({
      type: 'info',
      message:
        demoKey === 'criticalEnterprise'
          ? 'Loaded Critical Enterprise Ticket demo (Rohan Sharma — billing dispute & competitor threat).'
          : 'Loaded Silent Churn Ticket demo (Ananya Rao — polite CSV export & downgrade inquiry).',
    });
  }

  async function runTranscription(blobOrFile, label) {
    setIsTranscribing(true);
    setVoiceStatus({ type: 'info', message: `Transcribing ${label} via /api/transcribe…` });
    try {
      const result = await transcribeAudio(blobOrFile, label);
      onBackendPing?.(true);
      if (!result.text) {
        setVoiceStatus({
          type: 'error',
          message: 'Audio was processed, but no transcript text was returned.',
        });
        return;
      }
      onFormChange((prev) => ({ ...prev, complaint_text: result.text }));
      setVoiceStatus({
        type: 'success',
        message: `Transcribed "${label}" and populated complaint text.`,
      });
    } catch (err) {
      onBackendPing?.(false);
      setVoiceStatus({
        type: 'error',
        message: err?.message || 'Transcription failed. Confirm /api/transcribe is reachable.',
      });
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleToggleRecording() {
    if (isRecording) {
      // Stop recording
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceStatus({
        type: 'error',
        message:
          'Browser microphone capture is unavailable here. Use the Upload Audio File (.wav/.mp3) button instead.',
      });
      return;
    }

    setVoiceStatus(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : undefined;
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || 'audio/webm';
        const ext = finalMime.includes('wav')
          ? 'wav'
          : finalMime.includes('mp4')
          ? 'm4a'
          : finalMime.includes('ogg')
          ? 'ogg'
          : 'webm';
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (blob.size > 0) {
          await runTranscription(blob, `agent-voice-note.${ext}`);
        } else {
          setVoiceStatus({
            type: 'error',
            message: 'Recording was empty. Please speak briefly and try again.',
          });
        }
      };

      recorder.start();
      setRecordingSeconds(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setVoiceStatus({
        type: 'error',
        message:
          err?.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access or upload a .wav/.mp3 file.'
            : err?.message || 'Unable to start audio recording.',
      });
    }
  }

  function handleUploadClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(event) {
    const file = event.target.files?.[0];
    // Reset input so uploading the same sample_complaint.wav twice works cleanly
    event.target.value = '';
    if (!file) return;
    await runTranscription(file, file.name);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    if (!form.customer_name.trim()) {
      setSubmitError('Please enter a customer name before running triage.');
      return;
    }
    if (!form.complaint_text.trim()) {
      setSubmitError('Please enter complaint text or transcribe an audio note.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await analyzeTicket(form);
      onBackendPing?.(true);
      onTicketAnalyzed(result);
    } catch (err) {
      onBackendPing?.(false);
      setSubmitError(
        err?.message ||
          'Failed to analyze ticket via POST /api/analyze-ticket. Confirm the FastAPI server is running.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyReply(ticket) {
    if (!ticket?.suggested_reply) return;
    try {
      await navigator.clipboard.writeText(ticket.suggested_reply);
      setCopiedId(ticket.id);
      setTimeout(() => setCopiedId((curr) => (curr === ticket.id ? null : curr)), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = ticket.suggested_reply;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(ticket.id);
      setTimeout(() => setCopiedId((curr) => (curr === ticket.id ? null : curr)), 2000);
    }
  }

  const riskStyles = selectedTicket
    ? getRiskStyles(selectedTicket.risk_band, selectedTicket.churn_probability_pct)
    : null;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* LEFT PANEL: Incoming Call / Email Intake */}
      <section className="xl:col-span-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Incoming Call / Email Intake
                </h2>
                <p className="text-xs text-slate-500">
                  Capture account metrics + complaint text or agent voice note
                </p>
              </div>
              <span className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] font-semibold text-slate-500">
                POST /api/analyze-ticket
              </span>
            </div>

            {/* Quick-Fill Demo Buttons */}
            <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => applyDemo('criticalEnterprise')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs font-semibold text-rose-800 transition hover:border-rose-300 hover:bg-rose-100 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span className="truncate">Load Critical Enterprise Ticket</span>
              </button>
              <button
                type="button"
                onClick={() => applyDemo('silentChurn')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-semibold text-amber-900 transition hover:border-amber-300 hover:bg-amber-100 cursor-pointer"
              >
                <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="truncate">Load Silent Churn Ticket</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            {/* Customer & Plan Row */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="customer_name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Customer Name
                </label>
                <input
                  id="customer_name"
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => updateField('customer_name', e.target.value)}
                  placeholder="e.g., Rohan Sharma"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="plan_type"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Plan Type
                </label>
                <select
                  id="plan_type"
                  value={form.plan_type}
                  onChange={(e) => updateField('plan_type', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="Basic">Basic</option>
                  <option value="Pro">Pro</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
              </div>
            </div>

            {/* Account Metrics 2x2 Grid */}
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="tenure_months"
                  className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  Tenure (months)
                </label>
                <input
                  id="tenure_months"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={form.tenure_months}
                  onChange={(e) => updateField('tenure_months', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="monthly_charges"
                  className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
                >
                  <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                  Monthly Charges ($)
                </label>
                <input
                  id="monthly_charges"
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={form.monthly_charges}
                  onChange={(e) => updateField('monthly_charges', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="failed_payments"
                  className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
                >
                  <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                  Failed Payments
                </label>
                <input
                  id="failed_payments"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={form.failed_payments}
                  onChange={(e) => updateField('failed_payments', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="support_tickets_30d"
                  className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                  Tickets (Last 30d)
                </label>
                <input
                  id="support_tickets_30d"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={form.support_tickets_30d}
                  onChange={(e) => updateField('support_tickets_30d', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {/* Voice Intake Box */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FileAudio className="h-4 w-4 text-indigo-600" />
                  <span className="text-xs font-bold text-slate-800">
                    Voice Intake
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    POST /api/transcribe
                  </span>
                </div>
                {isRecording && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                    REC {formatRecordingTime(recordingSeconds)}
                  </span>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleToggleRecording}
                  disabled={isTranscribing}
                  className={`relative inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                    isRecording
                      ? 'recording-pulse border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-900'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop &amp; Transcribe
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5 text-rose-500" />
                      Record Agent Voice Note
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleUploadClick}
                  disabled={isRecording || isTranscribing}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 transition hover:border-indigo-300 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {isTranscribing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                      Transcribing…
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5 text-indigo-600" />
                      Upload Audio File (.wav/.mp3)
                    </>
                  )}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".wav,.mp3,audio/wav,audio/mpeg,audio/*"
                  onChange={handleFileSelected}
                  className="hidden"
                />
              </div>

              {voiceStatus && (
                <div
                  className={`mt-2.5 flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs ${
                    voiceStatus.type === 'error'
                      ? 'border border-rose-200 bg-rose-50 text-rose-700'
                      : voiceStatus.type === 'success'
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-indigo-100 bg-white text-slate-600'
                  }`}
                >
                  {voiceStatus.type === 'error' ? (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : voiceStatus.type === 'success' ? (
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  )}
                  <span>{voiceStatus.message}</span>
                </div>
              )}
            </div>

            {/* Complaint Textarea */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="complaint_text"
                  className="text-xs font-semibold text-slate-700"
                >
                  Complaint / Transcript Text
                </label>
                <span className="text-[11px] text-slate-400">
                  {form.complaint_text.length} chars
                </span>
              </div>
              <textarea
                id="complaint_text"
                rows={5}
                required
                value={form.complaint_text}
                onChange={(e) => updateField('complaint_text', e.target.value)}
                placeholder="Paste customer email, chat snippet, or click Record / Upload Audio File to populate automatically…"
                className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isRecording || isTranscribing}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:from-indigo-700 hover:to-violet-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Churn Risk &amp; Policy Verdict…
                </>
              ) : (
                <>
                  <SendHorizontal className="h-4 w-4" />
                  Analyze Ticket &amp; Generate Verdict
                </>
              )}
            </button>
          </form>
        </div>
      </section>

      {/* RIGHT PANEL: Triage Verdict & Queue */}
      <section className="flex flex-col gap-6 xl:col-span-7">
        {/* Triage Verdict Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Triage Verdict &amp; Response Playbook
              </h2>
              <p className="text-xs text-slate-500">
                {selectedTicket
                  ? `Viewing ${selectedTicket.customer_name} (${selectedTicket.plan_type} · ${formatCurrency(selectedTicket.monthly_charges)}/mo)`
                  : 'Submit a ticket or select a row from the queue below'}
              </p>
            </div>
            {selectedTicket?.created_at && (
              <span className="text-[11px] font-medium text-slate-500">
                {formatTimestamp(selectedTicket.created_at)}
              </span>
            )}
          </div>

          {!selectedTicket ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 ring-1 ring-indigo-100">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900">
                No ticket selected yet
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                Use one of the quick-fill demo buttons or upload <code className="font-mono">sample_complaint.wav</code> on the left, then submit to generate a multimodal churn score, policy verdict, draft reply, and alert status.
              </p>
            </div>
          ) : (
            <div className="space-y-5 p-5">
              {/* Churn Probability + Risk Band */}
              <div className={`rounded-xl border p-4 ${riskStyles.softBg}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Predicted Churn Probability
                    </p>
                    <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                      <span
                        className={`text-4xl font-extrabold tabular-nums tracking-tight ${riskStyles.text}`}
                      >
                        {selectedTicket.churn_probability_pct.toFixed(1)}%
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${riskStyles.badge}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${riskStyles.dot}`} />
                        {riskStyles.label}
                      </span>
                      {selectedTicket.sentiment_urgency !== null &&
                        selectedTicket.sentiment_urgency !== undefined &&
                        selectedTicket.sentiment_urgency !== '' && (
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-2xs">
                            <span className="uppercase tracking-wider text-slate-400">
                              Sentiment Urgency
                            </span>
                            <span className="font-mono font-bold tabular-nums text-slate-900">
                              {typeof selectedTicket.sentiment_urgency === 'number'
                                ? selectedTicket.sentiment_urgency >= 0 &&
                                  selectedTicket.sentiment_urgency <= 1
                                  ? `${(selectedTicket.sentiment_urgency * 100).toFixed(0)}%`
                                  : Number(selectedTicket.sentiment_urgency.toFixed(2))
                                : String(selectedTicket.sentiment_urgency)}
                            </span>
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Mini Account Snapshot */}
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-700">
                    <span className={`rounded-md border px-2 py-0.5 font-semibold ${getPlanBadgeStyle(selectedTicket.plan_type)}`}>
                      {selectedTicket.plan_type}
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5">
                      {selectedTicket.tenure_months}m tenure
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5">
                      {formatCurrency(selectedTicket.monthly_charges)}/mo
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5">
                      {selectedTicket.failed_payments} failed pay
                    </span>
                    <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5">
                      {selectedTicket.support_tickets_30d} tix/30d
                    </span>
                  </div>
                </div>

                {/* Color-coded Progress Bar */}
                <div className="mt-3">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-slate-200/80">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${riskStyles.bar}`}
                      style={{
                        width: `${Math.max(2, selectedTicket.churn_probability_pct)}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                    <span>0% Low</span>
                    <span>25% Medium</span>
                    <span>50% High</span>
                    <span>75% Critical</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>

              {/* Policy Verdict Block */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800">
                      <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                      {selectedTicket.policy_verdict.badge}
                    </span>

                    {selectedTicket.policy_verdict.requires_manager_approval ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                        <UserCheck className="h-3.5 w-3.5" />
                        Manager Approval Required
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Agent Auto-Eligible
                      </span>
                    )}
                  </div>
                </div>

                {selectedTicket.policy_verdict.explanation && (
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                    {selectedTicket.policy_verdict.explanation}
                  </p>
                )}

                {selectedTicket.policy_verdict.sections_cited.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Policy Citations:
                    </span>
                    {selectedTicket.policy_verdict.sections_cited.map((section, idx) => (
                      <span
                        key={`${selectedTicket.id}-cite-${idx}`}
                        className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700"
                      >
                        {section}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Risk Factors */}
              {selectedTicket.top_risk_factors.length > 0 && (
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    Top Risk Factors
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedTicket.top_risk_factors.map((factor, idx) => (
                      <span
                        key={`${selectedTicket.id}-rf-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800"
                      >
                        <AlertTriangle className="h-3 w-3 text-amber-500" />
                        {factor}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggested Reply with Copy Button */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-600" />
                    <span className="text-xs font-bold text-slate-800">
                      Suggested Retention Reply
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                      {selectedTicket.reply_word_count} words
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyReply(selectedTicket)}
                    disabled={!selectedTicket.suggested_reply}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      copiedId === selectedTicket.id
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {copiedId === selectedTicket.id ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Reply
                      </>
                    )}
                  </button>
                </div>
                <div className="p-4">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                    {selectedTicket.suggested_reply || 'No draft reply generated.'}
                  </p>
                </div>
              </div>

              {/* Gmail Alert Status Banner */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
                  selectedTicket.gmail_alert.sent
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {selectedTicket.gmail_alert.sent ? (
                    <MailCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <MailWarning className="h-4 w-4 shrink-0 text-slate-500" />
                  )}
                  <div>
                    <span className="font-bold">
                      Gmail Escalation Alert:{' '}
                      {selectedTicket.gmail_alert.sent ? 'Sent' : 'Not Sent'}
                    </span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span>{selectedTicket.gmail_alert.status}</span>
                  </div>
                </div>
                {selectedTicket.gmail_alert.recipient && (
                  <span className="rounded-md border border-current/15 bg-white/70 px-2 py-0.5 font-mono text-[11px]">
                    {selectedTicket.gmail_alert.recipient}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Recent Ticket Queue */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Inbox className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Recent Ticket Queue
              </h3>
              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {tickets.length}
              </span>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              GET /api/tickets
            </span>
          </div>

          {queueError && (
            <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{queueError}</span>
            </div>
          )}

          {isQueueLoading && tickets.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
              Loading recent ticket queue…
            </div>
          ) : tickets.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-slate-500">
              No tickets analyzed yet. Submit a ticket on the left to populate the live triage queue.
            </div>
          ) : (
            <div className="console-scroll max-h-[340px] divide-y divide-slate-100 overflow-y-auto">
              {tickets.map((ticket) => {
                const isSelected = selectedTicket?.id === ticket.id;
                const styles = getRiskStyles(
                  ticket.risk_band,
                  ticket.churn_probability_pct
                );
                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => onSelectTicket(ticket)}
                    className={`flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/75 ring-1 ring-inset ring-indigo-200'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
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
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${styles.badge}`}
                        >
                          {styles.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {ticket.complaint_text || ticket.policy_verdict?.badge}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${styles.text}`}
                      >
                        {ticket.churn_probability_pct.toFixed(1)}%
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {formatTimestamp(ticket.created_at)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
