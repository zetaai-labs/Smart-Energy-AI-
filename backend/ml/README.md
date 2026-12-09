# ML: Predictive Maintenance + Energy Forecasting (owner: Nehal)

> **Status: work in progress, started by Kuheli. Not wired into the API yet.** Nehal owns
> this module: review, change anything, and finish the open items below.

```bash
cd backend
pip install -r requirements-ml.txt
python -m ml.maintenance.train      # ~30 s -> models/failure_xgb.joblib, models/rul_rf.joblib
python -m ml.forecasting.train      # ~3 s  -> models/energy_prophet.json
```

Metrics of the last training run are in `models/metrics.json`.

## Done

| Plan item | Where | Result (latest run) |
|---|---|---|
| Training data with many failures | `maintenance/degradation.py` | 1 year × 5 machines, 86 run-to-failure cycles + harmless "nuisance" spikes. Uses the same baselines as `app/db/seed.py`. |
| Shared features (training = live) | `features.py` | % deviation from normal + 1 h / 6 h / 24 h change per sensor; NaN = no history |
| XGBoost 24 h failure model vs Random Forest (Day 3, 8) | `maintenance/train.py` | XGBoost F1 0.87, precision 0.88, recall 0.85, AUC 0.997; warned 21/21 test failures; 0.03 false alarms per machine-week. RF F1 0.83. Time-based split, threshold tuned on validation. |
| RUL model (Day 4) | `maintenance/train.py` | Random Forest, MAE ≈ 39 h overall, ≈ 35 h in the last 72 h before failure (capped at 240 h) |
| Check on the team simulator's `data/history.csv` | `maintenance/train.py` | All real fault events reach failure prob ≥ 0.97; 0 % alarms on normal hours. Sensor drift on P-102 reaches 0.85 (a drifting temperature sensor looks like overheating — known limit). |
| SHAP "Why?" reasons (Day 4) | `maintenance/explain.py` | e.g. "temperature 81% above normal (112.0 vs 62 °C)" |
| Recommendation engine (Day 10) | `maintenance/recommend.py` | action + priority P1–P4 + due time + lowest-load 4 h maintenance window from the forecast |
| Live predictions from DB readings (Day 7) | `maintenance/service.py` | `predict_all(db)`, `refresh_predictions()` writes the `predictions` table |
| Prophet energy forecast, 7-day hourly, bands, peaks (Day 5, 9) | `forecasting/` | MAPE 1.4 % on a 7-day holdout, 90 % band covers 91 % of hours. **Trained on simulated history** until the DB has ≥ 14 days of readings, so this MAPE is not a real-plant number. |

The Copilot already uses `forecasting.service.get_energy_forecast()` (tool `get_forecast`).

## Known issue to fix first

Demo fault `high_vibration` on P-101 (one reading, vibration 10.1 mm/s, no history):
the 24 h failure probability stays ≈ 0 %, while RUL drops to ≈ 61 h (risk Medium).
In the training data vibration rises early and temperature late, so "fail within 24 h"
is learned mostly from temperature. Options: label/feature changes, or let the demo
fault raise vibration gradually (Biswabandita's simulator) so the trend features fire.
`high_temperature` works: 86 % → critical, with reason and action.

## Not done yet

- API routes: `GET /api/maintenance/predictions`, `GET /api/forecast/energy?horizon=7d`,
  model metrics card, `POST /api/ml/retrain` (manager only) — contract in `docs/api.md`.
- APScheduler: run `refresh_predictions()` every 60 s and refresh the forecast hourly;
  load models at startup.
- AI4I 2020 dataset baseline (Day 1–2) in `data/raw/` + EDA notebook.
- `docs/ml_outputs.md`, `docs/models.md` model cards, user guide (Day 11, 14), ML tests.
- Optional LSTM autoencoder (Day 9–10 stretch, with Pavani).
