"""Credential, session and QR HTTP adapters preserving the existing client DTOs."""

from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends
from spellbook_core.auth import LocalAuth, SessionAuth, valid_session_token
from spellbook_core.qr import Requester
from spellbook_core.validation import MISSING
from starlette.requests import Request
from starlette.responses import Response

from spellbook_api.http.auth import (
    append_cookie,
    client_address,
    get_bearer_token,
    read_cookie,
    require_account_owner,
    require_mobile_auth,
    require_same_origin,
    selected_token,
    write_session_cookie,
)
from spellbook_api.http.errors import HttpError, json_response
from spellbook_api.http.parsing import drain_request_body, read_form_data, read_json_object

QR_COOKIE = "spellbook_qr_requester"
QR_COOKIE_PATH = "/api/v1/auth/qr"
REGISTRATION_DISABLED = {
    "kind": "RegistrationDisabled",
    "message": "Registration is disabled on this instance.",
}


async def get_session(request: Request, auth: SessionAuth, public_origin: str) -> Response:
    actor = await require_mobile_auth(request, auth, public_origin)
    current = await auth.require_actor(actor)
    session = await auth.inspect_session(selected_token(request))
    if session is None:
        raise HttpError(401, "Authentication required")
    read_only_demo = (
        current.username == "demo"
        and isinstance(auth, LocalAuth)
        and await auth.password_change_locked(current) is True
    )
    return json_response(
        {
            "user": current.to_dto(),
            **({"readOnlyDemo": True} if read_only_demo else {}),
            "expiresAt": session.expires_at,
            "device": session.device.to_dto() if session.device else None,
        },
        headers={"Cache-Control": "no-store"},
    )


def create_auth_routes(
    auth: LocalAuth, origin: str, trusted_proxy_addresses: tuple[str, ...] = ()
) -> APIRouter:
    router = APIRouter()

    def credential_body(
        *, form: bool = False, register: bool = False
    ) -> Callable[[Request], Awaitable[dict[str, object]]]:

        async def parse(request: Request) -> dict[str, object]:
            require_same_origin(request, origin, allow_missing=not form)
            if register and not auth.registration_open:
                raise HttpError(403, REGISTRATION_DISABLED)
            auth.take_auth_attempt(client_address(request, trusted_proxy_addresses))
            return dict(await read_form_data(request)) if form else await read_json_object(request)

        return parse

    async def authenticate(body: dict[str, object], mode: str, *, form: bool = False) -> Response:
        assert mode in {"login", "register"}
        result = await auth.authenticate(
            "login" if mode == "login" else "register",
            body.get("username"),
            body.get("password"),
            {"artworkId": body["artworkId"]} if "artworkId" in body else {},
        )
        if result is None:
            message = (
                "Invalid username or password"
                if mode == "login"
                else "Unable to create an account with those details"
            )
            if form:
                return json_response(
                    {
                        "message": message + ".",
                        "username": body.get("username")
                        if isinstance(body.get("username"), str)
                        else "",
                        **(
                            {
                                "artworkId": body.get("artworkId")
                                if isinstance(body.get("artworkId"), str)
                                else ""
                            }
                            if mode == "register"
                            else {}
                        ),
                    },
                    status=400,
                )
            raise HttpError(401 if mode == "login" else 400, message)
        return json_response(
            result.to_dto(),
            status=201 if mode == "register" and (not form) else 200,
            headers={"Cache-Control": "no-store"} if not form else None,
        )

    async def login(
        body: Annotated[dict[str, object], Depends(credential_body(form=False))],
    ) -> Response:
        return await authenticate(body, "login")

    async def register(
        body: Annotated[dict[str, object], Depends(credential_body(register=True))],
    ) -> Response:
        return await authenticate(body, "register")

    async def login_form(
        body: Annotated[dict[str, object], Depends(credential_body(form=True))],
    ) -> Response:
        return await authenticate(body, "login", form=True)

    async def register_form(
        body: Annotated[dict[str, object], Depends(credential_body(form=True, register=True))],
    ) -> Response:
        return await authenticate(body, "register", form=True)

    async def logout(request: Request) -> Response:
        require_same_origin(request, origin, allow_missing=True)
        token = get_bearer_token(request)
        if not token:
            raise HttpError(401, "Bearer token required")
        await drain_request_body(request)
        await auth.revoke_session(token)
        return Response(status_code=204, headers={"Cache-Control": "no-store"})

    async def browser_authenticated(request: Request) -> bool:
        return await auth.validate_session(read_cookie(request)) is not None

    async def qr_body(request: Request, keys: set[str]) -> dict[str, object]:
        body = await read_json_object(request, 1024)
        if body.keys() - keys:
            raise HttpError(400, "Unknown QR fields")
        return body

    async def qr(request: Request, params: dict[str, str], operation: str) -> Response:
        headers = {"Cache-Control": "no-store"}
        require_same_origin(request, origin, allow_missing=True)
        address = client_address(request, trusted_proxy_addresses)
        if operation == "create":
            body = await qr_body(request, {"kind", "deviceName", "deviceType"})
            kind = body.get("kind")
            if kind not in ("browser", "device"):
                raise HttpError(400, "Invalid QR kind")
            if kind == "browser":
                require_same_origin(request, origin)
                if await browser_authenticated(request):
                    raise HttpError(409, "This browser is already signed in.")
            assert isinstance(kind, str)
            created = await auth.qr.create(
                kind, address, body.get("deviceName"), body.get("deviceType")
            )
            secret = str(created.pop("requesterSecret"))
            response = json_response(
                {
                    **created,
                    "verificationUri": f"{origin}/auth/approve?code={created['code']}",
                    **({"requesterSecret": secret} if kind == "device" else {}),
                },
                status=201,
                headers=headers,
            )
            if kind == "browser":
                append_cookie(
                    response, QR_COOKIE, f"{created['code']}.{secret}", QR_COOKIE_PATH, 300, origin
                )
            return response
        if operation == "create-link":
            actor = await require_account_owner(request, auth, origin)
            await qr_body(request, set())
            link = await auth.qr.create_link(actor, address)
            # The fragment keeps the code out of access logs when a browser opens the QR URL.
            return json_response(
                {**link, "qrUrl": f"{origin}/#mobile-link={link['code']}"},
                status=201,
                headers=headers,
            )
        if operation == "claim-link":
            body = await qr_body(request, {"code", "deviceName", "deviceType"})
            link_code = body.get("code")
            if not isinstance(link_code, str) or not valid_session_token(link_code):
                raise HttpError(400, "Invalid QR code")
            return json_response(
                await auth.qr.claim_link(
                    link_code, address, body.get("deviceName"), body.get("deviceType")
                ),
                headers=headers,
            )
        if operation in {"inspect", "decide"}:
            guard = require_account_owner if operation == "decide" else require_mobile_auth
            actor = await guard(request, auth, origin)
            code = params["code"]
            if not valid_session_token(code):
                raise HttpError(400, "Invalid QR code")
            if operation == "inspect":
                return json_response(await auth.qr.inspect(actor, code, address), headers=headers)
            body = await qr_body(request, {"decision", "confirmed"})
            decision = body.get("decision")
            if decision not in ("approve", "deny"):
                raise HttpError(400, "Invalid QR decision")
            confirmed = body.get("confirmed", False)
            if not isinstance(confirmed, bool):
                raise HttpError(400, "Invalid QR confirmation")
            assert isinstance(decision, str)
            return json_response(
                await auth.qr.decide(actor, code, decision, address, confirmed), headers=headers
            )
        body = await qr_body(request, {"code", "requesterSecret"})
        token_code = body.get("code")
        if not isinstance(token_code, str) or not valid_session_token(token_code):
            raise HttpError(400, "Invalid QR code")
        secret_input = body.get("requesterSecret", MISSING)
        if secret_input is not MISSING and (not valid_session_token(secret_input)):
            raise HttpError(400, "Invalid requester secret")
        cookie = (read_cookie(request, QR_COOKIE) or "").split(".")
        browser_secret = (
            cookie[1]
            if len(cookie) == 2 and cookie[0] == token_code and valid_session_token(cookie[1])
            else None
        )
        if browser_secret:
            require_same_origin(request, origin)
        requester = Requester(
            secret_input if isinstance(secret_input, str) else MISSING,
            browser_secret,
            await browser_authenticated(request),
        )
        result = await auth.qr.redeem(token_code, requester, address)
        if result.status != "authenticated":
            response = json_response({"status": result.status}, headers=headers)
            if result.kind == "browser" and result.status != "pending":
                append_cookie(response, QR_COOKIE, "", QR_COOKIE_PATH, 0, origin)
            return response
        assert result.session is not None
        response = json_response(
            {
                "status": "authenticated",
                "expiresAt": result.session.expires_at,
                **({"token": result.session.token} if result.kind == "device" else {}),
            },
            headers=headers,
        )
        if result.kind == "browser":
            write_session_cookie(response, result.session.token, origin)
            append_cookie(response, QR_COOKIE, "", QR_COOKIE_PATH, 0, origin)
        return response

    async def qr_create(request: Request) -> Response:
        return await qr(request, {}, "create")

    async def qr_inspect(request: Request, code: str) -> Response:
        return await qr(request, {"code": code}, "inspect")

    async def qr_decide(request: Request, code: str) -> Response:
        return await qr(request, {"code": code}, "decide")

    async def qr_create_link(request: Request) -> Response:
        return await qr(request, {}, "create-link")

    async def qr_claim_link(request: Request) -> Response:
        return await qr(request, {}, "claim-link")

    async def qr_token(request: Request) -> Response:
        return await qr(request, {}, "token")

    router.add_api_route("/api/v1/auth/login", login, methods=["POST"], response_model=None)
    router.add_api_route("/api/v1/auth/register", register, methods=["POST"], response_model=None)
    router.add_api_route(
        "/api/v1/web/auth/login", login_form, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/web/auth/register", register_form, methods=["POST"], response_model=None
    )
    router.add_api_route("/api/v1/auth/logout", logout, methods=["POST"], response_model=None)
    router.add_api_route(
        "/api/v1/auth/qr/requests", qr_create, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/auth/qr/requests/{code}", qr_inspect, methods=["GET"], response_model=None
    )
    router.add_api_route(
        "/api/v1/auth/qr/requests/{code}/decision",
        qr_decide,
        methods=["POST"],
        response_model=None,
    )
    router.add_api_route(
        "/api/v1/auth/qr/links", qr_create_link, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/auth/qr/links/claim", qr_claim_link, methods=["POST"], response_model=None
    )
    router.add_api_route("/api/v1/auth/qr/token", qr_token, methods=["POST"], response_model=None)
    return router
