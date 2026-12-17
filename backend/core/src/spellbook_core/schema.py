"""Declarative PostgreSQL schema loading, idempotent apply and explicit reset.

The caller supplies an owned Psycopg connection. There is no migration ledger:
``apply`` treats an empty ``public`` schema as fresh, accepts a complete
matching schema as already initialized, and rejects partial or unexpected state.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

from psycopg import Connection

SCHEMA_LOCK_KEY = 0x5350454C4C534348

_TABLE = re.compile(r"CREATE TABLE public\.([a-z0-9_]+)")
_INDEX = re.compile(r"CREATE (?:UNIQUE )?INDEX ([a-z0-9_]+)")
_CONSTRAINT = re.compile(r"ALTER TABLE ONLY public\.([a-z0-9_]+)\s+ADD CONSTRAINT ([a-z0-9_]+)")
_TRIGGER = re.compile(r"CREATE TRIGGER ([a-z0-9_]+) .*? ON public\.([a-z0-9_]+)")
_FUNCTION = re.compile(r"CREATE FUNCTION public\.([a-z0-9_]+)\(")
_COLLATION = re.compile(r"CREATE COLLATION public\.([a-z0-9_]+)")


class SchemaError(Exception):
    """A safe operator message, containing neither SQL nor connection details."""


@dataclass(frozen=True)
class SchemaFile:
    name: str
    sql: str


@dataclass(frozen=True)
class ExpectedObjects:
    tables: frozenset[str]
    indexes: frozenset[str]
    constraints: frozenset[tuple[str, str]]
    triggers: frozenset[tuple[str, str]]
    functions: frozenset[str]
    collations: frozenset[str]


def read_schema(directory: Path) -> tuple[SchemaFile, ...]:
    """Read canonical SQL files in strict lexical order."""
    try:
        paths = sorted(directory.glob("*.sql"))
        if not paths:
            raise SchemaError(f"No schema SQL files found in {directory.name or directory}.")
        files: list[SchemaFile] = []
        for path in paths:
            sql = path.read_text(encoding="utf-8")
            if not sql.strip():
                raise SchemaError(f"Empty schema file: {path.name}.")
            files.append(SchemaFile(path.name, sql))
    except (OSError, UnicodeError) as exc:
        raise SchemaError("Cannot read schema SQL files.") from exc
    return tuple(files)


def expected_objects(files: Sequence[SchemaFile]) -> ExpectedObjects:
    tables: set[str] = set()
    indexes: set[str] = set()
    constraints: set[tuple[str, str]] = set()
    triggers: set[tuple[str, str]] = set()
    functions: set[str] = set()
    collations: set[str] = set()
    for file in files:
        tables.update(_TABLE.findall(file.sql))
        indexes.update(_INDEX.findall(file.sql))
        constraints.update(_CONSTRAINT.findall(file.sql))
        triggers.update(_TRIGGER.findall(file.sql))
        functions.update(_FUNCTION.findall(file.sql))
        collations.update(_COLLATION.findall(file.sql))
    return ExpectedObjects(
        frozenset(tables),
        frozenset(indexes),
        frozenset(constraints),
        frozenset(triggers),
        frozenset(functions),
        frozenset(collations),
    )


def _actual_objects(connection: Connection[tuple[object, ...]]) -> ExpectedObjects:
    tables = {
        str(row[0])
        for row in connection.execute(
            "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
            "WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')"
        ).fetchall()
    }
    indexes = {
        str(row[0])
        for row in connection.execute(
            "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
            "WHERE n.nspname='public' AND c.relkind IN ('i','I') "
            "AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid=c.oid)"
        ).fetchall()
    }
    constraints = {
        (str(row[0]), str(row[1]))
        for row in connection.execute(
            "SELECT c.relname, o.conname FROM pg_constraint o "
            "JOIN pg_class c ON c.oid=o.conrelid "
            "JOIN pg_namespace n ON n.oid=c.relnamespace "
            "WHERE n.nspname='public' AND o.contype IN ('p','u','f')"
        ).fetchall()
    }
    triggers = {
        (str(row[0]), str(row[1]))
        for row in connection.execute(
            "SELECT t.tgname, c.relname FROM pg_trigger t "
            "JOIN pg_class c ON c.oid=t.tgrelid "
            "JOIN pg_namespace n ON n.oid=c.relnamespace "
            "WHERE n.nspname='public' AND NOT t.tgisinternal"
        ).fetchall()
    }
    functions = {
        str(row[0])
        for row in connection.execute(
            "SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace "
            "WHERE n.nspname='public' AND NOT EXISTS ("
            "SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.deptype='e')"
        ).fetchall()
    }
    collations = {
        str(row[0])
        for row in connection.execute(
            "SELECT c.collname FROM pg_collation c JOIN pg_namespace n ON n.oid=c.collnamespace "
            "WHERE n.nspname='public'"
        ).fetchall()
    }
    return ExpectedObjects(
        frozenset(tables),
        frozenset(indexes),
        frozenset(constraints),
        frozenset(triggers),
        frozenset(functions),
        frozenset(collations),
    )


def _apply_files(connection: Connection[tuple[object, ...]], files: Sequence[SchemaFile]) -> None:
    for file in files:
        # No parameters: simple protocol accepts a whole schema file, including
        # function bodies and multiple semicolon-separated statements.
        connection.execute(file.sql, prepare=False)


def apply_schema(
    connection: Connection[tuple[object, ...]], directory: Path, *, reset: bool = False
) -> str:
    """Apply the declarative schema. Returns ``applied``, ``current`` or ``reset``.

    All state inspection and SQL executes inside one transaction. Concurrent
    runners serialize through the schema advisory lock.
    """
    files = read_schema(directory)
    expected = expected_objects(files)
    with connection.transaction():
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (SCHEMA_LOCK_KEY,))
        if reset:
            connection.execute("DROP SCHEMA IF EXISTS public CASCADE")
            connection.execute("CREATE SCHEMA public")
            _apply_files(connection, files)
            return "reset"
        actual = _actual_objects(connection)
        empty = not (
            actual.tables
            or actual.indexes
            or actual.constraints
            or actual.triggers
            or actual.functions
            or actual.collations
        )
        if empty:
            _apply_files(connection, files)
            return "applied"
        if (
            actual == expected
            and connection.execute("SELECT 1 FROM pg_extension WHERE extname='pg_trgm'").fetchone()
        ):
            return "current"
        raise SchemaError(
            "Public schema is partially initialized or differs from backend/schema; "
            "run spellbook-db reset --yes on disposable data."
        )
