"""Focused OAuth 2.1 security invariants without database or network I/O."""

import asyncio
import ipaddress
import socket
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from spellbook_api.application import create_application
from spellbook_api.http.types import Configuration
from spellbook_api.oauth.security import (
    AccessTokenClaims,
    CimdFetcher,
    InvalidAccessToken,
    OAuthError,
    TokenSigner,
    normalize_scopes,
    validate_cimd_metadata,
    validate_cimd_url,
    validate_pkce_challenge,
    validate_redirect_uri,
    verify_pkce,
)

ORIGIN = "https://spellbook.example"
SECRET = "s" * 48


def test_discovery_metadata_is_derived_from_canonical_app_origin() -> None:
    with TestClient(create_application(Configuration(ORIGIN)).http) as client:
        protected = client.get("/.well-known/oauth-protected-resource")
        resource_path = client.get("/.well-known/oauth-protected-resource/mcp")
        server = client.get("/.well-known/oauth-authorization-server")

    assert protected.status_code == resource_path.status_code == server.status_code == 200
    assert (
        protected.json()
        == resource_path.json()
        == {
            "resource": f"{ORIGIN}/mcp",
            "authorization_servers": [ORIGIN],
            "scopes_supported": ["catalog:read", "inventory:read", "decks:read"],
            "bearer_methods_supported": ["header"],
        }
    )
    assert server.json() == {
        "issuer": ORIGIN,
        "authorization_endpoint": f"{ORIGIN}/oauth2/authorize",
        "token_endpoint": f"{ORIGIN}/oauth2/token",
        "revocation_endpoint": f"{ORIGIN}/oauth2/revoke",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["none"],
        "revocation_endpoint_auth_methods_supported": ["none"],
        "code_challenge_methods_supported": ["S256"],
        "authorization_response_iss_parameter_supported": True,
        "client_id_metadata_document_supported": True,
        "scopes_supported": ["catalog:read", "inventory:read", "decks:read"],
    }
    assert protected.headers["cache-control"] == "public, max-age=3600"


@pytest.mark.parametrize(
    "uri",
    [
        "https://client.example/callback",
        "https://client.example:8443/callback?x=1",
        "http://127.0.0.1:4567/callback",
        "http://localhost:3000/callback",
    ],
)
def test_redirect_uri_allows_https_and_explicit_loopback_http(uri: str) -> None:
    assert validate_redirect_uri(uri) == uri


@pytest.mark.parametrize(
    "uri",
    [
        "http://client.example/callback",
        "http://127.0.0.2:4567/callback",
        "http://[::1]:4567/callback",
        "javascript:alert(1)",
        "https://user:pass@client.example/callback",
        "https://client.example/callback#fragment",
        "https://client.example/callback\n",
        "https://client.example/bad\\path",
        "https://client.example:invalid/callback",
        "",
    ],
)
def test_redirect_uri_rejects_unsafe_targets(uri: str) -> None:
    with pytest.raises(OAuthError):
        validate_redirect_uri(uri)


def test_pkce_requires_s256_and_rejects_plain_or_missing_challenge() -> None:
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    assert validate_pkce_challenge(challenge, "S256") == challenge
    assert verify_pkce(verifier, challenge)
    assert not verify_pkce("x" * 43, challenge)
    for bad_challenge, method in (
        (challenge, "plain"),
        (challenge, None),
        (None, "S256"),
        ("short", "S256"),
    ):
        with pytest.raises(OAuthError, match="PKCE"):
            validate_pkce_challenge(bad_challenge, method)


def test_scopes_are_limited_to_supported_read_only_scopes() -> None:
    assert normalize_scopes("decks:read catalog:read decks:read") == [
        "decks:read",
        "catalog:read",
    ]
    for invalid in ("", "inventory:write", "catalog:read unknown:read", None, 42):
        with pytest.raises(OAuthError, match="scope"):
            normalize_scopes(invalid)


def test_signed_access_tokens_bind_issuer_audience_expiry_and_user() -> None:
    signer = TokenSigner(SECRET)
    now = datetime(2026, 12, 19, 12, 0, tzinfo=UTC)
    token = signer.sign_access_token(
        issuer=ORIGIN,
        audience=f"{ORIGIN}/mcp",
        user_id="account-one",
        client_id="https://client.example/client.json",
        grant_id="11111111-1111-4111-8111-111111111111",
        scopes=["catalog:read", "inventory:read"],
        issued_at=now,
        expires_at=now + timedelta(minutes=15),
    )
    claims = signer.verify_access_token(
        token, issuer=ORIGIN, audience=f"{ORIGIN}/mcp", now=now + timedelta(minutes=1)
    )
    assert isinstance(claims, AccessTokenClaims)
    assert claims.user_id == "account-one"
    assert claims.scopes == ("catalog:read", "inventory:read")
    for issuer, audience, check_now in (
        ("https://foreign.example", f"{ORIGIN}/mcp", now),
        (ORIGIN, "https://foreign.example/mcp", now),
        (ORIGIN, f"{ORIGIN}/mcp", now + timedelta(minutes=16)),
    ):
        with pytest.raises(InvalidAccessToken):
            signer.verify_access_token(token, issuer=issuer, audience=audience, now=check_now)
    header, payload, signature = token.split(".")
    tampered = f"{header}.{payload[:-1]}{'A' if payload[-1] != 'A' else 'B'}.{signature}"
    with pytest.raises(InvalidAccessToken):
        signer.verify_access_token(tampered, issuer=ORIGIN, audience=f"{ORIGIN}/mcp", now=now)


def test_cimd_url_and_metadata_validation_rejects_spoofed_or_unsafe_clients() -> None:
    url = "https://client.example/oauth/client.json"
    assert validate_cimd_url(url).hostname == "client.example"
    for invalid in (
        "http://client.example/client.json",
        "https://client.example/",
        "https://client.example",
        "https://user:pass@client.example/client.json",
        "https://client.example/client.json#fragment",
        "https://client.example/client.json\n",
    ):
        with pytest.raises(OAuthError):
            validate_cimd_url(invalid)
    metadata = {
        "client_id": url,
        "client_name": "Example Agent",
        "redirect_uris": ["https://client.example/callback", "http://127.0.0.1:7777/cb"],
        "token_endpoint_auth_method": "none",
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
    }
    parsed = validate_cimd_metadata(metadata, url)
    assert parsed.client_name == "Example Agent"
    assert parsed.redirect_uris == (
        "https://client.example/callback",
        "http://127.0.0.1:7777/cb",
    )
    for changed in (
        {**metadata, "client_id": "https://other.example/client.json"},
        {**metadata, "redirect_uris": ["http://client.example/callback"]},
        {**metadata, "client_name": ""},
        {**metadata, "token_endpoint_auth_method": "client_secret_basic"},
    ):
        with pytest.raises(OAuthError):
            validate_cimd_metadata(changed, url)


@pytest.mark.parametrize(
    "sockaddr",
    [
        "127.0.0.1",
        "::1",
        "169.254.169.254",
        "10.0.0.1",
        "192.168.1.10",
        "100.64.0.1",
        "::ffff:127.0.0.1",
        "fc00::1",
    ],
)
def test_cimd_ssrf_guard_blocks_private_loopback_link_local_and_metadata_ips(
    sockaddr: str,
) -> None:
    with (
        patch(
            "socket.getaddrinfo",
            return_value=[(socket.AF_INET6, socket.SOCK_STREAM, 0, "", (sockaddr, 443))],
        ),
        pytest.raises(OAuthError, match="non-public address"),
    ):
        asyncio.run(CimdFetcher().fetch_json("https://client.example/client.json"))


def test_cimd_fetch_requires_public_address_and_enforces_response_size_limit() -> None:
    async def public_resolver(hostname: str, port: int) -> list[ipaddress.IPv4Address]:
        return [ipaddress.IPv4Address("93.184.216.34")]

    fetcher = CimdFetcher(resolver=public_resolver, max_bytes=16)

    async def scenario() -> None:
        reader = asyncio.StreamReader()
        reader.feed_data(b"x" * 17)
        reader.feed_eof()
        with pytest.raises(OAuthError, match="too large"):
            await fetcher._read_body(reader, {})

    asyncio.run(scenario())
