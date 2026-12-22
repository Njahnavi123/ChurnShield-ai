import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  BookOpen,
  User,
  AlertCircle,
  Loader2,
  Trash2,
} from 'lucide-react';
import { COPILOT_STARTER_PROMPTS } from '../lib/constants.js';
import { sendChatMessage } from '../lib/api.js';

function FormattedAnswer({ text }) {
  if (!text) return null;
  const lines = text.split('\n');

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        // Render basic **bold** segments safely without dangerouslySetInnerHTML
        const renderInline = (str) => {
          const parts = str.split(/(\*\*[^*]+\*\*)/g);
          return parts.map((part, idx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={idx} className="font-semibold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            return <React.Fragment key={idx}>{part}</React.Fragment>;
          });
        };

        if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }

        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

const INITIAL_WELCOME = {
  id: 'welcome',
  role: 'assistant',
  content:
    'I am the **ChurnShield Policy RAG Copilot**. Ask me about refund policies, double-charge escalation rules, silent churn / data export handling, or request a summary of tickets analyzed today. Every answer cites the exact policy sections retrieved from the knowledge base.',
  sections_cited: [],
  timestamp: new Date().toISOString(),
  isWelcome: true,
};

export default function CopilotTab({ onBackendPing }) {
  const [messages, setMessages] = useState([INITIAL_WELCOME]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isSending]);

  async function submitQuestion(rawQuestion) {
    const question = String(rawQuestion || '').trim();
    if (!question || isSending) return;

    setError('');
    setInput('');
    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsSending(true);

    try {
      const res = await sendChatMessage(question);
      onBackendPing?.(true);
      const assistantMsg = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.answer || 'No answer was returned by the backend.',
        sections_cited: res.sections_cited || [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      onBackendPing?.(false);
      const message =
        err?.message || 'Failed to reach POST /api/chat. Check that the backend is running.';
      setError(message);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          isError: true,
          content: `Could not complete request: ${message}`,
          sections_cited: [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitQuestion(input);
  }

  function handleClearChat() {
    setMessages([INITIAL_WELCOME]);
    setError('');
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Policy RAG Copilot
            </h2>
            <p className="text-xs text-slate-500">
              Grounded internal policy &amp; live ticket summary assistant via{' '}
              <code className="font-mono text-slate-700">POST /api/chat</code>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClearChat}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Thread
        </button>
      </div>

      {/* Starter Prompt Chips */}
      <div className="border-b border-slate-100 bg-indigo-50/35 px-6 py-3.5">
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-700">
          <Sparkles className="h-3.5 w-3.5" />
          Starter Prompts
        </p>
        <div className="flex flex-wrap gap-2">
          {COPILOT_STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => submitQuestion(prompt)}
              className="rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-left text-xs font-medium text-indigo-900 shadow-2xs transition hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Message Stream */}
      <div className="console-scroll h-[460px] space-y-5 overflow-y-auto px-6 py-6">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    msg.isError
                      ? 'border-rose-200 bg-rose-50 text-rose-600'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-600'
                  }`}
                >
                  {msg.isError ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'bg-slate-900 text-white shadow-xs'
                    : msg.isError
                    ? 'border border-rose-200 bg-rose-50 text-rose-800'
                    : 'border border-slate-200 bg-slate-50/90 text-slate-900'
                }`}
              >
                {isUser ? (
                  <p className="text-sm leading-relaxed">{msg.content}</p>
                ) : msg.isError ? (
                  <p className="text-sm leading-relaxed text-rose-800">{msg.content}</p>
                ) : (
                  <FormattedAnswer text={msg.content} />
                )}

                {!isUser && msg.sections_cited && msg.sections_cited.length > 0 && (
                  <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                    <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <BookOpen className="h-3 w-3 text-indigo-600" />
                      Sections Cited
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sections_cited.map((sec, idx) => (
                        <span
                          key={`${msg.id}-sec-${idx}`}
                          className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-800"
                        >
                          {sec}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {isUser && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-white">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-600">
              <Bot className="h-4 w-4" />
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Retrieving policy sections &amp; synthesizing answer…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="border-t border-slate-200 bg-white px-6 py-4"
      >
        {error && (
          <p className="mb-2 flex items-center gap-1.5 text-xs text-rose-600">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
        <div className="flex items-center gap-2.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a policy question or request a ticket escalation summary…"
            disabled={isSending}
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Ask Copilot</span>
          </button>
        </div>
      </form>
    </div>
  );
}
