# ChurnShield AI — Support Manager & Customer Success Triage Console

Internal B2B SaaS triage console built with **React (Vite + Tailwind CSS + lucide-react)**, connected to the FastAPI backend at `http://127.0.0.1:8000`.

## Quick Start

```bash
npm install
npm run dev
```

Open the local Vite URL printed in your terminal (default: `http://localhost:5173`).

To point at a different FastAPI URL, copy `.env.example` to `.env` and update `VITE_API_BASE_URL`.

## Tabs & Backend Endpoints

1. **Live Ticket Triage**
   - `POST /api/transcribe` — Voice intake via browser `MediaRecorder` API or one-click `.wav`/`.mp3` audio upload (`FormData` field `file`).
   - `POST /api/analyze-ticket` — Submits customer account metrics & complaint text for churn scoring, policy verdict, draft reply, and Gmail alert dispatch.
   - `GET /api/tickets` — Loads the clickable recent ticket queue and powers the persistent KPI bar.
2. **ML Model Benchmarks**
   - `GET /api/metrics` — Compares `baseline_keyword_rules`, `tabular_only_ml`, and `hybrid_multimodal_ml` with horizontal progress bars and a 2×2 confusion matrix (`tn`, `fp`, `fn`, `tp`).
3. **Policy RAG Copilot**
   - `POST /api/chat` — Sends `{ "question": "..." }` and displays grounded `answer` plus `sections_cited` badges, with 3 starter prompt chips.
