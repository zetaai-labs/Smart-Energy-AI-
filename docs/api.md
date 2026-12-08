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

**Owner:** Nehal

**Purpose:** Retrieve failure predictions and remaining useful life for each asset.

Expected response fields:

- `failure_prob`
- `rul_hours`
- `risk`
- `top_reasons`
- `recommendation`

Exact JSON schema: TBD with Nehal.

---

## 4.10 Energy Forecast

### GET `/forecast/energy`

**Owner:** Nehal

**Purpose:** Retrieve hourly energy forecasts for the next 7 days.

Query parameters:

| Parameter | Description |
|---|---|
| `horizon` | Forecast period; default project example: `7d` |

Expected response fields:

- `yhat`
- `yhat_lower`
- `yhat_upper`
- Peak warnings
- MAPE

Exact JSON schema: TBD with Nehal.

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

### POST `/copilot/chat`

**Owner:** Kuheli

**Purpose:** Accept a user question and return an AI-generated answer using the knowledge base and relevant live system information.

Planned capabilities:

- Retrieval-Augmented Generation (RAG)
- Source citations
- Live readings and alert context through agentic tools
- Streamed answers
- Honest fallback when information is insufficient

Planned agentic tools:

- `get_latest_readings`
- `get_active_alerts`
- `get_predictions`
- `get_forecast`

Request and streamed response schemas: TBD.

### POST `/copilot/explain-alert/{id}`

**Owner:** Kuheli

**Purpose:** Explain a selected alert.

Expected output:

- Possible cause
- Risk
- Three recommended steps to fix the issue

Response schema and streaming format: TBD.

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
| Predictive Maintenance | Nehal | `/maintenance/predictions` | Pending |
| Energy Forecast | Nehal | `/forecast/energy` | Pending |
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
- Streaming response format for Copilot.
- Exact analytics filter applicability and comparison-period parameters.

**Contract freeze:** Only after all endpoint owners have reviewed and approved the final schemas.

---

**Maintained by:** Kuheli Bera  
**Project:** PetroSense AI  
**Document:** `docs/api.md`