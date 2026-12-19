"""Database-backed OAuth 2.1 flows, rotating refresh tokens and grant management."""

import secrets
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import cast
from uuid import UUID, uuid4

from psycopg.rows import dict_row
from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, iso_timestamp, transaction
from spellbook_core.models import Actor

from spellbook_api.oauth.security import (
    ACCESS_TOKEN_LIFETIME,
    AUTHORIZATION_CODE_LIFETIME,
    CIMD_CACHE_LIFETIME,
    REFRESH_TOKEN_LIFETIME,
    STATE_MAX_LENGTH,
    AccessTokenClaims,
    CimdFetcher,
    InvalidAccessToken,
    OAuthError,
    OAuthGrantNotFoundError,
    TokenSigner,
    build_redirect_uri,
    hash_secret,
    is_cimd_client_id,
    new_token,
    normalize_scopes,
    redirect_host,
    utc_now,
    validate_cimd_metadata,
    validate_pkce_challenge,
    verify_pkce,
)

REVIEW_LIFETIME = timedelta(minutes=10)


@dataclass(frozen=True, slots=True)
class OAuthClient:
    client_id: str
    client_name: str
    redirect_uris: tuple[str, ...]
    client_uri: str | None
    logo_uri: str | None
    is_cimd: bool
    metadata_fetched_at: datetime | None


@dataclass(frozen=True, slots=True)
class AuthorizationRequest:
    client: OAuthClient
    redirect_uri: str
    scopes: tuple[str, ...]
    resource: str
    state: str | None
    code_challenge: str
    code_challenge_method: str


class AuthorizationRequestError(Exception):
    def __init__(
        self,
        error: str,
        description: str,
        *,
        redirect_uri: str | None = None,
        state: str | None = None,
    ) -> None:
        self.error = error
        self.description = description
        self.redirect_uri = redirect_uri
        self.state = state
        super().__init__(description)


def _client_from_row(row: Mapping[str, object]) -> OAuthClient:
    raw_uris = row["redirect_uris"]
    if not isinstance(raw_uris, list):
        raise OAuthError("invalid_client", "Stored OAuth client metadata is invalid")
    redirect_uris = tuple(str(uri) for uri in raw_uris)
    fetched = row["metadata_fetched_at"]
    return OAuthClient(
        client_id=str(row["client_id"]),
        client_name=str(row["client_name"]),
        redirect_uris=redirect_uris,
        client_uri=str(row["client_uri"]) if row.get("client_uri") is not None else None,
        logo_uri=str(row["logo_uri"]) if row.get("logo_uri") is not None else None,
        is_cimd=bool(row["is_cimd"]),
        metadata_fetched_at=fetched if isinstance(fetched, datetime) else None,
    )


def _scope_values(value: object) -> list[str]:
    if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
        raise InvalidAccessToken()
    return [str(item) for item in value]


def _required_text(form: Mapping[str, str], name: str) -> str:
    value = form.get(name)
    if not isinstance(value, str) or not value:
        raise OAuthError("invalid_request", f"{name} is required")
    return value


class OAuthService:
    def __init__(
        self,
        pool: ConnectionPool,
        auth: SessionAuth,
        origin: str,
        *,
        fetcher: CimdFetcher | None = None,
        signer: TokenSigner | None = None,
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._pool = pool
        self._auth = auth
        self._origin = origin.rstrip("/")
        self._resource = f"{self._origin}/mcp"
        self._fetcher = fetcher or CimdFetcher()
        self._signer = signer
        self._clock = clock

    @property
    def issuer(self) -> str:
        return self._origin

    @property
    def resource(self) -> str:
        return self._resource

    async def token_signer(self) -> TokenSigner:
        if self._signer is not None:
            return self._signer
        candidate = secrets.token_urlsafe(48)
        async with transaction(self._pool) as tx:
            await tx.execute(
                "INSERT INTO oauth_server_keys(id,token_secret) VALUES (1,%s) "
                "ON CONFLICT (id) DO NOTHING",
                (candidate,),
            )
            cursor = await tx.execute("SELECT token_secret FROM oauth_server_keys WHERE id=1")
            row = await cursor.fetchone()
        if not row or not isinstance(row[0], str):
            raise RuntimeError("OAuth signing key is unavailable")
        self._signer = TokenSigner(row[0])
        return self._signer

    async def _client_row(self, client_id: str, *, read_only: bool) -> Mapping[str, object] | None:
        async with (
            transaction(self._pool, read_only=read_only) as tx,
            tx.cursor(row_factory=dict_row) as cursor,
        ):
            await cursor.execute(
                "SELECT client_id,client_name,redirect_uris,client_uri,logo_uri,is_cimd,"
                "metadata_fetched_at FROM oauth_clients WHERE client_id=%s",
                (client_id,),
            )
            row = await cursor.fetchone()
        return cast(Mapping[str, object] | None, row)

    async def resolve_client(self, client_id: str) -> OAuthClient:
        now = self._clock()
        row = await self._client_row(client_id, read_only=True)
        stored = _client_from_row(row) if row is not None else None
        if stored is not None and not stored.is_cimd:
            return stored
        if (
            stored is not None
            and stored.metadata_fetched_at is not None
            and now - stored.metadata_fetched_at < CIMD_CACHE_LIFETIME
        ):
            return stored
        if not is_cimd_client_id(client_id):
            if stored is not None:
                return stored
            raise OAuthError("invalid_client", "Unknown OAuth client")
        document = await self._fetcher.fetch_json(client_id)
        metadata = validate_cimd_metadata(document, client_id)
        async with transaction(self._pool) as tx:
            await tx.execute(
                "INSERT INTO oauth_clients(client_id,client_name,redirect_uris,client_uri,"
                "logo_uri,is_cimd,metadata_fetched_at,updated_at) "
                "VALUES (%s,%s,%s,%s,%s,true,%s,%s) "
                "ON CONFLICT (client_id) DO UPDATE SET client_name=EXCLUDED.client_name,"
                "redirect_uris=EXCLUDED.redirect_uris,client_uri=EXCLUDED.client_uri,"
                "logo_uri=EXCLUDED.logo_uri,is_cimd=true,"
                "metadata_fetched_at=EXCLUDED.metadata_fetched_at,updated_at=EXCLUDED.updated_at",
                (
                    metadata.client_id,
                    metadata.client_name,
                    list(metadata.redirect_uris),
                    metadata.client_uri,
                    metadata.logo_uri,
                    now,
                    now,
                ),
            )
        return OAuthClient(
            client_id=metadata.client_id,
            client_name=metadata.client_name,
            redirect_uris=metadata.redirect_uris,
            client_uri=metadata.client_uri,
            logo_uri=metadata.logo_uri,
            is_cimd=True,
            metadata_fetched_at=now,
        )

    async def _validate_authorization_request(
        self, params: Mapping[str, str | None]
    ) -> AuthorizationRequest:
        raw_client_id = params.get("client_id")
        raw_redirect_uri = params.get("redirect_uri")
        if not isinstance(raw_client_id, str) or not raw_client_id:
            raise OAuthError("invalid_request", "client_id is required")
        if not isinstance(raw_redirect_uri, str) or not raw_redirect_uri:
            raise OAuthError("invalid_request", "redirect_uri is required")
        client = await self.resolve_client(raw_client_id)
        if raw_redirect_uri not in client.redirect_uris:
            raise OAuthError("invalid_request", "redirect_uri is not registered for this client")
        raw_state = params.get("state")
        if raw_state is not None and (
            not isinstance(raw_state, str) or len(raw_state) > STATE_MAX_LENGTH
        ):
            raise AuthorizationRequestError(
                "invalid_request",
                "Invalid state parameter",
                redirect_uri=raw_redirect_uri,
            )
        state = raw_state if isinstance(raw_state, str) else None

        def fail(error: str, description: str) -> AuthorizationRequestError:
            return AuthorizationRequestError(
                error, description, redirect_uri=raw_redirect_uri, state=state
            )

        if params.get("response_type") != "code":
            raise fail("unsupported_response_type", "response_type must be code")
        try:
            scopes = normalize_scopes(params.get("scope"))
        except OAuthError as cause:
            raise fail(cause.error, cause.description) from None
        resource = params.get("resource")
        if not isinstance(resource, str) or resource != self._resource:
            raise fail("invalid_target", "resource must equal the Spellbook MCP resource")
        try:
            challenge = validate_pkce_challenge(
                params.get("code_challenge"), params.get("code_challenge_method")
            )
        except OAuthError as cause:
            raise fail(cause.error, cause.description) from None
        return AuthorizationRequest(
            client=client,
            redirect_uri=raw_redirect_uri,
            scopes=tuple(scopes),
            resource=resource,
            state=state,
            code_challenge=challenge,
            code_challenge_method="S256",
        )

    def _authorization_error_redirect(self, failure: AuthorizationRequestError) -> str | None:
        if failure.redirect_uri is None:
            return None
        return build_redirect_uri(
            failure.redirect_uri,
            {
                "error": failure.error,
                "error_description": failure.description,
                "state": failure.state,
                "iss": self._origin,
            },
        )

    async def preview_authorization(
        self, actor: Actor, params: Mapping[str, str | None]
    ) -> dict[str, object]:
        user = await self._auth.require_actor(actor)
        try:
            request = await self._validate_authorization_request(params)
        except AuthorizationRequestError as failure:
            redirect_to = self._authorization_error_redirect(failure)
            if redirect_to is None:
                raise OAuthError("invalid_request", failure.description) from None
            return {"kind": "Redirect", "redirectTo": redirect_to}
        signer = await self.token_signer()
        now = self._clock()
        review = signer.seal(
            {
                "kind": "oauth_review",
                "account_id": user.account_id,
                "client_id": request.client.client_id,
                "redirect_uri": request.redirect_uri,
                "scope": " ".join(request.scopes),
                "resource": request.resource,
                "state": request.state,
                "code_challenge": request.code_challenge,
                "code_challenge_method": request.code_challenge_method,
                "exp": int((now + REVIEW_LIFETIME).timestamp()),
            }
        )
        return {
            "kind": "Consent",
            "client": {
                "clientId": request.client.client_id,
                "name": request.client.client_name,
                "redirectUri": request.redirect_uri,
                "redirectHost": redirect_host(request.redirect_uri),
            },
            "scopes": list(request.scopes),
            "resource": request.resource,
            "review": review,
        }

    async def decide_authorization(
        self,
        actor: Actor,
        decision: object,
        review: object,
        params: Mapping[str, str | None],
    ) -> dict[str, str]:
        if decision not in {"approve", "deny"}:
            raise OAuthError("invalid_request", "decision must be approve or deny")
        user = await self._auth.require_actor(actor)
        try:
            request = await self._validate_authorization_request(params)
        except AuthorizationRequestError as failure:
            raise OAuthError("invalid_request", failure.description) from None
        signer = await self.token_signer()
        claims = signer.unseal(review)
        now = self._clock()
        exp = claims.get("exp")
        if (
            claims.get("kind") != "oauth_review"
            or claims.get("account_id") != user.account_id
            or claims.get("client_id") != request.client.client_id
            or claims.get("redirect_uri") != request.redirect_uri
            or claims.get("scope") != " ".join(request.scopes)
            or claims.get("resource") != request.resource
            or claims.get("state") != request.state
            or claims.get("code_challenge") != request.code_challenge
            or claims.get("code_challenge_method") != request.code_challenge_method
            or isinstance(exp, bool)
            or not isinstance(exp, int | float)
            or exp <= now.timestamp()
        ):
            raise OAuthError("invalid_request", "Authorization request changed. Review it again.")
        if decision == "deny":
            return {
                "redirectTo": build_redirect_uri(
                    request.redirect_uri,
                    {
                        "error": "access_denied",
                        "error_description": "The user denied the authorization request.",
                        "state": request.state,
                        "iss": self._origin,
                    },
                )
            }
        grant_id = uuid4()
        code = new_token()
        async with transaction(self._pool) as tx:
            await tx.execute(
                "INSERT INTO oauth_grants(id,account_id,client_id,scopes,resource,created_at) "
                "VALUES (%s,%s,%s,%s,%s,%s)",
                (
                    grant_id,
                    user.account_id,
                    request.client.client_id,
                    list(request.scopes),
                    request.resource,
                    now,
                ),
            )
            await tx.execute(
                "INSERT INTO oauth_authorization_codes(code_hash,grant_id,account_id,client_id,"
                "redirect_uri,scopes,resource,code_challenge,code_challenge_method,expires_at,"
                "created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,'S256',%s,%s)",
                (
                    hash_secret(code),
                    grant_id,
                    user.account_id,
                    request.client.client_id,
                    request.redirect_uri,
                    list(request.scopes),
                    request.resource,
                    request.code_challenge,
                    now + AUTHORIZATION_CODE_LIFETIME,
                    now,
                ),
            )
        return {
            "redirectTo": build_redirect_uri(
                request.redirect_uri,
                {"code": code, "state": request.state, "iss": self._origin},
            )
        }

    def _token_response(
        self,
        signer: TokenSigner,
        *,
        account_id: str,
        client_id: str,
        grant_id: str,
        scopes: list[str],
        refresh_token: str,
        now: datetime,
    ) -> dict[str, object]:
        access_token = signer.sign_access_token(
            issuer=self._origin,
            audience=self._resource,
            user_id=account_id,
            client_id=client_id,
            grant_id=grant_id,
            scopes=scopes,
            issued_at=now,
            expires_at=now + ACCESS_TOKEN_LIFETIME,
        )
        return {
            "access_token": access_token,
            "token_type": "Bearer",
            "expires_in": int(ACCESS_TOKEN_LIFETIME.total_seconds()),
            "refresh_token": refresh_token,
            "scope": " ".join(scopes),
        }

    async def exchange_token(self, form: Mapping[str, str]) -> dict[str, object]:
        if form.get("client_secret"):
            raise OAuthError("invalid_client", "Client authentication is not supported")
        grant_type = form.get("grant_type")
        if grant_type == "authorization_code":
            return await self._exchange_code(form)
        if grant_type == "refresh_token":
            return await self._exchange_refresh(form)
        raise OAuthError("unsupported_grant_type", "Unsupported grant_type")

    async def _exchange_code(self, form: Mapping[str, str]) -> dict[str, object]:
        code = _required_text(form, "code")
        client_id = _required_text(form, "client_id")
        redirect_uri = _required_text(form, "redirect_uri")
        verifier = _required_text(form, "code_verifier")
        if len(code) > 1024:
            raise OAuthError("invalid_grant", "Authorization code is invalid")
        resource_param = form.get("resource")
        if resource_param is not None and resource_param != self._resource:
            raise OAuthError("invalid_target", "resource does not match the issued grant")
        signer = await self.token_signer()
        now = self._clock()
        replay = False
        response: dict[str, object] | None = None
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "SELECT grant_id::text,account_id,client_id,redirect_uri,scopes,resource,"
                "code_challenge,expires_at,consumed_at FROM oauth_authorization_codes "
                "WHERE code_hash=%s FOR UPDATE",
                (hash_secret(code),),
            )
            row = await cursor.fetchone()
            if row is None:
                raise OAuthError("invalid_grant", "Authorization code is invalid")
            grant_id = str(row[0])
            account_id = str(row[1])
            stored_client_id = str(row[2])
            stored_redirect_uri = str(row[3])
            scopes = _scope_values(row[4])
            stored_resource = str(row[5])
            challenge = str(row[6])
            expires_at = row[7]
            consumed_at = row[8]
            if consumed_at is not None:
                await tx.execute("DELETE FROM oauth_grants WHERE id=%s", (grant_id,))
                replay = True
            elif not isinstance(expires_at, datetime) or expires_at <= now:
                raise OAuthError("invalid_grant", "Authorization code has expired")
            elif stored_client_id != client_id or stored_redirect_uri != redirect_uri:
                raise OAuthError(
                    "invalid_grant",
                    "Authorization code was not issued for this client or redirect URI",
                )
            elif not verify_pkce(verifier, challenge):
                raise OAuthError("invalid_grant", "PKCE verification failed")
            elif stored_resource != self._resource:
                raise OAuthError("invalid_grant", "Authorization code resource is invalid")
            else:
                cursor = await tx.execute(
                    "SELECT account_id,client_id,scopes,resource FROM oauth_grants "
                    "WHERE id=%s FOR UPDATE",
                    (grant_id,),
                )
                grant_row = await cursor.fetchone()
                if (
                    grant_row is None
                    or str(grant_row[0]) != account_id
                    or str(grant_row[1]) != client_id
                    or str(grant_row[3]) != stored_resource
                ):
                    raise OAuthError("invalid_grant", "Authorization grant no longer exists")
                await tx.execute(
                    "UPDATE oauth_authorization_codes SET consumed_at=%s WHERE code_hash=%s",
                    (now, hash_secret(code)),
                )
                await tx.execute(
                    "UPDATE oauth_grants SET last_used_at=%s WHERE id=%s", (now, grant_id)
                )
                refresh_token = new_token()
                await tx.execute(
                    "INSERT INTO oauth_refresh_tokens(token_hash,grant_id,scopes,resource,"
                    "expires_at,created_at) VALUES (%s,%s,%s,%s,%s,%s)",
                    (
                        hash_secret(refresh_token),
                        grant_id,
                        scopes,
                        stored_resource,
                        now + REFRESH_TOKEN_LIFETIME,
                        now,
                    ),
                )
                response = self._token_response(
                    signer,
                    account_id=account_id,
                    client_id=client_id,
                    grant_id=grant_id,
                    scopes=scopes,
                    refresh_token=refresh_token,
                    now=now,
                )
        if replay:
            raise OAuthError("invalid_grant", "Authorization code was already used")
        if response is None:
            raise OAuthError("invalid_grant", "Authorization code is invalid")
        return response

    async def _exchange_refresh(self, form: Mapping[str, str]) -> dict[str, object]:
        refresh_token = _required_text(form, "refresh_token")
        client_id = _required_text(form, "client_id")
        if len(refresh_token) > 1024:
            raise OAuthError("invalid_grant", "Refresh token is invalid")
        resource_param = form.get("resource")
        if resource_param is not None and resource_param != self._resource:
            raise OAuthError("invalid_target", "resource does not match the issued grant")
        scope_input = form.get("scope")
        signer = await self.token_signer()
        now = self._clock()
        revoked = False
        response: dict[str, object] | None = None
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "SELECT rt.grant_id::text,rt.scopes,rt.resource,rt.expires_at,rt.rotated_at,"
                "g.account_id,g.client_id FROM oauth_refresh_tokens rt "
                "JOIN oauth_grants g ON g.id=rt.grant_id "
                "WHERE rt.token_hash=%s FOR UPDATE OF rt,g",
                (hash_secret(refresh_token),),
            )
            row = await cursor.fetchone()
            if row is None:
                raise OAuthError("invalid_grant", "Refresh token is invalid")
            grant_id = str(row[0])
            stored_scopes = _scope_values(row[1])
            stored_resource = str(row[2])
            expires_at = row[3]
            rotated_at = row[4]
            account_id = str(row[5])
            stored_client_id = str(row[6])
            if rotated_at is not None:
                await tx.execute("DELETE FROM oauth_grants WHERE id=%s", (grant_id,))
                revoked = True
            elif not isinstance(expires_at, datetime) or expires_at <= now:
                raise OAuthError("invalid_grant", "Refresh token has expired")
            elif stored_client_id != client_id:
                raise OAuthError("invalid_grant", "Refresh token was not issued to this client")
            elif stored_resource != self._resource:
                raise OAuthError("invalid_grant", "Refresh token resource is invalid")
            else:
                effective_scopes = stored_scopes
                if scope_input is not None:
                    requested = normalize_scopes(scope_input)
                    if not set(requested) <= set(stored_scopes):
                        raise OAuthError(
                            "invalid_scope", "Requested scope exceeds the granted scope"
                        )
                    effective_scopes = requested
                await tx.execute(
                    "UPDATE oauth_refresh_tokens SET rotated_at=%s WHERE token_hash=%s",
                    (now, hash_secret(refresh_token)),
                )
                replacement = new_token()
                await tx.execute(
                    "INSERT INTO oauth_refresh_tokens(token_hash,grant_id,scopes,resource,"
                    "expires_at,created_at) VALUES (%s,%s,%s,%s,%s,%s)",
                    (
                        hash_secret(replacement),
                        grant_id,
                        effective_scopes,
                        stored_resource,
                        now + REFRESH_TOKEN_LIFETIME,
                        now,
                    ),
                )
                await tx.execute(
                    "UPDATE oauth_grants SET last_used_at=%s WHERE id=%s", (now, grant_id)
                )
                response = self._token_response(
                    signer,
                    account_id=account_id,
                    client_id=client_id,
                    grant_id=grant_id,
                    scopes=effective_scopes,
                    refresh_token=replacement,
                    now=now,
                )
        if revoked:
            raise OAuthError("invalid_grant", "Refresh token reuse detected; grant revoked")
        if response is None:
            raise OAuthError("invalid_grant", "Refresh token is invalid")
        return response

    async def revoke_token(self, form: Mapping[str, str]) -> None:
        token = _required_text(form, "token")
        if len(token) > 4096:
            raise OAuthError("invalid_request", "token is invalid")
        raw_client_id = form.get("client_id")
        if raw_client_id is not None and not raw_client_id:
            raise OAuthError("invalid_request", "client_id is invalid")
        client_id = raw_client_id if isinstance(raw_client_id, str) else None
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "SELECT g.id::text,g.client_id FROM oauth_refresh_tokens rt "
                "JOIN oauth_grants g ON g.id=rt.grant_id WHERE rt.token_hash=%s",
                (hash_secret(token),),
            )
            row = await cursor.fetchone()
            if row is not None:
                grant_id, grant_client = str(row[0]), str(row[1])
                if client_id is None or client_id == grant_client:
                    await tx.execute("DELETE FROM oauth_grants WHERE id=%s", (grant_id,))
                return
        signer = await self.token_signer()
        try:
            claims = signer.verify_access_token(
                token, issuer=self._origin, audience=self._resource, now=self._clock()
            )
        except InvalidAccessToken:
            return
        if client_id is not None and client_id != claims.client_id:
            return
        async with transaction(self._pool) as tx:
            await tx.execute(
                "DELETE FROM oauth_grants WHERE id=%s AND account_id=%s AND client_id=%s",
                (claims.grant_id, claims.user_id, claims.client_id),
            )

    async def list_grants(self, actor: Actor) -> dict[str, object]:
        user = await self._auth.require_actor(actor)
        async with transaction(self._pool, read_only=True) as tx:
            cursor = await tx.execute(
                "SELECT g.id::text,g.client_id,c.client_name,g.scopes,g.resource,g.created_at,"
                "g.last_used_at FROM oauth_grants g JOIN oauth_clients c "
                "ON c.client_id=g.client_id WHERE g.account_id=%s AND EXISTS "
                "(SELECT 1 FROM oauth_refresh_tokens rt WHERE rt.grant_id=g.id) "
                "ORDER BY COALESCE(g.last_used_at,g.created_at) DESC,g.id",
                (user.account_id,),
            )
            rows = await cursor.fetchall()
        grants: list[dict[str, object]] = []
        for row in rows:
            scopes = row[3]
            created = row[5]
            last_used = row[6]
            grants.append(
                {
                    "id": str(row[0]),
                    "clientId": str(row[1]),
                    "clientName": str(row[2]),
                    "scopes": [str(scope) for scope in scopes] if isinstance(scopes, list) else [],
                    "resource": str(row[4]),
                    "createdAt": iso_timestamp(created) if isinstance(created, datetime) else "",
                    "lastUsedAt": (
                        iso_timestamp(last_used) if isinstance(last_used, datetime) else None
                    ),
                }
            )
        return {"grants": grants}

    async def revoke_grant(self, actor: Actor, grant_id: str) -> None:
        try:
            target = UUID(grant_id)
        except ValueError:
            raise OAuthGrantNotFoundError() from None
        user = await self._auth.require_actor(actor)
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "DELETE FROM oauth_grants WHERE id=%s AND account_id=%s",
                (target, user.account_id),
            )
            if cursor.rowcount != 1:
                raise OAuthGrantNotFoundError()

    async def verify_access_token(self, token: str) -> AccessTokenClaims:
        signer = await self.token_signer()
        now = self._clock()
        try:
            claims = signer.verify_access_token(
                token, issuer=self._origin, audience=self._resource, now=now
            )
        except InvalidAccessToken:
            raise
        async with transaction(self._pool) as tx:
            cursor = await tx.execute(
                "SELECT account_id,client_id,scopes,resource FROM oauth_grants "
                "WHERE id=%s FOR UPDATE",
                (claims.grant_id,),
            )
            row = await cursor.fetchone()
            if row is None or str(row[0]) != claims.user_id or str(row[1]) != claims.client_id:
                raise InvalidAccessToken()
            stored_scopes = _scope_values(row[2])
            if str(row[3]) != self._resource or not set(claims.scopes) <= set(stored_scopes):
                raise InvalidAccessToken()
            await tx.execute(
                "UPDATE oauth_grants SET last_used_at=%s WHERE id=%s", (now, claims.grant_id)
            )
        return claims


def create_oauth_service(pool: ConnectionPool, auth: SessionAuth, origin: str) -> OAuthService:
    return OAuthService(pool, auth, origin)
