# Model cards: predictive maintenance and energy forecast

Owner: Kuheli · Code: `backend/ml/` · Live numbers: `GET /api/ml/metrics` (also shown in the
**Model card** panel on the Predictive Maintenance page) · Numbers below: model versions
`pdm-20261209-1358` and `energy-20261209-1354`.

> **Read this first.** Both models are trained on **simulated** plant data (there is no
> real failure history for this plant). The numbers show that the method works and that it
> behaves sensibly. They are not field accuracy. To check the method on real
> equipment data, the same approach was also run on the public AI4I 2020 dataset (section 4).

## 1. Failure model: "will this machine fail in the next 24 h?"

| | |
|---|---|
| Algorithm | XGBoost classifier (`models/failure_xgb.joblib`), alarm threshold 0.45 (tuned on validation) |
| Compared with | Random Forest (same features, same split) |
| Training data | `ml/maintenance/degradation.py`: 365 days × 5 machines (P-101, P-102, C-201, H-301, M-401), hourly, 43,160 rows, 86 run-to-failure cycles (4.8 % positive hours), plus harmless "nuisance" bumps that are not failures |
| Split | time-based: first 75 % train, last 25 % test (no shuffling, no future data in training) |
| Features (24) | per sensor: % deviation from the machine's normal value, and change over 1 h / 6 h / 24 h (NaN when no history); machine type one-hot. Same code for training and live (`ml/features.py`) |
| Explanations | SHAP values (`ml/maintenance/explain.py`): the top 3 reasons in plain words |

| Metric (test set) | XGBoost (used) | Random Forest |
|---|---|---|
| F1 | **0.866** | 0.825 |
| Precision | 0.884 | 0.774 |
| Recall | 0.849 | 0.883 |
| ROC AUC | 0.997 | 0.995 |
| Accuracy | 0.988 | 0.983 |
| Test failures warned in advance | 21 / 21 | 21 / 21 |
| Median warning lead time | 23 h | 24 h |
| False alarms per machine-week | **0.03** | 0.14 |
| F1 with no history (fresh start, lag features unknown) | 0.855 | – |

XGBoost was chosen for its higher precision and about 4× fewer false alarms.

**Check on the team simulator's data** (`data/history.csv`, 7 days): pump cavitation,
compressor surge and heat-exchanger fouling all reach 0.97–1.00 failure probability; normal
hours stay at or below 0.003 (0 % alarm hours). A drifting temperature sensor on P-102
reaches 0.85: a drifting sensor looks like real overheating (known limit).

## 2. RUL model: remaining useful life

| | |
|---|---|
| Algorithm | Random Forest regressor (`models/rul_rf.joblib`), same 24 features |
| Target | hours until the next failure, capped at 240 h ("more than 10 days" = healthy) |
| MAE | **39 h** overall · **35 h** in the last 72 h before a failure |
| Use | RUL < 72 h raises the risk to at least medium, < 24 h to at least high; also sets the recommendation's due time with a safety margin |

## 3. Safety limits (rules next to the model)

A sudden fault, such as a single 10 mm/s vibration reading with no trend yet, does not look
like the slow degradation the model learned. Hard limits from **SOP-SF-01**
(`ml/maintenance/limits.py`) therefore run next to the model. They can only **raise** the risk, never lower it.

| Machine | Temperature °C | Pressure bar | Vibration mm/s | Power kW |
|---|---|---|---|---|
| P-101 | 85 | 25 | 7.1 | 240 |
| P-102 | 85 | 25 | 7.1 | 235 |
| C-201 | 120 | 48 | 7.1 | 1100 |
| H-301 | 310 | – | – | 720 |
| M-401 | 105 | – | 7.1 | 540 |

| Level | When | Effect |
|---|---|---|
| Critical | reading ≥ critical limit | failure probability ≥ 90 %, RUL ≤ 12 h |
| Warning | reading ≥ normal + 60 % of the way to the critical limit | failure probability ≥ 65 %, RUL ≤ 48 h |

The API says which one decided (`decided_by: "model" | "safety limit"`) and also returns the
model's own probability (`model_failure_prob`).

**Input smoothing.** The model sees the 5-minute mean of each sensor (it was trained on hourly
means). The limits check the newest raw reading, so a sudden fault still shows at once.

## 4. Public-data check: AI4I 2020

| | |
|---|---|
| Data | AI4I 2020 Predictive Maintenance (UCI id 601, CC BY 4.0), `backend/data/raw/ai4i2020.csv`: 10,000 rows, 339 failures (3.4 %) |
| Failure types | heat dissipation 115 · overstrain 98 · power 95 · tool wear 46 · random 19 |
| Features | air/process temperature, rpm, torque, tool wear, quality type, plus temperature difference, power (W) and strain. The failure-type columns are **left out** (they would leak the answer) |
| Split | stratified 60 / 20 / 20 (train / validation / test), threshold tuned on validation |
| Code | `python -m ml.maintenance.ai4i_baseline`, notebook `notebooks/ai4i_eda.ipynb` (EDA + baseline, run with outputs) |

| Metric (test) | XGBoost | Random Forest |
|---|---|---|
| F1 | **0.859** | 0.848 |
| Precision | 0.917 | 0.930 |
| Recall | 0.809 | 0.779 |
| ROC AUC | 0.978 | 0.976 |
| Threshold | 0.75 | 0.65 |

Most important features: rpm, power, torque, tool wear and strain. These are the physical
causes of the power, overstrain and tool-wear failures.

## 5. Energy forecast

| | |
|---|---|
| Algorithm | Prophet (daily + weekly seasonality), `models/energy_prophet.json` |
| Target | plant power, the sum of the 5 machines, hourly (kW) |
| Training data | real DB readings when there are ≥ 14 days of them; otherwise 90 days of simulated history from the same baselines (daily load cycle, quieter weekends, drift, noise, spikes). Currently: **simulated**, which the API states in `data_source` |
| MAPE (last 7 days held out) | **1.44 %** (target < 10 %) |
| 90 % band coverage | 91.1 % of held-out hours inside the band |
| Live check | `ml/evaluate.py`: deployed model vs the last 7 days of DB readings, hourly by the scheduler. Needs ≥ 24 complete hours from all 5 machines; until then it reports "not enough data" |
| Peak warning | hours where the band's top exceeds the 95th percentile of history (2,542 kW) |

## 6. Serving

| | |
|---|---|
| Loading | once, in the scheduler's first job right after startup (`ml/scheduler.py`), so `/health` answers at once: maintenance ≈ 3.5 s locally / 6.8 s in Docker, forecast ≈ 1.1 s |
| Scheduler | APScheduler in the API process: predictions every 60 s → `predictions` table (2 days kept), forecast refresh + live check every hour. `ML_SCHEDULER=false` turns it off (tests). Status: `GET /api/ml/status` |
| Request time | `GET /api/maintenance/predictions` ≈ 0.3–0.7 s for 5 machines uncached; 15 s cache |
| Retraining | `POST /api/ml/retrain` (manager JWT) ≈ 45 s in a background thread, then a hot-swap without a restart. Training is seeded, so a retrain on the same data gives the same metrics |
| Docker (16 Dec, `petrosense-backend` image, SQLite, Docker Desktop on Windows) | API answers `/health` **2.9 s** after `docker run`; models loaded after ≈ 8 s; Copilot index ready after ≈ 16 s. Predictions 0.2–0.5 s, forecast and metrics ≈ 0.02 s (cached) |
| Memory (idle, `docker stats`) | base API 65 MiB · + ML models **+140 MiB** (205 MiB) · + Copilot embedding model +385 MiB · **everything on: ≈ 500 MiB** |

> **Render plan:** the Render *starter* plan has 512 MB of RAM, and everything on uses about
> 500 MiB before any chat traffic. Use the *standard* plan (2 GB), or expect restarts
> when memory runs out. The Copilot embedding model is the largest part; the ML models are about 140 MiB.

## 7. Soak test (Day 13)

`python -m ml.soak_test` runs on a temporary SQLite file (never the shared DB): 6 h of normal
running for all 5 machines (1 reading per minute, the same sensor noise as the live simulator),
then 3 h of a developing bearing fault on P-101 (vibration 2.1 → 9 mm/s), with a prediction
every 10 minutes (54 per machine). About 15 s.

| Check | Result |
|---|---|
| All machines low risk during normal running | pass (highest probability 0.4 %, lowest RUL 188 h) |
| No flapping between risk levels | pass (0 changes) |
| Developing fault reaches critical | pass |
| Critical by the time vibration crosses 7.1 mm/s | pass (critical at 7.0 mm/s ramp value; noisy reading above 7.1) |
| P-101 probability rises during the fault | pass (0.0005 → 0.90) |
| Other machines stay low during the fault | pass (≤ 0.4 %) |

High risk began at 5.1 mm/s (the warning band), so P-101 was flagged about 50 minutes
before it reached the critical limit.

**Stress run, 3× the sensor noise** (`--noise=3`): pumps, H-301 and M-401 stay low, but
C-201 briefly reached high (0.65) once in 6 h, then returned to low. Before the 5-minute smoothing was added,
the same run had C-201 flapping 5 times and H-301 at medium. Very noisy sensors therefore
need either a longer smoothing window or a retrained model.

## 8. Known limits

- Simulated training data for both models (see the top of this page).
- A fault that develops within hours is caught by the safety limits, not by the model.
- A drifting sensor looks like a real fault.
- Machines without a sensor (M-401 pressure and flow, H-301 vibration) have no limit for it.
- The RUL error (about 35–39 h) is fine for planning a day ahead, not for hour-level timing.
- The forecast MAPE is measured on simulated history until the DB has 14 days of readings.
