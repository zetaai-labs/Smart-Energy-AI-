"""Sign up, sign in, protected actions, and what is stored for them."""
import re

import pytest
from sqlalchemy import select
from starlette.websockets import WebSocketDisconnect

from app.config import Settings, settings
from app.core.security import create_access_token
from app.db.models import Alert, Anomaly, AuditLog, User
from app.db.seed_users import seed_users

pytestmark = pytest.mark.real_auth
PASSWORD = "Plant-pass-1"


def register(client, email, **extra):
    return client.post("/api/auth/register",
                       json={"full_name": "Asha Rao", "email": email, "password": PASSWORD,
                             "accept_terms": True, **extra})


def login(client, email, password=PASSWORD):
    return client.post("/api/auth/login", data={"username": email, "password": password})


def sign_up_and_in(client, email, **extra):
    """Headers of a new, signed-in operator."""
    assert register(client, email, **extra).status_code == 201
    return bearer(login(client, email))


def bearer(response):
    return {"Authorization": "Bearer " + response.json()["access_token"]}


def test_only_registered_people_can_log_in(client, db):
    assert login(client, "asha@example.com").status_code == 401  # not signed up yet
    created = register(client, "Asha@Example.com", full_name="  Asha   Rao ")
    assert created.status_code == 201
    assert created.json()["email"] == "asha@example.com"
    assert created.json()["full_name"] == "Asha Rao"
    assert "access_token" not in created.json()  # signing up does not sign you in

    user = db.scalar(select(User).where(User.email == "asha@example.com"))
    assert user.hashed_password.startswith("$argon2") and PASSWORD not in user.hashed_password

    assert user.terms_accepted_at is not None

    signed_in = login(client, "ASHA@example.com")
    assert (signed_in.status_code, signed_in.json()["full_name"]) == (200, "Asha Rao")
    assert client.get("/api/auth/me", headers=bearer(signed_in)).json()["role"] == "operator"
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
    assert register(client, "noterms@example.com", accept_terms=False).status_code == 422
    monkeypatch.setattr(settings, "allow_signup", False)
    assert register(client, "late@example.com").status_code == 403


def test_bad_or_old_tokens_are_rejected(client, db):
    token = sign_up_and_in(client, "leaver@example.com")
    db.scalar(select(User).where(User.email == "leaver@example.com")).is_active = False
    db.commit()
    assert client.get("/api/auth/me", headers=token).status_code == 401
    assert login(client, "leaver@example.com").status_code == 403
    for sub in ("999999", "abc"):
        headers = {"Authorization": "Bearer " + create_access_token({"sub": sub})}
        assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_nothing_works_without_signing_in(client):
    """Every API route except health, sign-up and sign-in answers 401 to a stranger."""
    open_paths = {"/health", "/api/auth/login", "/api/auth/register"}
    checked = 0
    for path, methods in client.get("/openapi.json").json()["paths"].items():
        if path in open_paths:
            continue
        for method in methods:
            url = re.sub(r"{\w+}", "1", path)
            assert client.request(method, url).status_code == 401, f"{method} {path}"
            checked += 1
    assert checked > 25


def test_live_stream_needs_a_token(client):
    with client.websocket_connect("/ws/live") as ws:
        ws.send_json({"token": "wrong"})
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4401

    token = sign_up_and_in(client, "stream@example.com")["Authorization"].removeprefix("Bearer ")
    with client.websocket_connect("/ws/live") as ws:
        ws.send_json({"token": token})
        message = ws.receive_json()
    assert message["count"] == 8
    pipeline = next(r for r in message["data"] if r["asset_id"] == "PL-3")
    assert pipeline["inlet_flow"] and pipeline["outlet_flow"]


def test_actions_store_the_real_user_and_the_anomaly(client, db):
    token = sign_up_and_in(client, "operator1@example.com", full_name="Ravi Kumar")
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
    assert actions == ["auth.register", "auth.login", "demo.inject", "alert.ack", "alert.resolve", "demo.reset"]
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
