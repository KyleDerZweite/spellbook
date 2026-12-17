"""Declarative schema apply/reset CLI. DATABASE_URL comes only from the environment.

Run ``spellbook-db apply`` or ``spellbook-db reset --yes``. Wheels bundle the
canonical ``backend/schema`` SQL assets; a source checkout reads them directly.
"""

import argparse
import os
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Never

import psycopg
from spellbook_core.schema import SchemaError, read_schema
from spellbook_core.schema import apply_schema as apply


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> Never:
        # argparse normally echoes rejected argument values, including a URL
        # accidentally supplied on the command line.
        self.print_usage(sys.stderr)
        self.exit(2, "Invalid database arguments; use --help.\n")


def _default_directory() -> Path:
    bundled = Path(__file__).resolve().parent / "schema"
    if any(bundled.glob("*.sql")):
        return bundled
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "backend/schema"
        if any(candidate.glob("*.sql")):
            return candidate
    raise SchemaError("Schema SQL assets were not found.")


def main(argv: Sequence[str] | None = None) -> int:
    parser = _Parser(description="Apply or explicitly reset the Spellbook PostgreSQL schema.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("apply", help="Apply the schema to an empty public schema.")
    reset = commands.add_parser("reset", help="Drop public and apply all schema files.")
    reset.add_argument("--yes", action="store_true", help="Confirm destructive reset.")
    args = parser.parse_args(argv)
    if args.command == "reset" and not args.yes:
        parser.error("reset requires --yes")
    url = os.environ.get("DATABASE_URL")
    if not url or not url.strip():
        print("Database failed: DATABASE_URL is required in the environment.", file=sys.stderr)
        return 2
    try:
        directory = _default_directory()
        read_schema(directory)
        # Dedicated connection, no pool, no environment-file loading or startup hook.
        with psycopg.connect(url, connect_timeout=10) as connection:
            result = apply(connection, directory, reset=args.command == "reset")
    except SchemaError as exc:
        print(f"Database failed: {exc}", file=sys.stderr)
        return 1
    except psycopg.Error, ValueError:
        # Driver errors can contain connection strings, SQL, data and credentials.
        print("Database failed: PostgreSQL connection or SQL execution failed.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print(
            "Database operation interrupted; inspect the schema before retrying.", file=sys.stderr
        )
        return 130
    counts = {
        "applied": "Schema applied.",
        "current": "Schema is up to date.",
        "reset": "Schema reset and applied.",
    }
    print(counts[result])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
