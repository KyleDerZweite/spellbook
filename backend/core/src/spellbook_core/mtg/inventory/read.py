"""Authenticated Inventory snapshot reads. The mutation owner supplies transactions."""

import re
from io import Writer

from psycopg.rows import class_row

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, Transaction, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.inventory_query import normalize_inventory_query, validate_revision
from spellbook_core.mtg.inventory_read import (
    _ENTRY_COLUMNS,
    InventoryEntryDetail,
    InventoryLocation,
    InventoryPage,
    RevisionChanged,
    _entry,
    _EntryRow,
    read_location,
    read_page,
    write_inventory_csv,
)


class InventoryReads:
    _pool: ConnectionPool
    _auth: SessionAuth

    async def page(
        self, actor: Actor, input: object, expected_revision: str | None = None
    ) -> InventoryPage | RevisionChanged:
        current = await self._auth.require_actor(actor)
        query = normalize_inventory_query(input)
        validate_revision(expected_revision)
        async with transaction(self._pool, read_only=True, repeatable_read=True) as tx:
            inventory_id, revision = await self._snapshot_inventory(tx, current.account_id)
            if expected_revision is not None and expected_revision != revision:
                return {"kind": "RevisionChanged", "revision": revision}
            return await read_page(tx, inventory_id, current.account_id, revision, query)

    async def write_csv(self, actor: Actor, output: Writer[str]) -> None:
        current = await self._auth.require_actor(actor)
        async with transaction(self._pool, read_only=True, repeatable_read=True) as tx:
            inventory_id, _ = await self._snapshot_inventory(tx, current.account_id)
            await write_inventory_csv(tx, inventory_id, current.account_id, output)

    async def locate(
        self, actor: Actor, input: object, entry_id: str, expected_revision: str
    ) -> InventoryLocation | RevisionChanged:
        current = await self._auth.require_actor(actor)
        query = normalize_inventory_query(input)
        if not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", entry_id):
            raise ValidationError("entryId must be a UUID")
        validate_revision(expected_revision)
        async with transaction(self._pool, read_only=True, repeatable_read=True) as tx:
            inventory_id, revision = await self._snapshot_inventory(tx, current.account_id)
            if expected_revision != revision:
                return {"kind": "RevisionChanged", "revision": revision}
            return await read_location(
                tx, inventory_id, current.account_id, revision, query, entry_id.lower()
            )

    async def _snapshot_inventory(
        self, tx: Transaction, account_id: str
    ) -> tuple[str | None, str]:
        row = await (
            await tx.execute(
                "SELECT id::text,revision::text FROM inventories "
                "WHERE account_id=%s AND game='mtg'",
                (account_id,),
            )
        ).fetchone()
        return (str(row[0]), str(row[1])) if row else (None, "0")

    async def get_entry(self, actor: Actor, entry_id: str) -> InventoryEntryDetail | None:
        current = await self._auth.require_actor(actor)
        if not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", entry_id):
            raise ValidationError("entryId must be a UUID")
        identifier = entry_id.lower()
        async with transaction(self._pool, read_only=True, repeatable_read=True) as tx:
            inventory = await (
                await tx.execute(
                    "SELECT id::text,revision::text FROM inventories "
                    "WHERE account_id=%s AND game='mtg'",
                    (current.account_id,),
                )
            ).fetchone()
            inventory_id = str(inventory[0]) if inventory else None
            revision = str(inventory[1]) if inventory else "0"
            async with tx.cursor(row_factory=class_row(_EntryRow)) as cursor:
                await cursor.execute(
                    f"SELECT {_ENTRY_COLUMNS} FROM inventory_cards "
                    "WHERE id=%s AND inventory_id=%s AND account_id=%s AND game='mtg'",
                    (identifier, inventory_id, current.account_id),
                )
                row = await cursor.fetchone()
            if row is None:
                return None
            memberships = await (
                await tx.execute(
                    "SELECT m.group_id::text FROM inventory_group_memberships m "
                    "JOIN inventory_groups g ON g.id=m.group_id "
                    "WHERE m.entry_id=%s AND g.inventory_id=%s ORDER BY m.group_id",
                    (identifier, inventory_id),
                )
            ).fetchall()
            return {
                "entry": _entry(row),
                "memberships": [str(m[0]) for m in memberships],
                "revision": revision,
            }
