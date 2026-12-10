"""Cardstation device socket and account-scoped relay routes."""

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Annotated, cast

from fastapi import APIRouter, Depends, Request
from pydantic import TypeAdapter
from pydantic import ValidationError as PydanticValidationError
from spellbook_core.auth import LocalAuth
from spellbook_core.errors import ActorError
from spellbook_core.models import Actor
from starlette.responses import Response
from starlette.types import Receive, Scope, Send
from starlette.websockets import WebSocket, WebSocketDisconnect

from spellbook_api.http.auth import get_bearer_token
from spellbook_api.http.dependencies import UUIDPath, actor_dependency, body_dependency
from spellbook_api.http.errors import HttpError, json_response
from spellbook_api.http.mtg.cardstation_models import (
    CardstationCommandRequest,
    CommandResultMessage,
    DeviceMessage,
    PingMessage,
    SnapshotMessage,
)
from spellbook_api.http.mtg.cardstation_relay import (
    CardstationRelay,
    CardstationUnavailable,
    DeviceKey,
)

BASE = "/api/v1/mtg/cardstation"
SOCKET = BASE + "/ws"
HEARTBEAT_SECONDS = 15.0
SEND_SECONDS = 30.0
MESSAGE_BYTES = 65536
CLOSE_UNAUTHENTICATED = 4401
CLOSE_FORBIDDEN = 4403
CLOSE_POLICY = 1008
CLOSE_TOO_BIG = 1009
CLOSE_UNAVAILABLE = 1013

_messages: TypeAdapter[DeviceMessage] = TypeAdapter(DeviceMessage)


class CardstationEvents(Response):
    """SSE stream of CardstationDeviceSummary values: one now, one per later change."""

    def __init__(
        self,
        relay: CardstationRelay,
        key: DeviceKey,
        device: dict[str, object],
        still_authorized: Callable[[], Awaitable[bool]],
    ) -> None:
        super().__init__(
            headers={
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-store",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            }
        )
        self.raw_headers = [(k, v) for k, v in self.raw_headers if k != b"content-length"]
        self._relay = relay
        self._key = key
        self._device = device
        self._still_authorized = still_authorized

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        async def disconnected() -> None:
            while (await receive())["type"] != "http.disconnect":
                pass

        async def emit(body: bytes, more: bool = True) -> None:
            async with asyncio.timeout(SEND_SECONDS):
                await send({"type": "http.response.body", "body": body, "more_body": more})

        queue = self._relay.subscribe(self._key)
        watcher = asyncio.create_task(disconnected(), name="cardstation-events-disconnect")
        change: asyncio.Task[bool] | None = None
        try:
            async with asyncio.timeout(SEND_SECONDS):
                await send(
                    {"type": "http.response.start", "status": 200, "headers": self.raw_headers}
                )
            changed = True
            while True:
                if changed:
                    data = json.dumps(
                        self._relay.summary(self._key, self._device), separators=(",", ":")
                    )
                    await emit(f"event: state\ndata: {data}\n\n".encode())
                change = asyncio.create_task(queue.get(), name="cardstation-events-change")
                done, _ = await asyncio.wait(
                    {change, watcher}, timeout=HEARTBEAT_SECONDS, return_when="FIRST_COMPLETED"
                )
                if watcher in done:
                    return
                if change in done:
                    changed = change.result()
                    change = None
                    if not changed:
                        break
                    continue
                change.cancel()
                change, changed = None, False
                if not await self._still_authorized():
                    break
                await emit(b": heartbeat\n\n")
            await emit(b"", more=False)
        finally:
            self._relay.unsubscribe(self._key, queue)
            for task in (watcher, change):
                if task is not None:
                    task.cancel()
            await asyncio.gather(watcher, *([change] if change else []), return_exceptions=True)


def create_cardstation_routes(auth: LocalAuth, relay: CardstationRelay, origin: str) -> APIRouter:
    router = APIRouter()
    authenticated = actor_dependency(auth, origin)
    command_body = body_dependency(authenticated, 16384)

    async def cardstations(actor: Actor) -> dict[str, dict[str, object]]:
        devices = cast(list[dict[str, object]], (await auth.devices.list(actor))["devices"])
        return {str(item["id"]): item for item in devices if item["type"] == "cardstation"}

    async def owned(actor: Actor, device_id: str) -> tuple[DeviceKey, dict[str, object]]:
        device = (await cardstations(actor)).get(device_id.lower())
        if device is None:
            raise HttpError(404, {"kind": "NotFound", "message": "Cardstation not found"})
        return (actor.account_id, device_id.lower()), device

    async def list_devices(actor: Annotated[Actor, Depends(authenticated)]) -> Response:
        devices = await cardstations(actor)
        return json_response(
            {
                "devices": [
                    relay.summary((actor.account_id, device_id), device)
                    for device_id, device in devices.items()
                ]
            }
        )

    async def device_state(
        deviceId: UUIDPath, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        key, device = await owned(actor, deviceId)
        return json_response(relay.summary(key, device))

    async def device_events(
        deviceId: UUIDPath, request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        if request.query_params:
            raise HttpError(400, "Stream query parameters are not supported")
        key, device = await owned(actor, deviceId)
        if relay.closed:
            raise HttpError(503, "Cardstation relay temporarily unavailable")

        async def still_authorized() -> bool:
            try:
                await auth.require_actor(actor)
            except ActorError:
                return False
            return True

        return CardstationEvents(relay, key, device, still_authorized)

    async def send_command(
        deviceId: UUIDPath,
        actor: Annotated[Actor, Depends(authenticated)],
        body: Annotated[dict[str, object], Depends(command_body)],
    ) -> Response:
        try:
            request = CardstationCommandRequest.model_validate(body)
        except PydanticValidationError:
            raise HttpError(
                400, {"kind": "ValidationFailed", "message": "Invalid Cardstation command"}
            ) from None
        key, _ = await owned(actor, deviceId)
        try:
            return json_response(await relay.command(key, request))
        except CardstationUnavailable as cause:
            raise HttpError(409, {"kind": cause.kind, "message": str(cause)}) from None

    router.add_api_route(BASE + "/devices", list_devices, methods=["GET"], response_model=None)
    router.add_api_route(
        BASE + "/devices/{deviceId}/state", device_state, methods=["GET"], response_model=None
    )
    router.add_api_route(
        BASE + "/devices/{deviceId}/events", device_events, methods=["GET"], response_model=None
    )
    router.add_api_route(
        BASE + "/devices/{deviceId}/commands",
        send_command,
        methods=["POST"],
        response_model=None,
    )
    return router


def create_cardstation_socket(
    auth: LocalAuth, relay: CardstationRelay
) -> Callable[[WebSocket], Awaitable[None]]:
    """Plain Starlette endpoint: HTTP router dependencies do not apply to sockets."""

    async def device_socket(socket: WebSocket) -> None:
        await socket.accept()
        if relay.closed:
            await socket.close(CLOSE_UNAVAILABLE)
            return
        token = get_bearer_token(socket)
        actor = await auth.validate_session(token)
        if actor is None:
            await socket.close(CLOSE_UNAUTHENTICATED)
            return
        try:
            session = await auth.actor_session(actor)
        except ActorError:
            await socket.close(CLOSE_UNAUTHENTICATED)
            return
        if session.device is None or session.device.type != "cardstation":
            await socket.close(CLOSE_FORBIDDEN)
            return
        key = (actor.account_id, session.device.id.lower())
        connection = await relay.connect(key, socket)
        try:
            while True:
                text = await socket.receive_text()
                if len(text.encode("utf-8")) > MESSAGE_BYTES:
                    await socket.close(CLOSE_TOO_BIG)
                    return
                if await auth.validate_session(token) is None:
                    await socket.close(CLOSE_UNAUTHENTICATED)
                    return
                try:
                    message = _messages.validate_json(text)
                except PydanticValidationError:
                    await socket.close(CLOSE_POLICY)
                    return
                if isinstance(message, SnapshotMessage):
                    relay.publish(key, message.snapshot)
                elif isinstance(message, CommandResultMessage):
                    relay.resolve(key, message)
                elif isinstance(message, PingMessage):
                    await socket.send_json({"type": "pong"})
        except WebSocketDisconnect, RuntimeError:
            pass
        finally:
            relay.disconnect(key, connection)

    return device_socket
