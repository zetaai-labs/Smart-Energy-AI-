# PetroSense AI – API Contract

**Project:** PetroSense AI  
**Version:** 1.0 (Day 1 Draft)  
**Date:** 8 December 2026  
**Status:** Draft – endpoint ownership confirmed for Pavani and Ravali; remaining schemas require owner review.

---

## 1. Overview

This document defines the API contract between the PetroSense AI frontend, backend, analytics modules, machine-learning modules and AI Copilot.

The frontend will initially use mock JSON responses matching this contract. On integration day, the mock layer will be switched to real backend APIs.

## 2. Base Configuration

| Property | Value |
|---|---|
| Base URL | `/api` |
| Backend framework | FastAPI |
| API documentation | `/docs` |
| Authentication | JWT (operator / manager roles) |
| Database | PostgreSQL (Neon) |
| Real-time communication | WebSocket |
| Date/time format | ISO 8601 UTC |
| Response format | JSON, except file exports |

**Important:** The WebSocket endpoint is `/ws/live`, not `/api/ws/live`.

## 3. Common Conventions

### 3.1 Date and Time

All API timestamps must use ISO 8601 UTC format.

Example:

`2026-12-22T11:04:09Z`

### 3.2 Units

Use consistent engineering units across the application:

- Flow: m³/h
- Temperature: °C
- Power: kW
- Energy: kWh
- Energy intensity: kWh per m³ moved
- Estimated cost: ₹

### 3.3 Severity

Use consistent severity labels:

- `low`
- `medium`
- `high`
- `critical`

### 3.4 Authentication

JWT authentication is part of the project.

Protected endpoint requirements and role-based permissions must be finalized with the backend owner.

Expected request header for protected endpoints:

`Authorization: Bearer <access_token>`

## 4. API Endpoints

All HTTP paths below are relative to the `/api` base path.

---

## 4.1 Authentication

### POST `/auth/login`

**Owner:** Biswabandita

**Purpose:** Authenticate a user and return a JWT token with the user's role.

Request body:

```json
{
  "username": "operator",
  "password": "your_password"
}
```

Expected response structure – to be confirmed:

```json
{
  "access_token": "<jwt_token>",
  "token_type": "bearer",
  "role": "operator"
}
```

Supported roles:

- `operator`
- `manager`

---

## 4.2 Assets

### GET `/assets`

**Owner:** Biswabandita

**Purpose:** Retrieve the list of 8 plant assets, including their status and health score.

Response fields:

- Asset ID
- Asset name
- Status
- Health score

Exact JSON schema: TBD with owner.

---

## 4.3 Sensor Readings

### GET `/readings/latest`

**Owner:** Biswabandita

**Purpose:** Retrieve the latest sensor reading for every asset.

Response fields and sensor schema: TBD with owner.

### GET `/readings/history`

**Owner:** Biswabandita

**Purpose:** Retrieve historical sensor readings for a selected asset and metric.

Query parameters:

| Parameter | Description |
|---|---|
| `asset_id` | Asset identifier |
| `metric` | Sensor metric |
| `from` | Start timestamp |
| `to` | End timestamp |

Long time ranges must be automatically down-sampled to 1-minute intervals.

---

## 4.4 Live WebSocket

### WS `/ws/live`

**Owner:** Biswabandita

**Purpose:** Stream real-time sensor readings, anomalies, alerts and predictions.

Supported event types:

- `reading`
- `anomaly`
- `alert`
- `prediction`

Message structure:

```json
{
  "type": "alert",
  "data": {
    "id": 412,
    "asset_id": "PL-3",
    "severity": "critical",
    "title": "Possible leak",
    "message": "Outlet flow 12% lower than inlet for 14 s",
    "action": "Isolate PL-3 valves, dispatch field crew",
    "ts": "2026-12-22T11:04:09Z"
  }
}
```

The message above follows the example provided in the project plan.

---

## 4.5 Demo and Fault Injection

### POST `/demo/inject-fault`

**Owner:** Biswabandita

**Purpose:** Start a simulated fault for demonstration and testing.

Request body:

```json
{
  "asset_id": "PL-3",
  "fault_type": "leak",
  "duration_s": 30
}
```

### POST `/demo/reset`

**Owner:** Biswabandita

**Purpose:** Reset the simulated fault and return the system to normal operation.

Exact request and response schema: TBD.

---

## 4.6 Alerts

### GET `/alerts`

**Owner:** Biswabandita

**Purpose:** Retrieve alerts with optional filters.

Query parameters:

| Parameter | Description |
|---|---|
| `severity` | Filter by severity |
| `status` | Filter by alert status |

### POST `/alerts/{id}/ack`

**Owner:** Biswabandita

**Purpose:** Acknowledge an alert.

Response schema: TBD.

---

## 4.7 Anomaly Detection

### GET `/anomalies`

**Owner:** Pavani  
**Confirmation:** Endpoint confirmed.

**Purpose:** Retrieve detected anomalies with optional filters.

Query parameters:

| Parameter | Description |
|---|---|
| `asset_id` | Filter by asset |
| `severity` | Filter by severity |
| `from` | Start timestamp |
| `to` | End timestamp |

Expected response fields:

- Anomaly score
- Severity
- Anomaly type
- Features used for detection

Response structure – illustrative, to be confirmed by Pavani:

```json
{
  "anomalies": [
    {
      "asset_id": "PL-3",
      "score": 0.92,
      "severity": "critical",
      "type": "leak",
      "features": {}
    }
  ]
}
```

---

## 4.8 Pipeline Flow Assurance

### GET `/pipeline/status`

**Owner:** Pavani  
**Confirmation:** Endpoint confirmed.

**Purpose:** Retrieve the current status of each pipeline segment.

Expected response fields:

- Segment identifier
- Inlet flow
- Outlet flow
- Pressure drop
- Segment state
- Leak position

Response structure – illustrative, to be confirmed by Pavani:

```json
{
  "segments": [
    {
      "segment_id": "SEG-01",
      "flow_in": 120.5,
      "flow_out": 110.2,
      "pressure_drop": 5.4,
      "state": "warning",
      "leak_position": null
    }
  ]
}
```

---

## 4.9 Predictive Maintenance

### GET `/maintenance/predictions`

**Owner:** Kuheli

**Purpose:** Retrieve failure predictions and remaining useful life for each asset.

Response: `{ "predictions": [ ... one per machine, highest risk first ... ], "model_version": "pdm-..." }`.
Each prediction has `failure_prob`, `rul_hours`, `risk`, `decided_by`, `limit_breaches`,
`top_reasons` (numeric `impact`), `recommendation` (action, priority P1–P4, SOP, window).

**Status:** Done. Full JSON with field meanings: [ml_outputs.md](ml_outputs.md#1-prediction-get-apimaintenancepredictions).

---

## 4.10 Energy Forecast

### GET `/forecast/energy`

**Owner:** Kuheli

**Purpose:** Retrieve hourly energy forecasts for the next 7 days.

Query parameters:

| Parameter | Description |
|---|---|
| `horizon` | Forecast period: `24h`, `72h`, `7d` (default), up to `14d` |

Response: `points[]` (`ds`, `yhat`, `yhat_lower`, `yhat_upper`), `actual[]`, `peak_warnings[]`,
`summary` (avg/peak kW, kWh, ₹ cost), `mape`, `model_version`, `data_source`.

**Status:** Done. Full JSON: [ml_outputs.md](ml_outputs.md#2-energy-forecast-get-apiforecastenergyhorizon7d).

---

## 4.10a ML models

**Owner:** Kuheli

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/ml/metrics` | none | Model card: versions, F1/precision/recall/AUC, RUL MAE, forecast MAPE (holdout + live check), AI4I baseline |
| GET | `/ml/status` | none | Scheduler jobs (last run, failures) and model load times |
| POST | `/ml/retrain` | manager JWT | Body `{"target": "all" \| "maintenance" \| "forecast"}` → 202, retrains in the background, hot-swaps the models. 401 / 403 / 409 / 422 |
| GET | `/ml/retrain` | none | Progress and result of the last retrain |

**Status:** Done. Examples: [ml_outputs.md](ml_outputs.md#3-retrain-post-apimlretrain-manager-only).

---

## 4.11 Analytics and KPIs

### GET `/analytics/kpis`

**Owner:** Ravali  
**Confirmation:** Confirmed.

**Purpose:** Retrieve plant-level and asset-level KPI calculations.

Expected KPI fields from the project plan:

- Plant uptime percentage
- MTBF
- MTTR
- Alerts by severity
- Energy intensity (kWh per m³ moved)
- Estimated cost in ₹

Suggested optional filters, subject to implementation:

- `asset_id`
- `start_date`
- `end_date`
- `interval`

### GET `/analytics/trends`

**Owner:** Ravali  
**Confirmation:** Confirmed.

**Purpose:** Retrieve aggregated historical trends.

Expected functionality:

- Hourly and daily aggregates
- Week-over-week changes
- Historical trend analysis
- Downtime events

Suggested optional filters:

- `asset_id`
- `start_date`
- `end_date`
- `interval`

### GET `/analytics/history-compare`

**Owner:** Ravali  
**Confirmation:** Confirmed.

**Purpose:** Compare two selected historical periods.

Expected functionality:

- Period comparison
- Waste comparison
- Savings comparison

Suggested optional filters:

- `asset_id`
- `start_date`
- `end_date`
- `interval`

The exact representation of the two comparison periods must be finalized with Ravali.

### GET `/analytics/energy-insights`

**Owner:** Ravali  
**Confirmation:** Confirmed.

**Purpose:** Retrieve energy usage insights and identify potential energy waste.

Expected functionality:

- Detect high power consumption while flow is low.
- Identify the top 3 energy-consuming assets.
- Estimate potential savings if identified issues are fixed.

Suggested optional filters:

- `asset_id`
- `start_date`
- `end_date`
- `interval`

---

## 4.12 Reports Export

### GET `/reports/export`

**Owner:** Ravali  
**Confirmation:** Confirmed.

**Purpose:** Generate and download analytics reports.

Query parameters:

| Parameter | Description |
|---|---|
| `format` | Export format: `csv` or `pdf` |
| `asset_id` | Optional asset filter |
| `start_date` | Optional start date |
| `end_date` | Optional end date |

Supported formats:

- CSV
- PDF

Expected behavior:

- CSV: Download report as a CSV file.
- PDF: Download a one-page daily PDF report.

The response should return a downloadable file. Exact content type and error behavior must be confirmed during implementation.

---

## 4.13 AI Copilot

**Owner:** Kuheli. LLM: Google Gemini (free tier), via LangChain. Knowledge base: SOP documents in `backend/copilot/knowledge_base/` (RAG with ChromaDB).

### POST `/copilot/chat`

Ask a question. The Copilot searches the SOPs and calls live-data tools (`get_latest_readings`, `get_active_alerts`, `get_predictions`, `get_forecast`) before answering.

Request:

```json
{
  "question": "What happened at PL-3 and what should we do?",
  "asset_id": "PL-3",
  "history": [{"role": "user", "content": "..."}, {"role": "assistant", "content": "..."}],
  "stream": true
}
```

| Field | Type | Notes |
|---|---|---|
| `question` | string, 1–1000 chars | required |
| `asset_id` | string or null | optional focus asset; unknown id → 422 |
| `history` | list, max 20 | previous turns; the last 6 are used |
| `stream` | bool, default `true` | `false` returns the final JSON only |

**Streamed response** (`stream: true`): `text/event-stream` (Server-Sent Events). Each event is `event: <type>` + `data: <json>`:

| type | data | when |
|---|---|---|
| `sources` | `{"sources": [Source]}` | first, before any text (show source chips) |
| `tool` | `{"name": "get_active_alerts", "args": {"asset_id": "PL-3"}}` | each live-data call |
| `token` | `{"text": "..."}` | answer text, append in order |
| `done` | `{"answer", "sources", "tools_used", "degraded"}` | last event |
| `error` | `{"message": "..."}` | stream failed after it started |

Source:

```json
{"ref": 1, "doc_id": "SOP-PL-01", "title": "Pipeline Leak Response", "section": "Immediate actions (first 5 minutes)", "source": "pipeline_leak_response.md", "score": 0.78}
```

The answer cites sources as `[1]`, `[2]` (matching `ref`) and marks live numbers with `(live)`.

**Non-streamed response** (`stream: false`): the `done` payload:

```json
{"answer": "...", "sources": [], "tools_used": ["get_active_alerts"], "degraded": false}
```

`degraded: true` means Gemini was unavailable (no key, free-tier quota, timeout); the answer then lists live alerts and the best-matching SOP steps instead. Off-topic questions get "I don't know..." without calling Gemini.

Errors: 422 invalid request, 503 Copilot not ready (knowledge base not built or extras not installed).

### POST `/copilot/explain-alert/{id}`

Explain one alert. Query `refresh=true` skips the cache.

```json
{
  "alert_id": 412,
  "asset_id": "PL-3",
  "severity": "critical",
  "cause": "Outlet flow 12% lower than inlet for 14 s with falling pressure (live): likely leak.",
  "risk": "Oil release, fire and environmental risk. Act immediately.",
  "steps": ["Isolate PL-3 block valves [1]", "Reduce P-101/P-102 speed [1]", "Dispatch field crew to ~60% along PL-3 [1]"],
  "sources": [],
  "degraded": false,
  "cached": false
}
```

Errors: 404 alert not found, 503 Copilot not ready.

### GET `/copilot/suggestions`

`{"suggestions": ["What happened at PL-3 and what should we do?", "..."]}`: questions about current high/critical alerts first, then general ones.

### GET `/copilot/status`

`{"llm_provider": "gemini", "model": "gemini-flash-lite-latest", "llm_configured": true, "knowledge_base_ready": true, "chunks": 71}`

---

### Implementation status (9 Dec 2026, Kuheli)

Interim implementations so the UI runs on real data; the owners can replace the logic behind the same routes.

| Route | Implementation |
|---|---|
| `GET /anomalies?asset_id&severity&from&to` | `app/api/anomalies.py`: rule-based score from each asset's baseline + pipeline mass balance, score 0–1, severity bands 0.6 low / 0.7 medium / 0.8 high / 0.9 critical; also returns rows stored in the `anomalies` table (`source: "stored"`). Owner Pavani. |
| `GET /anomalies/heatmap?hours=24` | Extension: `{hours[], assets[], cells[[x, y, max_score]]}` over the last hours of data. |
| `GET /pipeline/status` | `app/api/pipeline.py`: `{segments:[{segment_id, flow_in, flow_out, inlet_pressure, outlet_pressure, pressure_drop, flow_loss_pct, state: normal/warning/leak/blockage, leak_position 0–1}]}`. Owner Pavani. |
| `GET /maintenance/predictions` | `ml.maintenance.service.predict_all` → `{predictions:[{asset_id, failure_prob, rul_hours, risk, top_reasons, recommendation, model_version}]}`; 503 if models are not trained. |
| `GET /forecast/energy?horizon=7d` | `ml.forecasting.service.get_energy_forecast` (`24h`, `3d`, `7d`); 503 if the model is missing. |
| `GET /analytics/kpis`, `/trends`, `/history-compare`, `/energy-insights` | `app/api/analytics.py` from the readings + alerts tables. `history-compare` takes `a_start, a_end, b_start, b_end` (ISO). Owner Ravali. |
| `GET /reports/export?format=csv` | Daily per-asset CSV. `format=pdf` returns 501: the frontend prints a 1-page PDF in the browser. |
| `POST /copilot/chat` | New optional `live_context: {source: "simulator" \| "demo_fault", readings[], alerts[]}`: values the dashboard shows from its simulator or a browser-simulated Demo Mode fault. |
| `POST /copilot/explain-alert` | Same answer as `/explain-alert/{id}` for an alert sent in the body (alerts that only exist in the browser). |

## 5. Error Handling

Use appropriate HTTP status codes consistently.

| Status code | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Permission denied |
| 404 | Resource not found |
| 422 | Request validation failed |
| 500 | Internal server error |

Exact error response JSON structure: TBD with backend owner.

---

## 6. Endpoint Ownership and Confirmation

| Module | Owner | Endpoints | Confirmation |
|---|---|---|---|
| Authentication | Biswabandita | `/auth/login` | Pending |
| Assets | Biswabandita | `/assets` | Pending |
| Readings | Biswabandita | `/readings/latest`, `/readings/history` | Pending |
| Live data | Biswabandita | `/ws/live` | Pending |
| Demo | Biswabandita | `/demo/inject-fault`, `/demo/reset` | Pending |
| Alerts | Biswabandita | `/alerts`, `/alerts/{id}/ack` | Pending |
| Anomaly Detection | Pavani | `/anomalies` | Confirmed |
| Pipeline Assurance | Pavani | `/pipeline/status` | Confirmed |
| Predictive Maintenance | Kuheli | `/maintenance/predictions` | Done |
| Energy Forecast | Kuheli | `/forecast/energy` | Done |
| ML models | Kuheli | `/ml/metrics`, `/ml/status`, `/ml/retrain` | Done |
| Analytics | Ravali | `/analytics/kpis`, `/analytics/trends`, `/analytics/history-compare`, `/analytics/energy-insights` | Confirmed |
| Reports | Ravali | `/reports/export` | Confirmed |
| AI Copilot | Kuheli | `/copilot/chat`, `/copilot/explain-alert/{id}` | Owner: Kuheli |

---

## 7. API Contract Change Management

1. Every endpoint owner is responsible for confirming their endpoint's request and response schema.
2. Any change to an endpoint must be communicated in the team chat.
3. The affected endpoint owner must approve the change.
4. `docs/api.md` must be updated whenever the contract changes.
5. Frontend mock JSON must match the agreed API contract.
6. Breaking changes must be communicated before implementation.

---

## 8. Pending Finalization

Before freezing this contract, the team must finalize:

- Exact request and response JSON schemas.
- Field data types and nullable fields.
- Authentication and role permissions for each endpoint.
- Error response structure.
- Pagination requirements, if needed.
- WebSocket event payload schemas for all event types.
- Exact analytics filter applicability and comparison-period parameters.

**Contract freeze:** Only after all endpoint owners have reviewed and approved the final schemas.

---

**Maintained by:** Kuheli Bera  
**Project:** PetroSense AI  
**Document:** `docs/api.md`