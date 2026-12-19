"""OAuth 2.1 protocol validation, signed access tokens and CIMD SSRF protection."""

import asyncio
import base64
import contextlib
import hashlib
import hmac
import ipaddress
import json
import re
import secrets
import ssl
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import SplitResult, parse_qsl, urlencode, urlsplit, urlunsplit

SUPPORTED_SCOPES = ("catalog:read", "inventory:read", "decks:read")
ALL_SCOPES = " ".join(SUPPORTED_SCOPES)
AUTHORIZATION_CODE_LIFETIME = timedelta(minutes=5)
ACCESS_TOKEN_LIFETIME = timedelta(minutes=15)
REFRESH_TOKEN_LIFETIME = timedelta(days=30)
CIMD_CACHE_LIFETIME = timedelta(hours=1)
CIMD_TIMEOUT_SECONDS = 5.0
CIMD_MAX_BYTES = 64 * 1024
CIMD_HEADER_MAX_BYTES = 8 * 1024
CLIENT_NAME_MAX_LENGTH = 200
CLIENT_ID_MAX_LENGTH = 2048
STATE_MAX_LENGTH = 1024
MAX_REDIRECT_URIS = 10

_PKCE_CHALLENGE = re.compile(r"[A-Za-z0-9_-]{43,128}", re.ASCII)
_PKCE_VERIFIER = re.compile(r"[A-Za-z0-9._~-]{43,128}", re.ASCII)
_B64URL = re.compile(r"[A-Za-z0-9_-]+", re.ASCII)


class OAuthError(Exception):
    def __init__(self, error: str, description: str, status_code: int = 400):
        self.error = error
        self.description = description
        self.status_code = status_code
        super().__init__(description)


class InvalidAccessToken(Exception):
    pass


class OAuthGrantNotFoundError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class ClientMetadata:
    client_id: str
    client_name: str
    redirect_uris: tuple[str, ...]
    client_uri: str | None = None
    logo_uri: str | None = None


@dataclass(frozen=True, slots=True)
class AccessTokenClaims:
    user_id: str
    client_id: str
    grant_id: str
    scopes: tuple[str, ...]
    audience: str
    issued_at: datetime
    expires_at: datetime
    jti: str


def utc_now() -> datetime:
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


def hash_secret(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def normalize_scopes(value: object) -> list[str]:
    if not isinstance(value, str):
        raise OAuthError("invalid_scope", "scope must be a space-separated string")
    items = value.split()
    if not items:
        raise OAuthError("invalid_scope", "At least one read-only scope is required")
    if len(items) > len(SUPPORTED_SCOPES) or any(item not in SUPPORTED_SCOPES for item in items):
        raise OAuthError("invalid_scope", "Only read-only Spellbook scopes are supported")
    return list(dict.fromkeys(items))


def normalize_scope_list(value: object) -> list[str] | None:
    if not isinstance(value, list) or not value:
        return None
    if len(value) > len(SUPPORTED_SCOPES) or any(item not in SUPPORTED_SCOPES for item in value):
        return None
    return list(dict.fromkeys(str(item) for item in value))


def validate_redirect_uri(value: object) -> str:
    if not isinstance(value, str) or not 1 <= len(value) <= 2048:
        raise OAuthError("invalid_redirect_uri", "Invalid redirect URI")
    if any(ord(character) <= 0x20 or ord(character) == 0x7F for character in value):
        raise OAuthError("invalid_redirect_uri", "Invalid redirect URI")
    if "\\" in value:
        raise OAuthError("invalid_redirect_uri", "Invalid redirect URI")
    parts = urlsplit(value)
    if parts.scheme not in {"https", "http"} or not parts.hostname:
        raise OAuthError("invalid_redirect_uri", "Redirect URIs must use HTTPS or loopback HTTP")
    if parts.username is not None or parts.password is not None or parts.fragment:
        raise OAuthError(
            "invalid_redirect_uri", "Redirect URIs cannot contain credentials or fragments"
        )
    if parts.scheme == "http" and parts.hostname.lower() not in {"127.0.0.1", "localhost"}:
        raise OAuthError(
            "invalid_redirect_uri", "HTTP redirect URIs are allowed only for loopback"
        )
    try:
        port = parts.port
    except ValueError:
        raise OAuthError("invalid_redirect_uri", "Invalid redirect URI port") from None
    if port is not None and not 1 <= port <= 65535:
        raise OAuthError("invalid_redirect_uri", "Invalid redirect URI port")
    return value


def redirect_host(uri: str) -> str:
    parts = urlsplit(uri)
    host = (parts.hostname or "").lower()
    try:
        port = parts.port
    except ValueError:
        return host
    return host if port is None else f"{host}:{port}"


def validate_pkce_challenge(challenge: object, method: object) -> str:
    if method != "S256":
        raise OAuthError("invalid_request", "PKCE code_challenge_method must be S256")
    if not isinstance(challenge, str) or not _PKCE_CHALLENGE.fullmatch(challenge):
        raise OAuthError("invalid_request", "PKCE code_challenge must be a valid S256 challenge")
    return challenge


def verify_pkce(verifier: object, challenge: str) -> bool:
    if not isinstance(verifier, str) or not _PKCE_VERIFIER.fullmatch(verifier):
        return False
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    computed = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return hmac.compare_digest(computed, challenge)


def _has_control(value: str) -> bool:
    return any(ord(character) < 0x20 or ord(character) == 0x7F for character in value)


def validate_cimd_url(client_id: object) -> SplitResult:
    if not isinstance(client_id, str) or not 1 <= len(client_id) <= CLIENT_ID_MAX_LENGTH:
        raise OAuthError("invalid_client", "Invalid client_id metadata URL")
    if _has_control(client_id) or "\\" in client_id:
        raise OAuthError("invalid_client", "Invalid client_id metadata URL")
    parts = urlsplit(client_id)
    if parts.scheme != "https" or not parts.hostname:
        raise OAuthError("invalid_client", "Client metadata URLs must use HTTPS")
    if parts.username is not None or parts.password is not None or parts.fragment:
        raise OAuthError("invalid_client", "Invalid client_id metadata URL")
    if parts.path in {"", "/"} or "%" in parts.hostname:
        raise OAuthError("invalid_client", "Client metadata URL must include a path")
    try:
        port = parts.port
    except ValueError:
        raise OAuthError("invalid_client", "Invalid client metadata URL port") from None
    if port is not None and not 1 <= port <= 65535:
        raise OAuthError("invalid_client", "Invalid client metadata URL port")
    return parts


def is_cimd_client_id(client_id: object) -> bool:
    try:
        validate_cimd_url(client_id)
    except OAuthError:
        return False
    return True


def _optional_https_url(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str) or not 1 <= len(value) <= 2048 or _has_control(value):
        raise OAuthError("invalid_client", "Client metadata contains an invalid URL")
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
        raise OAuthError("invalid_client", "Client metadata URLs must use HTTPS")
    return value


def validate_cimd_metadata(document: object, requested_client_id: str) -> ClientMetadata:
    if not isinstance(document, dict):
        raise OAuthError("invalid_client", "Client metadata must be a JSON object")
    if document.get("client_id") != requested_client_id:
        raise OAuthError("invalid_client", "Client metadata client_id does not match the request")
    name = document.get("client_name")
    if not isinstance(name, str):
        raise OAuthError("invalid_client", "Client metadata requires a client_name")
    name = name.strip()
    if not 1 <= len(name) <= CLIENT_NAME_MAX_LENGTH or _has_control(name):
        raise OAuthError("invalid_client", "Client metadata contains an invalid client_name")
    raw_uris = document.get("redirect_uris")
    if (
        not isinstance(raw_uris, list)
        or not 1 <= len(raw_uris) <= MAX_REDIRECT_URIS
        or any(not isinstance(uri, str) for uri in raw_uris)
    ):
        raise OAuthError("invalid_client", "Client metadata requires 1 to 10 redirect_uris")
    try:
        validated = list(dict.fromkeys(validate_redirect_uri(uri) for uri in raw_uris))
    except OAuthError:
        raise OAuthError(
            "invalid_client", "Client metadata contains an invalid redirect URI"
        ) from None
    if document.get("token_endpoint_auth_method") not in {None, "none"}:
        raise OAuthError("invalid_client", "Only public OAuth clients are supported")
    grant_types = document.get("grant_types")
    if grant_types is not None and (
        not isinstance(grant_types, list) or "authorization_code" not in grant_types
    ):
        raise OAuthError("invalid_client", "Client metadata must allow authorization_code grants")
    response_types = document.get("response_types")
    if response_types is not None and (
        not isinstance(response_types, list) or "code" not in response_types
    ):
        raise OAuthError("invalid_client", "Client metadata must allow the code response type")
    return ClientMetadata(
        client_id=requested_client_id,
        client_name=name,
        redirect_uris=tuple(validated),
        client_uri=_optional_https_url(document.get("client_uri")),
        logo_uri=_optional_https_url(document.get("logo_uri")),
    )


def is_forbidden_address(address: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped is not None:
        address = address.ipv4_mapped
    return (
        not address.is_global
        or address.is_private
        or address.is_loopback
        or address.is_link_local
        or address.is_multicast
        or address.is_reserved
        or address.is_unspecified
    )


type Address = ipaddress.IPv4Address | ipaddress.IPv6Address
type Resolver = Callable[[str, int], Awaitable[Sequence[Address]]]


async def resolve_public_addresses(hostname: str, port: int) -> list[Address]:
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(
            hostname, port, type=0, proto=0, flags=0
        )
    except OSError:
        raise OAuthError("invalid_client", "Unable to resolve client metadata host") from None
    addresses: list[Address] = []
    for _family, _type, _proto, _canonname, sockaddr in infos:
        raw = str(sockaddr[0]).split("%", 1)[0]
        try:
            address = ipaddress.ip_address(raw)
        except ValueError:
            raise OAuthError("invalid_client", "Invalid client metadata host address") from None
        if is_forbidden_address(address):
            raise OAuthError(
                "invalid_client", "Client metadata URL resolves to a non-public address"
            )
        if address not in addresses:
            addresses.append(address)
    if not addresses:
        raise OAuthError("invalid_client", "Unable to resolve client metadata host")
    return addresses


def _strict_json_object(data: bytes) -> dict[str, object]:
    def invalid_constant(value: str) -> object:
        raise ValueError(f"Invalid JSON constant: {value}")

    value = json.loads(data.decode("utf-8"), parse_constant=invalid_constant)
    if not isinstance(value, dict):
        raise ValueError("JSON value must be an object")
    return value


class CimdFetcher:
    """Fetch a CIMD document from a DNS-pinned public HTTPS address."""

    def __init__(
        self,
        *,
        resolver: Resolver = resolve_public_addresses,
        timeout: float = CIMD_TIMEOUT_SECONDS,
        max_bytes: int = CIMD_MAX_BYTES,
    ) -> None:
        self._resolver = resolver
        self._timeout = timeout
        self._max_bytes = max_bytes

    async def fetch_json(self, client_id: str) -> dict[str, object]:
        parts = validate_cimd_url(client_id)
        assert parts.hostname is not None
        try:
            hostname = parts.hostname.encode("idna").decode("ascii")
        except UnicodeError:
            raise OAuthError("invalid_client", "Invalid client metadata host") from None
        port = parts.port or 443
        addresses = await self._resolver(hostname, port)
        if not addresses:
            raise OAuthError("invalid_client", "Unable to resolve client metadata host")
        if any(is_forbidden_address(address) for address in addresses):
            raise OAuthError(
                "invalid_client", "Client metadata URL resolves to a non-public address"
            )
        address = addresses[0]
        context = ssl.create_default_context()
        target = parts.path + (f"?{parts.query}" if parts.query else "")
        host_header = hostname if port == 443 else f"{hostname}:{port}"
        try:
            async with asyncio.timeout(self._timeout):
                reader, writer = await asyncio.open_connection(
                    str(address), port, ssl=context, server_hostname=hostname
                )
                try:
                    request = (
                        f"GET {target} HTTP/1.1\r\n"
                        f"Host: {host_header}\r\n"
                        "Accept: application/json\r\n"
                        "User-Agent: Spellbook-OAuth/0.1\r\n"
                        "Connection: close\r\n\r\n"
                    )
                    writer.write(request.encode("ascii"))
                    await writer.drain()
                    status, headers = await self._read_headers(reader)
                    if status != 200:
                        raise OAuthError(
                            "invalid_client", "Client metadata document request was rejected"
                        )
                    body = await self._read_body(reader, headers)
                finally:
                    writer.close()
                    with contextlib.suppress(OSError):
                        await writer.wait_closed()
        except OAuthError:
            raise
        except TimeoutError:
            raise OAuthError("invalid_client", "Client metadata request timed out") from None
        except (
            OSError,
            ssl.SSLError,
            ValueError,
            asyncio.IncompleteReadError,
            asyncio.LimitOverrunError,
        ):
            raise OAuthError("invalid_client", "Unable to fetch client metadata") from None
        try:
            return _strict_json_object(body)
        except UnicodeError, ValueError:
            raise OAuthError("invalid_client", "Client metadata is not valid JSON") from None

    async def _read_headers(self, reader: asyncio.StreamReader) -> tuple[int, dict[str, str]]:
        total = 0
        line = await reader.readline()
        total += len(line)
        if not line or total > CIMD_HEADER_MAX_BYTES:
            raise OAuthError("invalid_client", "Invalid client metadata response")
        parts = line.decode("latin-1").strip().split(" ", 2)
        if len(parts) < 2 or not parts[0].startswith("HTTP/1.") or not parts[1].isdigit():
            raise OAuthError("invalid_client", "Invalid client metadata response")
        status = int(parts[1])
        headers: dict[str, str] = {}
        while True:
            line = await reader.readline()
            total += len(line)
            if total > CIMD_HEADER_MAX_BYTES:
                raise OAuthError(
                    "invalid_client", "Client metadata response headers are too large"
                )
            if line in {b"\r\n", b"\n", b""}:
                break
            name, separator, value = line.decode("latin-1").partition(":")
            if not separator:
                raise OAuthError("invalid_client", "Invalid client metadata response headers")
            key = name.strip().lower()
            cleaned = value.strip()
            headers[key] = f"{headers[key]}, {cleaned}" if key in headers else cleaned
        return status, headers

    async def _read_body(self, reader: asyncio.StreamReader, headers: dict[str, str]) -> bytes:
        if "chunked" in headers.get("transfer-encoding", "").lower():
            body = bytearray()
            while True:
                line = await reader.readline()
                if not line or len(line) > 128:
                    raise OAuthError("invalid_client", "Invalid client metadata response")
                size_text = line.strip().split(b";", 1)[0]
                try:
                    size = int(size_text, 16)
                except ValueError:
                    raise OAuthError(
                        "invalid_client", "Invalid client metadata response"
                    ) from None
                if size < 0 or len(body) + size > self._max_bytes:
                    raise OAuthError("invalid_client", "Client metadata response is too large")
                if size == 0:
                    break
                body.extend(await reader.readexactly(size))
                await reader.readexactly(2)
            return bytes(body)
        length_header = headers.get("content-length")
        if length_header is not None:
            try:
                length = int(length_header)
            except ValueError:
                raise OAuthError("invalid_client", "Invalid client metadata response") from None
            if length < 0 or length > self._max_bytes:
                raise OAuthError("invalid_client", "Client metadata response is too large")
            return await reader.readexactly(length)
        body = bytearray()
        while True:
            chunk = await reader.read(4096)
            if not chunk:
                break
            if len(body) + len(chunk) > self._max_bytes:
                raise OAuthError("invalid_client", "Client metadata response is too large")
            body.extend(chunk)
        return bytes(body)


def _b64url_encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    if not _B64URL.fullmatch(value):
        raise ValueError("Invalid base64url")
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _now_timestamp(value: datetime) -> int:
    return int(value.timestamp())


class TokenSigner:
    """HS256 signed access tokens and sealed server-side review markers."""

    def __init__(self, secret: str | bytes) -> None:
        raw = secret.encode("utf-8") if isinstance(secret, str) else secret
        if len(raw) < 32:
            raise ValueError("OAuth signing secret must be at least 32 bytes")
        self._secret = raw

    def _mac(self, content: str) -> str:
        return _b64url_encode(
            hmac.new(self._secret, content.encode("ascii"), hashlib.sha256).digest()
        )

    def sign_access_token(
        self,
        *,
        issuer: str,
        audience: str,
        user_id: str,
        client_id: str,
        grant_id: str,
        scopes: list[str] | tuple[str, ...],
        issued_at: datetime,
        expires_at: datetime,
    ) -> str:
        header = _b64url_encode(
            json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8")
        )
        claims: dict[str, object] = {
            "iss": issuer,
            "sub": user_id,
            "user_id": user_id,
            "aud": audience,
            "client_id": client_id,
            "grant_id": grant_id,
            "scope": " ".join(scopes),
            "token_use": "access",
            "iat": _now_timestamp(issued_at),
            "exp": _now_timestamp(expires_at),
            "jti": secrets.token_urlsafe(16),
        }
        payload = _b64url_encode(
            json.dumps(claims, separators=(",", ":"), sort_keys=True).encode("utf-8")
        )
        signing_input = f"{header}.{payload}"
        return f"{signing_input}.{self._mac(signing_input)}"

    def verify_access_token(
        self, token: str, *, issuer: str, audience: str, now: datetime
    ) -> AccessTokenClaims:
        try:
            if len(token) > 4096:
                raise ValueError("Token is too long")
            parts = token.split(".")
            if len(parts) != 3:
                raise ValueError("Invalid JWT shape")
            header = _strict_json_object(_b64url_decode(parts[0]))
            if header.get("alg") != "HS256" or header.get("typ") != "JWT":
                raise ValueError("Invalid JWT header")
            if not hmac.compare_digest(self._mac(f"{parts[0]}.{parts[1]}"), parts[2]):
                raise ValueError("Invalid JWT signature")
            claims = _strict_json_object(_b64url_decode(parts[1]))
            if claims.get("iss") != issuer or claims.get("token_use") != "access":
                raise ValueError("Invalid JWT issuer or type")
            aud = claims.get("aud")
            if not (
                (isinstance(aud, str) and aud == audience)
                or (
                    isinstance(aud, list)
                    and all(isinstance(item, str) for item in aud)
                    and audience in aud
                )
            ):
                raise ValueError("Invalid JWT audience")
            exp = claims.get("exp")
            iat = claims.get("iat")
            if (
                isinstance(exp, bool)
                or not isinstance(exp, int | float)
                or isinstance(iat, bool)
                or not isinstance(iat, int | float)
            ):
                raise ValueError("Invalid JWT timestamps")
            now_timestamp = now.timestamp()
            if exp <= now_timestamp or iat > now_timestamp + 60:
                raise ValueError("Expired JWT")
            user_id = claims.get("user_id")
            client_id = claims.get("client_id")
            grant_id = claims.get("grant_id")
            jti = claims.get("jti")
            scope_value = claims.get("scope")
            if not all(
                isinstance(value, str) and value
                for value in (user_id, client_id, grant_id, jti, scope_value)
            ):
                raise ValueError("Missing JWT claims")
            assert isinstance(user_id, str)
            assert isinstance(client_id, str)
            assert isinstance(grant_id, str)
            assert isinstance(jti, str)
            assert isinstance(scope_value, str)
            scopes = tuple(scope_value.split())
            if not scopes:
                raise ValueError("Missing JWT scopes")
            return AccessTokenClaims(
                user_id=user_id,
                client_id=client_id,
                grant_id=grant_id,
                scopes=scopes,
                audience=audience,
                issued_at=datetime.fromtimestamp(float(iat), UTC),
                expires_at=datetime.fromtimestamp(float(exp), UTC),
                jti=jti,
            )
        except KeyError, TypeError, ValueError, UnicodeError:
            raise InvalidAccessToken() from None

    def seal(self, payload: Mapping[str, object]) -> str:
        encoded = _b64url_encode(
            json.dumps(dict(payload), separators=(",", ":"), sort_keys=True).encode("utf-8")
        )
        return f"{encoded}.{self._mac(encoded)}"

    def unseal(self, token: object) -> dict[str, object]:
        if not isinstance(token, str) or len(token) > 8192:
            raise OAuthError("invalid_request", "Invalid authorization review token")
        parts = token.split(".")
        if len(parts) != 2:
            raise OAuthError("invalid_request", "Invalid authorization review token")
        try:
            if not hmac.compare_digest(self._mac(parts[0]), parts[1]):
                raise ValueError("Invalid review signature")
            return _strict_json_object(_b64url_decode(parts[0]))
        except ValueError, UnicodeError, json.JSONDecodeError:
            raise OAuthError("invalid_request", "Invalid authorization review token") from None


def build_redirect_uri(base: str, additions: Mapping[str, str | None]) -> str:
    parts = urlsplit(base)
    query = parse_qsl(parts.query, keep_blank_values=True)
    query.extend((key, value) for key, value in additions.items() if value is not None)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), ""))
