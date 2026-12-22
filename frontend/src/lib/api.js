import { API_BASE_URL } from './constants.js';
import { normalizeSectionLabel, normalizeTicket } from './format.js';

async function parseErrorDetail(response) {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
    }
    return data?.message || data?.error || `HTTP ${response.status} ${response.statusText}`;
  } catch {
    const text = await response.text().catch(() => '');
    return text || `HTTP ${response.status} ${response.statusText}`;
  }
}

export async function fetchTickets() {
  const response = await fetch(`${API_BASE_URL}/api/tickets`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  const data = await response.json();
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.tickets)
    ? data.tickets
    : Array.isArray(data?.items)
    ? data.items
    : [];
  return list.map((item) => normalizeTicket(item)).filter(Boolean);
}

export async function analyzeTicket(payload) {
  const body = {
    customer_name: String(payload.customer_name || '').trim(),
    plan_type: payload.plan_type,
    tenure_months: Number(payload.tenure_months),
    monthly_charges: Number(payload.monthly_charges),
    failed_payments: Number(payload.failed_payments),
    support_tickets_30d: Number(payload.support_tickets_30d),
    complaint_text: String(payload.complaint_text || '').trim(),
  };

  const response = await fetch(`${API_BASE_URL}/api/analyze-ticket`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }

  const data = await response.json();
  return normalizeTicket(data, body);
}

export async function transcribeAudio(fileOrBlob, filename = 'voice-note.webm') {
  const formData = new FormData();
  if (fileOrBlob instanceof File) {
    formData.append('file', fileOrBlob, fileOrBlob.name);
  } else {
    formData.append('file', fileOrBlob, filename);
  }

  const response = await fetch(`${API_BASE_URL}/api/transcribe`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }

  const data = await response.json();
  const text = data?.text ?? data?.transcript ?? data?.transcription ?? '';
  if (typeof text !== 'string') {
    throw new Error('Transcription response did not include text.');
  }
  return {
    text: text.trim(),
    raw: data,
  };
}

export async function fetchMetrics() {
  const response = await fetch(`${API_BASE_URL}/api/metrics`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }
  return response.json();
}

export async function sendChatMessage(question) {
  const response = await fetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ question: String(question || '').trim() }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorDetail(response));
  }

  const data = await response.json();
  return {
    answer: data?.answer ?? data?.response ?? '',
    sections_cited: Array.isArray(data?.sections_cited)
      ? data.sections_cited.map(normalizeSectionLabel)
      : [],
    raw: data,
  };
}
