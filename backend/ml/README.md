# ML: Predictive Maintenance + Energy Forecasting (owner: Kuheli)

> **Status: done (Day 1–15).** Live in the API, refreshed by a background scheduler, tested
> (`tests/test_ml.py`), documented in [docs/models.md](../../docs/models.md),
> [docs/ml_outputs.md](../../docs/ml_outputs.md) and the
> [user guide](../../docs/user_guide_pdm_forecast.md). Owner: Kuheli.

```bash
cd backend
pip install -r requirements-ml.txt
python -m ml.maintenance.train      # ~30 s -> models/failure_xgb.joblib, models/rul_rf.joblib
python -m ml.forecasting.train      # ~3 s  -> models/energy_prophet.json
python -m ml.maintenance.ai4i_baseline   # AI4I 2020 public-data baseline -> models/ai4i_metrics.json
python -m ml.soak_test              # 9 simulated hours on a temp DB -> models/soak_report.json
python -m pytest tests/test_ml.py -q
```

Metrics of the last training run are in `models/metrics.json` (also served at `GET /api/ml/metrics`).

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

| AI4I 2020 public dataset baseline (Day 1–2) | `maintenance/ai4i_baseline.py`, `notebooks/ai4i_eda.ipynb`, `data/raw/ai4i2020.csv` | 10,000 rows, 3.4 % failures. XGBoost F1 0.859 (AUC 0.978) vs Random Forest F1 0.848, stratified 60/20/20 split, no leaky failure-type columns. |
| SOP-SF-01 safety limits next to the model (Day 13 fix) | `maintenance/limits.py` | A reading past a critical limit gives ≥ 90 % risk and RUL ≤ 12 h; past the warning band ≥ 65 % and ≤ 48 h. Fixes the demo `high_vibration` fault (was ≈ 0 %, now critical with "Replace pump bearing within 2 h"). |
| Model input smoothing (Day 13 fix) | `maintenance/service.py` | The model sees the 5-min mean (it was trained on hourly means); limits check the newest raw reading. Removes false alarms from single noisy readings. |
| Scheduler + model loading at startup (Day 7) | `scheduler.py`, `app/main.py` | APScheduler: predictions every 60 s (stored in `predictions`), forecast refresh + live check hourly. Off with `ML_SCHEDULER=false` (tests). |
| Model metrics API + model card (Day 8) | `app/api/ml.py`, Maintenance page | `GET /api/ml/metrics`, `GET /api/ml/status` |
| Forecast live check (Day 9) | `evaluate.py` | MAPE of the deployed model vs the last 7 days of DB readings (needs ≥ 24 complete hours) |
| Retrain API, manager only (Day 9) | `app/api/ml.py`, `app/core/security.py` (`require_role`) | `POST /api/ml/retrain` → background retrain (~45 s), hot-swap, 401/403/409 |
| ML tests (Day 11) | `tests/test_ml.py` | 18 tests: baselines vs seed, features, limits, recommendations, fault → critical, metrics, retrain auth, scheduler |
| Soak test (Day 13) | `soak_test.py` | 6 h normal + 3 h developing bearing fault: all 6 checks pass (see docs/models.md) |

The Copilot already uses `forecasting.service.get_energy_forecast()` (tool `get_forecast`).

## Known limits

- Both models are trained on **simulated** data (run-to-failure simulation, simulated power
  history). The AI4I baseline shows the method works on public data; it is not plant data.
- A fault that develops within a few hours is caught by the safety limits (warning band at
  5.1 mm/s for P-101 vibration), not by the model, which learned slower degradation.
- A drifting temperature sensor looks like overheating (P-102 check on `data/history.csv`).
- Optional LSTM autoencoder (Day 9–10 stretch) was not built.
