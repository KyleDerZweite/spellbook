"""Production assembly exercises each integrated factory and the account dashboard."""

import asyncio
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from http_helpers import operations
from spellbook_core.mtg.profile import SUMMARY_RANGE_MESSAGE, SummaryRangeError
from test_auth_account import ACTOR, ORIGIN, TOKEN

from spellbook_api.application import ApplicationResources, create_application
from spellbook_api.http.mtg.routes_catalog import create_catalog_routes
from spellbook_api.http.mtg.routes_decks import create_deck_routes
from spellbook_api.http.mtg.routes_inventory import create_inventory_routes
from spellbook_api.http.mtg.routes_scan import create_scan_routes
from spellbook_api.http.mtg.routes_valuation import create_valuation_routes
from spellbook_api.http.types import Configuration


@pytest.mark.parametrize("timezone", ["UTC", "America/New_York", " Europe/Berlin ", ""])
def test_value_calendar_configuration_is_normalized_before_resource_construction(
    timezone: str,
) -> None:
    config = Configuration.from_environment(
        {"APP_ORIGIN": ORIGIN, "VALUE_HISTORY_TIMEZONE": timezone}
    )
    assert config.value_history_timezone == (timezone.strip() or "Europe/Berlin")
    with pytest.raises(ValueError, match="VALUE_HISTORY_TIMEZONE"):
        Configuration(ORIGIN, value_history_timezone="invalid-zone")


def test_production_assembly_registers_and_dispatches_all_integrated_factories(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lifetime = create_application(
        Configuration(
            ORIGIN, database_url="postgresql://localhost/unused", value_history_timezone="UTC"
        )
    )
    resources: ApplicationResources = lifetime.http.state.resources
    installed = operations(lifetime.http)
    for routes, expected in (
        (create_inventory_routes(resources.auth, resources.inventory, ORIGIN), 17),
        (create_deck_routes(resources.auth, resources.decks, ORIGIN), 22),
        (create_catalog_routes(resources.catalog), 4),
        (create_valuation_routes(resources.auth, resources.valuation, ORIGIN), 5),
        (create_scan_routes(resources.auth, resources.scan, ORIGIN), 6),
    ):
        assert len(operations(routes)) == expected
        assert operations(routes) <= installed
    assert ("GET", "/api/v1/mtg/dashboard") in installed
    assert ("POST", "/api/v1/mtg/commands") in installed
    assert resources.decks.valuation is resources.valuation
    assert resources.scan._inventory is resources.inventory
    assert resources.scan._worker is resources.scan_worker
    assert resources.dashboard._values is resources.inventory_values
    assert resources.inventory_values.valuation is resources.valuation
    assert resources.inventory_values.timezone == resources.valuation.timezone == "UTC"
    monkeypatch.setattr(
        resources.auth,
        "validate_session",
        AsyncMock(side_effect=lambda token: ACTOR if token == TOKEN else None),
    )
    catalog = AsyncMock(return_value={"catalog": True})
    groups = AsyncMock(
        return_value={"kind": "Page", "revision": "1", "groupPage": [], "groupCount": 0}
    )
    prices = AsyncMock(return_value={"prices": True})
    dashboard = AsyncMock(return_value={"summary": True})
    scans = AsyncMock(return_value=[])
    monkeypatch.setattr(resources.catalog, "search_catalog_request", catalog)
    monkeypatch.setattr(resources.inventory, "page", groups)
    monkeypatch.setattr(resources.valuation, "printing_references", prices)
    monkeypatch.setattr(resources.dashboard, "get", dashboard)
    monkeypatch.setattr(resources.scan, "list_sessions", scans)
    client = TestClient(lifetime.http)
    try:
        assert client.get("/api/v1/mtg/catalog/search?q=Test").json() == {"catalog": True}
        headers = {"Authorization": "Bearer " + TOKEN}
        assert client.get("/api/v1/mtg/inventory/groups", headers=headers).json() == {
            "revision": "1",
            "groups": [],
            "count": 0,
        }
        response = client.get(
            "/api/v1/mtg/prices?printingId=11111111-1111-4111-8111-111111111111&finish=foil"
        )
        assert response.json() == {"prices": True}
        response = client.get("/api/v1/mtg/dashboard", headers=headers)
        assert response.json() == {"summary": True}
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["x-robots-tag"] == "noindex, nofollow"
        dashboard.assert_awaited_once_with(ACTOR)
        response = client.get("/api/v1/mtg/scan/sessions", headers=headers)
        assert response.status_code == 200 and response.json() == {"sessions": []}
        assert response.headers["cache-control"] == "no-store"
        scans.assert_awaited_once_with(ACTOR)
        for path in (
            "/api/v1/mtg/category-definitions",
            "/api/v1/mtg/deck-library/categories",
            "/api/v1/mtg/decks/11111111-1111-4111-8111-111111111111/categories",
        ):
            assert client.get(path, headers=headers).status_code == 404

        assert client.head("/api/v1/mtg/dashboard", headers=headers).content == b""
        options = client.options("/api/v1/mtg/dashboard")
        assert options.status_code == 405 and options.headers["allow"] == "GET"
        assert client.post("/api/v1/mtg/dashboard", headers=headers).status_code == 405
        assert client.get("/api/v1/mtg/dashboard").status_code == 401
        assert (
            client.get(
                "/api/v1/mtg/dashboard", headers={**headers, "Origin": "https://foreign.example"}
            ).status_code
            == 200
        )
        dashboard.side_effect = SummaryRangeError()
        failure = client.get("/api/v1/mtg/dashboard", headers=headers)
        assert failure.status_code == 503
        assert failure.json() == {
            "status": 503,
            "kind": "SummaryOutOfRange",
            "message": SUMMARY_RANGE_MESSAGE,
        }
        assert failure.headers["cache-control"] == "no-store"
        catalog.assert_awaited_once()
        groups.assert_awaited_once()
        prices.assert_awaited_once()
    finally:
        client.close()
        asyncio.run(lifetime.close())


def test_dashboard_range_error_matches_specialized_openapi_schema() -> None:
    import json
    from pathlib import Path

    from spellbook_api.http.errors import error_response

    response = error_response(SummaryRangeError())
    body = json.loads(bytes(response.body))
    schema = json.loads(
        (Path(__file__).resolve().parents[3] / "contracts/openapi.json").read_text()
    )
    reference = schema["paths"]["/api/v1/mtg/dashboard"]["get"]["responses"]["503"]["content"][
        "application/json"
    ]["schema"]["$ref"]
    assert reference == "#/components/schemas/SummaryOutOfRangeResponse"
    definition = schema["components"]["schemas"]["SummaryOutOfRangeResponse"]
    assert definition["additionalProperties"] is False
    assert set(body) == set(definition["required"]) == set(definition["properties"])
    for name, property_schema in definition["properties"].items():
        assert body[name] == property_schema["const"]


def test_scan_environment_does_not_require_s3_and_discovery_constructs_no_worker(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from spellbook_api import application

    config = Configuration.from_environment(
        {
            "APP_ORIGIN": ORIGIN,
            "SCAN_WORKER_URL": "http://retained-worker:8087",
        }
    )
    assert config.scan_worker_url == "http://retained-worker:8087"
    defaults = Configuration(ORIGIN)
    assert defaults.scan_worker_url == "http://scan-worker:8080"

    def forbidden(*args: object, **kwargs: object) -> None:
        pytest.fail("Discovery must not construct Scan IO adapters")

    monkeypatch.setattr(application, "HttpScanWorker", forbidden)
    lifetime = create_application(config)
    with TestClient(lifetime.http) as client:
        assert client.get("/openapi.json").status_code == 200
        assert client.get("/api/v1/mtg/scan/sessions").status_code == 404
    asyncio.run(lifetime.close())


def test_complete_registry_matches_only_openapi_and_discovery() -> None:
    import json
    from pathlib import Path

    lifetime = create_application(
        Configuration(ORIGIN, database_url="postgresql://localhost/unused")
    )
    try:
        schema = json.loads(
            (Path(__file__).resolve().parents[3] / "contracts/openapi.json").read_text()
        )
        expected = {
            (method.upper(), path)
            for path, item in schema["paths"].items()
            if path.startswith("/api/")
            for method in item
            if method in {"get", "post", "put", "patch", "delete"}
        }
        actual = operations(lifetime.http)
        protocol = {
            ("GET", "/.well-known/oauth-protected-resource"),
            ("GET", "/.well-known/oauth-protected-resource/mcp"),
            ("GET", "/.well-known/oauth-authorization-server"),
            ("GET", "/oauth2/authorize"),
            ("POST", "/oauth2/authorize"),
            ("POST", "/oauth2/token"),
            ("POST", "/oauth2/revoke"),
            ("POST", "/mcp"),
        }
        assert actual == expected | protocol | {("GET", "/openapi.json")}
    finally:
        asyncio.run(lifetime.close())


def test_composed_value_literals_and_inventory_detail_dispatch_to_their_owners(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from types import SimpleNamespace

    from test_auth_account import ACTOR, TOKEN

    values = SimpleNamespace(
        current=AsyncMock(return_value={"owner": "current-value"}),
        history=AsyncMock(return_value={"owner": "value-history"}),
    )
    monkeypatch.setattr(
        "spellbook_api.http.mtg.routes_valuation.create_inventory_values", lambda *a, **kw: values
    )
    lifetime = create_application(
        Configuration(ORIGIN, database_url="postgresql://localhost/unused")
    )
    resources = lifetime.http.state.resources
    monkeypatch.setattr(resources.auth, "validate_session", AsyncMock(return_value=ACTOR))
    detail = AsyncMock(return_value={"owner": "inventory-detail"})
    monkeypatch.setattr(resources.inventory, "get_entry", detail)
    entry = "11111111-1111-4111-8111-111111111111"
    client = TestClient(lifetime.http, headers={"Authorization": "Bearer " + TOKEN})
    try:
        for suffix, owner in (
            ("value", "current-value"),
            ("value-history", "value-history"),
            (entry, "inventory-detail"),
        ):
            response = client.get("/api/v1/mtg/inventory/" + suffix)
            assert response.status_code == 200 and response.json() == {"owner": owner}
        values.current.assert_awaited_once_with(ACTOR)
        values.history.assert_awaited_once_with(ACTOR, {})
        detail.assert_awaited_once_with(ACTOR, entry)
    finally:
        client.close()
        asyncio.run(lifetime.close())
