"""Test setup.

Tests run against a throwaway local SQLite file, never Neon. Environment variables
override backend/.env, so setting DATABASE_URL here is enough as long as it happens
before any `app` module is imported.
"""
import os
from pathlib import Path

TEST_DB = Path(__file__).resolve().parent / "test_petrosense.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["ENV"] = "development"
os.environ["SEED_ON_STARTUP"] = "true"
os.environ["COPILOT_WARMUP"] = "false"  # don't load the embedding model in tests

if TEST_DB.exists():
    TEST_DB.unlink()

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    # Using the context manager runs the lifespan (create tables + seed)
    with TestClient(app) as c:
        yield c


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
