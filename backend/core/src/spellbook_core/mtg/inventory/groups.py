"""Inventory group names and transactional group/membership mutations."""

from datetime import datetime
from uuid import uuid4

from spellbook_core.db import Transaction
from spellbook_core.mtg.errors import InventoryGroupNameError, InventoryGroupNotFoundError
from spellbook_core.mtg.inventory.models import InventoryAcknowledgement, _sql_text
from spellbook_core.validation import assert_bounded_text, js_trim


def normalize_group_name(value: object) -> str:
    name = js_trim(assert_bounded_text(value, "name", 256))
    # Array.from in Node counts Unicode code points, including paired UTF-16 input.
    points = name.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "surrogatepass")
    if not 1 <= len(points) <= 64:
        raise InventoryGroupNameError()
    return name


async def create_group(
    tx: Transaction, inventory_id: str, name: str, ack: InventoryAcknowledgement
) -> bool:
    row = await (
        await tx.execute(
            "INSERT INTO inventory_groups(id,inventory_id,name) VALUES (%s,%s,%s) "
            "RETURNING id::text,name",
            (uuid4(), inventory_id, _sql_text(name)),
        )
    ).fetchone()
    if row is None:
        raise RuntimeError("Inventory group unavailable")
    ack["groups"].append({"groupId": str(row[0]), "name": str(row[1])})
    return True


async def rename_group(
    tx: Transaction,
    inventory_id: str,
    group_id: str,
    name: str,
    now: datetime,
    ack: InventoryAcknowledgement,
) -> bool:
    target = (group_id, inventory_id)
    row = await (
        await tx.execute(
            "SELECT id::text,name FROM inventory_groups "
            "WHERE id=%s AND inventory_id=%s FOR UPDATE",
            target,
        )
    ).fetchone()
    if row is None:
        raise InventoryGroupNotFoundError()
    ack["groups"].append({"groupId": str(row[0]), "name": name})
    if row[1] == name:
        return False
    await tx.execute(
        "UPDATE inventory_groups SET name=%s,updated_at=%s WHERE id=%s AND inventory_id=%s",
        (_sql_text(name), now, *target),
    )
    return True


async def delete_group(
    tx: Transaction, inventory_id: str, group_id: str, ack: InventoryAcknowledgement
) -> bool:
    target = (group_id, inventory_id)
    row = await (
        await tx.execute(
            "SELECT id::text,name FROM inventory_groups "
            "WHERE id=%s AND inventory_id=%s FOR UPDATE",
            target,
        )
    ).fetchone()
    if row is None:
        raise InventoryGroupNotFoundError()
    await tx.execute("DELETE FROM inventory_groups WHERE id=%s AND inventory_id=%s", target)
    ack["removedGroupIds"].append(str(row[0]))
    return True


async def replace_memberships(
    tx: Transaction,
    inventory_id: str,
    entry_id: str,
    group_ids: list[str],
    ack: InventoryAcknowledgement,
) -> bool:
    if group_ids:
        groups = await (
            await tx.execute(
                "SELECT id FROM inventory_groups "
                "WHERE inventory_id=%s AND id=ANY(%s::uuid[]) "
                "ORDER BY id FOR KEY SHARE",
                (inventory_id, group_ids),
            )
        ).fetchall()
        if len(groups) != len(group_ids):
            raise InventoryGroupNotFoundError()
    current = await (
        await tx.execute(
            "SELECT group_id::text FROM inventory_group_memberships WHERE entry_id=%s",
            (entry_id,),
        )
    ).fetchall()
    ack["memberships"].append({"entryId": entry_id, "groupIds": group_ids})
    if sorted(str(group[0]) for group in current) == group_ids:
        return False
    await tx.execute("DELETE FROM inventory_group_memberships WHERE entry_id=%s", (entry_id,))
    for group_id in group_ids:
        await tx.execute(
            "INSERT INTO inventory_group_memberships(group_id,entry_id) VALUES (%s,%s)",
            (group_id, entry_id),
        )
    return True
