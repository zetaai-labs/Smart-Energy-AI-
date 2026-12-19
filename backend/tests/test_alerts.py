"""Alert engine (duplicates, escalation, quiet window), all six demo faults, and emails."""
import smtplib
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import delete, func, select

import app.main as main_module
from app.config import settings
from app.db.models import Alert, Anomaly, Asset, Reading
from app.services import alert_engine, mailer, plant
from app.services.sensor_simulator import SENSOR_FIELDS, prune_simulated_readings, sensor_simulator


@pytest.fixture(autouse=True)
def _clean(client, db):
    start_id = db.scalar(select(func.max(Reading.id))) or 0
    db.execute(delete(Alert))
    db.commit()
    yield
    sensor_simulator.active_faults.clear()
    sensor_simulator.fault_effects.clear()
    db.execute(delete(Alert))
    db.execute(delete(Anomaly))
    db.execute(delete(Reading).where(Reading.id > start_id))
    db.commit()


def add(db, asset_id, ts=None, **changes):
    """Store three readings in a row with these values changed."""
    ts = ts or datetime.now(timezone.utc)
    base = plant.baseline(db.get(Asset, asset_id))
    for i in (2, 1, 0):
        values = {k: v * (1 + i / 1000) for k, v in base.items() if v is not None and k in SENSOR_FIELDS}
        db.add(Reading(asset_id=asset_id, ts=ts - timedelta(seconds=i), **{**values, **changes}))
    db.commit()


def alerts(db):
    db.expire_all()
    return db.scalars(select(Alert).order_by(Alert.id)).all()


def test_one_problem_gives_one_alert_and_one_stored_anomaly(db):
    add(db, "P-101", vibration=8.5)
    first = alert_engine.check_plant()
    assert len(first) == 1
    for _ in range(3):  # the problem is still there: no second alert
        add(db, "P-101", vibration=8.5)
        assert alert_engine.check_plant() == []
    [alert] = alerts(db)
    assert (alert.asset_id, alert.alert_type, alert.severity, alert.status) == ("P-101", "high_vibration", "critical", "open")
    assert "8.5 mm/s" in alert.message and "SOP-MT-01" in alert.recommended_action
    assert db.scalar(select(func.count()).select_from(Anomaly)) == 1


def test_a_worse_problem_reopens_the_same_alert(db):
    add(db, "M-401", power_kw=450 * 1.13)
    alert_engine.check_plant()
    [alert] = alerts(db)
    assert alert.severity in ("medium", "high")
    alert.status = "ack"
    db.commit()
    add(db, "M-401", power_kw=450 * 1.3)
    assert alert_engine.check_plant() == [alert.id]
    [alert] = alerts(db)
    assert (alert.severity, alert.status) == ("critical", "open")


def test_quiet_window_after_resolve(db):
    add(db, "P-101", vibration=8.5)
    alert_engine.check_plant()
    [alert] = alerts(db)
    alert.status, alert.resolved_at = "resolved", datetime.now(timezone.utc)
    db.commit()
    add(db, "P-101", vibration=8.5)
    assert alert_engine.check_plant() == []
    alert.resolved_at = datetime.now(timezone.utc) - timedelta(seconds=settings.alert_dedupe_window_seconds + 5)
    db.commit()
    assert len(alert_engine.check_plant()) == 1


def test_old_readings_never_raise_an_alert(db):
    add(db, "P-101", vibration=8.5)
    assert alert_engine.check_plant(now=datetime.now(timezone.utc) + timedelta(hours=1)) == []


def test_a_healthy_plant_stays_quiet(db):
    for _ in range(30):
        main_module.generate_sensor_readings()
        assert alert_engine.check_plant() == []
    assert alerts(db) == []


@pytest.mark.parametrize("asset_id,fault,kind", [
    ("PL-3", "pipeline_leak", "leak"),
    ("PL-1", "high_pressure", "blockage"),
    ("H-301", "high_temperature", "overheating"),
    ("P-101", "high_vibration", "high_vibration"),
    ("C-201", "stuck_sensor", "stuck_sensor"),
    ("M-401", "energy_spike", "energy_spike"),
])
def test_every_demo_fault_end_to_end(client, db, monkeypatch, asset_id, fault, kind):
    """Inject -> one alert -> still one while the sensor loop runs -> reset -> green again."""
    monkeypatch.setattr(settings, "simulator_enabled", True)
    main_module.generate_sensor_readings()

    def live():
        rows = client.get("/api/anomalies").json()["anomalies"]
        return {r["asset_id"]: r["type"] for r in rows if r["source"] == "live"}

    body = {"asset_id": asset_id, "fault_type": fault}
    injected = client.post("/api/demo/inject-fault", json=body).json()
    for _ in range(6):
        main_module.generate_sensor_readings()
        alert_engine.check_plant()
    assert live() == {asset_id: kind}
    [alert] = alerts(db)
    assert alert.id == injected["alert_id"] and alert.severity in ("high", "critical")
    assert client.post("/api/demo/inject-fault", json=body).json()["alert_id"] == alert.id

    assert client.post("/api/demo/reset", params={"asset_id": asset_id}).json()["alerts_resolved"] == 1
    for _ in range(6):
        main_module.generate_sensor_readings()
        alert_engine.check_plant()
    assert live() == {}
    assert [a.status for a in alerts(db)] == ["resolved"]
    # a new demo right after a reset must work at once
    assert client.post("/api/demo/inject-fault", json=body).json()["alert_id"] != alert.id


def test_pressing_reset_often_is_not_a_stuck_sensor(client):
    for _ in range(6):
        client.post("/api/demo/reset", params={"asset_id": "C-201"})
    assert alert_engine.check_plant() == []


def test_energy_spike_needs_a_power_sensor(client):
    r = client.post("/api/demo/inject-fault", json={"asset_id": "PL-1", "fault_type": "energy_spike"})
    assert r.status_code == 400


def test_old_simulator_rows_are_thinned_but_history_is_kept(db):
    start = datetime.now(timezone.utc).replace(second=0, microsecond=0) - timedelta(hours=3)
    live, history = {"fault_mode": "normal"}, {"history_import_key": "k", "fault_mode": "normal"}
    ancient = start - timedelta(days=60)
    db.add_all([Reading(asset_id="P-101", ts=start + timedelta(seconds=i), extra_metrics=live) for i in range(120)])
    db.add_all([Reading(asset_id="P-101", ts=ancient + timedelta(seconds=i), extra_metrics=history) for i in (0, 30)])
    db.add(Reading(asset_id="P-101", ts=ancient, extra_metrics=live))
    db.commit()
    assert prune_simulated_readings() == 118 + 1  # one per minute is left; the ancient live row is gone
    assert db.scalar(select(func.count()).select_from(Reading).where(Reading.ts <= ancient + timedelta(minutes=1))) == 2


# --- emails ------------------------------------------------------------------------

class FakeSMTP:
    """Stands in for smtplib.SMTP and keeps the messages."""
    sent: list = []
    error: Exception | None = None

    def __init__(self, *args, **kwargs):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def starttls(self, **kwargs):
        pass

    def login(self, user, password):
        if self.error:
            raise self.error
        assert password == "abcdefgh"  # spaces removed

    def send_message(self, message):
        self.sent.append(message)


@pytest.fixture()
def mail(monkeypatch):
    for key, value in {"smtp_user": "alerts@example.com", "smtp_password": "abcd efgh",
                       "alert_email_to": "ops@example.com, boss@example.com"}.items():
        monkeypatch.setattr(settings, key, value)
    FakeSMTP.sent, FakeSMTP.error = [], None
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    return FakeSMTP


def wait_for_mail():
    mailer._worker.submit(lambda: None).result(timeout=10)


def test_high_alert_is_emailed_once(client, db, mail):
    body = {"asset_id": "PL-3", "fault_type": "pipeline_leak"}
    client.post("/api/demo/inject-fault", json=body)
    client.post("/api/demo/inject-fault", json=body)
    wait_for_mail()
    [message] = mail.sent
    assert message["To"] == "ops@example.com, boss@example.com"
    assert "PL-3" in message["Subject"] and "CRITICAL" in message["Subject"]
    assert "SOP-PL-01" in message.get_body(("plain",)).get_content()
    assert [a.email_sent for a in alerts(db)] == [True]


def test_medium_alerts_are_not_emailed(db, mail):
    db.add(Alert(asset_id="P-101", severity="medium", title="t", message="m"))
    db.commit()
    mailer.notify([alerts(db)[0].id])
    wait_for_mail()
    assert mail.sent == [] and alerts(db)[0].email_sent is False


def test_a_mail_problem_never_breaks_the_alert(client, db, mail):
    mail.error = smtplib.SMTPAuthenticationError(535, b"bad credentials")
    r = client.post("/api/demo/inject-fault", json={"asset_id": "PL-3", "fault_type": "pipeline_leak"})
    wait_for_mail()
    assert r.status_code == 200
    assert [a.email_sent for a in alerts(db)] == [False]


def test_email_status_names_what_is_missing(client):
    assert client.get("/api/alerts/email").json() == {
        "enabled": False, "recipients": 0, "missing": ["SMTP_USER", "SMTP_PASSWORD", "ALERT_EMAIL_TO"]}
    assert client.post("/api/alerts/email/test").status_code == 403  # operators cannot
