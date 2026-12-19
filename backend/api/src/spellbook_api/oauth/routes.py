"""OAuth 2.1 discovery, authorization, token, revocation and grant HTTP adapters."""

from urllib.parse import quote

from fastapi import APIRouter
from spellbook_core.auth import SessionAuth
from starlette.requests import Request
from starlette.responses import Response

from spellbook_api.http.auth import require_account_owner, require_same_origin
from spellbook_api.http.errors import HttpError, json_response
from spellbook_api.http.parsing import drain_request_body, read_form_data, read_json_object
from spellbook_api.oauth.security import (
    SUPPORTED_SCOPES,
    OAuthError,
    OAuthGrantNotFoundError,
)
from spellbook_api.oauth.service import OAuthService

NO_STORE = {"Cache-Control": "no-store"}
NO_CACHE = {"Cache-Control": "no-store", "Pragma": "no-cache"}
AUTHORIZATION_FIELDS = (
    "client_id",
    "redirect_uri",
    "response_type",
    "scope",
    "state",
    "code_challenge",
    "code_challenge_method",
    "resource",
)


def protected_resource_metadata(origin: str) -> dict[str, object]:
    base = origin.rstrip("/")
    return {
        "resource": f"{base}/mcp",
        "authorization_servers": [base],
        "scopes_supported": list(SUPPORTED_SCOPES),
        "bearer_methods_supported": ["header"],
    }


def authorization_server_metadata(origin: str) -> dict[str, object]:
    base = origin.rstrip("/")
    return {
        "issuer": base,
        "authorization_endpoint": f"{base}/oauth2/authorize",
        "token_endpoint": f"{base}/oauth2/token",
        "revocation_endpoint": f"{base}/oauth2/revoke",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["none"],
        "revocation_endpoint_auth_methods_supported": ["none"],
        "code_challenge_methods_supported": ["S256"],
        "authorization_response_iss_parameter_supported": True,
        "client_id_metadata_document_supported": True,
        "scopes_supported": list(SUPPORTED_SCOPES),
    }


def _query_authorization_params(request: Request) -> dict[str, str | None]:
    params: dict[str, str | None] = {}
    for key in AUTHORIZATION_FIELDS:
        values = request.query_params.getlist(key)
        if len(values) > 1:
            raise OAuthError("invalid_request", f"Repeated {key} parameter")
        params[key] = values[0] if values else None
    return params


def _body_authorization_params(body: dict[str, object]) -> dict[str, str | None]:
    params: dict[str, str | None] = {}
    for key in AUTHORIZATION_FIELDS:
        value = body.get(key)
        if value is not None and not isinstance(value, str):
            raise HttpError(400, f"Invalid {key}")
        params[key] = value if isinstance(value, str) else None
    return params


def _oauth_error_response(error: OAuthError) -> Response:
    return json_response(
        {"error": error.error, "error_description": error.description},
        status=error.status_code,
        headers=NO_CACHE,
    )


def _authorization_error_response(error: OAuthError) -> Response:
    return json_response(
        {
            "kind": "OAuthError",
            "error": error.error,
            "error_description": error.description,
            "message": error.description,
        },
        status=error.status_code,
        headers=NO_STORE,
    )


def _wants_json(request: Request) -> bool:
    accept = request.headers.get("accept", "")
    return "application/json" in accept or "application/*" in accept


def create_oauth_discovery_routes(origin: str) -> APIRouter:
    router = APIRouter()
    protected = protected_resource_metadata(origin)
    server = authorization_server_metadata(origin)
    headers = {"Cache-Control": "public, max-age=3600"}

    async def protected_resource() -> Response:
        return json_response(protected, headers=headers)

    async def authorization_server() -> Response:
        return json_response(server, headers=headers)

    def resource_path_metadata() -> Response:
        return json_response(protected, headers=headers)

    router.add_api_route(
        "/.well-known/oauth-protected-resource",
        protected_resource,
        methods=["GET"],
        response_model=None,
    )
    router.add_api_route(
        "/.well-known/oauth-protected-resource/mcp",
        resource_path_metadata,
        methods=["GET"],
        response_model=None,
    )
    router.add_api_route(
        "/.well-known/oauth-authorization-server",
        authorization_server,
        methods=["GET"],
        response_model=None,
    )
    return router


def create_oauth_routes(oauth: OAuthService, auth: SessionAuth, origin: str) -> APIRouter:
    router = create_oauth_discovery_routes(origin)

    async def authorize_get(request: Request) -> Response:
        try:
            params = _query_authorization_params(request)
        except OAuthError as cause:
            raise HttpError(400, cause.description) from None
        try:
            actor = await require_account_owner(request, auth, origin)
        except HttpError as cause:
            if cause.status == 401 and not _wants_json(request):
                query = request.url.query
                return_to = request.url.path + (f"?{query}" if query else "")
                location = f"{origin.rstrip('/')}/auth/login?returnTo={quote(return_to, safe='')}"
                return Response(status_code=303, headers={"Location": location, **NO_STORE})
            raise
        try:
            result = await oauth.preview_authorization(actor, params)
        except OAuthError as cause:
            return _authorization_error_response(cause)
        if result.get("kind") == "Redirect" and not _wants_json(request):
            return Response(
                status_code=303,
                headers={"Location": str(result["redirectTo"]), **NO_STORE},
            )
        return json_response(result, headers=NO_STORE)

    async def authorize_post(request: Request) -> Response:
        require_same_origin(request, origin, allow_missing=True)
        actor = await require_account_owner(request, auth, origin)
        body = await read_json_object(request, 8192)
        if body.keys() - {*AUTHORIZATION_FIELDS, "decision", "review"}:
            raise HttpError(400, "Unknown authorization fields")
        try:
            params = _body_authorization_params(body)
        except HttpError:
            raise
        try:
            result = await oauth.decide_authorization(
                actor, body.get("decision"), body.get("review"), params
            )
        except OAuthError as cause:
            return _authorization_error_response(cause)
        return json_response(result, headers=NO_STORE)

    async def token(request: Request) -> Response:
        try:
            raw = await read_form_data(request, 8192)
            if any(not isinstance(value, str) for value in raw.values()):
                raise OAuthError("invalid_request", "Invalid token request body")
            form = {key: value for key, value in raw.items() if isinstance(value, str)}
            result = await oauth.exchange_token(form)
        except OAuthError as cause:
            return _oauth_error_response(cause)
        return json_response(result, headers=NO_CACHE)

    async def revoke(request: Request) -> Response:
        try:
            raw = await read_form_data(request, 8192)
            if any(not isinstance(value, str) for value in raw.values()):
                raise OAuthError("invalid_request", "Invalid revocation request body")
            form = {key: value for key, value in raw.items() if isinstance(value, str)}
            await oauth.revoke_token(form)
        except OAuthError as cause:
            return _oauth_error_response(cause)
        return Response(status_code=200, headers=NO_STORE)

    async def list_grants(request: Request) -> Response:
        actor = await require_account_owner(request, auth, origin)
        return json_response(await oauth.list_grants(actor), headers=NO_STORE)

    async def revoke_grant(request: Request, grantId: str) -> Response:
        actor = await require_account_owner(request, auth, origin)
        await drain_request_body(request)
        try:
            await oauth.revoke_grant(actor, grantId)
        except OAuthGrantNotFoundError:
            raise HttpError(404, "Connected agent not found") from None
        return Response(status_code=204, headers=NO_STORE)

    router.add_api_route("/oauth2/authorize", authorize_get, methods=["GET"], response_model=None)
    router.add_api_route(
        "/oauth2/authorize", authorize_post, methods=["POST"], response_model=None
    )
    router.add_api_route("/oauth2/token", token, methods=["POST"], response_model=None)
    router.add_api_route("/oauth2/revoke", revoke, methods=["POST"], response_model=None)
    router.add_api_route(
        "/api/v1/account/oauth/grants", list_grants, methods=["GET"], response_model=None
    )
    router.add_api_route(
        "/api/v1/account/oauth/grants/{grantId}",
        revoke_grant,
        methods=["DELETE"],
        response_model=None,
    )
    return router
