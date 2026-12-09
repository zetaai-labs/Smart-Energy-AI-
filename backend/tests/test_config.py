import pytest
from pydantic import ValidationError

from app.config import Settings


def make(**kw):
    return Settings(_env_file=None, **kw)


def test_postgres_url_is_normalized_to_psycopg():
    assert make(database_url="postgres://u:p@h/db").normalized_database_url == "postgresql+psycopg://u:p@h/db"
    assert make(database_url="postgresql://u:p@h/db").normalized_database_url == "postgresql+psycopg://u:p@h/db"
    assert make(database_url="postgresql+psycopg://u:p@h/db").normalized_database_url == "postgresql+psycopg://u:p@h/db"


def test_cors_origin_list_splits_and_trims():
    s = make(database_url="sqlite:///x.db", cors_origins=" http://a.com , http://b.com ,")
    assert s.cors_origin_list == ["http://a.com", "http://b.com"]


def test_production_rejects_weak_jwt_secret():
    with pytest.raises(ValidationError):
        make(database_url="sqlite:///x.db", env="production", jwt_secret="dev-secret")
    with pytest.raises(ValidationError):
        make(database_url="sqlite:///x.db", env="production", jwt_secret="short")


def test_production_accepts_strong_jwt_secret():
    s = make(database_url="sqlite:///x.db", env="production", jwt_secret="x" * 40)
    assert s.env == "production"
