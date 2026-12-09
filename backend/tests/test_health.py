from sqlalchemy import inspect, select

from app.db.models import Asset
from app.db.seed import ASSET_IDS, seed_assets
from app.db.session import engine

EXPECTED_IDS = ["P-101", "P-102", "C-201", "H-301", "M-401", "PL-1", "PL-2", "PL-3"]
EXPECTED_TABLES = {"assets", "readings", "anomalies", "alerts", "predictions", "users"}


def test_health_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["assets"] == 8


def test_all_six_tables_created(client):
    assert EXPECTED_TABLES.issubset(set(inspect(engine).get_table_names()))


def test_alert_dedupe_columns_present(client):
    cols = {c["name"] for c in inspect(engine).get_columns("alerts")}
    assert {"alert_type", "resolved_by", "resolution_note", "acknowledged_by", "resolved_at"} <= cols


def test_eight_assets_seeded(client, db):
    ids = sorted(db.scalars(select(Asset.id)).all())
    assert ids == sorted(EXPECTED_IDS)
    assert ASSET_IDS == EXPECTED_IDS


def test_seed_is_idempotent_and_preserves_live_state(client, db):
    asset = db.get(Asset, "P-101")
    asset.status = "critical"
    asset.health_score = 12.5
    db.commit()

    assert seed_assets(db) == 0  # nothing re-created

    db.expire_all()
    asset = db.get(Asset, "P-101")
    assert asset.status == "critical"
    assert asset.health_score == 12.5
    assert len(db.scalars(select(Asset.id)).all()) == 8


def test_seed_recreates_a_missing_asset(client, db):
    db.delete(db.get(Asset, "PL-3"))
    db.commit()
    assert seed_assets(db) == 1
    assert db.get(Asset, "PL-3") is not None


def test_pipeline_assets_have_pipeline_baselines(client, db):
    for pid in ("PL-1", "PL-2", "PL-3"):
        base = db.get(Asset, pid).metadata_json["baseline"]
        assert {"inlet_pressure", "outlet_pressure", "inlet_flow", "outlet_flow"} <= base.keys()


def test_cors_allows_configured_origin(client):
    r = client.options(
        "/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"
