"""Read-only scoped Streamable HTTP MCP tool journeys against PostgreSQL."""

import json
import os
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb
from test_oauth_postgres import (
    ORIGIN,
    FakeFetcher,
    approve_and_exchange,
    authorize_params,
    client_document,
    pkce_pair,
    register,
)

from spellbook_api.application import create_application
from spellbook_api.http.types import Configuration
from spellbook_api.oauth.security import ALL_SCOPES


@pytest.fixture
def database() -> Iterator[str]:
    value = os.getenv("TEST_DATABASE_URL")
    if not value:
        pytest.skip("Requires TEST_DATABASE_URL for PostgreSQL tests")
    yield value


def seed_catalog(connection: psycopg.Connection[Any]) -> tuple[str, str, str, tuple[Any, ...]]:
    generation, printing, canonical = str(uuid4()), str(uuid4()), str(uuid4())
    backup = connection.execute(
        "SELECT active_generation,previous_generation FROM catalog_state WHERE id=1 FOR UPDATE"
    ).fetchone()
    assert backup is not None
    connection.execute(
        "INSERT INTO catalog_generations(id,source_type,source_updated_at,document_count) "
        "VALUES (%s,'mcp-test',%s,1)",
        (generation, datetime.now(UTC)),
    )
    card: dict[str, Any] = {
        "id": printing,
        "oracle_id": canonical,
        "name": "MCP Fixture Card",
        "lang": "en",
        "released_at": "2026-01-01",
        "layout": "normal",
        "mana_cost": "{1}",
        "cmc": 1,
        "type_line": "Creature",
        "oracle_text": "",
        "colors": [],
        "color_identity": [],
        "keywords": [],
        "card_types": ["Creature"],
        "rarity": "common",
        "set_code": "mcp",
        "set_name": "MCP Test",
        "collector_number": "1",
        "image_uri": "image",
        "image_uri_small": "small",
        "is_foil_available": True,
        "is_nonfoil_available": True,
        "legalities": {"modern": "legal", "commander": "legal"},
    }
    connection.execute(
        "INSERT INTO catalog_printings(generation_id,id,oracle_id,name,normalized_name,"
        "printed_name,lang,set_code,collector_number,rarity,cmc,colors,card_types,legalities,"
        "search_name,search_text,document) VALUES (%s,%s,%s,'MCP Fixture Card',"
        "'mcp fixture card','MCP Fixture Card','en','mcp','1','common',1,%s,%s,%s,"
        "'mcp fixture card','MCP Fixture Card',%s)",
        (
            generation,
            printing,
            canonical,
            [],
            ["Creature"],
            Jsonb(card["legalities"]),
            Jsonb(card),
        ),
    )
    connection.execute("UPDATE catalog_state SET active_generation=%s WHERE id=1", (generation,))
    return generation, printing, canonical, tuple(backup)


def add_inventory(
    client: TestClient, headers: dict[str, str], printing: str, quantity: int
) -> None:
    response = client.post(
        "/api/v1/mtg/inventory",
        headers=headers,
        json={
            "requestId": str(uuid4()),
            "items": [{"catalogCardId": printing, "quantity": quantity}],
        },
    )
    assert response.status_code == 200, response.text


def create_deck(
    client: TestClient, headers: dict[str, str], printing: str, canonical: str, name: str
) -> str:
    created = client.post("/api/v1/mtg/decks", headers=headers, json={"name": name})
    assert created.status_code == 200, created.text
    deck_id = str(created.json()[-1]["id"])
    added = client.post(
        f"/api/v1/mtg/decks/{deck_id}/cards",
        headers=headers,
        json={
            "catalogCardId": printing,
            "canonicalCardId": canonical,
            "name": "MCP Fixture Card",
            "setCode": "mcp",
            "imageUri": "image",
            "quantity": 1,
            "requestId": str(uuid4()),
        },
    )
    assert added.status_code == 200, added.text
    return deck_id


def rpc(
    client: TestClient,
    token: str,
    method: str,
    params: dict[str, object] | None = None,
    *,
    identifier: int = 1,
) -> Any:
    message: dict[str, object] = {"jsonrpc": "2.0", "id": identifier, "method": method}
    if params is not None:
        message["params"] = params
    return client.post(
        "/mcp",
        headers={"Authorization": "Bearer " + token, "Accept": "application/json"},
        json=message,
    )


def tool_payload(response: Any) -> Any:
    assert response.status_code == 200, response.text
    body = response.json()
    assert "result" in body, body
    result = body["result"]
    assert isinstance(result, dict)
    text = result["content"][0]["text"]
    if result["isError"]:
        return {"isError": True, "text": text}
    return json.loads(str(text))


def test_mcp_requires_bearer_and_exposes_only_read_only_scoped_tools(database: str) -> None:
    connection = psycopg.connect(database, autocommit=True)
    generation, printing, canonical, backup = seed_catalog(connection)
    username_a = username_b = ""
    client_id = f"https://agent-{uuid4().hex[:8]}.example/client.json"
    redirect_uri = "https://agent.example/callback"
    fetcher = FakeFetcher({client_id: client_document(client_id, redirect_uri, name="MCP Agent")})
    lifetime = create_application(Configuration(ORIGIN, database_url=database))
    lifetime.http.state.resources.oauth._fetcher = fetcher
    try:
        with TestClient(lifetime.http, base_url=ORIGIN) as client:
            headers_a, username_a = register(client)
            headers_b, username_b = register(client)
            add_inventory(client, headers_a, printing, 2)
            add_inventory(client, headers_b, printing, 99)
            deck_a = create_deck(client, headers_a, printing, canonical, "Alpha Agent Deck")
            deck_b = create_deck(client, headers_b, printing, canonical, "Secret Beta Deck")

            # No Bearer token: 401 with RFC 9728 metadata and the full read scope hint.
            missing = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "initialize"})
            assert missing.status_code == 401
            assert missing.headers["www-authenticate"] == (
                f'Bearer resource_metadata="{ORIGIN}/.well-known/oauth-protected-resource", '
                f'scope="{ALL_SCOPES}"'
            )
            # Query string tokens are never accepted.
            query = client.post(
                f"/mcp?access_token={'x' * 40}",
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize"},
            )
            assert query.status_code == 400
            assert client.get("/mcp").status_code == 405

            verifier, challenge = pkce_pair()
            params = authorize_params(client_id, redirect_uri, challenge)
            catalog_tokens = approve_and_exchange(
                client, headers_a, {**params, "scope": "catalog:read"}, verifier
            )
            catalog_token = str(catalog_tokens["access_token"])

            initialized = rpc(
                client,
                catalog_token,
                "initialize",
                {
                    "protocolVersion": "2026-07-28",
                    "capabilities": {},
                    "clientInfo": {"name": "test", "version": "1"},
                },
            )
            assert initialized.status_code == 200
            assert initialized.json()["result"]["protocolVersion"] == "2026-07-28"
            assert initialized.json()["result"]["capabilities"]["tools"] == {"listChanged": False}
            notification = client.post(
                "/mcp",
                headers={"Authorization": "Bearer " + catalog_token},
                json={"jsonrpc": "2.0", "method": "notifications/initialized"},
            )
            assert notification.status_code == 202 and notification.content == b""

            listed = rpc(client, catalog_token, "tools/list")
            names = {tool["name"] for tool in listed.json()["result"]["tools"]}
            assert names == {"search_cards", "get_card"}
            searched = tool_payload(
                rpc(
                    client,
                    catalog_token,
                    "tools/call",
                    {"name": "search_cards", "arguments": {"query": "MCP Fixture"}},
                )
            )
            assert searched["hits"][0]["name"] == "MCP Fixture Card"
            card = tool_payload(
                rpc(
                    client,
                    catalog_token,
                    "tools/call",
                    {"name": "get_card", "arguments": {"printingId": printing}},
                )
            )
            assert card["id"] == printing

            # Scope enforcement happens at the resource server boundary.
            for tool_name, required in (
                ("list_inventory", "inventory:read"),
                ("get_deck", "decks:read"),
            ):
                denied = rpc(
                    client,
                    catalog_token,
                    "tools/call",
                    {"name": tool_name, "arguments": {}},
                )
                assert denied.status_code == 403, denied.text
                assert denied.headers["www-authenticate"] == (
                    'Bearer error="insufficient_scope", '
                    f'resource_metadata="{ORIGIN}/.well-known/oauth-protected-resource", '
                    f'scope="{required}"'
                )
                assert denied.json()["scope"] == required
            assert rpc(client, "not-a-jwt", "tools/list").status_code == 401

            data_tokens = approve_and_exchange(
                client,
                headers_a,
                {**params, "scope": "inventory:read decks:read", "state": "state-data"},
                verifier,
            )
            data_token = str(data_tokens["access_token"])
            data_tools = {
                tool["name"]
                for tool in rpc(client, data_token, "tools/list").json()["result"]["tools"]
            }
            assert data_tools == {
                "get_inventory_summary",
                "list_inventory",
                "list_decks",
                "get_deck",
            }
            summary = tool_payload(
                rpc(
                    client,
                    data_token,
                    "tools/call",
                    {"name": "get_inventory_summary", "arguments": {}},
                )
            )
            assert summary["totals"]["copyCount"] == 2
            inventory = tool_payload(
                rpc(
                    client,
                    data_token,
                    "tools/call",
                    {"name": "list_inventory", "arguments": {"q": "MCP Fixture"}},
                )
            )
            assert [entry["name"] for entry in inventory["entries"]] == ["MCP Fixture Card"]
            assert inventory["totals"]["copyCount"] == 2
            decks = tool_payload(
                rpc(
                    client,
                    data_token,
                    "tools/call",
                    {"name": "list_decks", "arguments": {}},
                )
            )
            assert [deck["name"] for deck in decks["items"]] == ["Alpha Agent Deck"]
            deck = tool_payload(
                rpc(
                    client,
                    data_token,
                    "tools/call",
                    {"name": "get_deck", "arguments": {"deckId": deck_a}},
                )
            )
            assert deck["decks"][0]["name"] == "Alpha Agent Deck"
            assert [card["name"] for card in deck["deckCards"]] == ["MCP Fixture Card"]
            foreign = tool_payload(
                rpc(
                    client,
                    data_token,
                    "tools/call",
                    {"name": "get_deck", "arguments": {"deckId": deck_b}},
                )
            )
            assert foreign["isError"] is True

            # Revoking an agent's grant immediately invalidates its MCP Bearer token.
            grant = client.get("/api/v1/account/oauth/grants", headers=headers_a).json()["grants"]
            data_grant_id = next(
                item["id"]
                for item in grant
                if item["clientId"] == client_id
                and set(item["scopes"]) == {"inventory:read", "decks:read"}
            )
            revoked = client.delete(
                f"/api/v1/account/oauth/grants/{data_grant_id}", headers=headers_a
            )
            assert revoked.status_code == 204
            assert rpc(client, data_token, "tools/list").status_code == 401
    finally:
        connection.execute(
            "UPDATE catalog_state SET active_generation=%s,previous_generation=%s WHERE id=1",
            backup,
        )
        if username_a:
            connection.execute("DELETE FROM user_profiles WHERE username=%s", (username_a,))
        if username_b:
            connection.execute("DELETE FROM user_profiles WHERE username=%s", (username_b,))
        connection.execute("DELETE FROM oauth_clients WHERE client_id=%s", (client_id,))
        connection.execute("DELETE FROM catalog_generations WHERE id=%s", (generation,))
        connection.close()
