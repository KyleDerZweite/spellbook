"""In-memory two-way relay between outbound Cardstation sockets and account clients.

The relay forwards commands and stores the latest device-reported snapshot. It never moves
hardware itself and never mutates Inventory or Physical Boxes. State is per API process and is
lost on restart; devices republish their snapshot after reconnecting.
"""

import asyncio
from contextlib import suppress
from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import uuid4

from spellbook_core.db import iso_timestamp
from starlette.websockets import WebSocket

from spellbook_api.http.mtg.cardstation_models import (
    CardstationCommandRequest,
    CardstationDeviceSnapshot,
    CommandResultMessage,
)

DeviceKey = tuple[str, str]
"""(account ID, linked device ID)."""

COMMAND_TIMEOUT_SECONDS = 10.0
CLOSE_GOING_AWAY = 1001
CLOSE_REPLACED = 4409


class CardstationUnavailable(Exception):
    """The device is offline, disconnected mid-command or did not answer in time."""

    def __init__(self, kind: str, message: str) -> None:
        self.kind = kind
        super().__init__(message)


def now() -> str:
    return iso_timestamp(datetime.now(UTC))


@dataclass(eq=False)
class Connection:
    socket: WebSocket
    connected_at: str = field(default_factory=now)


@dataclass
class _Live:
    last_seen_at: str
    snapshot: dict[str, object] | None = None


class CardstationRelay:
    def __init__(self, command_timeout: float = COMMAND_TIMEOUT_SECONDS) -> None:
        self._command_timeout = command_timeout
        self._connections: dict[DeviceKey, Connection] = {}
        self._live: dict[DeviceKey, _Live] = {}
        self._subscribers: dict[DeviceKey, set[asyncio.Queue[bool]]] = {}
        self._pending: dict[str, tuple[DeviceKey, asyncio.Future[CommandResultMessage]]] = {}
        self.closed = False

    # Device side

    async def connect(self, key: DeviceKey, socket: WebSocket) -> Connection:
        connection = Connection(socket)
        previous = self._connections.get(key)
        self._connections[key] = connection
        self._touch(key)
        if previous is not None:
            self._fail_pending(key)
            with suppress(Exception):
                await previous.socket.close(CLOSE_REPLACED)
        self._notify(key)
        return connection

    def disconnect(self, key: DeviceKey, connection: Connection) -> None:
        if self._connections.get(key) is not connection:
            return  # Already replaced by a newer socket of the same device.
        del self._connections[key]
        self._fail_pending(key)
        self._notify(key)

    def publish(self, key: DeviceKey, snapshot: CardstationDeviceSnapshot) -> None:
        self._touch(key).snapshot = snapshot.model_dump(mode="json")
        self._notify(key)

    def resolve(self, key: DeviceKey, result: CommandResultMessage) -> None:
        self._touch(key)
        pending = self._pending.get(result.commandId)
        if pending is not None and pending[0] == key and not pending[1].done():
            pending[1].set_result(result)

    def _touch(self, key: DeviceKey) -> _Live:
        live = self._live.setdefault(key, _Live(now()))
        live.last_seen_at = now()
        return live

    # Client side

    def summary(self, key: DeviceKey, device: dict[str, object]) -> dict[str, object]:
        """Combine a linked device row with the relay's live state."""
        connection = self._connections.get(key)
        live = self._live.get(key)
        seen = str(device["lastSeenAt"])
        return {
            "deviceId": key[1],
            "name": device["name"],
            "connectionState": "online" if connection else "offline",
            "connectedAt": connection.connected_at if connection else None,
            "lastSeenAt": max(seen, live.last_seen_at) if live else seen,
            "snapshot": live.snapshot if live else None,
        }

    async def command(
        self, key: DeviceKey, request: CardstationCommandRequest
    ) -> dict[str, object]:
        connection = self._connections.get(key)
        if connection is None:
            raise CardstationUnavailable("DeviceOffline", "The Cardstation is offline")
        command_id = str(uuid4())
        future: asyncio.Future[CommandResultMessage] = asyncio.get_running_loop().create_future()
        self._pending[command_id] = (key, future)
        try:
            async with asyncio.timeout(self._command_timeout):
                await connection.socket.send_json(
                    {
                        "type": "command",
                        "commandId": command_id,
                        "command": request.model_dump(mode="json", exclude_none=True),
                    }
                )
                result = await future
        except TimeoutError:
            raise CardstationUnavailable(
                "CommandTimeout", "The Cardstation did not answer in time"
            ) from None
        except CardstationUnavailable:
            raise
        except Exception:
            raise CardstationUnavailable("DeviceOffline", "The Cardstation is offline") from None
        finally:
            del self._pending[command_id]
        return {
            "commandId": command_id,
            "deviceId": key[1],
            "type": request.type,
            "status": result.status,
            "reason": result.reason,
            "revision": result.revision,
            "completedAt": now(),
        }

    def subscribe(self, key: DeviceKey) -> asyncio.Queue[bool]:
        """Coalescing change signal: True means state changed, False means the relay closed."""
        queue: asyncio.Queue[bool] = asyncio.Queue(maxsize=1)
        if self.closed:
            queue.put_nowait(False)
        self._subscribers.setdefault(key, set()).add(queue)
        return queue

    def unsubscribe(self, key: DeviceKey, queue: asyncio.Queue[bool]) -> None:
        subscribers = self._subscribers.get(key)
        if subscribers is not None:
            subscribers.discard(queue)
            if not subscribers:
                del self._subscribers[key]

    def _notify(self, key: DeviceKey) -> None:
        for queue in self._subscribers.get(key, ()):
            if queue.empty():
                queue.put_nowait(True)

    def _fail_pending(self, key: DeviceKey) -> None:
        for owner, future in self._pending.values():
            if owner == key and not future.done():
                future.set_exception(
                    CardstationUnavailable("DeviceOffline", "The Cardstation disconnected")
                )

    async def close(self) -> None:
        """Pre-drain shutdown: end SSE streams, fail commands and close device sockets."""
        self.closed = True
        for subscribers in self._subscribers.values():
            for queue in subscribers:
                if not queue.empty():
                    queue.get_nowait()
                queue.put_nowait(False)
        for key in tuple(self._connections):
            self._fail_pending(key)
        connections = tuple(self._connections.values())
        self._connections.clear()
        await asyncio.gather(
            *(item.socket.close(CLOSE_GOING_AWAY) for item in connections),
            return_exceptions=True,
        )
