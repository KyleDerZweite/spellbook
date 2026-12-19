"""OAuth 2.1 PKCE, CIMD, rotation, revocation and grant HTTP journeys on PostgreSQL."""

import base64
import hashlib
import json
import os
from collections.abc import Iterator
from typing import Any
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient

from spellbook_api.application import create_application
from spellbook_api.http.types import Configuration
from spellbook_api.oauth.security import CimdFetcher

ORIGIN = "http://127.0.0.1:5191"
PASSWORD = "oauth-fixture-password"


class FakeFetcher(CimdFetcher):
    def __init__(self, documents: dict[str, dict[str, object]] | None = None) -> None:
        super().__init__()
        self.documents = documents or {}
        self.calls: list[str] = []

    async def fetch_json(self, client_id: str) -> dict[str, object]:
        self.calls.append(client_id)
        if client_id not in self.documents:
            raise AssertionError(f"Unexpected CIMD fetch: {client_id}")
        return self.documents[client_id]


@pytest.fixture
def database() -> Iterator[str]:
    value = os.getenv("TEST_DATABASE_URL")
    if not value:
        pytest.skip("Requires TEST_DATABASE_URL for PostgreSQL tests")
    yield value


def pkce_pair() -> tuple[str, str]:
    verifier = "verifier-" + "a" * 50
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def jwt_payload(token: str) -> dict[str, Any]:
    payload = token.split(".")[1]
    value: Any = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    assert isinstance(value, dict)
    return value


def redirect_query(location: str) -> dict[str, str]:
    split = urlsplit(location)
    return {key: values[-1] for key, values in parse_qs(split.query).items()}


def register(client: TestClient) -> tuple[dict[str, str], str]:
    username = "oauth_" + uuid4().hex[:8]
    response = client.post(
        "/api/v1/auth/register", json={"username": username, "password": PASSWORD}
    )
    assert response.status_code == 201, response.text
    body = response.json()
    return {"Authorization": "Bearer " + str(body["token"])}, username


def client_document(client_id: str, redirect_uri: str, name: str = "Test Agent") -> dict[str, Any]:
    return {
        "client_id": client_id,
        "client_name": name,
        "redirect_uris": [redirect_uri],
        "token_endpoint_auth_method": "none",
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
    }


def authorize_params(
    client_id: str,
    redirect_uri: str,
    challenge: str,
    *,
    scope: str = "catalog:read inventory:read decks:read",
    state: str = "state-123",
    resource: str | None = None,
) -> dict[str, str]:
    return {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": scope,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "resource": resource or f"{ORIGIN}/mcp",
    }


def approve(
    client: TestClient, headers: dict[str, str], params: dict[str, str]
) -> tuple[str, str]:
    preview = client.get(
        "/oauth2/authorize",
        params=params,
        headers={**headers, "Accept": "application/json"},
    )
    assert preview.status_code == 200, preview.text
    consent = preview.json()
    assert consent["kind"] == "Consent", consent
    assert consent["client"]["redirectHost"] == "agent.example"
    assert consent["client"]["name"]
    assert consent["scopes"] == params["scope"].split()
    decision = client.post(
        "/oauth2/authorize",
        json={**params, "decision": "approve", "review": consent["review"]},
        headers=headers,
    )
    assert decision.status_code == 200, decision.text
    location = decision.json()["redirectTo"]
    parts = urlsplit(location)
    assert parts.netloc == "agent.example" and parts.path == "/callback"
    query = redirect_query(location)
    assert query["state"] == params["state"] and query["iss"] == ORIGIN
    return query["code"], str(consent["review"])


def exchange_code(client: TestClient, params: dict[str, str], code: str, verifier: str) -> Any:
    return client.post(
        "/oauth2/token",
        data={
            "grant_type": "authorization_code",
            "code": code,
            "client_id": params["client_id"],
            "redirect_uri": params["redirect_uri"],
            "code_verifier": verifier,
        },
    )


def approve_and_exchange(
    client: TestClient, headers: dict[str, str], params: dict[str, str], verifier: str
) -> dict[str, Any]:
    code, _review = approve(client, headers, params)
    token = exchange_code(client, params, code, verifier)
    assert token.status_code == 200, token.text
    assert token.headers["cache-control"] == "no-store"
    assert token.headers["pragma"] == "no-cache"
    body: dict[str, Any] = token.json()
    assert body["token_type"] == "Bearer" and body["expires_in"] == 900
    assert body["scope"] == params["scope"]
    return body


def account_id(client: TestClient, headers: dict[str, str]) -> str:
    response = client.get("/api/v1/auth/session", headers=headers)
    assert response.status_code == 200
    return str(response.json()["user"]["accountId"])


def test_authorization_rejects_unsafe_clients_redirects_pkce_and_resources(
    database: str,
) -> None:
    username = ""
    client_id = f"https://agent-{uuid4().hex[:8]}.example/client.json"
    redirect_uri = "https://agent.example/callback"
    fetcher = FakeFetcher({client_id: client_document(client_id, redirect_uri)})
    lifetime = create_application(Configuration(ORIGIN, database_url=database))
    resources = lifetime.http.state.resources
    resources.oauth._fetcher = fetcher
    connection = psycopg.connect(database, autocommit=True)
    try:
        with TestClient(lifetime.http, base_url=ORIGIN) as client:
            headers, username = register(client)
            _verifier, challenge = pkce_pair()
            base = authorize_params(client_id, redirect_uri, challenge)
            for change, error in (
                ({"code_challenge_method": "plain"}, "invalid_request"),
                ({"code_challenge": None, "code_challenge_method": "S256"}, "invalid_request"),
                ({"resource": f"{ORIGIN}/other"}, "invalid_target"),
                ({"scope": "inventory:write"}, "invalid_scope"),
            ):
                params = {**base, **change}
                response = client.get(
                    "/oauth2/authorize",
                    params={k: v for k, v in params.items() if v is not None},
                    headers={**headers, "Accept": "application/json"},
                )
                assert response.status_code == 200, response.text
                redirect = redirect_query(response.json()["redirectTo"])
                assert redirect["error"] == error
                assert redirect["iss"] == ORIGIN and redirect["state"] == "state-123"
            wrong_redirect = client.get(
                "/oauth2/authorize",
                params={**base, "redirect_uri": "https://evil.example/callback"},
                headers={**headers, "Accept": "application/json"},
            )
            assert wrong_redirect.status_code == 400
            assert wrong_redirect.json()["error"] == "invalid_request"
            preview = client.get(
                "/oauth2/authorize",
                params=base,
                headers={**headers, "Accept": "application/json"},
            )
            consent = preview.json()
            assert consent["kind"] == "Consent"
            denied = client.post(
                "/oauth2/authorize",
                json={**base, "decision": "deny", "review": consent["review"]},
                headers=headers,
            )
            assert denied.status_code == 200
            denied_redirect = redirect_query(denied.json()["redirectTo"])
            assert denied_redirect["error"] == "access_denied"
            assert denied_redirect["iss"] == ORIGIN and denied_redirect["state"] == "state-123"
            fetcher.documents[client_id] = {
                **client_document(client_id, redirect_uri),
                "client_id": "https://spoofed.example/client.json",
            }
            connection.execute(
                "UPDATE oauth_clients SET metadata_fetched_at=now()-interval '2 hours' "
                "WHERE client_id=%s",
                (client_id,),
            )
            mismatch = client.get(
                "/oauth2/authorize",
                params=base,
                headers={**headers, "Accept": "application/json"},
            )
            assert mismatch.status_code == 400
            assert mismatch.json()["error"] == "invalid_client"
            assert client.get("/api/v1/account/oauth/grants", headers=headers).json() == {
                "grants": []
            }
    finally:
        connection.execute("DELETE FROM user_profiles WHERE username=%s", (username,))
        connection.execute("DELETE FROM oauth_clients WHERE client_id=%s", (client_id,))
        connection.close()


def test_pkce_code_exchange_rotation_reuse_isolation_and_revocation(database: str) -> None:
    username = username_other = ""
    client_id = f"https://agent-{uuid4().hex[:8]}.example/client.json"
    redirect_uri = "https://agent.example/callback"
    fetcher = FakeFetcher({client_id: client_document(client_id, redirect_uri)})
    lifetime = create_application(Configuration(ORIGIN, database_url=database))
    resources = lifetime.http.state.resources
    resources.oauth._fetcher = fetcher
    connection = psycopg.connect(database, autocommit=True)
    try:
        with TestClient(lifetime.http, base_url=ORIGIN) as client:
            headers, username = register(client)
            other_headers, username_other = register(client)
            verifier, challenge = pkce_pair()
            params = authorize_params(client_id, redirect_uri, challenge)

            code, _ = approve(client, headers, params)
            bad = exchange_code(client, params, code, "wrong-" + "b" * 49)
            assert bad.status_code == 400 and bad.json()["error"] == "invalid_grant"

            tokens = approve_and_exchange(
                client, headers, {**params, "state": "state-2"}, verifier
            )
            claims = jwt_payload(tokens["access_token"])
            assert claims["iss"] == ORIGIN and claims["aud"] == f"{ORIGIN}/mcp"
            assert claims["scope"] == "catalog:read inventory:read decks:read"
            assert claims["user_id"] == account_id(client, headers)
            assert claims["exp"] - claims["iat"] == 900

            grants = client.get("/api/v1/account/oauth/grants", headers=headers).json()["grants"]
            assert len(grants) == 1
            assert grants[0]["clientId"] == client_id
            assert grants[0]["clientName"] == "Test Agent"
            assert grants[0]["scopes"] == ["catalog:read", "inventory:read", "decks:read"]
            assert grants[0]["lastUsedAt"] is not None
            grant_id = grants[0]["id"]
            assert client.get("/api/v1/account/oauth/grants", headers=other_headers).json() == {
                "grants": []
            }
            assert (
                client.delete(
                    f"/api/v1/account/oauth/grants/{grant_id}", headers=other_headers
                ).status_code
                == 404
            )

            rotated = client.post(
                "/oauth2/token",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": tokens["refresh_token"],
                    "client_id": client_id,
                },
            )
            assert rotated.status_code == 200, rotated.text
            replacement = rotated.json()
            assert replacement["refresh_token"] != tokens["refresh_token"]
            assert replacement["access_token"] != tokens["access_token"]
            reused = client.post(
                "/oauth2/token",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": tokens["refresh_token"],
                    "client_id": client_id,
                },
            )
            assert reused.status_code == 400 and reused.json()["error"] == "invalid_grant"
            after_reuse = client.post(
                "/oauth2/token",
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": replacement["refresh_token"],
                    "client_id": client_id,
                },
            )
            assert (
                after_reuse.status_code == 400 and after_reuse.json()["error"] == "invalid_grant"
            )
            assert client.get("/api/v1/account/oauth/grants", headers=headers).json() == {
                "grants": []
            }

            code, _ = approve(client, headers, {**params, "state": "state-3"})
            first = exchange_code(client, params, code, verifier)
            assert first.status_code == 200, first.text
            replay = exchange_code(client, params, code, verifier)
            assert replay.status_code == 400 and replay.json()["error"] == "invalid_grant"
            assert (
                client.post(
                    "/oauth2/token",
                    data={
                        "grant_type": "refresh_token",
                        "refresh_token": first.json()["refresh_token"],
                        "client_id": client_id,
                    },
                ).status_code
                == 400
            )

            grant_tokens = approve_and_exchange(
                client, headers, {**params, "state": "state-4"}, verifier
            )
            revoked = client.post(
                "/oauth2/revoke",
                data={
                    "token": grant_tokens["access_token"],
                    "token_type_hint": "access_token",
                    "client_id": client_id,
                },
            )
            assert revoked.status_code == 200 and revoked.content == b""
            assert client.get("/api/v1/account/oauth/grants", headers=headers).json() == {
                "grants": []
            }
            assert (
                client.post(
                    "/oauth2/token",
                    data={
                        "grant_type": "refresh_token",
                        "refresh_token": grant_tokens["refresh_token"],
                        "client_id": client_id,
                    },
                ).status_code
                == 400
            )

            remaining = approve_and_exchange(
                client, headers, {**params, "state": "state-5"}, verifier
            )
            grant_id = client.get("/api/v1/account/oauth/grants", headers=headers).json()[
                "grants"
            ][0]["id"]
            revoked_grant = client.delete(
                f"/api/v1/account/oauth/grants/{grant_id}", headers=headers
            )
            assert revoked_grant.status_code == 204 and revoked_grant.content == b""
            assert client.get("/api/v1/account/oauth/grants", headers=headers).json() == {
                "grants": []
            }
            assert (
                client.post(
                    "/oauth2/token",
                    data={
                        "grant_type": "refresh_token",
                        "refresh_token": remaining["refresh_token"],
                        "client_id": client_id,
                    },
                ).status_code
                == 400
            )
            assert (
                client.delete(
                    "/api/v1/account/oauth/grants/not-a-uuid", headers=headers
                ).status_code
                == 404
            )
    finally:
        connection.execute("DELETE FROM user_profiles WHERE username=%s", (username,))
        connection.execute("DELETE FROM user_profiles WHERE username=%s", (username_other,))
        connection.execute("DELETE FROM oauth_clients WHERE client_id=%s", (client_id,))
        connection.close()


def test_pre_registered_client_uses_database_metadata_without_cimd_fetch(database: str) -> None:
    username = ""
    client_id = "pre-registered-" + uuid4().hex[:8]
    redirect_uri = "http://127.0.0.1:43210/callback"
    fetcher = FakeFetcher()
    connection = psycopg.connect(database, autocommit=True)
    connection.execute(
        "INSERT INTO oauth_clients(client_id,client_name,redirect_uris,is_cimd) "
        "VALUES (%s,'Pre-registered Agent',%s,false)",
        (client_id, [redirect_uri]),
    )
    lifetime = create_application(Configuration(ORIGIN, database_url=database))
    resources = lifetime.http.state.resources
    resources.oauth._fetcher = fetcher
    try:
        with TestClient(lifetime.http, base_url=ORIGIN) as client:
            headers, username = register(client)
            _verifier, challenge = pkce_pair()
            params = authorize_params(client_id, redirect_uri, challenge)
            response = client.get(
                "/oauth2/authorize",
                params=params,
                headers={**headers, "Accept": "application/json"},
            )
            assert response.status_code == 200, response.text
            preview = response.json()
            assert preview["kind"] == "Consent"
            assert preview["client"]["name"] == "Pre-registered Agent"
            assert preview["client"]["redirectHost"] == "127.0.0.1:43210"
            assert fetcher.calls == []
    finally:
        connection.execute("DELETE FROM user_profiles WHERE username=%s", (username,))
        connection.execute("DELETE FROM oauth_clients WHERE client_id=%s", (client_id,))
        connection.close()
