"""Predictive maintenance + forecast checks (Day 11).

Runs against the throwaway SQLite test DB (conftest). Retraining is replaced by a stub
here so tests never overwrite the committed models in backend/models.
"""
import math
import time

import pytest

pytest.importorskip("xgboost")
pytest.importorskip("prophet")

from app.core.security import create_access_token  # noqa: E402
from ml import config  # noqa: E402
from ml.features import FEATURES, feature_row  # noqa: E402
from ml.maintenance import limits  # noqa: E402
from ml.maintenance.recommend import recommend, risk_level  # noqa: E402

METRICS = ("temperature", "pressure", "flow_rate", "vibration", "power_kw")


def _bearer(role):
    return {"Authorization": "Bearer " + create_access_token({"sub": "1", "role": role})}


def _predictions(client):
    from app.api import maintenance as api

    with api._lock:
        api._cache.clear()
    r = client.get("/api/maintenance/predictions")
    assert r.status_code == 200, r.text
    return {p["asset_id"]: p for p in r.json()["predictions"]}


# --- config / features -----------------------------------------------------------------

def test_baselines_match_seed():
    from app.db.seed import ASSET_SEED

    seed = {a["id"]: a for a in ASSET_SEED}
    for asset_id, base in config.BASELINES.items():
        assert seed[asset_id]["asset_type"] == base["type"]
        for m in METRICS:
            assert seed[asset_id]["baseline"].get(m) == base[m], (asset_id, m)


def test_feature_row_without_history():
    base = config.BASELINES["P-101"]
    now = {m: base[m] for m in METRICS}
    now["vibration"] = base["vibration"] * 2
    row = feature_row("P-101", now, {})
    assert set(row) == set(FEATURES)
    assert row["vibration_dev"] == pytest.approx(1.0)
    assert row["temperature_dev"] == pytest.approx(0.0)
    assert math.isnan(row["vibration_d1h"])        # no history -> unknown, not zero
    assert row["type_pump"] == 1.0 and row["type_motor"] == 0.0


def test_motor_has_no_pressure_sensor():
    row = feature_row("M-401", {"temperature": 72, "vibration": 2.6, "power_kw": 450}, {})
    assert row["pressure_dev"] == 0.0 and row["flow_rate_d24h"] == 0.0


# --- safety limits ---------------------------------------------------------------------

def test_limits_normal_readings_do_not_breach():
    for asset_id, base in config.BASELINES.items():
        now = {m: base[m] for m in METRICS}
        assert limits.breaches(asset_id, now) == []
        assert limits.apply(asset_id, 0.02, 200.0, now) == (0.02, 200.0, [])


def test_limits_critical_vibration_floor():
    now = {**{m: config.BASELINES["P-101"][m] for m in METRICS}, "vibration": 10.1}
    prob, rul, found = limits.apply("P-101", 0.001, 240.0, now)
    assert prob == 0.90 and rul == 12.0
    assert found[0]["metric"] == "vibration" and found[0]["level"] == "critical"
    assert "SOP-SF-01" in found[0]["text"]


def test_limits_warning_band_and_never_lower_model():
    warn = limits.warning_limit("C-201", "temperature")
    assert config.BASELINES["C-201"]["temperature"] < warn < limits.CRITICAL["C-201"]["temperature"]
    now = {**{m: config.BASELINES["C-201"][m] for m in METRICS}, "temperature": warn + 0.5}
    prob, rul, found = limits.apply("C-201", 0.95, 5.0, now)
    assert found[0]["level"] == "warning"
    assert prob == 0.95 and rul == 5.0           # a floor never lowers the model's answer


def test_limits_worst_breach_first():
    now = {**{m: config.BASELINES["P-101"][m] for m in METRICS},
           "temperature": limits.warning_limit("P-101", "temperature") + 1, "vibration": 9.0}
    found = limits.breaches("P-101", now)
    assert [b["level"] for b in found] == ["critical", "warning"]


# --- recommendation engine -----------------------------------------------------------

def test_risk_bands():
    assert risk_level(0.92, 10, 0.45) == "critical"
    assert risk_level(0.01, 239, 0.45) == "low"


def test_recommendation_for_pump_bearing_wear():
    reasons = [{"feature": "vibration_dev", "impact": 1.0, "text": "vibration high"}]
    rec = recommend("P-101", "critical", 12.0, reasons)
    assert rec["priority"] == "P1"
    assert rec["issue"] == "bearing wear" and rec["sop"] == "SOP-MT-01"
    assert rec["due_by"] is not None


def test_recommendation_low_risk_is_no_action():
    rec = recommend("H-301", "low", None, [])
    assert rec["issue"] is None and rec["priority"] == "P4"


# --- API -------------------------------------------------------------------------------

def test_predictions_cover_all_machines(client):
    preds = _predictions(client)
    assert set(preds) == set(config.MACHINES)
    for p in preds.values():
        assert 0 <= p["failure_prob"] <= 1
        assert 0 <= p["rul_hours"] <= config.RUL_CAP_H
        assert p["risk"] in {"low", "medium", "high", "critical"}
        assert p["decided_by"] in {"model", "safety limit"}
        for r in p["top_reasons"]:
            assert isinstance(r["impact"], (int, float))   # the UI calls toFixed on it


def test_injected_vibration_fault_is_critical(client):
    r = client.post("/api/demo/inject-fault", json={"asset_id": "P-101", "fault_type": "high_vibration"})
    assert r.status_code == 200, r.text
    try:
        p = _predictions(client)["P-101"]
        assert p["risk"] == "critical" and p["failure_prob"] >= 0.9
        assert p["rul_hours"] <= 12
        assert p["decided_by"] == "safety limit"
        assert p["limit_breaches"][0]["metric"] == "vibration"
        assert p["top_reasons"][0]["feature"] == "vibration_dev"
        assert p["recommendation"]["issue"] == "bearing wear"
        assert p["recommendation"]["priority"] == "P1"
    finally:
        client.post("/api/demo/reset")


def test_forecast_endpoint(client):
    r = client.get("/api/forecast/energy?horizon=48h")
    assert r.status_code == 200, r.text
    body = r.json()
    assert len(body["points"]) == 48
    assert all(p["yhat_lower"] <= p["yhat"] <= p["yhat_upper"] for p in body["points"])
    assert body["mape"] is not None and body["mape"] < 10


def test_ml_metrics_endpoint(client):
    r = client.get("/api/ml/metrics")
    assert r.status_code == 200, r.text
    m = r.json()
    fm = m["maintenance"]["failure_model"]
    assert fm["algorithm"] == "xgboost" and 0 < fm["f1"] <= 1 and 0 < fm["roc_auc"] <= 1
    assert "random_forest" in m["maintenance"]["compared_with"]
    assert m["maintenance"]["rul_model"]["mae_h_all"] > 0
    assert m["maintenance"]["safety_limits"]["source"] == "SOP-SF-01"
    assert m["forecast"]["mape_7d_holdout_pct"] < m["forecast"]["mape_target_pct"]
    assert m["forecast"]["live_check"]["status"] in {"ok", "not enough data", "unavailable"}
    assert m["ai4i_baseline"]["available"] is True


def test_forecast_live_check_needs_data():
    from ml.evaluate import MIN_HOURS, forecast_live_check

    check = forecast_live_check()
    if check["hours_compared"] < MIN_HOURS:
        assert check["status"] == "not enough data" and check["mape_pct"] is None
    else:
        assert check["status"] == "ok" and check["mape_pct"] >= 0


def test_retrain_requires_manager(client):
    assert client.post("/api/ml/retrain").status_code == 401
    assert client.post("/api/ml/retrain", headers={"Authorization": "Bearer not-a-token"}).status_code == 401
    assert client.post("/api/ml/retrain", headers=_bearer("operator")).status_code == 403


def test_retrain_as_manager_runs_in_background(client, monkeypatch):
    from app.api import ml as ml_api

    calls = []
    monkeypatch.setattr(ml_api, "_run_retrain", lambda target: calls.append(target) or {"stub": target})
    r = client.post("/api/ml/retrain", json={"target": "forecast"}, headers=_bearer("manager"))
    assert r.status_code == 202, r.text
    for _ in range(50):
        if client.get("/api/ml/retrain").json()["status"] != "running":
            break
        time.sleep(0.05)
    state = client.get("/api/ml/retrain").json()
    assert state["status"] == "done" and state["result"] == {"stub": "forecast"}
    assert calls == ["forecast"]
    assert client.post("/api/ml/retrain", json={"target": "nope"}, headers=_bearer("manager")).status_code == 422


def test_scheduler_off_in_tests_and_jobs_record_status(client):
    from ml import scheduler

    assert scheduler.enabled() is False
    scheduler.predictions_job()
    job = scheduler.status["jobs"]["predictions"]
    assert job["last_ok"] is True and job["runs"] >= 1
    assert client.get("/api/ml/status").json()["scheduler"]["jobs"]["predictions"]["last_ok"] is True
