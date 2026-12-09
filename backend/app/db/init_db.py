"""Database initialisation: create tables, then apply safe additive changes.

`Base.metadata.create_all` only creates missing *tables*. It never adds columns or
indexes to tables that already exist in Neon. This module closes that gap so model
changes made during development don't require dropping tables. For anything beyond
additive changes (renames, type changes, drops) move to Alembic.
"""
import logging

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

from app.db import models  # noqa: F401 - registers all models on Base.metadata
from app.db.base import Base

logger = logging.getLogger(__name__)


def _add_missing_columns(engine: Engine) -> None:
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    for table in Base.metadata.sorted_tables:
        if table.name not in existing_tables:
            continue  # freshly created by create_all, already complete
        present = {c["name"] for c in inspector.get_columns(table.name)}
        for column in table.columns:
            if column.name in present:
                continue
            col_type = column.type.compile(dialect=engine.dialect)
            ddl = f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}'
            if column.server_default is not None:
                ddl += f" DEFAULT '{column.server_default.arg}'"
            if not column.nullable and column.server_default is not None:
                ddl += " NOT NULL"
            with engine.begin() as conn:
                conn.execute(text(ddl))
            logger.info("Added missing column %s.%s", table.name, column.name)


def _create_missing_indexes(engine: Engine) -> None:
    for table in Base.metadata.sorted_tables:
        for index in table.indexes:
            index.create(bind=engine, checkfirst=True)


def init_db(engine: Engine) -> None:
    Base.metadata.create_all(bind=engine)
    _add_missing_columns(engine)
    _create_missing_indexes(engine)
    logger.info("Database schema ready (%d tables)", len(Base.metadata.tables))
