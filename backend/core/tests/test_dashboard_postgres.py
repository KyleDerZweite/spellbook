"""Opt-in Dashboard against the Root-assigned PostgreSQL target, without services."""

import asyncio
import os
from uuid import uuid4

import pytest
from test_postgres import native_account, native_pool

from spellbook_core.auth import create_session_auth
from spellbook_core.db import transaction
from spellbook_core.mtg.dashboard import create_dashboard
from spellbook_core.mtg.inventory_value import create_inventory_values
from spellbook_core.mtg.valuation import create_valuation

pytestmark = pytest.mark.skipif(
    not os.environ.get("TEST_DATABASE_URL"),
    reason="Requires TEST_DATABASE_URL for PostgreSQL tests",
)


def test_dashboard_real_aggregates_deck_allocation_and_account_isolation() -> None:
    async def scenario() -> None:
        async with (
            native_pool() as pool,
            native_account(pool) as (account, token),
            native_account(pool) as (_, other_token),
        ):
            auth = create_session_auth(pool)
            actor, other = (
                await auth.validate_session(token),
                await auth.validate_session(other_token),
            )
            assert actor and other
            inventory, deck, empty_deck, canonical, printing, alternate = [
                str(uuid4()) for _ in range(6)
            ]
            async with transaction(pool) as tx:
                await tx.execute(
                    "INSERT INTO inventories(id,account_id,game) VALUES(%s,%s,'mtg')",
                    (inventory, account),
                )
                for position, (identity, finish, condition, quantity) in enumerate(
                    [(printing, "nonfoil", "NM", 2), (alternate, "foil", "LP", 3)]
                ):
                    await tx.execute(
                        "INSERT INTO inventory_cards(id,inventory_id,account_id,game,"
                        "catalog_card_id,"
                        "canonical_card_id,name,set_code,image_uri,quantity,finish,condition,"
                        "spellbook_position) VALUES(%s,%s,%s,'mtg',%s,%s,"
                        "'Dashboard','tst','',%s,%s,%s,%s)",
                        (
                            uuid4(),
                            inventory,
                            account,
                            identity,
                            canonical,
                            quantity,
                            finish,
                            condition,
                            position,
                        ),
                    )
                for identifier, name in [(deck, "Required"), (empty_deck, "Empty")]:
                    await tx.execute(
                        "INSERT INTO decks(id,account_id,game,name) VALUES(%s,%s,'mtg',%s)",
                        (identifier, account, name),
                    )
                for role, quantity in [("main", 5), ("sideboard", 2)]:
                    await tx.execute(
                        "INSERT INTO deck_cards(id,deck_id,account_id,game,catalog_card_id,"
                        "canonical_card_id,name,set_code,image_uri,quantity,role) "
                        "VALUES(%s,%s,%s,'mtg',%s,%s,'Dashboard','tst','',%s,%s)",
                        (uuid4(), deck, account, printing, canonical, quantity, role),
                    )
                commander = str(uuid4())
                await tx.execute(
                    "INSERT INTO deck_cards(id,deck_id,account_id,game,catalog_card_id,"
                    "canonical_card_id,name,set_code,image_uri,quantity,role) "
                    "VALUES(%s,%s,%s,'mtg',%s,%s,'Stored Commander','tst',"
                    "'https://example.test/commander.jpg',1,'commander')",
                    (uuid4(), deck, account, commander, str(uuid4())),
                )
                await tx.execute(
                    "INSERT INTO scan_sessions(id,account_id,game,status) "
                    "VALUES(%s,%s,'mtg','pending_review')",
                    (uuid4(), account),
                )
            values = create_inventory_values(pool, create_valuation(pool, auth))
            dashboard = create_dashboard(pool, auth, values)
            summary = await dashboard.get(actor)
            assert summary["totals"] == dict(
                total=5, names=1, printings=2, sets=1, foils=3, decks=2
            )
            assert summary["sets"] == [{"label": "tst", "quantity": 5, "share": 1}]
            assert len(summary["recentEntries"]) == 2
            required = next(row for row in summary["decks"] if row["name"] == "Required")
            assert {
                key: required[key] for key in ("required", "exact", "alternate", "missing")
            } == {
                "required": 8,
                "exact": 2,
                "alternate": 3,
                "missing": 3,
            }
            assert required["commanders"] == [
                {
                    "catalogCardId": commander,
                    "name": "Stored Commander",
                    "imageUri": "https://example.test/commander.jpg",
                    "artCrop": None,
                    "colorIdentity": None,
                }
            ]
            assert (
                next(row for row in summary["decks"] if row["name"] == "Empty")["commanders"] == []
            )
            assert summary["pendingScanReviews"] == 1
            assert summary["valuationError"] is None
            assert summary["inventoryValue"] is not None
            assert summary["inventoryValue"]["estimate"]["totalQuantity"] == 5
            assert summary["inventoryValueHistory"] is not None
            assert summary["inventoryValueHistory"]["window"]["days"] == 30
            assert (
                summary["inventoryValue"]["evaluatedAt"]
                == summary["inventoryValueHistory"]["asOf"]
            )
            foreign = await dashboard.get(other)
            assert foreign["totals"] == dict(
                total=0, names=0, printings=0, sets=0, foils=0, decks=0
            )
            assert foreign["decks"] == foreign["recentEntries"] == foreign["sets"] == []
            assert foreign["pendingScanReviews"] == 0
            assert all(row["share"] == row["quantity"] == 0 for row in foreign["conditions"])

    asyncio.run(scenario())


def test_commander_previews_are_bounded_stored_and_account_scoped() -> None:
    async def scenario() -> None:
        async with (
            native_pool() as pool,
            native_account(pool) as (account, token),
            native_account(pool) as (foreign_account, foreign_token),
        ):
            auth = create_session_auth(pool)
            actor = await auth.validate_session(token)
            foreign_actor = await auth.validate_session(foreign_token)
            assert actor and foreign_actor
            own_deck, foreign_deck = str(uuid4()), str(uuid4())
            expected: list[dict[str, str | None]] = []
            async with transaction(pool) as tx:
                for owner, deck_id in [(account, own_deck), (foreign_account, foreign_deck)]:
                    await tx.execute(
                        "INSERT INTO decks(id,account_id,game,name) VALUES(%s,%s,'mtg',%s)",
                        (deck_id, owner, "Owned" if owner == account else "Foreign"),
                    )
                    for index, role in enumerate(["main", "commander", "commander", "commander"]):
                        printing_id = str(uuid4())
                        name = f"{owner} {role} {index}"
                        image = f"https://example.test/{printing_id}.jpg"
                        await tx.execute(
                            "INSERT INTO deck_cards(id,deck_id,account_id,game,catalog_card_id,"
                            "canonical_card_id,name,set_code,image_uri,quantity,role,created_at) "
                            "VALUES(%s,%s,%s,'mtg',%s,%s,%s,'tst',%s,1,%s,"
                            "statement_timestamp() + %s * interval '1 second')",
                            (
                                uuid4(),
                                deck_id,
                                owner,
                                printing_id,
                                str(uuid4()),
                                name,
                                image,
                                role,
                                index,
                            ),
                        )
                        if owner == account and index in (1, 2):
                            expected.append(
                                {
                                    "catalogCardId": printing_id,
                                    "name": name,
                                    "imageUri": image,
                                    "artCrop": None,
                                    "colorIdentity": None,
                                }
                            )
            dashboard = create_dashboard(
                pool, auth, create_inventory_values(pool, create_valuation(pool, auth))
            )
            summary = await dashboard.get(actor)
            assert len(summary["decks"]) == 1
            assert summary["decks"][0]["id"] == own_deck
            assert summary["decks"][0]["commanders"] == expected
            other = await dashboard.get(foreign_actor)
            assert len(other["decks"]) == 1
            assert other["decks"][0]["id"] == foreign_deck
            other_commanders = other["decks"][0]["commanders"]
            assert isinstance(other_commanders, list) and len(other_commanders) == 2
            assert all(item not in other_commanders for item in expected)

    asyncio.run(scenario())
