"""Authenticated Inventory mutation commands."""

from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.inventory.groups import normalize_group_name
from spellbook_core.mtg.inventory.imports import InventoryImports
from spellbook_core.mtg.inventory.models import (
    InventoryAcknowledgement,
    MembershipOperation,
    Operation,
    RemoveOperation,
    RenameGroupOperation,
    _record,
    normalize_add,
    normalize_bulk_operation,
    normalize_patch,
)
from spellbook_core.validation import (
    MISSING,
    assert_uuid,
    normalize_quantity,
    positive_quantity,
)


class InventoryCommands(InventoryImports):
    async def add_items(
        self,
        actor: Actor,
        *,
        request_id: object,
        operations: object,
        source: object = MISSING,
    ) -> InventoryAcknowledgement:
        if not isinstance(operations, list) or not 1 <= len(operations) <= 1000:
            raise ValidationError("Supply 1 to 1000 Inventory operations")
        normalized: list[Operation] = []
        for value in operations:
            item = _record(value)
            if item.get("op") != "add":
                raise ValidationError("Unsupported Inventory operation")
            normalized.append(normalize_add(item))
        return await self._mutate(actor, request_id, normalized, source)

    async def add(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [normalize_add(item)],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def bulk(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        operations = item.get("operations")
        if not isinstance(operations, list) or not 1 <= len(operations) <= 1000:
            raise ValidationError("Supply 1 to 1000 Inventory operations")
        normalized = [normalize_bulk_operation(op) for op in operations]
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            normalized,
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def patch_entry(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [normalize_patch(item)],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def remove(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        operation: RemoveOperation = {
            "op": "remove",
            "entryId": assert_uuid(item.get("entryId", MISSING), "entryId"),
            "expectedQuantity": positive_quantity(item.get("expectedQuantity", MISSING)),
        }
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [operation],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def create_group(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [{"op": "group-create", "name": normalize_group_name(item.get("name", MISSING))}],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def rename_group(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        operation: RenameGroupOperation = {
            "op": "group-rename",
            "groupId": assert_uuid(item.get("groupId", MISSING), "groupId"),
            "name": normalize_group_name(item.get("name", MISSING)),
        }
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [operation],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def delete_group(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [
                {
                    "op": "group-delete",
                    "groupId": assert_uuid(item.get("groupId", MISSING), "groupId"),
                }
            ],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def replace_memberships(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        groups = item.get("groupIds")
        if not isinstance(groups, list) or len(groups) > 1000:
            raise ValidationError("Invalid groupIds")
        entry_id = assert_uuid(item.get("entryId", MISSING), "entryId")
        operation: MembershipOperation = {
            "op": "memberships",
            "entryId": entry_id,
            "groupIds": sorted({assert_uuid(group, "groupId") for group in groups}),
        }
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [operation],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )

    async def reorder(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        position = normalize_quantity(item.get("position", MISSING))
        if position < 0:
            raise ValidationError("Invalid display position")
        return await self._mutate(
            actor,
            item.get("requestId", MISSING),
            [
                {
                    "op": "reorder",
                    "entryId": assert_uuid(item.get("entryId", MISSING), "entryId"),
                    "position": position,
                }
            ],
            item.get("source", MISSING),
            item.get("game", MISSING),
        )
