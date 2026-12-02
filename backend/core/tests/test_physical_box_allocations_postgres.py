"""Physical Box allocation invariant, relocation receipts and isolation on real PostgreSQL."""

import asyncio
from uuid import uuid4

import pytest
from test_inventory import (
    NATIVE,
    native_account,
    native_catalog,
    native_pool,
    operation,
)
from test_inventory_groups_postgres import native_database_guard as native_database_guard

from spellbook_core.auth import create_session_auth, hash_session_token
from spellbook_core.db import transaction
from spellbook_core.errors import ActorError, RequestConflictError, ValidationError
from spellbook_core.mtg.catalog import create_catalog
from spellbook_core.mtg.errors import AllocationConflictError, PhysicalBoxNotFoundError
from spellbook_core.mtg.inventory import create_inventory
from spellbook_core.mtg.physical_boxes import PhysicalBoxes


@NATIVE
def test_relocation_preserves_owned_quantity_and_receipts() -> None:
    async def scenario() -> None:
        async with (
            native_pool() as pool,
            native_catalog(pool),
            native_account(pool) as (account, token),
            native_account(pool) as (_, other_token),
        ):
            auth = create_session_auth(pool)
            inventory = create_inventory(pool, create_catalog(pool), auth)
            boxes = PhysicalBoxes(pool, auth)
            owner = await auth.validate_session(token)
            other = await auth.validate_session(other_token)
            assert owner is not None and other is not None
            added = await inventory.add_items(
                owner, request_id=str(uuid4()), operations=[operation(quantity=4)]
            )
            entry = added["changes"][0]["entryId"]
            blue = (await boxes.create(owner, "Blue", str(uuid4())))["id"]
            red = (await boxes.create(owner, "Red", str(uuid4())))["id"]
            foreign = (await boxes.create(other, "Foreign", str(uuid4())))["id"]

            summary = await boxes.list_entry_allocations(owner, entry)
            assert summary == {
                "entryId": entry,
                "ownedQuantity": 4,
                "allocatedQuantity": 0,
                "unallocatedQuantity": 4,
                "allocations": [],
            }

            async def move(source: str | None, target: str | None, quantity: int) -> object:
                return await boxes.relocate(
                    owner,
                    request_id=str(uuid4()),
                    entry_id=entry,
                    from_box_id=source,
                    to_box_id=target,
                    quantity=quantity,
                )

            request = str(uuid4())
            assign = {
                "request_id": request,
                "entry_id": entry,
                "from_box_id": None,
                "to_box_id": blue,
                "quantity": 3,
            }
            first = await boxes.relocate(owner, **assign)
            assert first["entry"]["allocatedQuantity"] == 3
            assert await boxes.relocate(owner, **assign) == first
            with pytest.raises(RequestConflictError):
                await boxes.relocate(owner, **{**assign, "quantity": 1})

            await move(blue, red, 2)
            summary = await boxes.list_entry_allocations(owner, entry)
            assert [(a["boxName"], a["quantity"]) for a in summary["allocations"]] == [
                ("Blue", 1),
                ("Red", 2),
            ]
            assert summary["unallocatedQuantity"] == 1
            contents = await boxes.list_box_contents(owner, red)
            assert contents["totalQuantity"] == 2
            assert [item["entryId"] for item in contents["items"]] == [entry]

            # Moving the last copy deletes the row instead of storing a zero.
            await move(blue, None, 1)
            async with transaction(pool, read_only=True) as tx:
                rows = await (
                    await tx.execute(
                        "SELECT physical_box_id::text, quantity FROM physical_box_allocations "
                        "WHERE entry_id=%s",
                        (entry,),
                    )
                ).fetchall()
                assert rows == [(red, 2)]
                stored = await (
                    await tx.execute("SELECT quantity FROM inventory_cards WHERE id=%s", (entry,))
                ).fetchone()
                assert stored == (4,)

            with pytest.raises(AllocationConflictError) as caught:
                await move(None, red, 3)
            assert (caught.value.allocated_quantity, caught.value.requested_quantity) == (2, 3)
            with pytest.raises(AllocationConflictError):
                await move(blue, red, 1)
            with pytest.raises(ValidationError):
                await move(red, red, 1)
            with pytest.raises(ValidationError):
                await move(None, red, 0)
            with pytest.raises(PhysicalBoxNotFoundError):
                await move(None, foreign, 1)
            with pytest.raises(PhysicalBoxNotFoundError):
                await boxes.list_entry_allocations(other, entry)
            with pytest.raises(PhysicalBoxNotFoundError):
                await boxes.list_box_contents(other, red)
            with pytest.raises(PhysicalBoxNotFoundError):
                await boxes.relocate(
                    other,
                    request_id=str(uuid4()),
                    entry_id=entry,
                    from_box_id=None,
                    to_box_id=foreign,
                    quantity=1,
                )

            patch = {"requestId": str(uuid4()), "entryId": entry, "quantity": 1}
            with pytest.raises(AllocationConflictError) as caught:
                await inventory.patch_entry(owner, patch)
            assert (caught.value.allocated_quantity, caught.value.requested_quantity) == (2, 1)
            await inventory.patch_entry(owner, {**patch, "requestId": str(uuid4()), "quantity": 2})
            assert (await boxes.list_entry_allocations(owner, entry))["unallocatedQuantity"] == 0

            await inventory.remove(
                owner, {"requestId": str(uuid4()), "entryId": entry, "expectedQuantity": 2}
            )
            async with transaction(pool, read_only=True) as tx:
                remaining = await (
                    await tx.execute(
                        "SELECT count(*) FROM physical_box_allocations WHERE account_id=%s",
                        (account,),
                    )
                ).fetchone()
                assert remaining == (0,)

            async with transaction(pool) as tx:
                await tx.execute(
                    "UPDATE auth_sessions SET device_id=%s, last_seen_at=now() "
                    "WHERE token_hash=%s AND account_id=%s",
                    (uuid4(), hash_session_token(token), account),
                )
            linked = await auth.validate_session(token)
            assert linked is not None
            with pytest.raises(ActorError):
                await boxes.list_entry_allocations(linked, entry)
            with pytest.raises(ActorError):
                await boxes.relocate(
                    linked,
                    request_id=str(uuid4()),
                    entry_id=entry,
                    from_box_id=red,
                    to_box_id=None,
                    quantity=1,
                )

    asyncio.run(scenario())


@NATIVE
def test_bulk_decrement_cascades_at_zero_and_conflicts_below_allocated() -> None:
    async def scenario() -> None:
        async with (
            native_pool() as pool,
            native_catalog(pool),
            native_account(pool) as (account, token),
        ):
            auth = create_session_auth(pool)
            inventory = create_inventory(pool, create_catalog(pool), auth)
            boxes = PhysicalBoxes(pool, auth)
            owner = await auth.validate_session(token)
            assert owner is not None
            added = await inventory.add_items(
                owner, request_id=str(uuid4()), operations=[operation(quantity=4)]
            )
            entry = added["changes"][0]["entryId"]
            box = (await boxes.create(owner, "Blue", str(uuid4())))["id"]
            await boxes.relocate(
                owner,
                request_id=str(uuid4()),
                entry_id=entry,
                from_box_id=None,
                to_box_id=box,
                quantity=3,
            )

            def decrement(quantity: int) -> dict[str, object]:
                return {
                    "requestId": str(uuid4()),
                    "operations": [
                        {"op": "decrement", "target": {"entryId": entry}, "quantity": quantity}
                    ],
                }

            # A positive result below the allocated sum is rejected and changes nothing.
            with pytest.raises(AllocationConflictError) as caught:
                await inventory.bulk(owner, decrement(2))
            assert (caught.value.allocated_quantity, caught.value.requested_quantity) == (3, 2)
            assert (await boxes.list_entry_allocations(owner, entry))["ownedQuantity"] == 4

            # Overshooting 0 removes the entry and cascades its allocations.
            receipt = await inventory.bulk(owner, decrement(9))
            assert receipt["removedEntryIds"] == [entry]
            async with transaction(pool, read_only=True) as tx:
                remaining = await (
                    await tx.execute(
                        "SELECT count(*) FROM physical_box_allocations WHERE account_id=%s",
                        (account,),
                    )
                ).fetchone()
                assert remaining == (0,)
            assert (await boxes.list_box_contents(owner, box))["items"] == []

    asyncio.run(scenario())
