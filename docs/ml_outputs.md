# ML outputs: JSON returned by the prediction and forecast APIs

Owner: Kuheli · Code: `backend/ml/`, `backend/app/api/maintenance.py`, `backend/app/api/ml.py`

The examples below are real responses from a local run (P-101 with the demo fault
`high_vibration` injected). Long lists are cut.

| Endpoint | Auth | What it returns | Refresh |
|---|---|---|---|
| `GET /api/maintenance/predictions` | none | one prediction per machine (5), highest risk first | computed on request, 15 s cache; the scheduler also stores one every 60 s in `predictions` |
| `GET /api/forecast/energy?horizon=7d` | none | hourly plant power forecast with a 90 % band, peaks, cost | 10 min cache; the scheduler refreshes it hourly |
| `GET /api/ml/metrics` | none | model card numbers (see [models.md](models.md)) | read from `models/metrics.json` |
| `GET /api/ml/status` | none | scheduler jobs and model load times | live |
| `POST /api/ml/retrain` | **manager JWT** | starts retraining in the background (202) | about 45 s |
| `GET /api/ml/retrain` | none | progress of the last retrain | live |

`horizon` accepts `24h`, `72h`, `7d` and so on (up to 14 days).

## 1. Prediction (`GET /api/maintenance/predictions`)

```json
{
  "predictions": [
    {
      "asset_id": "P-101",
      "failure_prob": 0.9,
      "failure_prob_pct": 90.0,
      "will_fail_24h": true,
      "rul_hours": 12.0,
      "rul_capped": false,
      "risk": "critical",
      "decided_by": "safety limit",
      "model_failure_prob": 0.0015,
      "limit_breaches": [
        { "metric": "vibration", "level": "critical", "value": 10.1, "limit": 7.1 }
      ],
      "top_reasons": [
        {
          "feature": "vibration_dev",
          "impact": 1.0,
          "text": "vibration 10.1 mm/s is above the critical limit of 7.1 mm/s (SOP-SF-01)",
          "kind": "safety limit"
        }
      ],
      "recommendation": {
        "action": "Replace pump bearing within 2 h",
        "priority": "P1",
        "issue": "bearing wear",
        "sop": "SOP-MT-01",
        "due_by": "2026-12-16T14:53+00:00",
        "window_start": "2026-12-16T12:53+00:00",
        "window_end": "2026-12-16T16:53+00:00",
        "window_reason": "act now"
      },
      "model_version": "pdm-20261209-1358",
      "ts": "2026-12-16T12:53:45+00:00",
      "data_as_of": "2026-12-16T12:53:42+00:00",
      "stale": false
    },
    {
      "asset_id": "M-401",
      "failure_prob": 0.0002,
      "failure_prob_pct": 0.0,
      "will_fail_24h": false,
      "rul_hours": 213.1,
      "rul_capped": false,
      "risk": "low",
      "decided_by": "model",
      "model_failure_prob": 0.0002,
      "limit_breaches": [],
      "top_reasons": [{ "feature": null, "impact": 0.0, "text": "All readings close to normal" }],
      "recommendation": {
        "action": "No action needed. Continue routine maintenance.",
        "priority": "P4", "issue": null, "sop": "SOP-MT-02",
        "due_by": null, "window_start": null, "window_end": null, "window_reason": null
      },
      "model_version": "pdm-20261209-1358",
      "ts": "2026-12-16T12:53:45+00:00",
      "data_as_of": "2026-12-16T12:53:42+00:00",
      "stale": false
    }
  ],
  "model_version": "pdm-20261209-1358"
}
```

| Field | Meaning |
|---|---|
| `failure_prob` | chance (0–1) the machine fails in the next 24 h, after safety limits |
| `model_failure_prob` | what the XGBoost model alone said |
| `decided_by` | `"safety limit"` when a reading past an SOP-SF-01 limit raised the risk, else `"model"` |
| `will_fail_24h` | `failure_prob` ≥ the model threshold (0.45) |
| `rul_hours` | remaining useful life in hours; `rul_capped: true` means "more than 240 h" |
| `risk` | `low` / `medium` / `high` / `critical` from the SOP-MT-02 bands (30 / 60 / 85 %), raised further if RUL is short |
| `limit_breaches` | readings past a warning or critical limit, worst first |
| `top_reasons[]` | up to 3; `impact` is always a number (SHAP log-odds, or 1.0+ for a safety-limit reason) |
| `recommendation.priority` | P1 within 2 h · P2 within 24 h · P3 within 72 h · P4 routine |
| `window_start` / `window_end` | suggested 4 h maintenance window (lowest forecast load before the deadline) |
| `stale` | newest reading is more than 10 min old |

## 2. Energy forecast (`GET /api/forecast/energy?horizon=7d`)

```json
{
  "generated_at": "2026-12-16T12:53:45+00:00",
  "horizon_hours": 168,
  "unit": "kW",
  "points": [
    { "ds": "2026-12-16T13:00:00Z", "yhat": 2528.9, "yhat_lower": 2455.5, "yhat_upper": 2608.7 },
    { "ds": "2026-12-16T14:00:00Z", "yhat": 2522.8, "yhat_lower": 2444.1, "yhat_upper": 2596.2 }
  ],
  "actual": [{ "ds": "2026-12-07T14:00:00+00:00", "y": 2574.5 }],
  "actual_source": "simulated history",
  "peak_threshold_kw": 2541.9,
  "peak_warnings": [
    {
      "start": "2026-12-17T08:00:00Z",
      "end": "2026-12-17T22:00:00Z",
      "max_kw": 2630.1,
      "message": "Peak load up to 2630 kW expected 12-17 08:00–22:00 UTC. Shift flexible loads (SOP-EN-01)."
    }
  ],
  "summary": {
    "avg_kw": 2405.5,
    "peak_kw": 2599.2,
    "peak_at": "2026-12-21T19:00:00Z",
    "energy_kwh": 404124,
    "cost_inr": 3435054,
    "tariff_inr_per_kwh": 8.5
  },
  "mape": 1.44,
  "mape_note": "MAPE on a 7-day holdout at training time",
  "model_version": "energy-20261209-1354",
  "data_source": "simulated history (database has < 14 days of readings)"
}
```

| Field | Meaning |
|---|---|
| `points[]` | one per hour; `yhat` is the forecast, `yhat_lower`/`yhat_upper` the 90 % band |
| `actual[]` | last 48 h of measured plant power (from the DB when there is enough, else the training history) |
| `peak_warnings[]` | hours where the band's top goes above `peak_threshold_kw` (95th percentile of history) |
| `summary.cost_inr` | `energy_kwh × tariff` (`TARIFF_INR_PER_KWH`, default ₹8.5) |
| `mape` | training-time error on the last 7 days of history; the live check is in `/api/ml/metrics` |
| `data_source` | says plainly whether the model was trained on simulated or real readings |

## 3. Retrain (`POST /api/ml/retrain`, manager only)

```bash
TOKEN=$(curl -s -X POST localhost:8000/api/auth/login \
  -d "username=demo@petrosense.ai&password=<password>" | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
curl -X POST localhost:8000/api/ml/retrain -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"target": "all"}'      # all | maintenance | forecast
curl localhost:8000/api/ml/retrain                                  # poll until "done"
```

```json
{
  "status": "done",
  "target": "all",
  "requested_by": "1",
  "started_at": "2026-12-16T12:45:44+00:00",
  "result": {
    "maintenance": { "version": "pdm-20261216-1246", "f1": 0.8664, "roc_auc": 0.9965, "rul_mae_h": 39.05 },
    "forecast": { "version": "energy-20261216-1246", "mape_pct": 1.43, "data_source": "simulated history (database has < 14 days of readings)" }
  },
  "finished_at": "2026-12-16T12:46:28+00:00",
  "seconds": 43.6
}
```

| Status code | When |
|---|---|
| 202 | started |
| 401 | no token, or the token is invalid or expired |
| 403 | logged in, but not a manager |
| 409 | a retrain is already running |
| 422 | `target` is not `all`, `maintenance` or `forecast` |

New models are hot-swapped: the next prediction uses them without a restart. On Render
they are written to the persistent disk (`ML_MODELS_DIR=/var/data/models`), so they
survive redeploys.
