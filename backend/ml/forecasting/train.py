"""Train the Prophet energy forecast.

    cd backend
    python -m ml.forecasting.train

Hourly plant power with daily + weekly seasonality. The last 7 days are held out to
measure MAPE (target < 10%), then the model is refit on all data and saved.
"""
from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from ml import config
from ml.forecasting.data import load_history

HOLDOUT_H = 7 * 24
# Prophet logs an ERROR when the optional plotly package is missing; we never plot.
logging.getLogger("prophet.plot").setLevel(logging.CRITICAL)


def quiet_prophet() -> None:
    """Prophet/cmdstanpy log every fit on INFO; they reset this on import, so call after."""
    for name in ("prophet", "cmdstanpy"):
        logging.getLogger(name).setLevel(logging.WARNING)


def make_model():
    from prophet import Prophet

    quiet_prophet()
    return Prophet(daily_seasonality=True, weekly_seasonality=True, yearly_seasonality=False,
                   interval_width=0.90, changepoint_prior_scale=0.05)


def _frame(series: pd.Series) -> pd.DataFrame:
    return pd.DataFrame({"ds": series.index.tz_convert(None), "y": series.to_numpy()})


def mape(actual, predicted) -> float:
    actual, predicted = np.asarray(actual), np.asarray(predicted)
    return float(np.mean(np.abs((actual - predicted) / actual)) * 100)


def train(save: bool = True) -> dict:
    from prophet.serialize import model_to_json

    started = time.perf_counter()
    series, source = load_history()
    df = _frame(series)

    # 7-day holdout evaluation (Day 9: "MAPE on last 7 days")
    train_df, test_df = df.iloc[:-HOLDOUT_H], df.iloc[-HOLDOUT_H:]
    holdout = make_model().fit(train_df)
    pred = holdout.predict(test_df[["ds"]])
    holdout_mape = mape(test_df["y"], pred["yhat"])
    coverage = float(np.mean((test_df["y"].to_numpy() >= pred["yhat_lower"].to_numpy())
                             & (test_df["y"].to_numpy() <= pred["yhat_upper"].to_numpy())) * 100)

    model = make_model().fit(df)
    version = "energy-" + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    report = {
        "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data_source": source,
        "history_hours": int(len(df)),
        "history_end": series.index.max().isoformat(),
        "mape_7d_holdout_pct": round(holdout_mape, 2),
        "interval_coverage_pct": round(coverage, 1),
        "interval_width_pct": 90,
        "peak_threshold_kw": round(float(np.percentile(df["y"], 95)), 1),
        "mean_kw": round(float(df["y"].mean()), 1),
        "train_seconds": round(time.perf_counter() - started, 1),
    }
    if save:
        config.MODELS_DIR.mkdir(parents=True, exist_ok=True)
        config.FORECAST_MODEL.write_text(model_to_json(model))
        tail = series.iloc[-HOLDOUT_H:]
        (config.MODELS_DIR / "energy_recent.json").write_text(json.dumps(
            [{"ds": t.isoformat(), "y": round(float(v), 1)} for t, v in tail.items()]))
        metrics = json.loads(config.METRICS_FILE.read_text()) if config.METRICS_FILE.exists() else {}
        metrics["forecast"] = report
        config.METRICS_FILE.write_text(json.dumps(metrics, indent=2))
    return report


if __name__ == "__main__":
    r = train()
    print(f"Energy model {r['version']}: MAPE {r['mape_7d_holdout_pct']}% on the last 7 days "
          f"(target < 10%), 90% band covered {r['interval_coverage_pct']}% of hours. "
          f"Data: {r['data_source']}, {r['history_hours']} h. {r['train_seconds']} s")
