"""AI4I 2020 baseline (plan Day 1-2): EDA + Random Forest vs XGBoost failure classifiers
on the public AI4I 2020 Predictive Maintenance dataset, for practice and for comparison
with our own simulator-trained models.

Dataset: S. Matzka, "Explainable Artificial Intelligence for Predictive Maintenance
Applications", 2020. UCI Machine Learning Repository, CC BY 4.0.
https://archive.ics.uci.edu/dataset/601  ->  backend/data/raw/ai4i2020.csv

    python -m ml.maintenance.ai4i_baseline          # prints the summary, saves metrics

Results go to models/ai4i_metrics.json (the live models are not touched).
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

import numpy as np

from ml import config

CSV = config.RAW_DIR / "ai4i2020.csv"
OUT = config.MODELS_DIR / "ai4i_metrics.json"
FAILURE_TYPES = ["TWF", "HDF", "PWF", "OSF", "RNF"]
FAILURE_NAMES = {"TWF": "tool wear", "HDF": "heat dissipation", "PWF": "power",
                 "OSF": "overstrain", "RNF": "random"}
SEED = 42


def load():
    import pandas as pd

    if not CSV.exists():
        raise FileNotFoundError(f"{CSV} missing. Download it from https://archive.ics.uci.edu/dataset/601")
    df = pd.read_csv(CSV, encoding="utf-8-sig")
    return df.rename(columns={
        "Air temperature [K]": "air_temp_k", "Process temperature [K]": "process_temp_k",
        "Rotational speed [rpm]": "rpm", "Torque [Nm]": "torque_nm", "Tool wear [min]": "tool_wear_min",
        "Machine failure": "failure", "Type": "quality",
    })


def features(df):
    """Sensor features only. The failure-type columns (TWF, HDF, ...) are the label
    broken down, so using them would leak the answer."""
    import pandas as pd

    x = df[["air_temp_k", "process_temp_k", "rpm", "torque_nm", "tool_wear_min"]].copy()
    x["temp_diff_k"] = x["process_temp_k"] - x["air_temp_k"]        # heat dissipation
    x["power_w"] = x["torque_nm"] * x["rpm"] * 2 * np.pi / 60         # mechanical power
    x["strain"] = x["tool_wear_min"] * x["torque_nm"]                  # overstrain
    return pd.concat([x, pd.get_dummies(df["quality"], prefix="quality", dtype=float)], axis=1)


def eda(df) -> dict:
    """Numbers worth knowing before modelling."""
    by_class = df.groupby("failure")[["air_temp_k", "process_temp_k", "rpm", "torque_nm", "tool_wear_min"]].mean()
    return {
        "rows": int(len(df)),
        "failures": int(df["failure"].sum()),
        "failure_rate_pct": round(float(df["failure"].mean() * 100), 2),
        "failure_types": {FAILURE_NAMES[t]: int(df[t].sum()) for t in FAILURE_TYPES},
        "quality_mix_pct": {k: round(float(v * 100), 1) for k, v in df["quality"].value_counts(normalize=True).items()},
        "mean_by_class": {col: {"normal": round(float(by_class.loc[0, col]), 2),
                                "failure": round(float(by_class.loc[1, col]), 2)} for col in by_class.columns},
        "missing_values": int(df.isna().sum().sum()),
    }


def _scores(y_true, prob, threshold=0.5) -> dict:
    from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score

    pred = (prob >= threshold).astype(int)
    return {"threshold": threshold,
            "accuracy": round(float(accuracy_score(y_true, pred)), 4),
            "precision": round(float(precision_score(y_true, pred, zero_division=0)), 4),
            "recall": round(float(recall_score(y_true, pred)), 4),
            "f1": round(float(f1_score(y_true, pred)), 4),
            "roc_auc": round(float(roc_auc_score(y_true, prob)), 4)}


def _best_threshold(y_true, prob) -> float:
    from sklearn.metrics import f1_score

    grid = np.arange(0.1, 0.91, 0.05)
    return float(max(grid, key=lambda t: f1_score(y_true, (prob >= t).astype(int))))


def train_and_compare() -> dict:
    """Stratified 60/20/20 split; threshold tuned on validation, scored on test."""
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.model_selection import train_test_split
    from xgboost import XGBClassifier

    df = load()
    x, y = features(df), df["failure"].to_numpy()
    x_tmp, x_test, y_tmp, y_test = train_test_split(x, y, test_size=0.2, stratify=y, random_state=SEED)
    x_train, x_val, y_train, y_val = train_test_split(x_tmp, y_tmp, test_size=0.25, stratify=y_tmp, random_state=SEED)

    pos_weight = float((y_train == 0).sum() / max(1, (y_train == 1).sum()))
    models = {
        "random_forest": RandomForestClassifier(n_estimators=300, min_samples_leaf=2, class_weight="balanced",
                                                n_jobs=-1, random_state=SEED),
        "xgboost": XGBClassifier(n_estimators=400, max_depth=5, learning_rate=0.05, subsample=0.9,
                                 colsample_bytree=0.9, scale_pos_weight=pos_weight, eval_metric="logloss",
                                 random_state=SEED, n_jobs=-1),
    }
    results = {}
    for name, model in models.items():
        model.fit(x_train, y_train)
        threshold = _best_threshold(y_val, model.predict_proba(x_val)[:, 1])
        results[name] = {
            "default_threshold": _scores(y_test, model.predict_proba(x_test)[:, 1]),
            "tuned_threshold": _scores(y_test, model.predict_proba(x_test)[:, 1], round(threshold, 2)),
            "top_features": [f for f, _ in sorted(zip(x.columns, model.feature_importances_),
                                                  key=lambda p: -p[1])[:5]],
        }
    best = max(results, key=lambda n: results[n]["tuned_threshold"]["f1"])
    return {"split": "stratified 60/20/20 (train/validation/test), threshold tuned on validation",
            "test_rows": int(len(y_test)), "test_failures": int(y_test.sum()),
            "models": results, "best": best}


def run() -> dict:
    df = load()
    report = {
        "dataset": "AI4I 2020 Predictive Maintenance (UCI 601, CC BY 4.0)",
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "eda": eda(df),
        "baseline": train_and_compare(),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main() -> None:
    report = run()
    e, b = report["eda"], report["baseline"]
    print(f"AI4I 2020: {e['rows']} rows, {e['failures']} failures ({e['failure_rate_pct']}%)")
    print("Failure types:", ", ".join(f"{k} {v}" for k, v in e["failure_types"].items()))
    for name, r in b["models"].items():
        t = r["tuned_threshold"]
        print(f"{name:<14} F1 {t['f1']:.3f}  precision {t['precision']:.3f}  recall {t['recall']:.3f}  "
              f"AUC {t['roc_auc']:.3f}  (threshold {t['threshold']})  top: {', '.join(r['top_features'][:3])}")
    print(f"Best: {b['best']}. Saved to {OUT}")


if __name__ == "__main__":
    main()
