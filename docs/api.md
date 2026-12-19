# PetroSense AI – API Contract

**Project:** PetroSense AI
**Version:** 1.0 (Day 1 Draft)
**Date:** 8 December 2026
**Status:** Draft – endpoint ownership confirmed for Pavani and Ravali; remaining schemas require owner review.

---

## 1. Overview

This document defines the API contract between the PetroSense AI frontend, backend, analytics modules, machine-learning modules and AI Copilot.

The frontend will initially use mock JSON responses matching this contract. During integration, the mock layer will be switched to real backend APIs.

## 2. Base Configuration

| Property | Value |
|---|---|
| Base URL | `/api` |
| Backend framework | FastAPI |
| API documentation | `/docs` |
| Authentication | JWT (operator / manager roles) |
| Database | PostgreSQL (Neon) |
| Real-time communication | WebSocket |
| Date/time format | ISO 8601 with UTC timezone |
| Response format | JSON, except file exports |

**Important:** The WebSocket endpoint is `/ws/live`, not `/api/ws/live`.

## 3. Common Conventions

### 3.1 Date and Time

API timestamps should use ISO 8601 format with an explicit UTC timezone.

Example:

`2026-12-22T11:04:09Z`

**Implementation note:** Some current backend responses may return timestamps without an explicit timezone suffix. These should be normalized to UTC before the API contract is finalized.

### 3.2 Units

Use consistent engineering units across the application:

- Flow: m³/h
- Temperature: °C
- Power: kW
- Energy: kWh
- Energy intensity: kWh per m³ moved
- Estimated cost: ₹

### 3.3 Severity

Use consistent severity labels across the application:

- `normal`
- `low`
- `medium`
- `high`
- `critical`

**Implementation note:** Some existing anomaly and pipeline responses currently use title-case values such as `Critical` and `Low`. Standardize severity casing before final contract freeze, or ensure frontend handling accepts the existing values.

### 3.4 Authentication

JWT authentication is part of the project.

Protected endpoint requirements and role-based permissions must be finalized with the backend owner.

Expected request header for protected endpoints:

`Authorization: Bearer <access_token>`

## 4. API Endpoints

All HTTP paths below are relative to the `/api` base path unless a full path is explicitly provided.

---

## 4.1 Authentication

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | None | JSON `full_name`, `email`, `password` (8 to 128 characters), `accept_terms: true`. Creates an **operator** (201) and returns the profile without a token: sign in next. Errors: 403 sign-up closed, 409 email already used, 422 invalid input. |
| POST | `/auth/login` | None | Form fields `username` (the email) and `password`. Errors: 401 wrong email or password, 403 inactive. |
| GET | `/auth/me` | JWT | The signed-in user. 401 if the token expired or the account is gone. |
| GET | `/audit?limit=100` | Manager JWT | Audit log, newest first. |

Response of login (register returns the same without the two token fields):

```json
{
  "access_token": "<jwt_token>",
  "token_type": "bearer",
  "user_id": 1,
  "email": "asha@example.com",
  "full_name": "Asha Rao",
  "role": "operator"
}
```

Roles: `operator` (sign-up) and `manager` (created from `MANAGER_EMAIL` / `MANAGER_PASSWORD`).

**Login required:** every endpoint except `/health`, `/auth/register` and `/auth/login`. Send `Authorization: Bearer <access_token>`.

What is stored in each table: [database.md](database.md).

---

## 4.2 Assets

### GET `/assets`

**Owner:** Biswabandita

**Purpose:** Retrieve the list of 8 plant assets, including their status and health score.

Expected response fields:

```json
[
  {
    "id": "P-101", "name": "Crude Feed Pump A", "asset_type": "pump", "location": "Unit 1 - Crude Feed",
    "status": "normal", "health_score": 100.0, "metadata": {"baseline": {"temperature": 62.0}}
  }
]
```

---

## 4.3 Sensor Readings

### GET `/readings/latest`

**Owner:** Biswabandita

**Purpose:** Retrieve the latest sensor reading for every asset.

Returns one object per asset with all sensor fields of [data_dictionary.md](data_dictionary.md).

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

Exact response schema: TBD with owner.

---

## 4.4 Live WebSocket

### WS `/ws/live`

**Owner:** Biswabandita

**Purpose:** Push the latest reading of every asset every 2 seconds.

A browser cannot send an `Authorization` header with a WebSocket, so the first message must be the token:

```json
{"token": "<access_token>"}
```

Without a valid token the server closes the socket with code `4401`. Then it sends:

```json
{
  "type": "sensor_update",
  "count": 8,
  "data": [
    {
      "asset_id": "PL-3", "asset_name": "Transfer Pipeline South", "timestamp": "2026-12-22T11:04:09+00:00",
      "temperature": 44.1, "pressure": 48.2, "flow_rate": 699.0, "vibration": 0.5, "power_kw": null,
      "inlet_pressure": 49.1, "outlet_pressure": 47.2, "inlet_flow": 700.8, "outlet_flow": 697.9,
      "fault_label": "normal"
    }
  ]
}
```

Alerts, anomalies and predictions come from their REST endpoints.

---

## 4.5 Demo and Fault Injection

### POST `/demo/inject-fault`

**Owner:** Biswabandita

**Purpose:** Start a simulated fault. It stays until `/demo/reset`.

```json
{"asset_id": "PL-3", "fault_type": "pipeline_leak"}
```

| `fault_type` | Assets |
|---|---|
| `pipeline_leak` | pipelines |
| `high_pressure` (blockage on a pipeline), `high_temperature`, `high_vibration`, `stuck_sensor` | all |
| `energy_spike` | assets with a power sensor |

Stores the reading, the anomaly and an alert, and returns `alert_id`, `severity` and `anomaly_result`. If the same
alert is already open, its id is returned and no second alert is made. Errors: 400 fault not supported on this asset, 404 unknown asset.

### POST `/demo/reset?asset_id=PL-3`

**Purpose:** Back to normal. Writes a normal reading and resolves the open alerts of that asset (`alerts_resolved`).

---

## 4.6 Alerts

### GET `/alerts`

**Owner:** Biswabandita

**Purpose:** All alerts, newest first. Optional `status`: `open`, `ack` or `resolved`.

```json
{
  "id": 412, "asset_id": "PL-3", "created_at": "2026-12-22T11:04:09Z", "severity": "critical", "status": "open",
  "alert_type": "pipeline_leak", "title": "Possible pipeline leak",
  "message": "Outlet flow 617 m³/h is 12.0% lower than inlet flow 701 m³/h.",
  "recommended_action": "Isolate the segment valves and send a field crew. (SOP-PL-01)",
  "email_sent": true, "acknowledged_by": null, "acknowledged_at": null,
  "resolved_by": null, "resolved_at": null, "resolution_note": null
}
```

### POST `/alerts/{id}/ack` and `/alerts/{id}/resolve`

Store the signed-in user and the time. Resolve takes `{"resolution_note": "..."}` (optional). 404 unknown alert.

### GET `/alerts/email`

`{"enabled": true, "recipients": 2, "missing": []}`. `missing` lists the settings still needed. Never returns addresses.

### POST `/alerts/email/test`

Manager only. Sends one test email. Errors: 400 not set up, 502 the mail server refused it (with the reason).

How alerts are raised: [architecture.md](architecture.md), section 4.

---

## 4.7 Anomaly API

**Endpoint:** `GET /anomalies`
**Full API path:** `GET /api/anomalies`
**Owner:** Pavani
**Status:** Implemented and tested

### Purpose

Returns detected anomalies by combining live anomaly detection results with previously stored anomaly records.

### Query Parameters

| Parameter | Description |
|---|---|
| `asset_id` | Filter anomalies by asset ID. |
| `severity` | Filter by severity level. |
| `from` | Start date/time for stored anomaly records. |
| `to` | End date/time for stored anomaly records. |

**Note:** The `from` and `to` filters apply to stored anomaly records. Live anomalies are calculated using recent sensor readings.

### Response Example

```json
{
  "anomalies": [
    {
      "asset_id": "P-101",
      "score": 0.95,
      "severity": "critical",
      "type": "high_vibration",
      "features": {
        "vibration": 10.1,
        "if_score": 57.0,
        "rule_score": 95.0
      },
      "detected_at": "2026-12-18T10:30:00+00:00",
      "source": "live",
      "recommended_action": "Check bearings and alignment; plan a bearing replacement.",
      "sop": "SOP-MT-01"
    }
  ],
  "count": 1,
  "detector": "Isolation Forest + baseline rules + SOP-SF-01 limits + mass balance"
}
```

*Example values are illustrative. Actual response values depend on sensor readings and detected anomalies.*

### Response Fields

| Field | Description |
|---|---|
| `asset_id` | Unique asset identifier. |
| `score` | Anomaly score between 0 and 1 in the API response. |
| `severity` | `low`, `medium`, `high` or `critical` (lowercase). |
| `type` | Detected anomaly category. |
| `features` | Supporting detection details. |
| `detected_at` | Detection timestamp. |
| `source` | Indicates whether the record is live or stored. |
| `recommended_action` | Suggested action for live anomalies, when available. |
| `sop` | Relevant safety procedure, when available. |
| `count` | Number of returned anomalies. |
| `detector` | Detection methods used by the system. |

Stored anomaly records may not contain `recommended_action` or `sop`.

### Detection Logic

The anomaly engine combines:

1. Isolation Forest model scores.
2. Asset baseline and sensor deviation rules.
3. Critical safety limits.
4. Pipeline leak and blockage detection.

The engine combines the applicable detection results to produce an anomaly score and severity.

The internal anomaly score uses a 0–100 scale. The API response exposes the score on a 0–1 scale.

An anomaly is flagged when the configured threshold is reached for consecutive readings or when a critical score or safety condition is detected.

**Implementation detail:** The current live anomaly engine uses a score threshold of 60 for three consecutive readings, or a latest score of at least 90.

### Anomaly Score Thresholds

The following thresholds are expressed on the API's 0–1 score scale:

| Score | Severity |
|---|---|
| Below 0.60 | Normal |
| 0.60–0.69 | Low |
| 0.70–0.79 | Medium |
| 0.80–0.89 | High |
| 0.90 and above | Critical |

### Heatmap Endpoint

**Endpoint:** `GET /anomalies/heatmap`
**Full API path:** `GET /api/anomalies/heatmap`

Returns anomaly scores grouped by asset and time.

**Query Parameter:**

| Parameter | Description |
|---|---|
| `hours` | Number of historical hours to retrieve. Allowed range: 1–168. Default: 24. |

**Response Fields:**

- `hours`: Requested historical time range.
- `assets`: Asset information.
- `cells`: Asset and time-based anomaly score cells.
- `data_until`: Latest data timestamp.

### Implementation Status

| API | Implementation |
|---|---|
| `GET /anomalies` | Combines live anomaly results and stored anomaly records, with optional asset and severity filters. |
| `GET /anomalies/heatmap` | Returns asset-wise anomaly scores over the requested time range. |

---

## 4.8 Pipeline Flow Assurance

**Endpoint:** `GET /pipeline/status`
**Full API path:** `GET /api/pipeline/status`
**Owner:** Pavani
**Status:** Implemented and tested

### Purpose

Monitors pipeline flow conditions and detects possible leaks, blockages, pressure abnormalities and temperature irregularities using sensor readings and mass-balance calculations.

### Response Example

```json
{
  "segments": [
    {
      "segment_id": "PL-3",
      "name": "Pipeline Segment 3",
      "flow_in": 120.5,
      "flow_out": 110.2,
      "inlet_pressure": 47.0,
      "outlet_pressure": 42.0,
      "pressure_drop": 5.0,
      "flow_loss_pct": 8.55,
      "flow_imbalance_pct": 8.55,
      "temperature": 54.0,
      "state": "leak",
      "leak_position": 0.5,
      "severity": "Critical",
      "issues": [
        {
          "type": "pipeline_leak",
          "severity": "Critical",
          "message": "Sustained flow imbalance detected with falling outlet pressure.",
          "flow_imbalance_pct": 8.55
        },
        {
          "type": "heating_irregularity",
          "severity": "Low",
          "message": "Pipeline temperature is above the normal operating band."
        }
      ],
      "ts": "2026-12-18T10:30:00"
    }
  ],
  "checked_at": "2026-12-18T10:30:00"
}
```

*Example values are illustrative. Actual values depend on the latest pipeline sensor readings and detection results. Leak detection requires the configured sustained-condition checks. The leak position is an estimate, not a direct measurement.*

### Response Fields

| Field | Description |
|---|---|
| `segment_id` | Unique pipeline segment identifier. |
| `name` | Pipeline segment name. |
| `flow_in` | Incoming flow measurement. |
| `flow_out` | Outgoing flow measurement. |
| `inlet_pressure` | Pressure at the pipeline inlet. |
| `outlet_pressure` | Pressure at the pipeline outlet. |
| `pressure_drop` | Difference between inlet and outlet pressure. |
| `flow_loss_pct` | Calculated flow loss percentage. |
| `flow_imbalance_pct` | Calculated difference between inlet and outlet flow. |
| `temperature` | Latest pipeline temperature. |
| `state` | Current pipeline state, such as normal, warning, leak or blockage. |
| `leak_position` | Estimated leak location along the segment. |
| `severity` | Overall issue severity. |
| `issues` | Detected pipeline issues and their details. |
| `ts` | Latest sensor reading timestamp. |
| `checked_at` | Time at which pipeline status was checked. |

### Detection Logic

**1. Pipeline Leak Detection**

- Checks the difference between inlet and outlet flow.
- Detects flow imbalance above 5%.
- Checks whether outlet pressure is falling.
- Requires sustained conditions for approximately 10 seconds.
- Assigns higher severity when the imbalance is more significant or a critical pressure limit is crossed.

**2. Pipeline Blockage Detection**

- Checks for increased inlet pressure.
- Checks for a pressure drop across the pipeline.
- Checks for reduced flow.
- Assigns severity based on pressure and flow conditions.

**3. Temperature Monitoring**

- Normal operating temperature range: 40–52°C.
- Detects temperature above the normal operating range.
- Checks for possible heater faults at higher temperatures.
- Applies critical temperature alerts when configured limits are exceeded.

**4. Critical Pressure Monitoring**

- Checks inlet and outlet pressure against configured safety limits.
- Generates critical issues when safety limits are crossed.

### Pipeline Status

The API combines pipeline detector results with plant mass-balance calculations to determine the final segment state and severity.

### Implementation Status

| API | Implementation |
|---|---|
| `GET /pipeline/status` | Combines pipeline detector results and plant mass-balance calculations. Returns segment_id, name, flow_in, flow_out, inlet/outlet pressure, pressure_drop, flow_loss_pct, flow_imbalance_pct, temperature, state, leak_position, severity, issues and ts. Owner: Pavani. |

---

## 4.9 Predictive Maintenance

### GET `/maintenance/predictions`

**Owner:** Kuheli

**Purpose:** Retrieve failure predictions and remaining useful life for each asset.

Response structure:

`{ "predictions": [ ... one per machine, highest risk first ... ], "model_version": "pdm-..." }`

Each prediction has:

- `failure_prob`
- `rul_hours`
- `risk`
- `decided_by`
- `limit_breaches`
- `top_reasons` (numeric `impact`)
- `recommendation` (action, priority P1–P4, SOP, window)

**Status:** Done. Full JSON with field meanings: [ml_outputs.md](ml_outputs.md#1-prediction-get-apimaintenancepredictions).

---

## 4.10 Energy Forecast

### GET `/forecast/energy`

**Owner:** Kuheli

**Purpose:** Retrieve hourly energy forecasts for the next 7 days.

Query parameters:

| Parameter | Description |
|---|---|
| `horizon` | Forecast period: `24h`, `72h`, `7d` (default), up to `14d`. |

Response fields:

- `points[]` (`ds`, `yhat`, `yhat_lower`, `yhat_upper`)
- `actual[]`
- `peak_warnings[]`
- `summary` (average/peak kW, kWh, ₹ cost)
- `mape`
- `model_version`
- `data_source`

**Status:** Done. Full JSON: [ml_outputs.md](ml_outputs.md#2-energy-forecast-get-apiforecastenergyhorizon7d).

---

## 4.10a ML Models

**Owner:** Kuheli

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/ml/metrics` | None | Model card: versions, F1/precision/recall/AUC, RUL MAE, forecast MAPE (holdout + live check), AI4I baseline. |
| GET | `/ml/status` | None | Scheduler jobs (last run, failures) and model load times. |
| POST | `/ml/retrain` | Manager JWT | Body `{"target": "all" \| "maintenance" \| "forecast"}` → 202, retrains in the background, hot-swaps the models. Possible errors: 401 / 403 / 409 / 422. |
| GET | `/ml/retrain` | None | Progress and result of the last retrain. |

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

The exact representation of the two comparison periods must be finalized with Ravali. The implementation notes currently specify `a_start`, `a_end`, `b_start` and `b_end` as ISO timestamps.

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

Expected formats:

- CSV
- PDF

**Current implementation behavior:**

- CSV: Backend generates a daily per-asset CSV file.
- PDF: The backend currently returns HTTP 501. The frontend handles one-page PDF generation through browser printing.

The final PDF export behavior and response content type must be confirmed before the contract is frozen.

---

## 4.13 AI Copilot

**Owner:** Kuheli.

**LLM:** Google Gemini (free tier), via LangChain.
**Knowledge base:** SOP documents in `backend/copilot/knowledge_base/` using RAG with ChromaDB.

### POST `/copilot/chat`

Ask a question. The Copilot searches the SOPs and calls live-data tools (`get_latest_readings`, `get_active_alerts`, `get_predictions`, `get_forecast`) before answering.

Request:

```json
{
  "question": "What happened at PL-3 and what should we do?",
  "asset_id": "PL-3",
  "history": [
    {
      "role": "user",
      "content": "..."
    },
    {
      "role": "assistant",
      "content": "..."
    }
  ],
  "stream": true
}
```

| Field | Type | Notes |
|---|---|---|
| `question` | string, 1–1000 chars | Required |
| `asset_id` | string or null | Optional focus asset; unknown ID → 422 |
| `history` | list, max 20 | Previous turns; the last 6 are used |
| `stream` | bool, default `true` | `false` returns the final JSON only |

**Streamed response (`stream: true`):**

Content type: `text/event-stream` (Server-Sent Events).

Each event contains `event: <type>` and `data: <json>`.

| Type | Data | When |
|---|---|---|
| `sources` | `{"sources": [Source]}` | First, before any text; show source chips. |
| `tool` | `{"name": "get_active_alerts", "args": {"asset_id": "PL-3"}}` | Each live-data call. |
| `token` | `{"text": "..."}` | Answer text; append in order. |
| `done` | `{"answer": "...", "sources": [], "tools_used": [], "degraded": false}` | Last event. |
| `error` | `{"message": "..."}` | Stream failed after it started. |

Source example:

```json
{
  "ref": 1,
  "doc_id": "SOP-PL-01",
  "title": "Pipeline Leak Response",
  "section": "Immediate actions (first 5 minutes)",
  "source": "pipeline_leak_response.md",
  "score": 0.78
}
```

The answer cites sources as `[1]`, `[2]` (matching `ref`) and marks live numbers with `(live)`.

**Non-streamed response (`stream: false`):**

The final `done` payload:

```json
{
  "answer": "...",
  "sources": [],
  "tools_used": ["get_active_alerts"],
  "degraded": false
}
```

`degraded: true` means Gemini was unavailable (no key, free-tier quota, timeout). The answer then lists live alerts and the best-matching SOP steps instead.

Off-topic questions get `"I don't know..."` without calling Gemini.

**Errors:** 422 invalid request, 503 Copilot not ready (knowledge base not built or extras not installed).

### POST `/copilot/explain-alert/{id}`

Explain one alert. Query parameter `refresh=true` skips the cache.

Example response:

```json
{
  "alert_id": 412,
  "asset_id": "PL-3",
  "severity": "critical",
  "cause": "Outlet flow 12% lower than inlet for 14 s with falling pressure (live): likely leak.",
  "risk": "Oil release, fire and environmental risk. Act immediately.",
  "steps": [
    "Isolate PL-3 block valves [1]",
    "Reduce P-101/P-102 speed [1]",
    "Dispatch field crew to approximately 60% along PL-3 [1]"
  ],
  "sources": [],
  "degraded": false,
  "cached": false
}
```

Errors: 404 alert not found, 503 Copilot not ready.

### GET `/copilot/suggestions`

Example response:

```json
{
  "suggestions": [
    "What happened at PL-3 and what should we do?",
    "..."
  ]
}
```

Questions about current high/critical alerts appear first, followed by general questions.

### GET `/copilot/status`

Example response:

```json
{
  "llm_provider": "gemini",
  "model": "gemini-flash-lite-latest",
  "llm_configured": true,
  "knowledge_base_ready": true,
  "chunks": 71
}
```

---

### Implementation Status (9 Dec 2026, Kuheli)

All routes run on the database.

| Route | Implementation |
|---|---|
| `GET /anomalies?asset_id&severity&from&to` | `app/api/anomalies.py`: combines live anomalies from the anomaly engine with stored anomaly records. Live detection uses Isolation Forest, baseline rules, SOP-SF-01 critical limits and pipeline leak/blockage detection. Returns score 0–1, severity, type, features, detection time and source. Live anomalies may also include `recommended_action` and `sop`. Owner: Pavani. |
| `GET /anomalies/heatmap?hours=24` | Returns `hours`, `assets`, `cells` and `data_until` for the requested historical period. |
| `GET /pipeline/status` | `app/api/pipeline.py`: combines pipeline detector results and plant mass-balance calculations. Returns segment information, flow and pressure measurements, flow loss, state, leak position, severity and issues. Owner: Pavani. |
| `GET /maintenance/predictions` | `ml.maintenance.service.predict_all` → predictions with asset ID, failure probability, RUL, risk, reasons, recommendation and model version. Returns 503 if models are not trained. |
| `GET /forecast/energy?horizon=7d` | `ml.forecasting.service.get_energy_forecast`; supported horizons include `24h`, `3d` and `7d`. Returns 503 if the model is missing. |
| `GET /analytics/kpis`, `/trends`, `/history-compare`, `/energy-insights` | `app/api/analytics.py` uses readings and alerts tables. `history-compare` takes `a_start`, `a_end`, `b_start`, `b_end` (ISO timestamps). Owner: Ravali. |
| `GET /reports/export?format=csv` | Generates a daily per-asset CSV. `format=pdf` returns 501 by design: the PDF report button opens a print page in the browser. |
| `POST /copilot/chat` | Supports an optional `live_context` object containing `source` (`simulator` or `demo_fault`), `readings[]` and `alerts[]` from the dashboard simulator or browser-simulated Demo Mode fault. |
| `POST /copilot/explain-alert` | Supports explaining an alert sent in the request body, including alerts that exist only in the browser. This is separate from the path-based `/copilot/explain-alert/{id}` endpoint and must be confirmed with the owner. |

---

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
| 501 | Requested functionality is not implemented |
| 503 | Service temporarily unavailable |

Exact error response JSON structure: TBD with backend owner.

---

## 6. Endpoint Ownership and Confirmation

| Module | Owner | Endpoints | Confirmation |
|---|---|---|---|
| Authentication | Biswabandita | `/auth/register`, `/auth/login`, `/auth/me`, `/audit` | Done |
| Assets | Biswabandita | `/assets` | Done |
| Readings | Biswabandita | `/readings/latest`, `/readings/history` | Done |
| Live data | Biswabandita | `/ws/live` | Done |
| Demo | Biswabandita | `/demo/inject-fault`, `/demo/reset` | Done |
| Alerts | Biswabandita | `/alerts`, `/alerts/{id}/ack`, `/alerts/{id}/resolve`, `/alerts/email` | Done |
| Anomaly Detection | Pavani | `/anomalies`, `/anomalies/heatmap` | Confirmed |
| Pipeline Assurance | Pavani | `/pipeline/status` | Confirmed |
| Predictive Maintenance | Kuheli | `/maintenance/predictions` | Done |
| Energy Forecast | Kuheli | `/forecast/energy` | Done |
| ML models | Kuheli | `/ml/metrics`, `/ml/status`, `/ml/retrain` | Done |
| Analytics | Ravali | `/analytics/kpis`, `/analytics/trends`, `/analytics/history-compare`, `/analytics/energy-insights` | Confirmed |
| Reports | Ravali | `/reports/export` | Confirmed |
| AI Copilot | Kuheli | `/copilot/chat`, `/copilot/explain-alert/{id}`, `/copilot/suggestions`, `/copilot/status` | Owner: Kuheli |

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

- Exact request and response JSON schemas for endpoints still marked TBD.
- Field data types and nullable fields.
- Authentication and role permissions for each endpoint.
- Error response structure.
- Pagination requirements, if needed.
- WebSocket event payload schemas for all event types.
- Exact analytics filter applicability and comparison-period parameters.
- Consistent severity casing across API responses.
- UTC timezone handling for all timestamps.
- Final Copilot alert-explanation route behavior.

**Contract freeze:** Only after all endpoint owners have reviewed and approved the final schemas.

---

**Maintained by:** Kuheli Bera
**Project:** PetroSense AI
**Document:** `docs/api.md`