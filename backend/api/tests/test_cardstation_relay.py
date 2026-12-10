"""Cardstation relay contract with application-boundary doubles."""

import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from unittest.mock import create_autospec

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError as PydanticValidationError
from spellbook_core.auth import LocalAuth
from spellbook_core.devices import DeviceSessions
from spellbook_core.models import Actor, SessionDevice, SessionInfo
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.inventory import Inventory
from starlette.types import Message
from starlette.websockets import WebSocketDisconnect

from spellbook_api.http.application import create_http_application
from spellbook_api.http.mtg.cardstation_models import (
    CardstationCommandRequest,
    CardstationDeviceSnapshot,
    CardstationSortRuleV1,
)
from spellbook_api.http.mtg.cardstation_relay import CardstationRelay, CardstationUnavailable
from spellbook_api.http.routes_saved_state import SavedStateRoutes
from spellbook_api.http.types import Configuration

ORIGIN = "https://candidate.example"
TOKEN = "a" * 43
OTHER_TOKEN = "b" * 43
BEARER = {"Authorization": f"Bearer {TOKEN}"}
OTHER_BEARER = {"Authorization": f"Bearer {OTHER_TOKEN}"}
EXPIRES = "2099-01-01T00:00:00.000Z"
SEEN = "2026-01-01T00:00:00.000Z"
ACTOR = Actor("account-one", "alice", "alice@example.test", "avatar", "artwork")
OTHER = Actor("account-two", "bob", "bob@example.test", "avatar", "artwork")
DEVICE_ID = "6f1c2b8e-4c1a-4d8e-9b2f-0a1b2c3d4e5f"
SCANNER_ID = "7f1c2b8e-4c1a-4d8e-9b2f-0a1b2c3d4e5f"
BASE = "/api/v1/mtg/cardstation"
RULE = {
    "dsl": "spellbook.cardstation.sort",
    "version": 1,
    "name": "Colors",
    "rules": [{"when": [{"field": "printedColor", "oneOf": ["red"]}], "slot": 2}],
    "fallbackSlot": 8,
}
SLOT = {
    "slot": 1,
    "label": "Reds",
    "boxId": None,
    "boxName": None,
    "cardCount": 4,
    "available": True,
    "stale": False,
    "observedAt": SEEN,
}
SNAPSHOT = {
    "revision": 3,
    "phase": "idle",
    "positionKnown": True,
    "simulation": True,
    "controlsEnabled": True,
    "slots": [SLOT],
    "activeRule": RULE,
    "job": None,
    "updatedAt": SEEN,
}


def linked(device_id: str, device_type: str) -> dict[str, object]:
    return {
        "id": device_id,
        "name": "Station",
        "type": device_type,
        "createdAt": SEEN,
        "lastSeenAt": SEEN,
        "expiresAt": EXPIRES,
    }


class Harness:
    def __init__(self, command_timeout: float = 5.0) -> None:
        self.auth: Any = create_autospec(LocalAuth, instance=True)
        self.auth.devices = create_autospec(DeviceSessions, instance=True)
        self.auth.validate_session.side_effect = lambda token: {
            TOKEN: ACTOR,
            OTHER_TOKEN: OTHER,
        }.get(token)
        self.auth.is_read_only_demo_session.return_value = False
        self.auth.require_actor.return_value = ACTOR
        self.auth.devices.list.side_effect = lambda actor: {
            "devices": (
                [linked(DEVICE_ID, "cardstation"), linked(SCANNER_ID, "scanner")]
                if actor is ACTOR
                else []
            )
        }
        self.device_session("cardstation")
        self.relay = CardstationRelay(command_timeout)
        self.app: FastAPI = create_http_application(
            Configuration(ORIGIN),
            auth=self.auth,
            catalog=create_autospec(Catalog, instance=True),
            inventory=create_autospec(Inventory, instance=True),
            saved_routes=create_autospec(SavedStateRoutes, instance=True),
            cardstation=self.relay,
        )

    def device_session(self, device_type: str | None) -> None:
        device = None if device_type is None else SessionDevice(DEVICE_ID, "Station", device_type)
        self.auth.actor_session.return_value = SessionInfo(ACTOR, EXPIRES, device)


@pytest.mark.parametrize(
    "headers,device_type,code",
    [({}, "cardstation", 4401), (BEARER, None, 4403), (BEARER, "scanner", 4403)],
)
def test_socket_rejects_missing_tokens_browser_and_other_device_sessions(
    headers: dict[str, str], device_type: str | None, code: int
) -> None:
    h = Harness()
    h.device_session(device_type)
    with (
        TestClient(h.app) as client,
        client.websocket_connect(BASE + "/ws", headers=headers) as socket,
        pytest.raises(WebSocketDisconnect) as closed,
    ):
        socket.receive_text()
    assert closed.value.code == code


def test_snapshot_reaches_list_and_state_and_disconnect_goes_offline() -> None:
    h = Harness()
    with TestClient(h.app) as client:
        before = client.get(BASE + "/devices", headers=BEARER).json()["devices"]
        assert [(d["deviceId"], d["connectionState"], d["snapshot"]) for d in before] == [
            (DEVICE_ID, "offline", None)
        ]
        with client.websocket_connect(BASE + "/ws", headers=BEARER) as socket:
            socket.send_json({"type": "ping"})
            assert socket.receive_json() == {"type": "pong"}
            socket.send_json({"type": "snapshot", "snapshot": SNAPSHOT})
            socket.send_json({"type": "ping"})
            socket.receive_json()
            state = client.get(f"{BASE}/devices/{DEVICE_ID}/state", headers=BEARER)
            assert state.headers["cache-control"] == "private, no-store"
            body = state.json()
            assert body["connectionState"] == "online"
            assert body["connectedAt"] is not None
            assert body["snapshot"] == SNAPSHOT
            assert body["lastSeenAt"] > SEEN
        after = client.get(f"{BASE}/devices/{DEVICE_ID}/state", headers=BEARER).json()
    assert after["connectionState"] == "offline"
    assert after["connectedAt"] is None
    assert after["snapshot"] == SNAPSHOT


@pytest.mark.parametrize(
    "message",
    [
        {"type": "snapshot", "snapshot": {**SNAPSHOT, "slots": [SLOT, SLOT]}},
        {"type": "snapshot", "snapshot": {**SNAPSHOT, "activeRule": {**RULE, "version": 2}}},
        {"type": "unknown"},
    ],
)
def test_invalid_device_messages_close_the_socket(message: dict[str, object]) -> None:
    h = Harness()
    with (
        TestClient(h.app) as client,
        client.websocket_connect(BASE + "/ws", headers=BEARER) as socket,
        pytest.raises(WebSocketDisconnect) as closed,
    ):
        socket.send_json(message)
        socket.receive_text()
    assert closed.value.code == 1008


@pytest.mark.parametrize(
    "command",
    [
        {"type": "set_sort_rule", "rule": RULE},
        {"type": "start"},
        {"type": "pause"},
        {"type": "stop"},
    ],
)
@pytest.mark.parametrize("status", ["accepted", "rejected"])
def test_commands_round_trip_device_results(command: dict[str, object], status: str) -> None:
    h = Harness()
    with (
        TestClient(h.app) as client,
        client.websocket_connect(BASE + "/ws", headers=BEARER) as socket,
        ThreadPoolExecutor(1) as pool,
    ):
        pending = pool.submit(
            client.post, f"{BASE}/devices/{DEVICE_ID}/commands", json=command, headers=BEARER
        )
        forwarded = socket.receive_json()
        assert forwarded["type"] == "command"
        assert forwarded["command"] == command
        reason = None if status == "accepted" else "position_unknown"
        socket.send_json(
            {
                "type": "command_result",
                "commandId": forwarded["commandId"],
                "status": status,
                "reason": reason,
                "revision": 4,
            }
        )
        response = pending.result(timeout=5)
    assert response.status_code == 200
    result = response.json()
    assert result.pop("completedAt")
    assert result == {
        "commandId": forwarded["commandId"],
        "deviceId": DEVICE_ID,
        "type": command["type"],
        "status": status,
        "reason": reason,
        "revision": 4,
    }


@pytest.mark.parametrize(
    "command",
    [
        {"type": "set_sort_rule"},
        {"type": "start", "rule": RULE},
        {"type": "set_sort_rule", "rule": {**RULE, "fallbackSlot": 9}},
        {"type": "home"},
    ],
)
def test_invalid_commands_are_rejected_before_forwarding(command: dict[str, object]) -> None:
    h = Harness()
    with TestClient(h.app) as client:
        response = client.post(
            f"{BASE}/devices/{DEVICE_ID}/commands", json=command, headers=BEARER
        )
    assert response.status_code == 400
    assert response.json()["kind"] == "ValidationFailed"


def test_offline_timeout_and_mid_command_disconnect_are_409() -> None:
    h = Harness(command_timeout=0.2)
    path = f"{BASE}/devices/{DEVICE_ID}/commands"
    with TestClient(h.app) as client:
        offline = client.post(path, json={"type": "start"}, headers=BEARER)
        assert (offline.status_code, offline.json()["kind"]) == (409, "DeviceOffline")
        with client.websocket_connect(BASE + "/ws", headers=BEARER) as socket:
            late = client.post(path, json={"type": "start"}, headers=BEARER)
            assert (late.status_code, late.json()["kind"]) == (409, "CommandTimeout")
            socket.receive_json()
        h.relay._command_timeout = 5.0
        with ThreadPoolExecutor(1) as pool:
            with client.websocket_connect(BASE + "/ws", headers=BEARER) as socket:
                pending = pool.submit(client.post, path, json={"type": "stop"}, headers=BEARER)
                socket.receive_json()
            dropped = pending.result(timeout=5)
    assert (dropped.status_code, dropped.json()["kind"]) == (409, "DeviceOffline")


@pytest.mark.parametrize("suffix", ["/state", "/events", "/commands"])
@pytest.mark.parametrize("device_id", [SCANNER_ID, DEVICE_ID])
def test_other_device_types_and_foreign_accounts_are_404(suffix: str, device_id: str) -> None:
    h = Harness()
    headers = BEARER if device_id == SCANNER_ID else OTHER_BEARER
    method = "POST" if suffix == "/commands" else "GET"
    with TestClient(h.app) as client:
        response = client.request(
            method,
            f"{BASE}/devices/{device_id}{suffix}",
            json={"type": "start"} if method == "POST" else None,
            headers=headers,
        )
        assert client.get(BASE + "/devices", headers=OTHER_BEARER).json() == {"devices": []}
    assert response.status_code == 404


def test_reconnect_replaces_the_previous_socket() -> None:
    h = Harness()
    with (
        TestClient(h.app) as client,
        client.websocket_connect(BASE + "/ws", headers=BEARER) as first,
        client.websocket_connect(BASE + "/ws", headers=BEARER) as second,
    ):
        with pytest.raises(WebSocketDisconnect) as replaced:
            first.receive_text()
        assert replaced.value.code == 4409
        second.send_json({"type": "ping"})
        assert second.receive_json() == {"type": "pong"}
        state = client.get(f"{BASE}/devices/{DEVICE_ID}/state", headers=BEARER).json()
        assert state["connectionState"] == "online"


class FakeSocket:
    async def close(self, code: int = 1000) -> None:
        pass


def test_events_stream_state_changes_and_end_on_relay_close() -> None:
    async def scenario() -> list[dict[str, object]]:
        h = Harness()
        frames: asyncio.Queue[Message] = asyncio.Queue()
        disconnect = asyncio.Event()

        async def receive() -> Message:
            await disconnect.wait()
            return {"type": "http.disconnect"}

        async def send(message: Message) -> None:
            await frames.put(message)

        async def state() -> dict[str, object]:
            body = (await asyncio.wait_for(frames.get(), 2))["body"].decode()
            assert body.startswith("event: state\ndata: ")
            return dict(json.loads(body.split("data: ", 1)[1]))

        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "https",
            "path": f"{BASE}/devices/{DEVICE_ID}/events",
            "raw_path": f"{BASE}/devices/{DEVICE_ID}/events".encode(),
            "query_string": b"",
            "root_path": "",
            "headers": [(b"authorization", BEARER["Authorization"].encode())],
            "client": ("127.0.0.1", 1),
            "server": ("candidate.example", 443),
        }
        stream = asyncio.create_task(h.app(scope, receive, send))
        start = await asyncio.wait_for(frames.get(), 2)
        headers = dict(start["headers"])
        assert start["status"] == 200
        assert headers[b"content-type"] == b"text/event-stream"
        assert headers[b"x-accel-buffering"] == b"no"
        seen = [await state()]
        key = (ACTOR.account_id, DEVICE_ID)
        connection = await h.relay.connect(key, FakeSocket())  # type: ignore[arg-type]
        seen.append(await state())
        h.relay.publish(key, CardstationDeviceSnapshot.model_validate(SNAPSHOT))
        seen.append(await state())
        h.relay.disconnect(key, connection)
        seen.append(await state())
        await h.relay.close()
        end = await asyncio.wait_for(frames.get(), 2)
        assert end == {"type": "http.response.body", "body": b"", "more_body": False}
        disconnect.set()
        await asyncio.wait_for(stream, 2)
        assert not h.relay._subscribers
        return seen

    seen = asyncio.run(scenario())
    assert [(s["connectionState"], s["snapshot"] is not None) for s in seen] == [
        ("offline", False),
        ("online", False),
        ("online", True),
        ("offline", True),
    ]


def test_sort_rule_model_matches_shared_golden_vectors() -> None:
    root = Path(__file__).resolve().parents[3]
    fixture = json.loads((root / "contracts/fixtures/cardstation-sort-rule.v1.json").read_text())
    assert CardstationSortRuleV1.model_validate(fixture["rule"]).model_dump() == fixture["rule"]
    for invalid in fixture["invalid"]:
        with pytest.raises(PydanticValidationError):
            CardstationSortRuleV1.model_validate(invalid)


def test_command_model_rejects_explicit_null_rule_for_non_sort_command() -> None:
    with pytest.raises(PydanticValidationError):
        CardstationCommandRequest.model_validate({"type": "start", "rule": None})


def test_revoked_device_socket_cannot_publish_snapshot() -> None:
    h = Harness()
    with TestClient(h.app) as client:
        with client.websocket_connect(BASE + "/ws", headers=BEARER) as socket:
            h.auth.validate_session.side_effect = lambda _token: None
            socket.send_json({"type": "snapshot", "snapshot": SNAPSHOT})
            with pytest.raises(WebSocketDisconnect) as exc:
                socket.receive_text()
            assert exc.value.code == 4401
        h.auth.validate_session.side_effect = lambda token: {TOKEN: ACTOR}.get(token)
        state = client.get(f"{BASE}/devices/{DEVICE_ID}/state", headers=BEARER).json()
        assert state["snapshot"] is None


def test_multibyte_message_over_64kib_bytes_is_rejected() -> None:
    h = Harness()
    with (
        TestClient(h.app) as client,
        client.websocket_connect(BASE + "/ws", headers=BEARER) as socket,
    ):
        # 20,000 4-byte emoji characters = 80,000 UTF-8 bytes (> 65,536) while len() < 65,536.
        socket.send_text("\U0001f0cf" * 20_000)
        with pytest.raises(WebSocketDisconnect) as exc:
            socket.receive_text()
        assert exc.value.code == 1009


def test_stalled_send_respects_command_timeout() -> None:
    class StalledSocket(FakeSocket):
        async def send_json(self, payload: object) -> None:
            await asyncio.sleep(10)

    async def scenario() -> None:
        h = Harness(command_timeout=0.05)
        key = (ACTOR.account_id, DEVICE_ID)
        await h.relay.connect(key, StalledSocket())  # type: ignore[arg-type]
        with pytest.raises(CardstationUnavailable) as exc:
            await h.relay.command(key, CardstationCommandRequest(type="pause"))
        assert exc.value.kind == "CommandTimeout"
        assert not h.relay._pending

    asyncio.run(scenario())
