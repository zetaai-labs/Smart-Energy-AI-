# AI Copilot (owner: Kuheli)

Answers plant questions in plain English using **SOP documents (RAG)** + **live plant data
(tool calling)**, with Google Gemini (free tier) through LangChain.

```
question ─► retrieve SOP chunks (ChromaDB, bge-small embeddings)
         ─► Gemini + tools: get_latest_readings, get_active_alerts, get_predictions, get_forecast
         ─► streamed answer citing SOPs [1] and live numbers (live)
```

If Gemini fails (no key, free-tier quota, timeout) the Copilot still answers with the live
alerts and the matching SOP steps (`degraded: true`), so the demo never goes blank.
Off-topic questions get "I don't know" without spending quota.

## Setup

```bash
cd backend
pip install -r requirements-copilot.txt
# backend/.env:  GEMINI_API_KEY=...   (free: https://aistudio.google.com/apikey)
python -m copilot.ingest            # build the SOP index (also done automatically at server start)
python -m copilot.check_retrieval   # 20 test questions must find the right SOP
```

## Try it

```bash
python -m copilot.ask "What happened at PL-3 and what should we do?"
python -m copilot.ask --explain-alert 1
python -m copilot.ask --list-models        # Gemini models your key can use
uvicorn app.main:app --reload              # then POST /api/copilot/chat in /docs
```

API contract: `docs/api.md` section 4.13.

## Files

| File | What it does |
|---|---|
| `knowledge_base/*.md` | SOP documents (each has an owner; see its README) |
| `knowledge.py` | Loads SOPs, splits by section into ≤500-token chunks |
| `store.py` | Embeddings + ChromaDB + `search()` |
| `ingest.py` / `check_retrieval.py` | Build the index / test retrieval quality |
| `tools.py` | Live-data tools (read the database) |
| `agent.py` | Chat engine: retrieval + Gemini tool calling + fallback, as SSE events |
| `explain.py` | Explain-alert: cause, risk, 3 steps (cached per alert) |
| `llm.py` | Gemini client |
| `app/api/copilot.py` | FastAPI routes `/api/copilot/*` |

## Settings (backend/.env)

| Variable | Default | |
|---|---|---|
| `GEMINI_API_KEY` | – | required for AI answers |
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | most free requests/day |
| `COPILOT_MIN_RELEVANCE` | `0.58` | below this SOP match → "I don't know" (unless it's a plant question) |
| `CHROMA_DIR` | `backend/chroma_db` | point at the Render persistent disk in production |
| `COPILOT_WARMUP` | `true` | load model + build index in the background at startup |

## Tests

`pytest tests/test_copilot_*.py`: use a scripted fake Gemini, so they cost no quota.
