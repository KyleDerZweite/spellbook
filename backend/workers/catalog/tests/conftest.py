import os
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

SCHEMA_DIR = Path(__file__).parents[3] / "schema"


def load_schema(connection: psycopg.Connection, schema: str) -> None:
    for path in sorted(SCHEMA_DIR.glob("*.sql")):
        if path.name == "00_extensions.sql":
            continue
        connection.execute(path.read_text().replace("public.", f'"{schema}".'))


@pytest.fixture
def schema_database():
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL for PostgreSQL integration tests")
    schema = "worker_test_" + uuid4().hex
    with psycopg.connect(url, autocommit=True) as admin:
        admin.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public")
        admin.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
        scoped = make_conninfo(url, options=f"-csearch_path={schema},public")
        try:
            with psycopg.connect(scoped) as conn:
                load_schema(conn, schema)
            yield scoped, schema
        finally:
            admin.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


@pytest.fixture
def price_evaluation_clock(monkeypatch):
    """One controlled UTC clock for price parsing, publication and history retention."""
    from datetime import UTC, datetime

    from worker import optional_prices, optional_publication, price_history

    class ControlledDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            value = cls(2026, 10, 7, 12, tzinfo=UTC)
            return value.astimezone(tz) if tz is not None else value.replace(tzinfo=None)

    for module in (optional_prices, optional_publication, price_history):
        monkeypatch.setattr(module, "datetime", ControlledDateTime)
