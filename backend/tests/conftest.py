"""Test setup.

Tests run against a throwaway local SQLite file, never Neon. Environment variables
override backend/.env, so setting DATABASE_URL here is enough as long as it happens
before any `app` module is imported.
"""
import os
from pathlib import Path

TEST_DB = Path(__file__).resolve().parent / f"test_petrosense_{os.getpid()}.db"  # one file per run, so runs can be parallel
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["ENV"] = "development"
os.environ["SEED_ON_STARTUP"] = "true"
os.environ["COPILOT_WARMUP"] = "false"  # don't load the embedding model in tests
os.environ["ML_SCHEDULER"] = "false"  # no background ML jobs writing to the test DB
os.environ["MANAGER_EMAIL"] = ""  # ignore accounts configured in backend/.env
os.environ["MANAGER_PASSWORD"] = ""
os.environ["SEED_DEMO_USER"] = "false"
os.environ["ALLOW_SIGNUP"] = "true"
os.environ["ALERT_MONITOR_ENABLED"] = "false"  # tests call check_plant() themselves
os.environ["SMTP_USER"] = ""
os.environ["SMTP_PASSWORD"] = ""  # never send real emails from tests
os.environ["ALERT_EMAIL_TO"] = ""
os.environ["SIMULATOR_ENABLED"] = "false"  # tests drive the simulator themselves

if TEST_DB.exists():
    TEST_DB.unlink()

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.security import current_user  # noqa: E402
from app.db.models import User  # noqa: E402
from app.main import app  # noqa: E402


def pytest_configure(config):
    config.addinivalue_line("markers", "real_auth: use real sign-in tokens instead of the test user")


@pytest.fixture(scope="session")
def client():
    # Using the context manager runs the lifespan (create tables + seed)
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def _signed_in(request):
    """Tests act as a signed-in operator. Mark a test `real_auth` to use real tokens."""
    if request.node.get_closest_marker("real_auth"):
        yield
        return
    app.dependency_overrides[current_user] = lambda: User(
        email="tester@example.com", full_name="Test Operator", role="operator")
    yield
    app.dependency_overrides.pop(current_user, None)


@pytest.fixture(autouse=True)
def _demo_cache_in_tmp(tmp_path, monkeypatch):
    """Saved demo answers go to a temp file, never to the real chroma_db folder."""
    try:
        from copilot import config as copilot_config
    except ImportError:
        return
    monkeypatch.setattr(copilot_config, "DEMO_CACHE_FILE", tmp_path / "demo_answers.json")


@pytest.fixture()
def db():
    from app.db.session import SessionLocal

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def pytest_sessionfinish(session, exitstatus):
    from app.db.session import engine

    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()
