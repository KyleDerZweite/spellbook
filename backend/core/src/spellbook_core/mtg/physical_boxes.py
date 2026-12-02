"""Account-owned Physical Boxes for Cardstation preview."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import TypedDict, cast
from unicodedata import category
from uuid import UUID

from psycopg.types.json import Jsonb

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, Transaction, transaction
from spellbook_core.errors import ActorError, RequestConflictError, ValidationError
from spellbook_core.fingerprint import mutation_fingerprint
from spellbook_core.models import Actor
from spellbook_core.mtg.cardstation_sort_rule import SortPredicate, parse_sort_predicates
from spellbook_core.mtg.errors import AllocationConflictError, PhysicalBoxNotFoundError
from spellbook_core.validation import MISSING, positive_quantity


class PhysicalBox(TypedDict):
    id: str
    name: str
    condition: list[SortPredicate] | None


class BoxAllocation(TypedDict):
    boxId: str
    boxName: str
    quantity: int


class EntryAllocationSummary(TypedDict):
    entryId: str
    ownedQuantity: int
    allocatedQuantity: int
    unallocatedQuantity: int
    allocations: list[BoxAllocation]


class PhysicalBoxItem(TypedDict):
    entryId: str
    name: str
    setCode: str
    finish: str
    condition: str
    quantity: int


class PhysicalBoxContents(TypedDict):
    box: PhysicalBox
    totalQuantity: int
    items: list[PhysicalBoxItem]


class RelocationAcknowledgement(TypedDict):
    requestId: str
    entryId: str
    fromBoxId: str | None
    toBoxId: str | None
    quantity: int
    entry: EntryAllocationSummary


def canonical_uuid(value: object, field: str) -> str:
    try:
        if isinstance(value, str) and str(UUID(value)) == value:
            return value
    except ValueError:
        pass
    raise ValidationError(f"{field} must be a canonical UUID")


def optional_box_id(value: object, field: str) -> str | None:
    return None if value is None else canonical_uuid(value, field)


def normalize_box_name(value: object) -> str:
    if isinstance(value, str):
        name = value.strip()
        if 1 <= len(name) <= 64 and not any(
            category(char) in {"Cc", "Cf", "Cs", "Zl", "Zp"} or char in "\ufffe\uffff"
            for char in name
        ):
            return name
    raise ValidationError("Physical Box name must contain 1 to 64 printable characters")


def box_from_row(row: tuple[object, ...]) -> PhysicalBox:
    return {
        "id": str(row[0]),
        "name": cast(str, row[1]),
        "condition": cast(list[SortPredicate] | None, row[2]),
    }


class PhysicalBoxes:
    def __init__(self, pool: ConnectionPool, auth: SessionAuth) -> None:
        self._pool = pool
        self._auth = auth

    @asynccontextmanager
    async def _owner_write(self, actor: Actor) -> AsyncIterator[tuple[Transaction, str]]:
        session = await self._auth.actor_session(actor)
        if session.device is not None:
            raise ActorError()
        account = session.user.account_id
        async with transaction(self._pool) as tx:
            await tx.execute(
                "SELECT account_id FROM user_profiles WHERE account_id=%s FOR UPDATE", (account,)
            )
            trusted = await self._auth.require_actor_for_write(actor, tx)
            if trusted.account_id != account:
                raise ActorError()
            yield tx, account

    @asynccontextmanager
    async def _owner_read(self, actor: Actor) -> AsyncIterator[tuple[Transaction, str]]:
        session = await self._auth.actor_session(actor)
        if session.device is not None:
            raise ActorError()
        async with transaction(self._pool, read_only=True) as tx:
            owner = await self._auth.require_actor(actor, tx)
            yield tx, owner.account_id

    async def list(self, actor: Actor) -> list[PhysicalBox]:
        async with self._owner_read(actor) as (tx, account):
            cursor = await tx.execute(
                "SELECT id, name, condition FROM physical_boxes "
                "WHERE account_id=%s ORDER BY name, id",
                (account,),
            )
            return [box_from_row(row) for row in await cursor.fetchall()]

    async def get(self, actor: Actor, box_id: str) -> PhysicalBox | None:
        async with transaction(self._pool, read_only=True) as tx:
            owner = await self._auth.require_actor(actor, tx)
            cursor = await tx.execute(
                "SELECT id, name, condition FROM physical_boxes WHERE id=%s AND account_id=%s",
                (box_id, owner.account_id),
            )
            row = await cursor.fetchone()
            return box_from_row(row) if row is not None else None

    async def create(self, actor: Actor, name: object, request_id: object) -> PhysicalBox:
        name = normalize_box_name(name)
        canonical_uuid(request_id, "requestId")
        async with self._owner_write(actor) as (tx, account):
            previous = await tx.execute(
                "SELECT id, creation_name FROM physical_boxes "
                "WHERE account_id=%s AND request_id=%s",
                (account, request_id),
            )
            row = await previous.fetchone()
            if row is not None:
                if row[1] != name:
                    raise RequestConflictError(
                        "requestId has already been used for a different name"
                    )
                return {"id": str(row[0]), "name": name, "condition": None}
            cursor = await tx.execute(
                "INSERT INTO physical_boxes(account_id, request_id, creation_name, name) "
                "VALUES (%s, %s, %s, %s) RETURNING id, name, condition",
                (account, request_id, name, name),
            )
            row = await cursor.fetchone()
            assert row is not None
            return box_from_row(row)

    async def update(
        self, actor: Actor, box_id: str, changes: dict[str, object]
    ) -> PhysicalBox | None:
        if not changes or changes.keys() - {"name", "condition"}:
            raise ValidationError("Supply a name or condition")
        name = normalize_box_name(changes["name"]) if "name" in changes else None
        condition = changes.get("condition")
        stored_condition = (
            Jsonb(parse_sort_predicates(condition)) if condition is not None else None
        )
        async with self._owner_write(actor) as (tx, account):
            cursor = await tx.execute(
                "UPDATE physical_boxes SET name=COALESCE(%s, name), "
                "condition=CASE WHEN %s THEN %s ELSE condition END "
                "WHERE id=%s AND account_id=%s RETURNING id, name, condition",
                (name, "condition" in changes, stored_condition, box_id, account),
            )
            row = await cursor.fetchone()
            return box_from_row(row) if row is not None else None

    async def list_entry_allocations(self, actor: Actor, entry_id: str) -> EntryAllocationSummary:
        async with self._owner_read(actor) as (tx, account):
            return await _entry_summary(tx, account, entry_id)

    async def list_box_contents(self, actor: Actor, box_id: str) -> PhysicalBoxContents:
        async with self._owner_read(actor) as (tx, account):
            cursor = await tx.execute(
                "SELECT id, name, condition FROM physical_boxes WHERE id=%s AND account_id=%s",
                (box_id, account),
            )
            row = await cursor.fetchone()
            if row is None:
                raise PhysicalBoxNotFoundError()
            cursor = await tx.execute(
                "SELECT c.id, c.name, c.set_code, c.finish, c.condition, a.quantity "
                "FROM physical_box_allocations a "
                "JOIN inventory_cards c ON c.id=a.entry_id AND c.account_id=a.account_id "
                "JOIN inventories i ON i.id=c.inventory_id AND i.account_id=a.account_id "
                "WHERE a.account_id=%s AND a.physical_box_id=%s ORDER BY c.name, c.id",
                (account, box_id),
            )
            items: list[PhysicalBoxItem] = [
                {
                    "entryId": str(item[0]),
                    "name": cast(str, item[1]),
                    "setCode": cast(str, item[2]),
                    "finish": cast(str, item[3]),
                    "condition": cast(str, item[4]),
                    "quantity": cast(int, item[5]),
                }
                for item in await cursor.fetchall()
            ]
            return {
                "box": box_from_row(row),
                "totalQuantity": sum(item["quantity"] for item in items),
                "items": items,
            }

    async def relocate(
        self,
        actor: Actor,
        *,
        request_id: object,
        entry_id: object,
        from_box_id: object = None,
        to_box_id: object = None,
        quantity: object = MISSING,
    ) -> RelocationAcknowledgement:
        request = canonical_uuid(request_id, "requestId")
        entry = canonical_uuid(entry_id, "entryId")
        source = optional_box_id(from_box_id, "fromBoxId")
        target = optional_box_id(to_box_id, "toBoxId")
        amount = positive_quantity(quantity)
        if source == target:
            raise ValidationError("fromBoxId and toBoxId must differ")
        request_hash = mutation_fingerprint(
            {"entryId": entry, "fromBoxId": source, "toBoxId": target, "quantity": amount}
        )
        async with self._owner_write(actor) as (tx, account):
            cursor = await tx.execute(
                "SELECT request_hash, acknowledgement FROM physical_box_relocation_requests "
                "WHERE account_id=%s AND request_id=%s",
                (account, request),
            )
            previous = await cursor.fetchone()
            if previous is not None:
                if previous[0] != request_hash:
                    raise RequestConflictError(
                        "requestId has already been used for a different relocation"
                    )
                return cast(RelocationAcknowledgement, previous[1])
            summary = await _entry_summary(tx, account, entry, lock=True)
            boxes = [box for box in (source, target) if box is not None]
            cursor = await tx.execute(
                "SELECT count(*) FROM physical_boxes WHERE account_id=%s AND id=ANY(%s::uuid[])",
                (account, boxes),
            )
            found = await cursor.fetchone()
            if found is None or found[0] != len(boxes):
                raise PhysicalBoxNotFoundError()
            available = (
                summary["unallocatedQuantity"]
                if source is None
                else next(
                    (a["quantity"] for a in summary["allocations"] if a["boxId"] == source), 0
                )
            )
            if amount > available:
                raise AllocationConflictError(
                    "Not enough copies at the source to relocate", available, amount
                )
            if source is not None and amount == available:
                await tx.execute(
                    "DELETE FROM physical_box_allocations "
                    "WHERE physical_box_id=%s AND entry_id=%s",
                    (source, entry),
                )
            elif source is not None:
                await tx.execute(
                    "UPDATE physical_box_allocations SET quantity=quantity-%s, updated_at=now() "
                    "WHERE physical_box_id=%s AND entry_id=%s",
                    (amount, source, entry),
                )
            if target is not None:
                await tx.execute(
                    "INSERT INTO physical_box_allocations"
                    "(account_id, physical_box_id, entry_id, quantity) VALUES (%s, %s, %s, %s) "
                    "ON CONFLICT (physical_box_id, entry_id) DO UPDATE SET "
                    "quantity=physical_box_allocations.quantity+EXCLUDED.quantity, "
                    "updated_at=now()",
                    (account, target, entry, amount),
                )
            acknowledgement: RelocationAcknowledgement = {
                "requestId": request,
                "entryId": entry,
                "fromBoxId": source,
                "toBoxId": target,
                "quantity": amount,
                "entry": await _entry_summary(tx, account, entry),
            }
            await tx.execute(
                "INSERT INTO physical_box_relocation_requests"
                "(account_id, request_id, request_hash, acknowledgement) VALUES (%s, %s, %s, %s)",
                (account, request, request_hash, Jsonb(acknowledgement)),
            )
            return acknowledgement


async def _entry_summary(
    tx: Transaction, account: str, entry_id: str, *, lock: bool = False
) -> EntryAllocationSummary:
    if lock:
        await tx.execute(
            "SELECT 1 FROM inventory_cards "
            "WHERE id=%s AND account_id=%s AND game='mtg' FOR UPDATE",
            (entry_id, account),
        )
    # One statement keeps quantity and allocations in a single snapshot under READ COMMITTED.
    cursor = await tx.execute(
        "SELECT c.quantity, b.id, b.name, a.quantity FROM inventory_cards c "
        "JOIN inventories i ON i.id=c.inventory_id AND i.account_id=c.account_id "
        "LEFT JOIN physical_box_allocations a "
        "ON a.entry_id=c.id AND a.account_id=c.account_id "
        "LEFT JOIN physical_boxes b ON b.id=a.physical_box_id AND b.account_id=a.account_id "
        "WHERE c.id=%s AND c.account_id=%s AND c.game='mtg' ORDER BY b.name, b.id",
        (entry_id, account),
    )
    rows = await cursor.fetchall()
    if not rows:
        raise PhysicalBoxNotFoundError("Inventory entry not found")
    owned = cast(int, rows[0][0])
    allocations: list[BoxAllocation] = [
        {"boxId": str(item[1]), "boxName": cast(str, item[2]), "quantity": cast(int, item[3])}
        for item in rows
        if item[1] is not None
    ]
    allocated = sum(item["quantity"] for item in allocations)
    return {
        "entryId": entry_id,
        "ownedQuantity": owned,
        "allocatedQuantity": allocated,
        "unallocatedQuantity": owned - allocated,
        "allocations": allocations,
    }
