"""Train the predictive-maintenance models.

    cd backend
    python -m ml.maintenance.train

1. Failure classifier "will this machine fail in the next 24 h?": XGBoost, compared
   with a Random Forest baseline. Decision threshold tuned for best F1 on a validation
   period (Day 8). Final models are refit on all data.
2. RUL regressor (Random Forest): hours until failure, capped at RUL_CAP_H.
3. Independent check on the team simulator's data/history.csv.

The split is by TIME (first 75% of the year to train, last 25% to test), never random:
a random split would leak neighbouring hours of the same failure into the test set.
"""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (accuracy_score, f1_score, mean_absolute_error, precision_score,
                             recall_score, roc_auc_score)
from xgboost import XGBClassifier

from ml import config
from ml.features import FEATURES, LAGS_H, METRICS, frame_features
from ml.maintenance.degradation import simulate_plant

TRAIN_FRACTION = 0.75


def build_dataset(raw: pd.DataFrame) -> pd.DataFrame:
    """Features + labels per machine. Each machine is re-indexed to a continuous hourly
    clock first, so "6 h ago" really means 6 hours, even across repair gaps."""
    parts = []
    for asset_id, df in raw.groupby("asset_id"):
        full = df.reindex(pd.date_range(df.index.min(), df.index.max(), freq="h", tz="UTC"))
        feats = frame_features(full, asset_id).loc[df.index]
        feats[["asset_id", "fault_mode", "rul_hours", "fail_24h"]] = df[["asset_id", "fault_mode", "rul_hours", "fail_24h"]]
        parts.append(feats)
    return pd.concat(parts)


def with_hidden_history(df: pd.DataFrame, fraction: float = 0.3, seed: int = 3) -> pd.DataFrame:
    """Append copies of `fraction` of the rows with some or all trend features set to NaN.
    Live, the history is often missing (fresh start, demo injection); without this the
    model would only trust trends and miss a machine that is far from normal right now."""
    rng = np.random.default_rng(seed)
    copies = df.sample(frac=fraction, random_state=seed).copy()
    groups = [list(LAGS_H), ["d6h", "d24h"], ["d24h"]]
    choice = rng.integers(0, len(groups), len(copies))
    for g, lags in enumerate(groups):
        cols = [f"{m}_{lag}" for m in METRICS for lag in lags]
        copies.loc[copies.index[choice == g], cols] = np.nan
    return pd.concat([df, copies])


def time_split(data: pd.DataFrame, fraction: float):
    cut = data.index.min() + (data.index.max() - data.index.min()) * fraction
    return data[data.index < cut], data[data.index >= cut]


def make_xgb() -> XGBClassifier:
    return XGBClassifier(n_estimators=300, max_depth=4, learning_rate=0.05, subsample=0.8,
                         colsample_bytree=0.8, eval_metric="logloss", n_jobs=-1, random_state=7)


def make_rf_classifier() -> RandomForestClassifier:
    return RandomForestClassifier(n_estimators=200, max_depth=12, min_samples_leaf=5,
                                  class_weight="balanced_subsample", n_jobs=-1, random_state=7)


def make_rul() -> RandomForestRegressor:
    return RandomForestRegressor(n_estimators=80, max_depth=12, min_samples_leaf=20,
                                 n_jobs=-1, random_state=7)


def best_threshold(y_true, prob) -> float:
    grid = np.arange(0.10, 0.91, 0.05)
    scores = [f1_score(y_true, prob >= t, zero_division=0) for t in grid]
    return float(round(grid[int(np.argmax(scores))], 2))


def classification_metrics(y_true, prob, threshold) -> dict:
    pred = prob >= threshold
    return {
        "accuracy": round(accuracy_score(y_true, pred), 4),
        "precision": round(precision_score(y_true, pred, zero_division=0), 4),
        "recall": round(recall_score(y_true, pred, zero_division=0), 4),
        "f1": round(f1_score(y_true, pred, zero_division=0), 4),
        "roc_auc": round(roc_auc_score(y_true, prob), 4),
    }


def event_metrics(test: pd.DataFrame, prob: np.ndarray, threshold: float) -> dict:
    """What operators care about: was each failure warned in time, and how many false
    alarms per week on healthy machines?"""
    test = test.assign(prob=prob, alarm=prob >= threshold)
    caught, lead_times = 0, []
    failures = test[test["rul_hours"] == 1]
    for ts, row in failures.iterrows():
        window = test[(test["asset_id"] == row["asset_id"]) & (test.index <= ts)
                      & (test.index > ts - pd.Timedelta(hours=config.FAILURE_HORIZON_H))]
        if window["alarm"].any():
            caught += 1
            lead_times.append(float(window[window["alarm"]]["rul_hours"].max()))
    healthy = test[test["rul_hours"] > 48]
    episodes = 0
    for _, g in healthy.groupby("asset_id"):
        a = g["alarm"].to_numpy()
        episodes += int(np.sum(a[1:] & ~a[:-1]) + (a[0] if len(a) else 0))
    machine_weeks = len(healthy) / (24 * 7)
    return {
        "failures_in_test": int(len(failures)),
        "failures_warned": caught,
        "warning_rate": round(caught / max(1, len(failures)), 3),
        "median_lead_time_h": round(float(np.median(lead_times)), 1) if lead_times else None,
        "false_alarms_per_machine_week": round(episodes / max(machine_weeks, 1e-9), 3),
    }


def simulator_check(model, threshold: float) -> dict | None:
    """Score the team simulator's history.csv (generated if missing) with the model."""
    path = config.DATA_DIR / "history.csv"
    if not path.exists():
        try:
            from scripts.generate_history import generate_history

            generate_history()
        except Exception as exc:  # the check is optional
            return {"skipped": f"could not generate history.csv: {exc}"}
    raw = pd.read_csv(path, parse_dates=["timestamp"])
    raw = raw.rename(columns={"temperature_c": "temperature", "pressure_bar": "pressure",
                              "flow_rate_m3h": "flow_rate", "vibration_mms": "vibration"})
    rows = []
    for asset_id in config.MACHINES:
        df = raw[raw["asset_id"] == asset_id].set_index("timestamp").sort_index()
        hourly = df[["temperature", "pressure", "flow_rate", "vibration", "power_kw"]].apply(
            pd.to_numeric, errors="coerce").resample("h").mean()
        hourly["fault_mode"] = df["fault_mode"].resample("h").agg(lambda s: s[s != "normal"].iloc[0] if (s != "normal").any() else "normal")
        hourly["prob"] = model.predict_proba(frame_features(hourly, asset_id))[:, 1]
        for mode, g in hourly.groupby("fault_mode"):
            rows.append({"asset_id": asset_id, "fault_mode": mode, "hours": len(g),
                         "max_prob": round(float(g["prob"].max()), 3),
                         "alarm_hours_pct": round(float((g["prob"] >= threshold).mean() * 100), 1)})
    return {"source": "data/history.csv (team simulator, 7 days)", "rows": rows}


def train(days: int = 365, seed: int = 42, save: bool = True) -> dict:
    started = time.perf_counter()
    raw = simulate_plant(days=days, seed=seed)
    data = build_dataset(raw)
    train_df, test_df = time_split(data, TRAIN_FRACTION)
    fit_df, val_df = time_split(train_df, 0.8)   # threshold tuning on the last part of train
    fit_df, train_aug = with_hidden_history(fit_df), with_hidden_history(train_df)
    X = lambda d: d[FEATURES]  # noqa: E731

    # --- failure classifier: XGBoost vs Random Forest --------------------------------
    results = {}
    for name, factory in (("xgboost", make_xgb), ("random_forest", make_rf_classifier)):
        model = factory().fit(X(fit_df), fit_df["fail_24h"])
        threshold = best_threshold(val_df["fail_24h"], model.predict_proba(X(val_df))[:, 1])
        model = factory().fit(X(train_aug), train_aug["fail_24h"])
        prob = model.predict_proba(X(test_df))[:, 1]
        results[name] = {
            "threshold": threshold,
            **classification_metrics(test_df["fail_24h"], prob, threshold),
            "events": event_metrics(test_df, prob, threshold),
        }

    hidden = with_hidden_history(test_df, fraction=1.0).iloc[len(test_df):]
    xgb = make_xgb().fit(X(train_aug), train_aug["fail_24h"])
    results["xgboost"]["no_history"] = classification_metrics(
        hidden["fail_24h"], xgb.predict_proba(X(hidden))[:, 1], results["xgboost"]["threshold"])

    # --- RUL regressor -----------------------------------------------------------------
    cap = config.RUL_CAP_H
    rul_model = make_rul().fit(X(train_aug), train_aug["rul_hours"].clip(upper=cap))
    rul_pred = rul_model.predict(X(test_df))
    near = test_df["rul_hours"] <= 72
    rul_metrics = {
        "mae_h_all": round(mean_absolute_error(test_df["rul_hours"].clip(upper=cap), rul_pred), 2),
        "mae_h_last_72h": round(mean_absolute_error(test_df.loc[near, "rul_hours"], rul_pred[near]), 2),
        "cap_h": cap,
    }

    # --- final models on all data --------------------------------------------------------
    threshold = results["xgboost"]["threshold"]
    all_aug = with_hidden_history(data)
    final_clf = make_xgb().fit(X(all_aug), all_aug["fail_24h"])
    final_rul = make_rul().fit(X(all_aug), all_aug["rul_hours"].clip(upper=cap))

    version = "pdm-" + datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    report = {
        "version": version,
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "training_data": {
            "source": "ml/maintenance/degradation.py run-to-failure simulation",
            "days_per_machine": days, "machines": config.MACHINES, "rows": int(len(data)),
            "failures": int((data["rul_hours"] == 1).sum()),
            "positive_rate": round(float(data["fail_24h"].mean()), 4),
            "split": f"time-based, first {int(TRAIN_FRACTION * 100)}% train / rest test",
        },
        "features": FEATURES,
        "failure_model": {"chosen": "xgboost", "threshold": threshold, "comparison": results},
        "rul_model": rul_metrics,
        "simulator_check": simulator_check(final_clf, threshold),
        "train_seconds": round(time.perf_counter() - started, 1),
    }
    if save:
        config.MODELS_DIR.mkdir(parents=True, exist_ok=True)
        # compress=3: models are small enough to commit, so the server never has to train
        joblib.dump(final_clf, config.FAILURE_MODEL, compress=3)
        joblib.dump(final_rul, config.RUL_MODEL, compress=3)
        metrics = json.loads(config.METRICS_FILE.read_text()) if config.METRICS_FILE.exists() else {}
        metrics["maintenance"] = report
        config.METRICS_FILE.write_text(json.dumps(metrics, indent=2))
    return report


if __name__ == "__main__":
    r = train()
    fm = r["failure_model"]["comparison"]
    print(f"Model version {r['version']}  ({r['training_data']['rows']} rows, "
          f"{r['training_data']['failures']} failures, {r['train_seconds']} s)")
    for name, m in fm.items():
        e = m["events"]
        print(f"  {name:<14} F1 {m['f1']:.3f}  precision {m['precision']:.3f}  recall {m['recall']:.3f}  "
              f"AUC {m['roc_auc']:.3f}  thr {m['threshold']}  | warned {e['failures_warned']}/{e['failures_in_test']} "
              f"failures, median lead {e['median_lead_time_h']} h, false alarms {e['false_alarms_per_machine_week']}/machine-week")
    print(f"  RUL MAE: {r['rul_model']['mae_h_all']} h overall, {r['rul_model']['mae_h_last_72h']} h in the last 72 h")
    check = r["simulator_check"] or {}
    for row in check.get("rows", []):
        print(f"  simulator {row['asset_id']:<6} {row['fault_mode']:<24} max prob {row['max_prob']:.2f}  alarm {row['alarm_hours_pct']}% of {row['hours']} h")
