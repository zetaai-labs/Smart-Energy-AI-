# Data

| Path | What it is | Made by |
|---|---|---|
| `history.csv` | 7 days of simulated sensor history, 8 assets, one row per asset every 5 minutes (16,128 rows) with labelled faults | `python scripts/generate_history.py` (Biswabandita) |
| `raw/` | Original downloaded datasets, unchanged (e.g. the AI4I 2020 predictive maintenance dataset) | each owner |
| `raw/ai4i2020.csv` | AI4I 2020 Predictive Maintenance dataset, 10,000 rows (Matzka, 2020; UCI Machine Learning Repository, id 601, https://doi.org/10.24432/C5HS5C, licence CC BY 4.0), unchanged | downloaded by Kuheli; used by `ml/maintenance/ai4i_baseline.py` |
| `processed/` | Cleaned / feature tables made from `raw/` or `history.csv` by notebooks and scripts | each owner |

## history.csv columns

`timestamp` (UTC ISO), `asset_id`, `asset_type`, `pressure_bar`, `temperature_c`,
`flow_rate_m3h`, `vibration_mms`, `power_kw`, `rpm`, heat-exchanger / pipeline columns
(`inlet_*`, `outlet_*`, `pressure_drop_bar`, `thermal_efficiency_pct`) and the labels
`fault_mode`, `fault_severity` (0–1), `is_anomaly` (0/1), `anomaly_score` (0–1).
Empty cells mean the asset does not have that sensor.

Fault events: pump cavitation (P-101, P-102), compressor surge (C-201), heat-exchanger
fouling (H-301), motor bearing wear (M-401), pipeline leaks (PL-1, PL-2, PL-3) and
sensor drift (P-102, C-201). Units follow `docs/api.md`.

To load it into the database: `python scripts/import_history.py`.

## Rules

- Simulated data only. **Never commit real client plant data** (plan: security, NDA).
- Keep files small (< 10 MB). Regenerate large files with a script instead of committing them.
