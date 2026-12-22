# ChurnShield AI

**Internal support-triage console that predicts which angry (or quietly unhappy) B2B SaaS customers are about to churn, checks the ticket against company policy, drafts the reply, and alerts a manager by email.**

Not customer-facing: it is built for Support Managers and Customer Success Leads.

## Why

SaaS companies lose recurring revenue when customers cancel after unresolved support tickets. Keyword triage ("cancel", "refund") misses polite *silent churn* signals such as "how do I export all our data?" and reacts too late.

## Features

- **Hybrid churn model.** XGBoost over account metrics (tenure, charges, failed payments, tickets in 30 days, plan) plus TF-IDF text features and an LLM-extracted `sentiment_urgency` score. Returns a churn probability and top risk factors.
- **Model benchmark tab.** Keyword rules vs tabular-only vs hybrid, on the same held-out test set.
- **Voice intake.** Record a call summary in the browser (MediaRecorder) or upload audio; Groq Whisper (`whisper-large-v3-turbo`) fills the ticket form.
- **Policy-grounded verdicts.** The LLM reads a numbered Support Handbook (`backend/policy.txt`), returns an eligibility badge with exact section citations (e.g. Section 3.1), and drafts a 100-180 word reply that never mentions the churn score.
- **Policy Copilot chat.** Ask policy questions, grounded in the handbook and recent tickets, with section citations.
- **Automated escalation email.** Tickets at or above the alert threshold (default 75%) email the Support Manager the customer details, risk factors and drafted reply.

## Model benchmark

20% stratified test split of a 2,000-row **synthetic** dataset (churn rate about 25%):

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC |
|:--|:--:|:--:|:--:|:--:|:--:|
| Baseline keyword rules | 68.2% | 37.1% | 35.3% | 36.2% | 0.581 |
| Tabular-only XGBoost | 76.5% | 58.0% | 28.4% | 38.2% | 0.732 |
| **Hybrid multimodal XGBoost** | **80.0%** | **63.1%** | **52.0%** | **57.0%** | **0.824** |

The hybrid model catches far more churners than the other two (recall), mostly because text signals reveal customers whose account metrics still look healthy. Numbers come from `backend/metrics.json`; rerun `python backend/print_benchmarks.py` after retraining to regenerate this table.

## How the score behaves

The model scores the account and the complaint together. The same angry sentence scores about 59% on an account with no failed payments and few tickets, and about 91% on an account with 3 failed payments and 5 tickets. Keyword rules would flag both identically.

## Architecture

```
React (Vite) dashboard
        |
        v
FastAPI backend
  /api/transcribe      -> Groq Whisper
  /api/analyze-ticket  -> LLM (policy verdict, sentiment, reply) -> XGBoost pipeline -> churn %
                          -> if churn >= ALERT_THRESHOLD: email alert (Resend, Gmail SMTP fallback)
  /api/chat            -> LLM grounded in policy.txt + recent tickets
  /api/tickets, /api/metrics
```

## Project structure

```
backend/
  main.py               FastAPI app
  train_model.py        synthetic data + 3-model training + metrics.json
  print_benchmarks.py   prints the benchmark table from metrics.json
  policy.txt            Support & Retention Handbook (v3.0)
  requirements.txt
  .env.example
frontend/               React + Vite dashboard
```

## Setup

### Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env            # macOS/Linux: cp .env.example .env  (then fill in your keys)
python train_model.py             # creates the model, dataset and metrics.json
uvicorn main:app --reload --port 8000
```

API docs: http://localhost:8000/docs. Run `POST /api/test-email` there to check email delivery.

### Frontend

```powershell
cd frontend
npm install
npm run dev                       # on Windows PowerShell with script restrictions: npm.cmd run dev
```

Open http://localhost:5173. The API base URL defaults to `http://127.0.0.1:8000` (override with `VITE_API_BASE_URL`).

### Environment variables (`backend/.env`)

| Variable | Purpose |
|:--|:--|
| `GROQ_API_KEY` | Whisper transcription and LLM calls |
| `ALERT_RECIPIENT_GMAIL` | Who receives escalation emails |
| `ALERT_THRESHOLD` | Alert cutoff, default `0.75` |
| `RESEND_API_KEY` | Email via Resend (preferred). Without a verified domain, Resend only delivers to the address you signed up with |
| `SENDER_GMAIL`, `GMAIL_APP_PASSWORD` | Gmail SMTP fallback if no Resend key |

## Limitations

- The dataset is **synthetic**, so the benchmark shows the approach, not production accuracy.
- `sentiment_urgency` comes from an LLM and can vary slightly between runs.
- Tickets are stored in memory and reset when the server restarts.
- Refund and credit amounts in `policy.txt` are placeholders.
- The LLM verdict is decision support; a manager should review it before anything is sent to a customer.

## Tech stack

React, Vite, FastAPI, scikit-learn, XGBoost, Groq (Whisper + LLM), Resend, Python `smtplib`.