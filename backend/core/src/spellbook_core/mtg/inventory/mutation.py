"""Inventory mutation transaction core: prepare, authorize, replay, apply and receipt."""

from dataclasses import replace
from datetime import UTC, datetime
from typing import cast
from uuid import uuid4

from psycopg import errors as pg_errors
from psycopg.rows import class_row
from psycopg.types.json import Jsonb

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, Transaction, transaction
from spellbook_core.errors import ActorError, RequestConflictError, ValidationError
from spellbook_core.fingerprint import mutation_fingerprint
from spellbook_core.models import Actor
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.errors import (
    AllocationConflictError,
    InventoryGroupConflictError,
    InventoryNotFoundError,
    InventoryQuantityChangedError,
    NotesConflictError,
)
from spellbook_core.mtg.inventory.groups import (
    create_group,
    delete_group,
    rename_group,
    replace_memberships,
)
from spellbook_core.mtg.inventory.import_parsing import preview_import
from spellbook_core.mtg.inventory.models import (
    AddOperation,
    InventoryAcknowledgement,
    InventoryChange,
    InventoryIntent,
    Operation,
    PatchOperation,
    PreparedInventoryMutation,
    RecordedInventoryMutation,
    _sql_text,
    normalize_add,
    read_inventory_acknowledgement,
)
from spellbook_core.mtg.inventory_import import (
    InventoryImportInput,
    InventoryImportSummary,
)
from spellbook_core.mtg.inventory_read import _ENTRY_COLUMNS, _EntryRow
from spellbook_core.mtg.models import CardDocument
from spellbook_core.validation import (
    INVENTORY_SOURCES,
    MISSING,
    assert_request_id,
    normalize_quantity,
    normalize_source,
    positive_quantity,
)


def _change(
    entry: _EntryRow, delta: int, quantity: int | None = None, notes_revision: str | None = None
) -> InventoryChange:
    return {
        "entryId": entry.id,
        "catalogCardId": entry.catalog_card_id,
        "finish": entry.finish,
        "condition": entry.condition,
        "quantity": entry.quantity if quantity is None else quantity,
        "delta": delta,
        "notesRevision": entry.notes_revision if notes_revision is None else notes_revision,
    }


def _check_notes(entry: _EntryRow, operation: AddOperation | PatchOperation) -> None:
    if "notes" not in operation:
        return
    if "notesRevision" not in operation:
        raise ValidationError("notesRevision is required when editing Notes")
    if operation["notesRevision"] != entry.notes_revision:
        raise NotesConflictError(
            {"entryId": entry.id, "notes": entry.notes, "notesRevision": entry.notes_revision}
        )


def _now() -> datetime:
    now = datetime.now(UTC)
    return now.replace(microsecond=now.microsecond // 1000 * 1000)


async def _receipt(
    tx: Transaction, account_id: str, intent: InventoryIntent, fingerprint: str
) -> InventoryAcknowledgement | None:
    row = await (
        await tx.execute(
            "SELECT request_hash,acknowledgement FROM inventory_mutation_requests "
            "WHERE account_id=%s AND request_id=%s LIMIT 1",
            (account_id, _sql_text(intent.request_id)),
        )
    ).fetchone()
    if row is None:
        return None
    if row[0] != fingerprint:
        raise RequestConflictError()
    return read_inventory_acknowledgement(row[1], intent.request_id)


class InventoryMutationCore:
    _pool: ConnectionPool
    _catalog: Catalog
    _auth: SessionAuth

    def __init__(self, pool: ConnectionPool, catalog: Catalog, auth: SessionAuth):
        self._pool = pool
        self._catalog = catalog
        self._auth = auth

    async def prepare(
        self, actor: Actor, intent: InventoryIntent, hash: str
    ) -> PreparedInventoryMutation | RecordedInventoryMutation:
        current = await self._auth.require_actor(actor)
        async with transaction(self._pool, read_only=True) as tx:
            prior = await _receipt(tx, current.account_id, intent, hash)
        if prior is not None:
            return RecordedInventoryMutation(prior)
        import_summary: InventoryImportSummary | None = None
        if intent.import_input is not None:
            imported = intent.import_input
            preview = await preview_import(self._catalog, imported)
            operations: list[Operation] = [
                normalize_add(
                    {
                        "catalogCardId": resolved["card"]["id"],
                        "quantity": resolved["line"]["quantity"],
                        "finish": resolved["line"].get("finish", imported["finish"]),
                        "condition": resolved["line"].get("condition", imported["condition"]),
                    }
                )
                for resolved in preview["resolved"]
                if resolved["line"]["role"] == "main"
            ]
            if not operations:
                raise ValidationError("No resolved Inventory lines to commit")
            if len(operations) > 1000:
                raise ValidationError("Supply at most 1000 Inventory import lines")
            import_summary = {
                "resolvedCount": len(operations),
                "unresolvedCount": len(preview["unresolved"]),
                "ambiguousCount": len(preview["ambiguous"]),
            }
            intent = replace(intent, operations=tuple(operations))
        printings: dict[str, CardDocument] = {}
        for operation in intent.operations:
            if operation["op"] != "add":
                continue
            identifier = operation["catalogCardId"]
            if identifier not in printings:
                printings[identifier] = await self._catalog.get_catalog_printing(identifier)
        return PreparedInventoryMutation(
            actor, current.account_id, intent, hash, printings, import_summary
        )

    async def authorize(self, tx: Transaction, prepared: PreparedInventoryMutation) -> str:
        await tx.execute(
            "SELECT account_id FROM user_profiles WHERE account_id=%s FOR UPDATE",
            (prepared.account_id,),
        )
        current = await self._auth.require_actor(prepared.actor, tx)
        if current.account_id != prepared.account_id:
            raise ActorError()
        return current.account_id

    async def replay(
        self, tx: Transaction, prepared: PreparedInventoryMutation
    ) -> InventoryAcknowledgement | None:
        return await _receipt(tx, prepared.account_id, prepared.input, prepared.hash)

    async def apply(
        self, tx: Transaction, prepared: PreparedInventoryMutation
    ) -> InventoryAcknowledgement:
        row = await (
            await tx.execute(
                "SELECT id::text,revision::text FROM inventories "
                "WHERE account_id=%s AND game='mtg' LIMIT 1",
                (prepared.account_id,),
            )
        ).fetchone()
        if row is None:
            row = await (
                await tx.execute(
                    "INSERT INTO inventories(id,account_id,game) VALUES (%s,%s,'mtg') "
                    "ON CONFLICT DO NOTHING RETURNING id::text,revision::text",
                    (uuid4(), prepared.account_id),
                )
            ).fetchone()
            if row is None:
                row = await (
                    await tx.execute(
                        "SELECT id::text,revision::text FROM inventories "
                        "WHERE account_id=%s AND game='mtg' LIMIT 1",
                        (prepared.account_id,),
                    )
                ).fetchone()
        if row is None:
            raise RuntimeError("Inventory unavailable")
        locked = await (
            await tx.execute(
                "SELECT id::text,revision::text FROM inventories WHERE id=%s FOR UPDATE",
                (row[0],),
            )
        ).fetchone()
        if locked is None:
            raise RuntimeError("Inventory unavailable")
        inventory_id, revision = str(locked[0]), str(locked[1])
        entry_ids: set[str] = set()
        for operation in prepared.input.operations:
            if operation["op"] in {"patch", "remove", "memberships", "reorder"}:
                entry_ids.add(cast(PatchOperation, operation)["entryId"])
            if operation["op"] != "add":
                continue
            matches = await (
                await tx.execute(
                    "SELECT id::text FROM inventory_cards WHERE inventory_id=%s "
                    "AND catalog_card_id=%s AND finish=%s AND condition=%s",
                    (
                        inventory_id,
                        operation["catalogCardId"],
                        operation["finish"],
                        operation["condition"],
                    ),
                )
            ).fetchall()
            entry_ids.update(str(match[0]) for match in matches)
        if entry_ids:
            await tx.execute(
                "SELECT id FROM inventory_cards WHERE inventory_id=%s "
                "AND id=ANY(%s::uuid[]) ORDER BY id FOR UPDATE",
                (inventory_id, sorted(entry_ids)),
            )
        group_ids: set[str] = set()
        for operation in prepared.input.operations:
            if operation["op"] in ("group-rename", "group-delete"):
                group_ids.add(operation["groupId"])
            elif operation["op"] == "memberships":
                group_ids.update(operation["groupIds"])
        if group_ids:
            await tx.execute(
                "SELECT id FROM inventory_groups WHERE inventory_id=%s "
                "AND id=ANY(%s::uuid[]) ORDER BY id FOR UPDATE",
                (inventory_id, sorted(group_ids)),
            )
        ack: InventoryAcknowledgement = {
            "requestId": prepared.input.request_id,
            "inventoryId": inventory_id,
            "revision": revision,
            "changes": [],
            "removedEntryIds": [],
            "groups": [],
            "removedGroupIds": [],
            "memberships": [],
        }
        if prepared.import_summary is not None:
            ack["import"] = prepared.import_summary
        changed = False
        for operation in prepared.input.operations:
            changed = (
                await self._apply_operation(tx, prepared, inventory_id, operation, ack) or changed
            )
        if changed:
            await tx.execute(
                "UPDATE inventories SET revision=revision+1,updated_at=%s WHERE id=%s",
                (_now(), inventory_id),
            )
            ack["revision"] = str(int(revision) + 1)
        return ack

    async def _add(
        self,
        tx: Transaction,
        prepared: PreparedInventoryMutation,
        inventory_id: str,
        operation: AddOperation,
    ) -> _EntryRow:
        printing = prepared.printings.get(operation["catalogCardId"])
        if printing is None:
            raise ValidationError("Catalog printing is unavailable")
        if not printing[
            "is_foil_available" if operation["finish"] == "foil" else "is_nonfoil_available"
        ]:
            raise ValidationError("Printing does not support this finish")
        target = (inventory_id, printing["id"], operation["finish"], operation["condition"])
        where = "inventory_id=%s AND catalog_card_id=%s AND finish=%s AND condition=%s"
        now = _now()
        async with tx.cursor(row_factory=class_row(_EntryRow)) as cursor:
            await cursor.execute(
                f"SELECT {_ENTRY_COLUMNS} FROM inventory_cards WHERE {where} FOR UPDATE", target
            )
            existing = await cursor.fetchone()
            if existing:
                next_notes, notes_revision = existing.notes, existing.notes_revision
                _check_notes(existing, operation)
                if "notes" in operation:
                    next_notes = operation["notes"]
                    if next_notes != existing.notes:
                        notes_revision = str(int(notes_revision) + 1)
                quantity = positive_quantity(existing.quantity + operation["quantity"])
                if "notes" in operation:
                    await cursor.execute(
                        "UPDATE inventory_cards SET "
                        "quantity=%s,notes=%s,notes_revision=%s,updated_at=%s "
                        f"WHERE {where} RETURNING {_ENTRY_COLUMNS}",
                        (quantity, _sql_text(next_notes), notes_revision, now, *target),
                    )
                else:
                    await cursor.execute(
                        "UPDATE inventory_cards SET quantity=%s,updated_at=%s "
                        f"WHERE {where} RETURNING {_ENTRY_COLUMNS}",
                        (quantity, now, *target),
                    )
            else:
                last = await (
                    await tx.execute(
                        "SELECT spellbook_position FROM inventory_cards WHERE inventory_id=%s "
                        "ORDER BY spellbook_position DESC LIMIT 1",
                        (inventory_id,),
                    )
                ).fetchone()
                position = int(str(last[0])) + 1 if last else 0
                if position > 2147483647:
                    raise ValidationError("Inventory display position range exhausted")
                await cursor.execute(
                    "INSERT INTO inventory_cards(id,inventory_id,account_id,game,catalog_card_id,"
                    "canonical_card_id,name,set_code,image_uri,finish,condition,quantity,notes,"
                    "spellbook_position,created_at,updated_at) "
                    "VALUES (%s,%s,%s,'mtg',%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) "
                    f"RETURNING {_ENTRY_COLUMNS}",
                    (
                        uuid4(),
                        inventory_id,
                        prepared.account_id,
                        printing["id"],
                        printing["oracle_id"],
                        printing["name"],
                        printing["set_code"],
                        printing["image_uri"],
                        operation["finish"],
                        operation["condition"],
                        operation["quantity"],
                        _sql_text(operation.get("notes", "")),
                        position,
                        now,
                        now,
                    ),
                )
            result = await cursor.fetchone()
        if result is None:
            raise RuntimeError("Inventory entry unavailable")
        return result

    async def _apply_operation(
        self,
        tx: Transaction,
        prepared: PreparedInventoryMutation,
        inventory_id: str,
        operation: Operation,
        ack: InventoryAcknowledgement,
    ) -> bool:
        if operation["op"] == "add":
            added = await self._add(tx, prepared, inventory_id, operation)
            ack["changes"].append(_change(added, operation["quantity"]))
            return True
        now = _now()
        if operation["op"] == "group-create":
            return await create_group(tx, inventory_id, operation["name"], ack)
        if operation["op"] == "group-rename":
            return await rename_group(
                tx, inventory_id, operation["groupId"], operation["name"], now, ack
            )
        if operation["op"] == "group-delete":
            return await delete_group(tx, inventory_id, operation["groupId"], ack)
        assert operation["op"] in ("patch", "remove", "memberships", "reorder")
        target_entry = (operation["entryId"], inventory_id, prepared.account_id)
        where = "id=%s AND inventory_id=%s AND account_id=%s AND game='mtg'"
        async with tx.cursor(row_factory=class_row(_EntryRow)) as cursor:
            await cursor.execute(
                f"SELECT {_ENTRY_COLUMNS} FROM inventory_cards WHERE {where} FOR UPDATE",
                target_entry,
            )
            entry = await cursor.fetchone()
        if entry is None:
            raise InventoryNotFoundError("Inventory entry not found")
        if operation["op"] == "memberships":
            return await replace_memberships(
                tx, inventory_id, entry.id, operation["groupIds"], ack
            )
        if operation["op"] == "remove":
            if "expectedQuantity" in operation and entry.quantity != operation["expectedQuantity"]:
                raise InventoryQuantityChangedError(entry.quantity)
            await tx.execute(f"DELETE FROM inventory_cards WHERE {where}", target_entry)
            ack["removedEntryIds"].append(entry.id)
            ack["changes"].append(_change(entry, -entry.quantity, 0))
            return True
        if operation["op"] == "reorder":
            rows = await (
                await tx.execute(
                    "SELECT id::text,spellbook_position FROM inventory_cards "
                    "WHERE inventory_id=%s "
                    "ORDER BY spellbook_position,id",
                    (inventory_id,),
                )
            ).fetchall()
            ordered = [(str(row[0]), int(str(row[1]))) for row in rows]
            old = next(i for i, row in enumerate(ordered) if row[0] == entry.id)
            target_position = min(operation["position"], len(ordered) - 1)
            ack["changes"].append(_change(entry, 0))
            if old == target_position:
                return False
            ordered.insert(target_position, ordered.pop(old))
            changed = False
            for position, (identifier, previous) in enumerate(ordered):
                if previous != position:
                    changed = True
                    await tx.execute(
                        "UPDATE inventory_cards SET spellbook_position=%s,updated_at=%s "
                        "WHERE id=%s",
                        (position, now, identifier),
                    )
            return changed
        _check_notes(entry, operation)
        quantity = (
            max(operation["floor"], entry.quantity + operation["delta"])
            if "delta" in operation
            else operation.get("quantity", entry.quantity)
        )
        normalize_quantity(quantity)
        if quantity <= 0:
            await tx.execute(f"DELETE FROM inventory_cards WHERE {where}", target_entry)
            ack["removedEntryIds"].append(entry.id)
            ack["changes"].append(_change(entry, -entry.quantity, 0))
            return True
        if quantity < entry.quantity:
            row = await (
                await tx.execute(
                    "SELECT COALESCE(SUM(quantity),0) FROM physical_box_allocations "
                    "WHERE entry_id=%s",
                    (entry.id,),
                )
            ).fetchone()
            allocated = int(str(row[0])) if row is not None else 0
            if quantity < allocated:
                raise AllocationConflictError(
                    "Unallocate or relocate copies from Physical Boxes before reducing quantity",
                    allocated,
                    quantity,
                )
        notes = operation.get("notes", entry.notes)
        changed = quantity != entry.quantity or notes != entry.notes
        notes_revision = (
            str(int(entry.notes_revision) + 1) if notes != entry.notes else entry.notes_revision
        )
        if changed:
            await tx.execute(
                "UPDATE inventory_cards SET quantity=%s,notes=%s,notes_revision=%s,updated_at=%s "
                f"WHERE {where}",
                (quantity, _sql_text(notes), notes_revision, now, *target_entry),
            )
        ack["changes"].append(_change(entry, quantity - entry.quantity, quantity, notes_revision))
        return changed

    async def record_receipt(
        self,
        tx: Transaction,
        prepared: PreparedInventoryMutation,
        ack: InventoryAcknowledgement,
    ) -> None:
        await tx.execute(
            "INSERT INTO inventory_mutation_requests"
            "(account_id,request_id,request_hash,acknowledgement,source,status) "
            "VALUES (%s,%s,%s,%s,%s,'applied')",
            (
                prepared.account_id,
                _sql_text(prepared.input.request_id),
                prepared.hash,
                Jsonb(ack),
                prepared.input.source,
            ),
        )

    async def _mutate(
        self,
        actor: Actor,
        request_id: object,
        operations: list[Operation],
        source: object = MISSING,
        game: object = MISSING,
        *,
        import_input: InventoryImportInput | None = None,
    ) -> InventoryAcknowledgement:
        if game is not MISSING and game != "mtg":
            raise ValidationError("Only MTG Inventory is supported")
        intent = InventoryIntent(
            assert_request_id(request_id),
            normalize_source(source, INVENTORY_SOURCES, "web"),
            tuple(operations),
            import_input,
        )
        hash = mutation_fingerprint(
            {"kind": "inventory_import", "source": intent.source, "import": import_input}
            if import_input is not None
            else {"kind": "inventory", "source": intent.source, "operations": operations}
        )
        prepared = await self.prepare(actor, intent, hash)
        if isinstance(prepared, RecordedInventoryMutation):
            return prepared.acknowledgement
        try:
            async with transaction(self._pool) as tx:
                await self.authorize(tx, prepared)
                recorded = await self.replay(tx, prepared)
                if recorded is not None:
                    return recorded
                acknowledgement = await self.apply(tx, prepared)
                await self.record_receipt(tx, prepared, acknowledgement)
            return acknowledgement
        except pg_errors.UniqueViolation as cause:
            if cause.diag.constraint_name == "inventory_groups_inventory_name_idx":
                raise InventoryGroupConflictError() from None
            raise
