"""CLI configuration and error checks. These tests never connect to PostgreSQL."""

from pathlib import Path

import psycopg
import pytest

from spellbook_api import db as cli


def test_missing_url(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["apply"]) == 2
    assert "DATABASE_URL is required" in capsys.readouterr().err


def test_reset_requires_confirmation() -> None:
    with pytest.raises(SystemExit) as error:
        cli.main(["reset"])
    assert error.value.code == 2


@pytest.mark.parametrize("error", [psycopg.OperationalError, psycopg.ProgrammingError, ValueError])
def test_driver_details_redacted(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], error: type[Exception]
) -> None:
    secret = "postgresql://someone:private-password@private-host/private-db"
    monkeypatch.setenv("DATABASE_URL", secret)

    def connect(*args: object, **kwargs: object) -> None:
        raise error(secret)

    monkeypatch.setattr(psycopg, "connect", connect)
    assert cli.main(["apply"]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert "PostgreSQL connection or SQL execution failed" in captured.err
    assert "private" not in captured.err


def test_missing_schema_assets(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://fixture/unused")
    monkeypatch.setattr(cli, "_default_directory", lambda: tmp_path)
    assert cli.main(["apply"]) == 1
    assert "No schema SQL files found" in capsys.readouterr().err
