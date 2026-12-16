# PetroSense AI architecture

How the parts fit together, for anyone joining the project or reviewing it. API details are in [api.md](api.md), the anomaly engine in [anomaly_design.md](anomaly_design.md), deployment in [deployment.md](deployment.md).

## 1. The big picture

```
 Sensors (simulated now,            FastAPI backend (Render, Docker)                 React dashboard (Vercel)
 OPC-UA / MQTT in phase 2)
 ┌───────────────────┐     ┌──────────────────────────────────────────────┐     ┌──────────────────────────┐
 │ 8 assets          │     │  /api/readings   store + serve readings      │     │ Command Center           │
 │ 1 reading / sec   │────▶│  anomaly engine  rules + Isolation Forest    │────▶│ Digital Twin (2D map)    │
 │ fault injection   │     │  pipeline        mass balance, leak position │ REST│ Live Sensors             │
 └───────────────────┘     │  alerts          severity, dedupe, email     │  +  │ Anomaly Center           │
                           │  ML              failure risk, RUL, forecast │  WS │ Pipeline Flow            │
                           │  Copilot         RAG over SOPs + live tools  │ SSE │ Predictive Maintenance   │
                           │  /ws/live        push readings every second  │     │ Energy & Forecast        │
                           └───────────┬───────────────┬──────────────────┘     │ Analytics & Reports      │
                                       │               │                        │ Alerts Center + Copilot  │
                              ┌────────▼──────┐ ┌──────▼─────────────┐          └──────────────────────────┘
                              │ Neon Postgres │ │ Persistent disk    │
                              │ assets,       │ │ ChromaDB index,    │          Google Gemini (LLM)
                              │ readings,     │ │ ML models,         │◀──────── called by the Copilot only
                              │ alerts, audit │ │ saved demo answers │
                              └───────────────┘ └────────────────────┘
```

## 2. The demo plant

| ID | Asset | Main readings |
|---|---|---|
| P-101 | Crude transfer pump | pressure, flow, vibration, temperature, power |
| P-102 | Booster pump | same as P-101 |
| C-201 | Gas compressor | pressure, vibration, temperature, power |
| H-301 | Pipeline heater | temperature, power |
| M-401 | Drive motor | vibration, temperature, power |
| PL-1, PL-2, PL-3 | Pipeline segments in series | inlet / outlet flow and pressure |

Six faults can be injected from Demo Mode: pipeline leak (PL-3), blockage (PL-1), overheating (H-301), bearing wear (P-101), stuck sensor (C-201) and energy spike (M-401).

## 3. Backend modules

| Folder | What it does | Owner |
|---|---|---|
| `backend/app/api/` | FastAPI routers, one file per area (assets, readings, alerts, anomalies, pipeline, maintenance, analytics, copilot, demo, auth, health, websocket) | all |
| `backend/app/db/` | SQLAlchemy models, session, table creation and seeding of the 8 assets | Biswabandita |
| `backend/app/services/` | Plant helpers, anomaly scorer, pipeline detector, alert logic | Biswabandita, Pavani |
| `backend/ml/anomaly/` | Isolation Forest and sensor-health checks | Pavani |
| `backend/ml/maintenance/`, `backend/ml/forecasting/` | XGBoost failure risk, RUL, SHAP reasons; Prophet energy forecast | Kuheli |
| `backend/copilot/` | Knowledge base, retrieval, Gemini agent, guardrails | Kuheli |

On startup the app creates missing tables, seeds the 8 assets and recent readings, and loads the Copilot embedding model in a background thread so the first question is fast.

## 4. How a fault travels through the system

1. A reading arrives (from the simulator, or from Demo Mode's fault injection).
2. The anomaly engine scores it: hard limits and rules always run; the Isolation Forest adds a score for unusual combinations.
3. For pipelines, mass balance compares flow in and flow out; a loss above the threshold becomes a leak with an estimated position along the segment.
4. An alert is created with a severity (low, medium, high, critical) and a recommended action. Two parts are planned but not built on 16 Dec (Biswabandita): suppressing the same alert on the same asset within 5 minutes (`ALERT_DEDUPE_WINDOW_SECONDS`) and emailing High and Critical alerts (`SMTP_*`). Only their settings exist so far.
5. The dashboard gets the reading over the WebSocket and the alert from `/api/alerts`; the critical popup and sound appear within about 3 seconds.
6. The operator asks the Copilot or clicks **Explain with AI** on the alert.

## 5. The AI Copilot

```
question ──▶ guardrails ──▶ retrieve SOP chunks (ChromaDB, bge-small embeddings)
                 │                     │
         injection? refuse             ▼
                               Gemini with tools ──▶ get_latest_readings, get_active_alerts,
                                       │              get_predictions, get_energy_forecast
                                       ▼
                     answer + [n] citations ──▶ guardrails check ──▶ streamed to the browser (SSE)
```

- **Knowledge base:** 11 SOP documents in `backend/copilot/knowledge_base/`, split into 500-token chunks. If the best match scores below 0.58 and the question is not about the plant, the Copilot replies "I don't know" without calling Gemini.
- **Live data:** the model must call tools for anything about the current state; it never guesses numbers.
- **Guardrails** (`copilot/guardrails.py`): refuse prompt-injection attempts, cap the on-screen data the browser sends, add a "Sources:" line when numbered steps have no citation, flag citations that match no source, and correct any "certified" or "compliant" claim.
- **When Gemini fails** (no key, quota, outage): the model chain tries the fallback models first; if all fail, the 5 demo questions show their saved answer (`copilot/demo_cache.py`) and other questions show live alerts plus the matching SOP steps, marked as degraded.
- **Checks:** `python -m copilot.eval_questions` asks 15 fixed questions and checks each answer; `pytest` covers the guardrails with a scripted fake model.

## 6. Frontend

React 19 + Vite, Tailwind CSS, TanStack Query for REST data, a Zustand store for live readings, ECharts for charts. The live engine connects to `/ws/live`; if the backend is offline it switches to a browser simulator so every page still works (the top bar shows which source is live). Demo Mode faults are simulated in the browser and, where the backend supports the fault, also injected on the server.

## 7. Security

- Secrets only in environment variables (`backend/.env` locally, Render env vars in the cloud); `.env` files are gitignored.
- JWT login with roles; in production the app refuses to start with a weak `JWT_SECRET`.
- HTTPS on Render and Vercel; CORS limited to the frontend URLs in `CORS_ORIGINS`.
- The backend container runs as a non-root user.
- The Copilot treats SOP text, tool results and on-screen data as data, not instructions.

## 8. Industry approaches we follow

These are talking points, not compliance claims: never say "certified" or "compliant".

- Leak detection by mass balance follows the approach of computational pipeline monitoring (API RP 1130 idea).
- Severity levels, duplicate suppression and the acknowledge log follow the thinking of alarm management (ISA-18.2 idea).
- Condition-based maintenance: failure risk and RUL decide when to service a machine, not a fixed calendar.
