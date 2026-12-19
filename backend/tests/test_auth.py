"""Sign up, sign in, protected actions, and what is stored for them."""
import pytest
from sqlalchemy import select

from app.config import Settings, settings
from app.core.security import create_access_token
from app.db.models import Alert, Anomaly, AuditLog, User
from app.db.seed_users import seed_users

pytestmark = pytest.mark.real_auth
PASSWORD = "Plant-pass-1"


def register(client, email, **extra):
    return client.post("/api/auth/register",
                       json={"full_name": "Asha Rao", "email": email, "password": PASSWORD, **extra})


def login(client, email, password=PASSWORD):
    return client.post("/api/auth/login", data={"username": email, "password": password})


def bearer(response):
    return {"Authorization": "Bearer " + response.json()["access_token"]}


def test_register_then_login(client, db):
    created = register(client, "Asha@Example.com", full_name="  Asha   Rao ")
    assert created.status_code == 201
    assert created.json()["email"] == "asha@example.com"
    assert created.json()["full_name"] == "Asha Rao"
    assert client.get("/api/auth/me", headers=bearer(created)).json()["role"] == "operator"

    user = db.scalar(select(User).where(User.email == "asha@example.com"))
    assert user.hashed_password.startswith("$argon2") and PASSWORD not in user.hashed_password

    assert login(client, "ASHA@example.com").status_code == 200
    assert login(client, "asha@example.com", "wrong-password").status_code == 401
    assert login(client, "nobody@example.com").status_code == 401


def test_nobody_can_sign_up_as_manager(client):
    assert register(client, "sneaky@example.com", role="manager").json()["role"] == "operator"


def test_bad_signups_are_rejected(client, monkeypatch):
    assert register(client, "dup@example.com").status_code == 201
    assert register(client, "DUP@example.com").status_code == 409
    assert register(client, "not-an-email").status_code == 422
    assert register(client, "short@example.com", password="1234567").status_code == 422
    assert register(client, "noname@example.com", full_name="  ").status_code == 422
    monkeypatch.setattr(settings, "allow_signup", False)
    assert register(client, "late@example.com").status_code == 403


def test_bad_or_old_tokens_are_rejected(client, db):
    token = bearer(register(client, "leaver@example.com"))
    db.scalar(select(User).where(User.email == "leaver@example.com")).is_active = False
    db.commit()
    assert client.get("/api/auth/me", headers=token).status_code == 401
    assert login(client, "leaver@example.com").status_code == 403
    for sub in ("999999", "abc"):
        headers = {"Authorization": "Bearer " + create_access_token({"sub": sub})}
        assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_guests_can_look_but_not_change_anything(client):
    for path in ("/api/assets", "/api/alerts", "/api/anomalies", "/api/pipeline/status"):
        assert client.get(path).status_code == 200
    body = {"asset_id": "H-301", "fault_type": "high_temperature"}
    assert client.post("/api/demo/inject-fault", json=body).status_code == 401
    assert client.post("/api/demo/reset", params={"asset_id": "H-301"}).status_code == 401
    assert client.post("/api/alerts/1/ack").status_code == 401
    assert client.post("/api/alerts/1/resolve", json={}).status_code == 401
    assert client.get("/api/audit").status_code == 401


def test_actions_store_the_real_user_and_the_anomaly(client, db):
    token = bearer(register(client, "operator1@example.com", full_name="Ravi Kumar"))
    body = {"asset_id": "H-301", "fault_type": "high_temperature"}
    alert_id = client.post("/api/demo/inject-fault", json=body, headers=token).json()["alert_id"]
    client.post(f"/api/alerts/{alert_id}/ack", headers=token)
    client.post(f"/api/alerts/{alert_id}/resolve", json={"resolution_note": "Cleaned"}, headers=token)
    client.post("/api/demo/reset", params={"asset_id": "H-301"}, headers=token)

    alert = db.get(Alert, alert_id)
    assert (alert.acknowledged_by, alert.resolved_by) == ("Ravi Kumar", "Ravi Kumar")
    saved = db.scalar(select(Anomaly).where(Anomaly.asset_id == "H-301", Anomaly.anomaly_type == "overheating"))
    assert saved.severity == "critical" and 90 <= saved.score <= 100
    actions = db.scalars(select(AuditLog.action).where(AuditLog.user_email == "operator1@example.com")
                         .order_by(AuditLog.id)).all()
    assert actions == ["auth.register", "demo.inject", "alert.ack", "alert.resolve", "demo.reset"]
    assert client.get("/api/audit", headers=token).status_code == 403


def test_first_manager_comes_from_settings(client, db, monkeypatch):
    monkeypatch.setattr(settings, "manager_email", "Boss@example.com")
    monkeypatch.setattr(settings, "manager_password", PASSWORD)
    assert seed_users(db) == 1
    assert seed_users(db) == 0  # safe on every startup
    signed_in = login(client, "boss@example.com")
    assert signed_in.json()["role"] == "manager"
    assert client.get("/api/audit", headers=bearer(signed_in)).json()[0]["action"] == "auth.login"


def test_demo_user_is_refused_in_production():
    with pytest.raises(ValueError, match="SEED_DEMO_USER"):
        Settings(env="production", jwt_secret="x" * 40, seed_demo_user=True)
