"""Accelerated soak test (Day 13): are predictions sensible over 6+ hours?

Runs in seconds on a throwaway SQLite file, never the shared database:

  phase 1  6 h of normal running for all 5 machines (1 reading/min, the same sensor
           noise as the live simulator, frontend/src/data/simulator.js);
           prediction every 10 min. Expect: everything low risk, no flapping.
  phase 2  3 h developing bearing fault on P-101 (vibration 2.1 -> 9 mm/s).
           Expect: risk rises and reaches critical before or when vibration crosses
           the 7.1 mm/s limit; the other machines stay low.

  python -m ml.soak_test              # prints a summary, writes models/soak_report.json
  python -m ml.soak_test --noise=3    # stress: 3x the simulator's sensor noise
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

if __name__ == "__main__" and "--keep-db-url" not in sys.argv:
    # never touch the real DB: point the app at a temp SQLite file before importing it
    _db = Path(tempfile.gettempdir()) / "petrosense_soak.db"
    _db.unlink(missing_ok=True)
    os.environ["DATABASE_URL"] = f"sqlite:///{_db.as_posix()}"
    os.environ["SEED_ON_STARTUP"] = "false"

import numpy as np  # noqa: E402

from ml import config  # noqa: E402

METRICS = ("temperature", "pressure", "flow_rate", "vibration", "power_kw")
STEP_MIN = 10
# per-reading noise (fraction of normal), same as the live simulator
NOISE = {"temperature": 0.006, "pressure": 0.008, "flow_rate": 0.01, "vibration": 0.05, "power_kw": 0.012}
RISK_ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}


def _reading(asset_id, ts, rng, vibration=None, noise_scale=1.0):
    from app.db.models import Reading

    base = config.BASELINES[asset_id]
    values = {m: (None if base[m] is None else float(base[m] * (1 + rng.normal(0, NOISE[m] * noise_scale))))
              for m in METRICS}
    if vibration is not None:
        values["vibration"] = float(vibration * (1 + rng.normal(0, NOISE["vibration"] * noise_scale)))
    return Reading(asset_id=asset_id, ts=ts, **values)


def run(normal_hours: int = 6, fault_hours: int = 3, seed: int = 7, noise_scale: float = 1.0) -> dict:
    from app.db.init_db import init_db
    from app.db.seed import seed_assets
    from app.db.session import SessionLocal, engine
    from ml.maintenance.service import load_models, predict_all

    init_db(engine)
    rng = np.random.default_rng(seed)
    load_models()
    total_min = (normal_hours + fault_hours) * 60
    start = datetime.now(timezone.utc) - timedelta(minutes=total_min)
    v0, v1 = config.BASELINES["P-101"]["vibration"], 9.0
    timeline, started = [], time.perf_counter()
    with SessionLocal() as db:
        seed_assets(db)
        for minute in range(total_min):
            ts = start + timedelta(minutes=minute)
            fault_min = minute - normal_hours * 60
            p101_vib = v0 + (v1 - v0) * (fault_min / (fault_hours * 60)) if fault_min >= 0 else None
            for asset_id in config.MACHINES:
                db.add(_reading(asset_id, ts, rng, p101_vib if asset_id == "P-101" else None, noise_scale))
            if (minute + 1) % STEP_MIN == 0:
                db.commit()
                preds = {p["asset_id"]: p for p in predict_all(db)}
                timeline.append({
                    "t_min": minute + 1, "phase": "normal" if fault_min < 0 else "fault",
                    "p101_vibration": round(p101_vib if p101_vib is not None else v0, 2),
                    **{a: {"prob": p["failure_prob"], "rul": p["rul_hours"], "risk": p["risk"],
                           "by": p["decided_by"]} for a, p in preds.items()},
                })
    report = summarize(timeline, normal_hours, fault_hours, time.perf_counter() - started)
    report["noise_scale"] = noise_scale
    return report


def summarize(timeline, normal_hours, fault_hours, seconds) -> dict:
    normal = [t for t in timeline if t["phase"] == "normal"]
    fault = [t for t in timeline if t["phase"] == "fault"]
    per_machine = {}
    for a in config.MACHINES:
        risks = [t[a]["risk"] for t in normal]
        per_machine[a] = {
            "max_prob": max(t[a]["prob"] for t in normal),
            "min_rul_h": min(t[a]["rul"] for t in normal),
            "risk_changes": sum(r1 != r2 for r1, r2 in zip(risks, risks[1:])),
            "worst_risk": max(risks, key=RISK_ORDER.get),
        }
    first_high = next((t for t in fault if RISK_ORDER[t["P-101"]["risk"]] >= 2), None)
    first_critical = next((t for t in fault if t["P-101"]["risk"] == "critical"), None)
    others_fault = max(t[a]["prob"] for t in fault for a in config.MACHINES if a != "P-101")
    probs = [t["P-101"]["prob"] for t in fault]
    checks = {
        "normal_all_low": all(m["worst_risk"] == "low" for m in per_machine.values()),
        "normal_no_flapping": all(m["risk_changes"] <= 2 for m in per_machine.values()),
        "fault_reaches_critical": first_critical is not None,
        "critical_by_limit": first_critical is not None and first_critical["p101_vibration"] <= 7.1 + 0.4,
        "fault_prob_rises": probs[-1] >= probs[0] + 0.5,
        "others_stay_low_during_fault": others_fault < 0.30,
    }
    return {
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "simulated_hours": normal_hours + fault_hours, "predictions_per_machine": len(timeline),
        "seconds": round(seconds, 1),
        "normal_phase": per_machine,
        "fault_phase": {
            "first_high": first_high and {k: first_high[k] for k in ("t_min", "p101_vibration")} | {"by": first_high["P-101"]["by"]},
            "first_critical": first_critical and {k: first_critical[k] for k in ("t_min", "p101_vibration")} | {"by": first_critical["P-101"]["by"]},
            "p101_prob_start_end": [probs[0], probs[-1]],
            "others_max_prob": others_fault,
        },
        "checks": checks,
        "passed": all(checks.values()),
    }


if __name__ == "__main__":
    scale = float(next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--noise=")), 1.0))
    report = run(noise_scale=scale)
    out = config.MODELS_DIR / "soak_report.json"
    out.write_text(json.dumps(report, indent=2))
    print(f"Soak test: {report['simulated_hours']} simulated hours, {report['predictions_per_machine']} "
          f"predictions per machine, {report['seconds']} s")
    for a, m in report["normal_phase"].items():
        print(f"  normal {a:<6} max prob {m['max_prob']:.3f}  min RUL {m['min_rul_h']:.0f} h  "
              f"risk changes {m['risk_changes']}  worst {m['worst_risk']}")
    f = report["fault_phase"]
    print(f"  fault  P-101 first high {f['first_high']}  first critical {f['first_critical']}  "
          f"others max prob {f['others_max_prob']:.3f}")
    for name, ok in report["checks"].items():
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}")
    print(f"Report: {out}")
    sys.exit(0 if report["passed"] else 1)
