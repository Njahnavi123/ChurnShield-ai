"""
ChurnShield AI - FastAPI backend
Run:  uvicorn main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""
import json
import logging
import os
import re
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Literal

import httpx
import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq
from pydantic import BaseModel, Field

try:
    import psycopg
    from psycopg.types.json import Jsonb
except ImportError:  # DB support is optional
    psycopg = None

# --------------------------------------------------------------------------
# Config & assets
# --------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
SENDER_GMAIL = os.getenv("SENDER_GMAIL", "")
GMAIL_APP_PASSWORD = os.getenv("GMAIL_APP_PASSWORD", "").replace(" ", "")
ALERT_RECIPIENT_GMAIL = os.getenv("ALERT_RECIPIENT_GMAIL", "")
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
RESEND_API_KEY = os.getenv("RESEND_API_KEY", "").strip()
RESEND_FROM = os.getenv("RESEND_FROM", "ChurnShield AI <onboarding@resend.dev>")
try:
    ALERT_THRESHOLD = float(os.getenv("ALERT_THRESHOLD", "0.75"))
except ValueError:
    ALERT_THRESHOLD = 0.75

LLM_MODEL = "openai/gpt-oss-120b"
STT_MODEL = "whisper-large-v3-turbo"
MAX_AUDIO_BYTES = 25 * 1024 * 1024  # Groq upload limit

MODEL = joblib.load(BASE_DIR / "hybrid_churn_model.pkl")
METRICS = json.loads((BASE_DIR / "metrics.json").read_text(encoding="utf-8"))
POLICY = (BASE_DIR / "policy.txt").read_text(encoding="utf-8")

TICKETS: list[dict] = []  # in-memory store (used when DATABASE_URL is not set, or as a fallback)
log = logging.getLogger("churnshield")
_db_ready = False


def _db():
    # prepare_threshold=None keeps this safe behind Neon's pooled (pgbouncer) endpoint
    return psycopg.connect(DATABASE_URL, autocommit=True, connect_timeout=10, prepare_threshold=None)


def _init_db() -> None:
    global _db_ready
    if _db_ready:
        return
    with _db() as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS tickets (
            id TEXT PRIMARY KEY,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            record JSONB NOT NULL)""")
        conn.execute("CREATE INDEX IF NOT EXISTS tickets_created_idx ON tickets (created_at DESC)")
    _db_ready = True


def save_ticket(record: dict) -> None:
    if DATABASE_URL and psycopg:
        try:
            _init_db()
            with _db() as conn:
                conn.execute("INSERT INTO tickets (id, record) VALUES (%s, %s)",
                             (record["id"], Jsonb(record)))
            return
        except Exception as e:
            log.error("Database save failed, keeping ticket in memory: %s", e)
    TICKETS.insert(0, record)


def load_tickets(limit: int = 50) -> list[dict]:
    if DATABASE_URL and psycopg:
        try:
            _init_db()
            with _db() as conn:
                rows = conn.execute(
                    "SELECT record FROM tickets ORDER BY created_at DESC LIMIT %s", (limit,)).fetchall()
            return [r[0] for r in rows]
        except Exception as e:
            log.error("Database read failed, using in-memory tickets: %s", e)
    return TICKETS[:limit]

_groq_client = None


def groq_client() -> Groq:
    global _groq_client
    if _groq_client is None:
        if not GROQ_API_KEY:
            raise HTTPException(500, "GROQ_API_KEY is missing. Add it to backend/.env")
        _groq_client = Groq(api_key=GROQ_API_KEY)
    return _groq_client


# --------------------------------------------------------------------------
# App
# --------------------------------------------------------------------------
app = FastAPI(title="ChurnShield AI API", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TicketIn(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=100)
    plan_type: Literal["Basic", "Pro", "Enterprise"]
    tenure_months: int = Field(..., ge=0, le=600)
    monthly_charges: float = Field(..., ge=0)
    failed_payments: int = Field(..., ge=0, le=50)
    support_tickets_30d: int = Field(..., ge=0, le=200)
    complaint_text: str = Field(..., min_length=3, max_length=4000)


class ChatIn(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def risk_band(pct: float) -> str:
    """Policy Section 9.1 bands."""
    if pct >= 75:
        return "Critical"
    if pct >= 60:
        return "High"
    if pct >= 40:
        return "Medium"
    return "Low"


def word_count(text: str) -> int:
    return len(re.findall(r"\b\w[\w'’-]*\b", text))


def llm_json(messages: list[dict], temperature: float = 0.0) -> dict:
    try:
        resp = groq_client().chat.completions.create(
            model=LLM_MODEL,
            messages=messages,
            temperature=temperature,
            response_format={"type": "json_object"},
            max_tokens=4000,
            extra_body={"reasoning_effort": "low"},
        )
        return json.loads(resp.choices[0].message.content)
    except HTTPException:
        raise
    except json.JSONDecodeError:
        raise HTTPException(502, "The AI returned invalid JSON. Please try again.")
    except Exception as e:  # Groq API / network errors
        raise HTTPException(502, f"Groq API error: {e}")


SENTIMENT_SYSTEM = """You rate customer support messages. Return JSON: {"sentiment_urgency": number between 0.05 and 0.99}.
Scale: angry demands, threats to cancel or switch to a competitor, refund ultimatums = 0.70-0.99. Polite messages that signal possible churn (data export, downgrade, contract or notice-period questions, evaluating other tools) = 0.30-0.60. Normal how-to or praise = 0.05-0.35. Judge only the message text."""
_sentiment_cache: dict[str, float] = {}


ANGRY_WORDS = ("refund", "cancel", "worst", "competitor", "locked", "unacceptable", "furious",
               "ridiculous", "angry", "immediately", "double charged", "switching", "done with")
SILENT_WORDS = ("export", "downgrad", "evaluating", "notice period", "contract end", "close the workspace",
                "close our account", "budget", "other tools", "lower plan", "remove seats")


def heuristic_sentiment(text: str) -> float:
    """Deterministic fallback: depends only on the complaint text."""
    t = text.lower()
    angry = sum(w in t for w in ANGRY_WORDS) + min(t.count("!"), 2)
    silent = sum(w in t for w in SILENT_WORDS)
    if angry >= 2:
        return round(min(0.95, 0.70 + 0.05 * angry), 2)
    if angry == 1 or silent >= 1:
        return 0.50
    return 0.20


def stable_sentiment(text: str, fallback: float = 0.0) -> tuple[float, str]:
    """Sentiment from the complaint text alone, so the same complaint always scores the same.
    Returns (value, source) where source is 'llm', 'cache' or 'heuristic'."""
    key = " ".join(text.lower().split())
    if key in _sentiment_cache:
        return _sentiment_cache[key], "cache"
    for attempt in range(2):
        try:
            resp = groq_client().chat.completions.create(
                model=LLM_MODEL,
                messages=[{"role": "system", "content": SENTIMENT_SYSTEM},
                          {"role": "user", "content": text}],
                temperature=0,
                seed=42,
                response_format={"type": "json_object"},
                max_tokens=1000,
                extra_body={"reasoning_effort": "low"},
            )
            value = float(json.loads(resp.choices[0].message.content)["sentiment_urgency"])
            value = round(round(min(0.99, max(0.05, value)) / 0.05) * 0.05, 2)
            if len(_sentiment_cache) > 2000:
                _sentiment_cache.clear()
            _sentiment_cache[key] = value
            return value, "llm"
        except Exception as e:
            log.warning("Stable sentiment attempt %d failed: %s", attempt + 1, e)
    return heuristic_sentiment(text), "heuristic"  # not cached, so a later request can retry the LLM


ANALYZE_SYSTEM = f"""You are ChurnShield AI, an internal assistant for Support Managers.
Use ONLY the handbook below. Never invent policies, numbers or sections. If the handbook does not cover the case, say so and recommend escalation to a Support Manager.

===== HANDBOOK START =====
{POLICY}
===== HANDBOOK END =====

Return a single JSON object with exactly these keys:
- "sentiment_urgency": number between 0.05 and 0.99. How angry/urgent/at-risk the complaint sounds (angry demands about 0.7-0.99; polite but churn-signalling export/downgrade/cancellation questions about 0.3-0.6; normal how-to questions about 0.05-0.35).
- "policy_verdict": object with
    "badge": short label such as "Eligible: Instant Refund + 1 Free Month", "Eligible: SLA Credit (25%)", "Not Eligible: Outside 60-Day Window", "Escalate: Enterprise Manager Approval Required" or "No Policy Action Needed",
    "eligibility": one of "eligible", "not_eligible", "escalate", "not_applicable",
    "sections_cited": list of exact section IDs written like "Section 3.1" (only sections that exist in the handbook),
    "requires_manager_approval": true or false (use Sections 2 and 8),
    "explanation": 1-3 sentences for the Support Manager explaining the verdict with the section IDs.
- "top_risk_factors": list of 1 to 4 short strings. Each factor must be a fact stated in the ticket data or the complaint text itself, such as a number from the account fields ("3 failed payments in 30 days", "5 support tickets in 30 days"), something the customer wrote ("Mentions switching to a competitor", "Asks about downgrading"), or a handbook-defined signal that the text clearly shows ("Polite export request (silent churn signal, Section 7.5)"). Do NOT guess or speculate: never use words like "may", "might", "could", "likely", "suggests" or "indicates"; never infer motives, phases or feelings that are not written; never list healthy values (for example 0 failed payments) as risks; never use tenure as a risk unless it is under 3 months. If there are no real risk signals, return ["No strong risk signals in this ticket"].
- "suggested_reply": a ready-to-send email body to the customer of 100 to 180 words, following Section 11: greet the customer by name, one sincere specific apology (if there is a problem), state the exact resolution allowed by the handbook with amounts and timelines, one clear next step, no blaming, no jargon. For silent-churn tickets, answer the real question and ask one gentle question about what is not working (Section 7.5, 11.1). For Enterprise customers do NOT promise refunds, credits or discounts; say a manager will contact them within 1 hour (Sections 8.1, 8.2). NEVER mention a churn score, risk percentage, or internal tools. Do not include a subject line. Sign off as "The ChurnShield Support Team".
Reply honesty rules: use exactly the customer name, plan and amounts given in the ticket (never invent a name, plan or amount). Only promise resolutions the handbook allows, and use the handbook's own timelines (for example refunds arrive in 5 to 10 business days, Section 4.6). Do NOT claim technical actions you cannot verify (such as "your account is now unlocked" or "the issue is fixed"); say the team is investigating instead.
Never assume facts that are not in the ticket (such as product usage, outage duration or charge dates). If a handbook rule depends on a fact you do not have, say in the explanation that it needs to be verified instead of treating the condition as met.
Base the verdict on the customer's plan, tenure, failed payments and complaint. If a fact needed for a rule is missing (for example exact outage hours or charge dates), state the assumption in the explanation."""


def build_ticket_prompt(t: TicketIn) -> str:
    return (
        "Analyze this support ticket.\n"
        f"Customer name: {t.customer_name}\n"
        f"Plan: {t.plan_type}\n"
        f"Tenure (months): {t.tenure_months}\n"
        f"Monthly charges (USD): {t.monthly_charges}\n"
        f"Failed payments (30 days): {t.failed_payments}\n"
        f"Support tickets (30 days): {t.support_tickets_30d}\n"
        f"Complaint text: \"\"\"{t.complaint_text}\"\"\""
    )


def clean_analysis(raw: dict) -> dict:
    """Validate/normalise the LLM output so the dashboard never breaks."""
    try:
        sentiment = float(raw.get("sentiment_urgency", 0.5))
    except (TypeError, ValueError):
        sentiment = 0.5
    sentiment = round(min(0.99, max(0.05, sentiment)), 3)

    verdict = raw.get("policy_verdict") or {}
    if not isinstance(verdict, dict):
        verdict = {"badge": str(verdict), "explanation": str(verdict)}
    sections = verdict.get("sections_cited") or []
    if isinstance(sections, str):
        sections = [sections]
    sections = [s if str(s).lower().startswith("section") else f"Section {s}" for s in sections]
    eligibility = verdict.get("eligibility")
    if eligibility not in {"eligible", "not_eligible", "escalate", "not_applicable"}:
        eligibility = "not_applicable"
    verdict = {
        "badge": str(verdict.get("badge", "No Policy Action Needed")),
        "eligibility": eligibility,
        "sections_cited": sections,
        "requires_manager_approval": bool(verdict.get("requires_manager_approval", False)),
        "explanation": str(verdict.get("explanation", "")),
    }

    factors = raw.get("top_risk_factors") or []
    if isinstance(factors, str):
        factors = [factors]
    speculative = re.compile(r"\b(may|might|could|possibly|likely|probably|perhaps|suggests?|indicates?|appears?)\b", re.I)
    factors = [str(f).strip() for f in factors if str(f).strip() and not speculative.search(str(f))][:4]
    if not factors:
        factors = ["No strong risk signals in this ticket"]

    reply = str(raw.get("suggested_reply", "")).strip()
    return {
        "sentiment_urgency": sentiment,
        "policy_verdict": verdict,
        "top_risk_factors": factors,
        "suggested_reply": reply,
    }


def _smtp_send(msg: EmailMessage) -> None:
    """Try Gmail over SSL (465) first, then STARTTLS (587). Auth errors are not retried."""
    last_err = None
    for port in (465, 587):
        try:
            if port == 465:
                with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as smtp:
                    smtp.login(SENDER_GMAIL, GMAIL_APP_PASSWORD)
                    smtp.send_message(msg)
            else:
                with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as smtp:
                    smtp.ehlo()
                    smtp.starttls()
                    smtp.ehlo()
                    smtp.login(SENDER_GMAIL, GMAIL_APP_PASSWORD)
                    smtp.send_message(msg)
            return
        except smtplib.SMTPAuthenticationError:
            raise
        except (smtplib.SMTPException, OSError) as e:
            last_err = e
    raise last_err


def _resend_send(subject: str, body: str) -> dict:
    """Send via Resend's HTTPS API (works when SMTP ports are blocked)."""
    try:
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {RESEND_API_KEY}",
                     "Content-Type": "application/json",
                     "User-Agent": "churnshield-ai/1.0"},
            json={"from": RESEND_FROM, "to": [ALERT_RECIPIENT_GMAIL],
                  "subject": subject, "text": body},
            timeout=20,
        )
    except httpx.HTTPError as e:
        return {"sent": False, "status": f"Resend network error: {e}",
                "recipient": ALERT_RECIPIENT_GMAIL}
    if r.status_code in (200, 201):
        return {"sent": True, "status": "Escalation email sent via Resend",
                "recipient": ALERT_RECIPIENT_GMAIL}
    try:
        detail = r.json().get("message", r.text)
    except ValueError:
        detail = r.text
    return {"sent": False, "status": f"Resend error {r.status_code}: {detail}",
            "recipient": ALERT_RECIPIENT_GMAIL}


def send_escalation_email(ticket: dict) -> dict:
    """Send the Critical-risk alert through Gmail SMTP over SSL."""
    if not ALERT_RECIPIENT_GMAIL or not (RESEND_API_KEY or (SENDER_GMAIL and GMAIL_APP_PASSWORD)):
        return {"sent": False, "status": "Email settings missing in .env (set RESEND_API_KEY or the Gmail variables)",
                "recipient": ALERT_RECIPIENT_GMAIL or None}

    c = ticket["customer"]
    v = ticket["policy_verdict"]
    factors = "\n".join(f"  - {f}" for f in ticket["top_risk_factors"]) or "  - n/a"
    body = f"""URGENT: CRITICAL CHURN RISK - action needed

Customer: {c['customer_name']}
Plan: {c['plan_type']} | Tenure: {c['tenure_months']} months | Monthly charges: ${c['monthly_charges']}
Failed payments (30d): {c['failed_payments']} | Support tickets (30d): {c['support_tickets_30d']}

Churn risk: {ticket['churn_probability']}% ({ticket['risk_band']}) - threshold {ALERT_THRESHOLD * 100:.0f}%
Sentiment urgency: {ticket['sentiment_urgency']}

Complaint:
{ticket['complaint_text']}

Top risk factors:
{factors}

Policy verdict: {v['badge']}
Sections: {', '.join(v['sections_cited']) or 'n/a'}
Manager approval required: {'Yes' if v['requires_manager_approval'] else 'No'}
{v['explanation']}

----- AI-DRAFTED REPLY (review before sending) -----
{ticket['suggested_reply']}

Ticket ID: {ticket['id']} | Created: {ticket['created_at']}
Per Section 9.1, handle within 2 hours (1 hour for Enterprise).
"""
    subject = (f"[ChurnShield] CRITICAL {ticket['churn_probability']}% churn risk - "
               f"{c['customer_name']} ({c['plan_type']})")
    if RESEND_API_KEY:
        return _resend_send(subject, body)

    msg = EmailMessage()
    msg["Subject"] = (f"[ChurnShield] CRITICAL {ticket['churn_probability']}% churn risk - "
                      f"{c['customer_name']} ({c['plan_type']})")
    msg["From"] = SENDER_GMAIL
    msg["To"] = ALERT_RECIPIENT_GMAIL
    msg.set_content(body)
    try:
        _smtp_send(msg)
        return {"sent": True, "status": "Escalation email sent",
                "recipient": ALERT_RECIPIENT_GMAIL}
    except smtplib.SMTPAuthenticationError:
        return {"sent": False,
                "status": "Gmail login failed - check SENDER_GMAIL and the 16-character App Password",
                "recipient": ALERT_RECIPIENT_GMAIL}
    except Exception as e:
        return {"sent": False, "status": f"Email error: {e}", "recipient": ALERT_RECIPIENT_GMAIL}


# --------------------------------------------------------------------------
# Endpoints
# --------------------------------------------------------------------------
@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/")
def root():
    return {"service": "ChurnShield AI", "docs": "/docs", "alert_threshold": ALERT_THRESHOLD,
            "storage": "postgres" if (DATABASE_URL and psycopg) else "memory"}


@app.post("/api/test-email")
def test_email():
    """Sends a dummy escalation email so you can verify Gmail settings without Groq."""
    fake = {
        "id": "TEST0001", "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "customer": {"customer_name": "Test Customer", "plan_type": "Pro", "tenure_months": 5,
                     "monthly_charges": 99, "failed_payments": 3, "support_tickets_30d": 7},
        "complaint_text": "This is a test alert from ChurnShield AI.",
        "churn_probability": 96.8, "risk_band": "Critical", "sentiment_urgency": 0.95,
        "policy_verdict": {"badge": "Test", "sections_cited": ["Section 9.1"],
                           "requires_manager_approval": False, "explanation": "Test email."},
        "top_risk_factors": ["Test factor"], "suggested_reply": "Test reply.",
    }
    return send_escalation_email(fake)


@app.get("/api/tickets")
def get_tickets():
    return {"tickets": load_tickets()}


@app.get("/api/metrics")
def get_metrics():
    return {"benchmarks": METRICS, "tickets": load_tickets()}


@app.post("/api/transcribe")
def transcribe(file: UploadFile = File(...)):
    data = file.file.read()
    if not data:
        raise HTTPException(400, "Empty audio file.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio file is larger than 25 MB.")
    try:
        result = groq_client().audio.transcriptions.create(
            file=(file.filename or "recording.webm", data),
            model=STT_MODEL,
            response_format="json",
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Groq transcription error: {e}")
    return {"text": (result.text or "").strip()}


@app.post("/api/analyze-ticket")
def analyze_ticket(ticket: TicketIn):
    messages = [
        {"role": "system", "content": ANALYZE_SYSTEM},
        {"role": "user", "content": build_ticket_prompt(ticket)},
    ]
    analysis = clean_analysis(llm_json(messages))

    # Enforce the 100-180 word rule with one retry.
    wc = word_count(analysis["suggested_reply"])
    if not 100 <= wc <= 180:
        messages.append({"role": "assistant", "content": json.dumps(analysis)})
        messages.append({"role": "user", "content":
                         f"suggested_reply has {wc} words. Rewrite it to 100-180 words and return the "
                         "full JSON object again with the same keys."})
        analysis = clean_analysis(llm_json(messages))
        wc = word_count(analysis["suggested_reply"])

    # Score input must not depend on the customer name or other fields: re-derive sentiment from the text only
    sent_value, sent_source = stable_sentiment(ticket.complaint_text)
    analysis["sentiment_urgency"] = round(sent_value, 3)

    # Hybrid ML model: account metrics + TF-IDF on text + sentiment_urgency
    features = pd.DataFrame([{
        "tenure_months": ticket.tenure_months,
        "monthly_charges": ticket.monthly_charges,
        "failed_payments": ticket.failed_payments,
        "support_tickets_30d": ticket.support_tickets_30d,
        "plan_type": ticket.plan_type,
        "complaint_text": ticket.complaint_text,
        "sentiment_urgency": analysis["sentiment_urgency"],
    }])
    churn_pct = round(float(MODEL.predict_proba(features)[0, 1]) * 100, 1)

    record = {
        "id": uuid.uuid4().hex[:8],
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "customer": ticket.model_dump(exclude={"complaint_text"}),
        "complaint_text": ticket.complaint_text,
        "churn_probability": churn_pct,
        "risk_band": risk_band(churn_pct),
        "sentiment_urgency": analysis["sentiment_urgency"],
        "sentiment_source": sent_source,
        "policy_verdict": analysis["policy_verdict"],
        "top_risk_factors": analysis["top_risk_factors"],
        "suggested_reply": analysis["suggested_reply"],
        "reply_word_count": wc,
        "model_inputs": json.loads(features.iloc[0].to_json()),  # exactly what the ML model scored
        "alert_threshold_pct": round(ALERT_THRESHOLD * 100, 1),
        "gmail_alert": {"sent": False, "status": "Not triggered (below threshold)",
                        "recipient": None},
    }
    if churn_pct >= ALERT_THRESHOLD * 100:
        record["gmail_alert"] = send_escalation_email(record)

    save_ticket(record)
    return record


CHAT_MAX_TICKETS = 500   # how many stored tickets the copilot can search
CHAT_SHOWN = 12          # how many full tickets are put in front of the LLM


def _ticket_line(t: dict) -> str:
    c = t["customer"]
    v = t["policy_verdict"]
    sent = t.get("gmail_alert", {}).get("sent")
    return (f"- [{t['id']}] {t['created_at'][:16]} | {c['customer_name']} | {c['plan_type']} ${c['monthly_charges']}/mo | "
            f"tenure {c['tenure_months']}m | failed payments {c['failed_payments']} | tickets 30d {c['support_tickets_30d']} | "
            f"churn {t['churn_probability']}% ({t['risk_band']}) | verdict: {v['badge']} "
            f"({', '.join(v['sections_cited']) or 'no sections'}; manager approval: "
            f"{'yes' if v['requires_manager_approval'] else 'no'}) | alert email sent: {'yes' if sent else 'no'} | "
            f"risk factors: {'; '.join(t['top_risk_factors'])} | complaint: {t['complaint_text'][:220]}")


def _ticket_stats(tickets: list[dict]) -> str:
    n = len(tickets)
    bands = {b: sum(t["risk_band"] == b for t in tickets) for b in ("Critical", "High", "Medium", "Low")}
    plans = {}
    for t in tickets:
        plans.setdefault(t["customer"]["plan_type"], []).append(t["churn_probability"])
    latest = {}
    for t in tickets:  # newest first, so first seen per customer is the latest
        latest.setdefault(t["customer"]["customer_name"].lower(), t)
    at_risk = [t for t in latest.values() if t["risk_band"] in ("High", "Critical")]
    revenue = sum(t["customer"]["monthly_charges"] for t in at_risk)
    emails = sum(bool(t.get("gmail_alert", {}).get("sent")) for t in tickets)
    factors: dict[str, int] = {}
    for t in tickets:
        for f in t["top_risk_factors"]:
            factors[f.lower()] = factors.get(f.lower(), 0) + 1
    top = sorted(factors.items(), key=lambda kv: -kv[1])[:5]
    avg = sum(t["churn_probability"] for t in tickets) / n
    return (f"Summary of ALL {n} stored tickets: average churn risk {avg:.1f}%; "
            f"by band {bands}; "
            f"average risk by plan { {k: round(sum(v)/len(v), 1) for k, v in plans.items()} } "
            f"(ticket counts { {k: len(v) for k, v in plans.items()} }); "
            f"escalation emails sent {emails}; unique customers at High/Critical risk {len(at_risk)} "
            f"with ${revenue:,.0f}/month at risk; most common risk factors {top}.")


def build_ticket_context(question: str) -> str:
    tickets = load_tickets(CHAT_MAX_TICKETS)
    if not tickets:
        return "(no tickets analyzed yet)"
    q = question.lower()
    chosen: dict[str, dict] = {}

    def add(t):
        if len(chosen) < CHAT_SHOWN:
            chosen.setdefault(t["id"], t)

    # 1. customers named in the question, 2. band / plan words, 3. TF-IDF relevance, 4. newest tickets
    for t in tickets:
        name = t["customer"]["customer_name"].lower().strip()
        if len(name) >= 2 and re.search(rf"\b{re.escape(name)}\b", q):
            add(t)
    for band in ("critical", "high", "medium", "low"):
        if re.search(rf"\b{band}\b", q):
            for t in sorted((x for x in tickets if x["risk_band"].lower() == band),
                            key=lambda x: -x["churn_probability"])[:4]:
                add(t)
    for plan in ("basic", "pro", "enterprise"):
        if re.search(rf"\b{plan}\b", q):
            for t in sorted((x for x in tickets if x["customer"]["plan_type"].lower() == plan),
                            key=lambda x: -x["churn_probability"])[:4]:
                add(t)
    try:
        docs = [" ".join([t["customer"]["customer_name"], t["customer"]["plan_type"], t["risk_band"],
                          t["policy_verdict"]["badge"], t["complaint_text"], " ".join(t["top_risk_factors"])])
                for t in tickets]
        vec = TfidfVectorizer(stop_words="english")
        matrix = vec.fit_transform(docs + [question])
        sims = cosine_similarity(matrix[-1], matrix[:-1]).ravel()
        for i in sims.argsort()[::-1][:6]:
            if sims[i] > 0:
                add(tickets[i])
    except ValueError:  # question has no usable words
        pass
    for t in tickets[:3]:
        add(t)

    return (_ticket_stats(tickets) + "\n\nTickets most relevant to the question (not the full list):\n"
            + "\n".join(_ticket_line(t) for t in chosen.values()))


@app.post("/api/chat")
def chat(body: ChatIn):
    ticket_ctx = build_ticket_context(body.question)

    system = f"""You are the ChurnShield Support Copilot for Support Managers.
Answer ONLY from the handbook and the ticket data below. You see summary statistics for every stored ticket, but only a selection of individual tickets; if the user asks about a customer or ticket that is not listed, say you could not find it instead of guessing. Always cite exact section IDs like "Section 3.1" for every rule you use. If the handbook does not cover the question, say so plainly and recommend escalating to a Support Manager; never invent rules, numbers or exceptions. When rules conflict, the more specific rule wins (Section 13.3). If a question needs facts you do not have (such as exact outage hours), say what you assume or ask for it. Be concise: short paragraphs or a few bullets. Never suggest telling a customer their churn score.

===== HANDBOOK START =====
{POLICY}
===== HANDBOOK END =====

===== TICKET DATA (statistics over all stored tickets, plus the tickets most relevant to the question) =====
{ticket_ctx}
"""
    try:
        resp = groq_client().chat.completions.create(
            model=LLM_MODEL,
            messages=[{"role": "system", "content": system},
                      {"role": "user", "content": body.question}],
            temperature=0.2,
            max_tokens=3000,
            extra_body={"reasoning_effort": "low"},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Groq API error: {e}")

    answer = resp.choices[0].message.content.strip()
    cited = sorted(set(re.findall(r"Section\s+\d+(?:\.\d+)?", answer)),
                   key=lambda s: [int(x) for x in re.findall(r"\d+", s)])
    return {"answer": answer, "sections_cited": cited}