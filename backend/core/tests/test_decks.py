"""Functional Deck rules and transaction components, without database services."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any, cast
from unittest.mock import AsyncMock, create_autospec, patch

import pytest

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, Transaction
from spellbook_core.errors import (
    ActorError,
    DatabaseIntegerRangeError,
    RequestConflictError,
    ValidationError,
)
from spellbook_core.fingerprint import mutation_fingerprint
from spellbook_core.models import Actor
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.decks import create_decks
from spellbook_core.mtg.decks.common import normalize_operations, read_acknowledgement
from spellbook_core.mtg.decks.library import (
    DeckLibraryRevisionChanged,
    next_deck_choice_offset,
    parse_library_input,
)
from spellbook_core.mtg.decks.models import (
    AssembledDeckRequirement,
    DeckAcknowledgement,
    DeckCard,
    Document,
    OwnedPrinting,
)
from spellbook_core.mtg.decks.mutation import apply_operation
from spellbook_core.mtg.decks.rules import (
    DECK_RULES_VERSION,
    allocate_deck_availability,
    canonical_quantities,
    format_arena_decklist,
    legality_warnings,
)
from spellbook_core.mtg.models import CardDocument
from spellbook_core.mtg.valuation import Valuation

ENTRY = "11111111-1111-4111-8111-111111111111"
DECK = "22222222-2222-4222-8222-222222222222"
PRINTING = "33333333-3333-4333-8333-333333333333"
ACTOR = Actor("owner", "owner", "", "", "")
NOW = datetime(2026, 10, 23, tzinfo=UTC)


def document(**overrides: Any) -> CardDocument:
    return cast(
        CardDocument,
        {
            "id": PRINTING,
            "oracle_id": "oracle",
            "name": "Test",
            "set_code": "tst",
            "collector_number": "7",
            "image_uri": "image",
            "type_line": "Creature",
            "oracle_text": "",
            "legalities": {"commander": "legal"},
            **overrides,
        },
    )


def card(identifier: str, printing: str, quantity: int, role: str = "main") -> DeckCard:
    return DeckCard(
        id=identifier,
        deckId=DECK,
        accountId="owner",
        game="mtg",
        catalogCardId=printing,
        canonicalCardId="oracle",
        name="Test",
        setCode="tst",
        imageUri="",
        quantity=quantity,
        role=role,
        createdAt="",
        updatedAt="",
    )


def test_exact_printings_are_allocated_before_alternates_across_all_roles() -> None:
    cards = [
        card("a", "requested", 3),
        card("b", "owned", 2, "sideboard"),
        card("c", "requested", 1, "commander"),
    ]
    inventory = [OwnedPrinting(catalogCardId="owned", canonicalCardId="oracle", quantity=3)]
    assert allocate_deck_availability(cards, inventory) == {
        "a": dict(
            exact=0,
            alternate=1,
            missing=2,
            free=1,
            inOtherDecks=0,
            conflict=0,
            ownedCanonical=3,
            assembledRequired=0,
            sharedWith=[],
        ),
        "b": dict(
            exact=2,
            alternate=0,
            missing=0,
            free=2,
            inOtherDecks=0,
            conflict=0,
            ownedCanonical=3,
            assembledRequired=0,
            sharedWith=[],
        ),
        "c": dict(
            exact=0,
            alternate=0,
            missing=1,
            free=0,
            inOtherDecks=0,
            conflict=0,
            ownedCanonical=3,
            assembledRequired=0,
            sharedWith=[],
        ),
    }
    assert inventory[0]["quantity"] == 3
    assert canonical_quantities(inventory) == {"oracle": 3}
    with pytest.raises(DatabaseIntegerRangeError):
        canonical_quantities(
            [
                *inventory,
                OwnedPrinting(
                    catalogCardId="other", canonicalCardId="oracle", quantity=9007199254740991
                ),
            ]
        )


def test_cross_deck_availability_marks_both_assembled_decks_on_overallocation() -> None:
    inventory = [OwnedPrinting(catalogCardId="sol-cmd", canonicalCardId="sol-ring", quantity=1)]
    deck_x_entry = DeckCard(**{**card("x1", "sol-cmd", 1), "canonicalCardId": "sol-ring"})
    deck_y_entry = DeckCard(**{**card("y1", "sol-cmd", 1), "canonicalCardId": "sol-ring"})
    deck_x_req = AssembledDeckRequirement(
        id="x1",
        deckId="deck-x",
        deckName="Deck X",
        catalogCardId="sol-cmd",
        canonicalCardId="sol-ring",
        quantity=1,
    )
    deck_y_req = AssembledDeckRequirement(
        id="y1",
        deckId="deck-y",
        deckName="Deck Y",
        catalogCardId="sol-cmd",
        canonicalCardId="sol-ring",
        quantity=1,
    )
    alloc_x = allocate_deck_availability(
        [deck_x_entry], inventory, other_assembled=[deck_y_req], assembled=True
    )["x1"]
    alloc_y = allocate_deck_availability(
        [deck_y_entry], inventory, other_assembled=[deck_x_req], assembled=True
    )["y1"]
    assert alloc_x == dict(
        exact=1,
        alternate=0,
        missing=0,
        free=0,
        inOtherDecks=0,
        conflict=1,
        ownedCanonical=1,
        assembledRequired=2,
        sharedWith=[dict(deckId="deck-y", deckName="Deck Y", quantity=1)],
    )
    assert alloc_y == dict(
        exact=1,
        alternate=0,
        missing=0,
        free=0,
        inOtherDecks=0,
        conflict=1,
        ownedCanonical=1,
        assembledRequired=2,
        sharedWith=[dict(deckId="deck-x", deckName="Deck X", quantity=1)],
    )


def test_cross_deck_availability_distinguishes_draft_in_other_decks_and_sufficient_copies() -> (
    None
):
    sol_one = [OwnedPrinting(catalogCardId="sol-cmd", canonicalCardId="sol-ring", quantity=1)]
    sol_two = [OwnedPrinting(catalogCardId="sol-cmd", canonicalCardId="sol-ring", quantity=2)]
    draft_entry = DeckCard(**{**card("z1", "sol-cmd", 1), "canonicalCardId": "sol-ring"})
    deck_x_req = AssembledDeckRequirement(
        id="x1",
        deckId="deck-x",
        deckName="Deck X",
        catalogCardId="sol-cmd",
        canonicalCardId="sol-ring",
        quantity=1,
    )
    draft_alloc = allocate_deck_availability(
        [draft_entry], sol_one, other_assembled=[deck_x_req], assembled=False
    )["z1"]
    assert draft_alloc == dict(
        exact=1,
        alternate=0,
        missing=0,
        free=0,
        inOtherDecks=1,
        conflict=0,
        ownedCanonical=1,
        assembledRequired=1,
        sharedWith=[dict(deckId="deck-x", deckName="Deck X", quantity=1)],
    )
    sufficient_alloc = allocate_deck_availability(
        [draft_entry], sol_two, other_assembled=[deck_x_req], assembled=True
    )["z1"]
    assert sufficient_alloc == dict(
        exact=1,
        alternate=0,
        missing=0,
        free=1,
        inOtherDecks=0,
        conflict=0,
        ownedCanonical=2,
        assembledRequired=2,
        sharedWith=[],
    )


def test_cross_deck_availability_partial_overallocation_reports_exact_conflict_count() -> None:
    inventory = [OwnedPrinting(catalogCardId="bolt-m10", canonicalCardId="bolt", quantity=4)]
    entry_x = DeckCard(**{**card("x1", "bolt-m10", 4), "canonicalCardId": "bolt"})
    entry_y = DeckCard(**{**card("y1", "bolt-m10", 2), "canonicalCardId": "bolt"})
    req_x = AssembledDeckRequirement(
        id="x1",
        deckId="deck-x",
        deckName="Burn",
        catalogCardId="bolt-m10",
        canonicalCardId="bolt",
        quantity=4,
    )
    req_y = AssembledDeckRequirement(
        id="y1",
        deckId="deck-y",
        deckName="Izzet",
        catalogCardId="bolt-m10",
        canonicalCardId="bolt",
        quantity=2,
    )
    alloc_x = allocate_deck_availability(
        [entry_x], inventory, other_assembled=[req_y], assembled=True
    )["x1"]
    alloc_y = allocate_deck_availability(
        [entry_y], inventory, other_assembled=[req_x], assembled=True
    )["y1"]
    assert alloc_x["free"] == 2 and alloc_x["conflict"] == 2 and alloc_x["assembledRequired"] == 6
    assert alloc_y["free"] == 0 and alloc_y["conflict"] == 2 and alloc_y["assembledRequired"] == 6


def test_cross_deck_availability_marks_shared_shortage_even_with_zero_owned() -> None:
    entry_x = DeckCard(**{**card("x1", "sol-cmd", 1), "canonicalCardId": "sol-ring"})
    req_y = AssembledDeckRequirement(
        id="y1",
        deckId="deck-y",
        deckName="Deck Y",
        catalogCardId="sol-cmd",
        canonicalCardId="sol-ring",
        quantity=1,
    )
    alloc_x = allocate_deck_availability([entry_x], [], other_assembled=[req_y], assembled=True)[
        "x1"
    ]
    assert alloc_x == dict(
        exact=0,
        alternate=0,
        missing=1,
        free=0,
        inOtherDecks=0,
        conflict=1,
        ownedCanonical=0,
        assembledRequired=2,
        sharedWith=[dict(deckId="deck-y", deckName="Deck Y", quantity=1)],
    )


def test_legality_includes_copy_exceptions_restricted_cards_and_maybeboard() -> None:
    ordinary = document()
    warnings = legality_warnings([(2, "main", ordinary), (1, "maybeboard", ordinary)], "Commander")
    assert [w["code"] for w in warnings] == [
        "commander_singleton",
        "commander_size",
        "commander_count",
    ]
    restricted: CardDocument = {**ordinary, "legalities": {"vintage": "restricted"}}
    warnings = legality_warnings([(2, "main", restricted)], "Vintage")
    assert [w["code"] for w in warnings] == ["main_under_60", "restricted_copies"]
    unlimited: CardDocument = {
        **ordinary,
        "oracle_text": "A deck can have any number of cards named Test.",
    }
    assert [w["code"] for w in legality_warnings([(100, "main", unlimited)], "Commander")] == [
        "commander_count"
    ]
    numbered: CardDocument = {
        **ordinary,
        "oracle_text": "A deck can have up to seven cards named Test.",
    }
    assert all(
        w["code"] != "too_many_copies"
        for w in legality_warnings([(7, "main", numbered)], "Modern")
    )


def test_export_preserves_sections_and_falls_back_without_catalog_numbers() -> None:
    cards = [card("a", PRINTING, 2), card("b", PRINTING, 1, "commander")]
    assert (
        format_arena_decklist(cards, {PRINTING: document()})
        == "Deck\n2 Test (TST) 7\n\nCommander\n1 Test (TST) 7\n"
    )
    assert format_arena_decklist(cards, {}) == "Deck\n2 Test (TST)\n\nCommander\n1 Test (TST)\n"
    assert format_arena_decklist([], {}) == "Deck\n"


@pytest.mark.parametrize(
    "value",
    [
        [],
        [None],
        [dict(op=" add ")],
        [dict(op="increment", target=dict(entryId=ENTRY), quantity=0)],
        [dict(op="set", target=dict(entryId=ENTRY), quantity=True)],
    ],
)
def test_operation_validation_rejects_invalid_and_null_inputs(value: object) -> None:
    with pytest.raises(ValidationError):
        normalize_operations(value)


def test_operation_normalization_preserves_fingerprint_and_deletion_semantics() -> None:
    result = normalize_operations(
        [
            dict(op="set", target=dict(entryId=ENTRY.upper()), quantity=-1),
            dict(
                op="replace",
                target=dict(entryId=ENTRY),
                catalogCardId="  replacement  ",
                quantity=2,
                role=" main ",
            ),
        ]
    )
    assert result == [
        dict(op="set", target=dict(entryId=ENTRY.upper()), quantity=-1),
        dict(
            op="replace",
            target=dict(entryId=ENTRY),
            catalogCardId="replacement",
            quantity=2,
            role="main",
        ),
    ]


def test_library_query_normalizes_unicode_and_caps_offsets() -> None:
    query = parse_library_input(dict(query=" e\u0301 "))["query"]
    assert query == dict(query="é", format="", colors=[], sort="updated:desc")
    for invalid in [
        dict(sort=""),
        dict(ownership="invalid"),
        dict(offset=1000001),
        dict(limit=201),
        dict(expectedRevision="01"),
        dict(unknown=1),
        dict(categoryVersionIds=[ENTRY]),
        dict(selectedVersionIds=[ENTRY]),
    ]:
        with pytest.raises(ValidationError):
            parse_library_input(invalid)
    assert next_deck_choice_offset(999999, 1, True) == 1000000
    assert next_deck_choice_offset(1000000, 1, True) is None


@pytest.mark.parametrize(("floor", "expected"), [(0, 0), (1, 1)])
def test_decrement_floor_is_transactional_and_removal_is_explicit(
    floor: int, expected: int
) -> None:
    async def scenario() -> None:
        tx = cast(Transaction, AsyncMock())
        entry = dict(id=ENTRY, catalog_card_id=PRINTING, role="main", quantity=2)
        with patch(
            "spellbook_core.mtg.decks.card_operations.first", AsyncMock(return_value=entry)
        ):
            applied = await apply_operation(
                tx,
                "owner",
                DECK,
                dict(op="decrement", target=dict(entryId=ENTRY), quantity=4),
                NOW,
                {},
                floor,
            )
        assert applied.change["quantity"] == expected
        assert applied.change["delta"] == expected - 2
        assert applied.removed == (ENTRY if floor == 0 else None)
        assert applied.changed
        assert tx.execute.call_count == 1  # type: ignore[attr-defined]

    asyncio.run(scenario())


@pytest.mark.parametrize("operation", ["move", "replace"])
def test_entry_merge_adds_quantity_to_destination_and_removes_source(operation: str) -> None:
    async def scenario() -> None:
        tx = cast(Transaction, AsyncMock())
        source = dict(
            id=ENTRY,
            catalog_card_id=PRINTING,
            canonical_card_id="oracle",
            name="Test",
            set_code="tst",
            image_uri="",
            role="main",
            quantity=2,
        )
        destination = {**source, "id": "destination", "role": "sideboard", "quantity": 3}
        saved = {**destination, "quantity": 5}
        with patch(
            "spellbook_core.mtg.decks.card_operations.first",
            AsyncMock(side_effect=[source, destination, saved]),
        ):
            result = await apply_operation(
                tx,
                "owner",
                DECK,
                dict(
                    op=operation,
                    target=dict(entryId=ENTRY),
                    role="sideboard",
                    catalogCardId=PRINTING,
                    quantity=2,
                ),
                NOW,
                {PRINTING: {**document(), "oracle_id": "oracle"}},
                0,
            )
        assert result.change == dict(
            entryId="destination", catalogCardId=PRINTING, role="sideboard", quantity=5, delta=2
        )
        assert result.changed and result.removed == ENTRY
        tx.execute.assert_awaited_once_with(  # type: ignore[attr-defined]
            "DELETE FROM deck_cards WHERE id=%s::uuid", (ENTRY,)
        )

    asyncio.run(scenario())


@pytest.mark.parametrize("operation", ["move", "replace"])
def test_unchanged_role_or_printing_preserves_entry_timestamp(operation: str) -> None:
    async def scenario() -> None:
        tx = cast(Transaction, AsyncMock())
        entry = dict(
            id=ENTRY,
            catalog_card_id=PRINTING,
            canonical_card_id="oracle",
            name="Test",
            set_code="tst",
            image_uri="",
            role="main",
            quantity=2,
        )
        with patch(
            "spellbook_core.mtg.decks.card_operations.first", AsyncMock(return_value=entry)
        ) as read:
            result = await apply_operation(
                tx,
                "owner",
                DECK,
                dict(
                    op=operation,
                    target=dict(entryId=ENTRY),
                    role="main",
                    catalogCardId=PRINTING,
                    quantity=2,
                ),
                NOW,
                {PRINTING: {**document(), "oracle_id": "oracle"}},
                0,
            )
        assert read.await_count == 2
        assert result.change["delta"] == 0
        assert not result.changed and result.removed is None
        tx.execute.assert_not_awaited()  # type: ignore[attr-defined]

    asyncio.run(scenario())


@pytest.mark.parametrize(
    "field,invalid",
    [
        (None, {}),
        (None, []),
        (None, False),
        ("requestId", "another-request"),
        ("deckId", "another-deck"),
        ("revision", 1),
        ("revision", "not-a-revision"),
        (
            "changes",
            [dict(entryId=ENTRY, catalogCardId=PRINTING, role="invalid", quantity=1, delta=1)],
        ),
        ("changes", {}),
        ("changes", [{}]),
    ],
)
def test_text_import_replays_original_and_rejects_incomplete_receipts(
    field: str | None, invalid: object
) -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor.return_value = ACTOR
        decks = create_decks(create_autospec(ConnectionPool), create_autospec(Catalog), auth)
        tx: Any = AsyncMock()

        @asynccontextmanager
        async def context(*args: object, **kwargs: object) -> AsyncIterator[Transaction]:
            yield tx

        input: Document = dict(deckId=DECK, requestId="retry", text="2 Forest")
        intent = dict(kind="deck.text", deckId=DECK, text="2 Forest")
        ack: DeckAcknowledgement = dict(
            requestId="retry", deckId=DECK, revision="7", changes=[], removedEntryIds=[]
        )
        receipt: Document = dict(request_hash=mutation_fingerprint(intent), acknowledgement=ack)
        with (
            patch("spellbook_core.mtg.decks.application.transaction", context),
            patch(
                "spellbook_core.mtg.decks.application.first", AsyncMock(return_value=receipt)
            ) as read,
            patch("spellbook_core.mtg.decks.application.require_deck", AsyncMock()) as require,
            patch.object(decks, "preview_mtg_import", AsyncMock()) as catalog,
        ):
            assert await decks.import_into_deck(ACTOR, input) is ack
            read.return_value = {
                **receipt,
                "acknowledgement": invalid if field is None else {**ack, field: invalid},
            }
            with pytest.raises(RequestConflictError):
                await decks.import_into_deck(ACTOR, input)
            for missing_field in ("request_hash", "acknowledgement"):
                read.return_value = {**receipt, missing_field: None}
                with pytest.raises(RequestConflictError):
                    await decks.import_into_deck(ACTOR, input)
            require.assert_not_awaited()
            catalog.assert_not_awaited()

    asyncio.run(scenario())


@pytest.mark.parametrize(
    "field,invalid",
    [
        (None, {}),
        (None, []),
        (None, False),
        ("requestId", "another-request"),
        ("deckId", "another-deck"),
        ("revision", 1),
        ("revision", "not-a-revision"),
        (
            "changes",
            [dict(entryId=ENTRY, catalogCardId=PRINTING, role="invalid", quantity=1, delta=1)],
        ),
        ("changes", {}),
        ("changes", [{}]),
    ],
)
def test_original_receipts_precede_catalog_and_deck_lookups(
    field: str | None, invalid: object
) -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor_for_write.return_value = ACTOR
        decks = create_decks(
            create_autospec(ConnectionPool),
            create_autospec(Catalog),
            auth,
            create_autospec(Valuation),
        )
        tx = cast(Transaction, AsyncMock())

        @asynccontextmanager
        async def context(*args: object, **kwargs: object) -> AsyncIterator[Transaction]:
            yield tx

        input: Document = dict(
            deckId=DECK,
            requestId="request",
            source="mobile",
            game="mtg",
            operations=[dict(op="remove", target=dict(entryId=ENTRY))],
        )
        normalized = {
            "kind": "deck.bulk",
            "deckId": DECK,
            "game": "mtg",
            "source": "mobile",
            "operations": normalize_operations(input["operations"]),
        }
        ack: DeckAcknowledgement = dict(
            requestId="request", deckId=DECK, revision="7", changes=[], removedEntryIds=[ENTRY]
        )
        receipt: Document = dict(
            request_hash=mutation_fingerprint(normalized), acknowledgement=ack, deck_id=DECK
        )
        with (
            patch("spellbook_core.mtg.decks.mutation.transaction", context),
            patch("spellbook_core.mtg.decks.mutation.first", AsyncMock(return_value=receipt)),
            patch("spellbook_core.mtg.decks.mutation.require_deck", AsyncMock()) as require,
            patch(
                "spellbook_core.mtg.decks.mutation.read_transaction_catalog_printing", AsyncMock()
            ) as catalog,
        ):
            assert await decks.bulk_mutate_deck_cards(ACTOR, input) is ack
            with (
                patch(
                    "spellbook_core.mtg.decks.mutation.first",
                    AsyncMock(
                        return_value={
                            **receipt,
                            "acknowledgement": invalid
                            if field is None
                            else {**ack, field: invalid},
                        }
                    ),
                ),
                pytest.raises(RequestConflictError),
            ):
                await decks.bulk_mutate_deck_cards(ACTOR, input)
            require.assert_not_awaited()
            catalog.assert_not_awaited()
            with pytest.raises(RequestConflictError):
                await decks.bulk_mutate_deck_cards(ACTOR, {**input, "source": "web"})
            for missing_field in ("request_hash", "acknowledgement"):
                malformed = {**receipt, missing_field: None}
                with (
                    patch(
                        "spellbook_core.mtg.decks.mutation.first",
                        AsyncMock(return_value=malformed),
                    ),
                    pytest.raises(RequestConflictError),
                ):
                    await decks.bulk_mutate_deck_cards(ACTOR, input)
            require.assert_not_awaited()
            catalog.assert_not_awaited()
            # Rechecking the live session happens under the Profile write lock even on replay.
            auth.require_actor_for_write.side_effect = ActorError()
            with pytest.raises(ActorError):
                await decks.bulk_mutate_deck_cards(ACTOR, input)
        sql = [call.args[0] for call in tx.execute.call_args_list]  # type: ignore[attr-defined]
        assert "FOR UPDATE" in sql[0]
        assert "pg_advisory_xact_lock" in sql[1]

    asyncio.run(scenario())


def test_import_preview_uses_real_parser_and_legality_with_resolved_catalog() -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor.return_value = ACTOR
        catalog = create_autospec(Catalog, instance=True)
        catalog.resolve_catalog_candidates.return_value = [document()]
        decks = create_decks(create_autospec(ConnectionPool), catalog, auth)
        result = await decks.preview_mtg_import(
            ACTOR, "Deck\n2 Test (TST) 7\nMaybeboard\n1 Test\nbroken line", "Commander"
        )
        assert [r["line"]["quantity"] for r in result["resolved"]] == [2, 1]
        assert result["unresolved"][0]["reason"] == "Unrecognized card line"
        assert result["warnings"][0]["code"] == "commander_singleton"
        with pytest.raises(ValidationError, match="every"):
            decks._import_operations(result)

    asyncio.run(scenario())


def test_library_revision_error_preserves_public_failure_kind() -> None:
    failure = DeckLibraryRevisionChanged("8")
    assert failure.kind == "RevisionChanged" and failure.revision == "8"


@pytest.mark.parametrize(("quantity", "revision", "changed"), [(2, "1", False), (0, "2", True)])
def test_mutation_receipt_and_library_revision_are_atomic(
    quantity: int, revision: str, changed: bool
) -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor_for_write.return_value = ACTOR
        decks = create_decks(create_autospec(ConnectionPool), create_autospec(Catalog), auth)
        tx: Any = AsyncMock()

        @asynccontextmanager
        async def context(*args: object, **kwargs: object) -> AsyncIterator[Transaction]:
            yield tx

        entry = dict(id=ENTRY, catalog_card_id=PRINTING, role="main", quantity=2)
        with (
            patch("spellbook_core.mtg.decks.mutation.transaction", context),
            patch(
                "spellbook_core.mtg.decks.mutation.require_deck",
                AsyncMock(
                    return_value=dict(
                        id=DECK, composition_revision=1, deck_tokens={}, auto_refresh_tokens=False
                    )
                ),
            ),
            patch(
                "spellbook_core.mtg.decks.mutation.first",
                AsyncMock(side_effect=[{}, entry]),
            ),
            patch(
                "spellbook_core.mtg.decks.card_operations.first",
                AsyncMock(return_value=entry),
            ),
            patch(
                "spellbook_core.mtg.decks.mutation.advance_deck_library_revision", AsyncMock()
            ) as advance,
        ):
            result = await decks.bulk_mutate_deck_cards(
                ACTOR,
                dict(
                    deckId=DECK,
                    requestId="atomic",
                    source="web",
                    game="mtg",
                    operations=[dict(op="set", target=dict(entryId=ENTRY), quantity=quantity)],
                ),
            )
        assert read_acknowledgement(result, "atomic", DECK) is result
        assert result["revision"] == revision
        assert result["removedEntryIds"] == ([ENTRY] if changed else [])
        assert set(result) == {"requestId", "deckId", "revision", "changes", "removedEntryIds"}
        assert advance.await_count == int(changed)
        statements = [call.args[0] for call in tx.execute.call_args_list]
        assert any("UPDATE decks" in sql for sql in statements) == changed
        assert "INSERT INTO deck_mutation_requests" in " ".join(statements[-1].split())
        # The stored receipt is the original response, including removed entry identities.
        from spellbook_core.fingerprint import serialize_json

        assert tx.execute.call_args.args[1][5] == serialize_json(result)

    asyncio.run(scenario())


def test_optional_deck_valuation_failure_rolls_back_savepoint_and_keeps_snapshot() -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor.return_value = ACTOR
        decks = create_decks(create_autospec(ConnectionPool), create_autospec(Catalog), auth)
        tx: Any = AsyncMock()

        @asynccontextmanager
        async def context(*args: object, **kwargs: object) -> AsyncIterator[Transaction]:
            assert kwargs == dict(read_only=True, repeatable_read=True)
            yield tx

        deck = dict(
            id=DECK,
            account_id="owner",
            game="mtg",
            name="Test",
            description="",
            format="Commander",
            description_revision=0,
            composition_revision=1,
            auto_refresh_tokens=True,
            created_at=NOW,
            updated_at=NOW,
        )
        with (
            patch("spellbook_core.mtg.decks.read.transaction", context),
            patch("spellbook_core.mtg.decks.read.first", AsyncMock(return_value=dict(as_of=NOW))),
            patch("spellbook_core.mtg.decks.read.rows", AsyncMock(side_effect=[[deck], []])),
            patch("spellbook_core.mtg.decks.read.read_cards", AsyncMock(return_value=[])),
            patch("spellbook_core.mtg.decks.read.owned", AsyncMock(return_value=[])),
            patch(
                "spellbook_core.mtg.decks.read.deck_value_estimates",
                AsyncMock(side_effect=RuntimeError("optional price SQL failed")),
            ),
        ):
            snapshot = await decks.get_deck(ACTOR, DECK)
        assert snapshot["decks"][0]["id"] == DECK
        assert snapshot["valueEstimates"] is None
        assert (
            snapshot["valuationError"]
            and snapshot["valuationError"]["kind"] == "PriceReadUnavailable"
        )
        assert [call.args[0] for call in tx.execute.call_args_list] == [
            "SAVEPOINT deck_value_summary",
            "ROLLBACK TO SAVEPOINT deck_value_summary",
            "RELEASE SAVEPOINT deck_value_summary",
        ]

    asyncio.run(scenario())


def test_catalog_add_replay_ignores_caller_presentation_and_skips_catalog_resolution() -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor_for_write.return_value = ACTOR
        decks = create_decks(create_autospec(ConnectionPool), create_autospec(Catalog), auth)
        tx: Any = AsyncMock()

        @asynccontextmanager
        async def context(*args: object, **kwargs: object) -> AsyncIterator[Transaction]:
            yield tx

        intent = dict(
            kind="deck.catalog.add",
            deckId=DECK,
            catalogCardId=PRINTING,
            quantity=2,
            role="main",
            source="mobile",
        )
        ack: DeckAcknowledgement = dict(
            requestId="retry", deckId=DECK, revision="1", changes=[], removedEntryIds=[]
        )
        with (
            patch("spellbook_core.mtg.decks.mutation.transaction", context),
            patch(
                "spellbook_core.mtg.decks.mutation.first",
                AsyncMock(
                    return_value=dict(
                        request_hash=mutation_fingerprint(intent),
                        acknowledgement=ack,
                        deck_id=DECK,
                    )
                ),
            ),
            patch(
                "spellbook_core.mtg.decks.mutation.read_transaction_catalog_printing", AsyncMock()
            ) as resolver,
        ):
            assert (
                await decks.add_deck_card(
                    ACTOR,
                    dict(
                        deckId=DECK,
                        catalogCardId="  " + PRINTING.upper() + "  ",
                        canonicalCardId="untrusted",
                        name="different caller presentation",
                        quantity=2,
                        role="main",
                        requestId="retry",
                    ),
                )
                == ack
            )
            resolver.assert_not_awaited()

    asyncio.run(scenario())


def test_library_ownership_filter_is_part_of_query() -> None:
    assert parse_library_input(dict(ownership="complete"))["query"]["ownership"] == "complete"
    assert "ownership" not in parse_library_input(dict(ownership="all"))["query"]


@pytest.mark.parametrize(
    "deck_format",
    ["Standard", "Pioneer", "Modern", "Legacy", "Vintage", "Pauper"],
)
def test_constructed_format_matrix_checks_size_sideboard_copies_and_legality(
    deck_format: str,
) -> None:
    assert DECK_RULES_VERSION == "v1"
    fmt_key = deck_format.lower()
    basic = document(
        oracle_id="basic-plains",
        name="Plains",
        type_line="Basic Land — Plains",
        legalities={fmt_key: "legal"},
    )
    spell = document(
        oracle_id="bolt",
        name="Lightning Bolt",
        type_line="Instant",
        legalities={fmt_key: "legal"},
    )
    banned = document(
        oracle_id="banned-card",
        name="Banned Card",
        type_line="Sorcery",
        legalities={fmt_key: "banned"},
    )
    # Valid 60-card main + 15-card sideboard
    assert (
        legality_warnings(
            [(56, "main", basic), (4, "main", spell), (15, "sideboard", basic)],
            deck_format,
        )
        == []
    )
    # Main under 60, sideboard + companion over 15, >4 copies across main+sideboard, banned card
    warnings = legality_warnings(
        [
            (50, "main", basic),
            (3, "main", spell),
            (2, "sideboard", spell),
            (13, "sideboard", basic),
            (1, "companion", banned),
        ],
        deck_format,
    )
    assert [w["code"] for w in warnings] == [
        "main_under_60",
        "sideboard_over_15",
        "too_many_copies",
        "format_illegal",
    ]


def test_commander_color_identity_checks_single_partner_and_colorless_commanders() -> None:
    plains = document(
        oracle_id="plains",
        name="Plains",
        type_line="Basic Land — Plains",
        color_identity=["W"],
        legalities={"commander": "legal"},
    )
    sol_ring = document(
        oracle_id="sol-ring",
        name="Sol Ring",
        type_line="Artifact",
        color_identity=[],
        legalities={"commander": "legal"},
    )
    bolt = document(
        oracle_id="bolt",
        name="Lightning Bolt",
        type_line="Instant",
        color_identity=["R"],
        legalities={"commander": "legal"},
    )
    white_commander = document(
        oracle_id="cmd-w",
        name="Thalia, Guardian of Thraben",
        type_line="Legendary Creature — Human Soldier",
        color_identity=["W"],
        legalities={"commander": "legal"},
    )
    warnings = legality_warnings(
        [
            (1, "commander", white_commander),
            (97, "main", plains),
            (1, "main", sol_ring),
            (1, "main", bolt),
            (1, "maybeboard", bolt),
        ],
        "Commander",
    )
    assert warnings == [
        {
            "code": "commander_color_identity",
            "message": "Lightning Bolt is outside the commander's color identity.",
            "cardName": "Lightning Bolt",
        }
    ]

    # Colorless commander rejects any colored card but allows colorless cards
    kozilek = document(
        oracle_id="kozilek",
        name="Kozilek, Butcher of Truth",
        type_line="Legendary Creature — Eldrazi",
        color_identity=[],
        legalities={"commander": "legal"},
    )
    wastes = document(
        oracle_id="wastes",
        name="Wastes",
        type_line="Basic Land",
        color_identity=[],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", kozilek), (98, "main", wastes), (1, "main", sol_ring)],
            "Commander",
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", kozilek), (98, "main", wastes), (1, "main", bolt)],
            "Commander",
        )
    ] == ["commander_color_identity"]

    # Combined color identity of valid 2-commander partners allows both commanders' colors
    tymna = document(
        oracle_id="tymna",
        name="Tymna the Weaver",
        type_line="Legendary Creature — Human Cleric",
        oracle_text="Lifelink\nPartner",
        keywords=["Lifelink", "Partner"],
        color_identity=["W", "B"],
        legalities={"commander": "legal"},
    )
    thrasios = document(
        oracle_id="thrasios",
        name="Thrasios, Triton Hero",
        type_line="Legendary Creature — Merfolk Wizard",
        oracle_text="Partner",
        keywords=["Partner"],
        color_identity=["G", "U"],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", tymna), (1, "commander", thrasios), (98, "main", plains)],
            "Commander",
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [
                (1, "commander", tymna),
                (1, "commander", thrasios),
                (97, "main", plains),
                (1, "main", bolt),
            ],
            "Commander",
        )
    ] == ["commander_color_identity"]


def test_commander_eligibility_and_two_commander_pairing_matrix() -> None:
    wastes = document(
        oracle_id="wastes",
        name="Wastes",
        type_line="Basic Land",
        color_identity=[],
        legalities={"commander": "legal"},
    )
    # 1. Non-legendary creature is ineligible
    non_legend = document(
        oracle_id="bear",
        name="Grizzly Bears",
        type_line="Creature — Bear",
        color_identity=["G"],
        legalities={"commander": "legal"},
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", non_legend), (99, "main", wastes)], "Commander"
        )
    ] == ["commander_ineligible"]

    # 2. Planeswalker with "can be your commander" is eligible; without it is ineligible
    teferi = document(
        oracle_id="teferi",
        name="Teferi, Temporal Archmage",
        type_line="Legendary Planeswalker — Teferi",
        oracle_text="Teferi, Temporal Archmage can be your commander.",
        color_identity=["U"],
        legalities={"commander": "legal"},
    )
    jace = document(
        oracle_id="jace",
        name="Jace, the Mind Sculptor",
        type_line="Legendary Planeswalker — Jace",
        oracle_text="+2: Look at the top card.",
        color_identity=["U"],
        legalities={"commander": "legal"},
    )
    assert legality_warnings([(1, "commander", teferi), (99, "main", wastes)], "Commander") == []
    assert [
        w["code"]
        for w in legality_warnings([(1, "commander", jace), (99, "main", wastes)], "Commander")
    ] == ["commander_ineligible"]

    # 3. MDFC: front Legendary Creature is eligible; front Sorcery // back Creature is not
    esika = document(
        oracle_id="esika",
        name="Esika, God of the Tree // The Prismatic Bridge",
        type_line="Legendary Creature — God // Legendary Enchantment",
        color_identity=["W", "U", "B", "R", "G"],
        legalities={"commander": "legal"},
    )
    back_creature = document(
        oracle_id="mdfc-bad",
        name="Awaken the Blood Avatar // Extus, Oriq Overlord",
        type_line="Sorcery // Legendary Creature — Human Warlock",
        color_identity=["W", "B", "R"],
        legalities={"commander": "legal"},
    )
    assert legality_warnings([(1, "commander", esika), (99, "main", wastes)], "Commander") == []
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", back_creature), (99, "main", wastes)], "Commander"
        )
    ] == ["commander_ineligible"]

    # 4. Valid Partner with <Name> vs mismatched Partner with
    pir = document(
        oracle_id="pir",
        name="Pir, Imaginative Rascal",
        type_line="Legendary Creature — Human",
        oracle_text="Partner with Toothy, Imaginary Friend",
        keywords=["Partner with"],
        color_identity=["G"],
        legalities={"commander": "legal"},
    )
    toothy = document(
        oracle_id="toothy",
        name="Toothy, Imaginary Friend",
        type_line="Legendary Creature — Illusion",
        oracle_text="Partner with Pir, Imaginative Rascal",
        keywords=["Partner with"],
        color_identity=["U"],
        legalities={"commander": "legal"},
    )
    tymna = document(
        oracle_id="tymna",
        name="Tymna the Weaver",
        type_line="Legendary Creature — Human Cleric",
        oracle_text="Partner",
        keywords=["Partner"],
        color_identity=["W", "B"],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", pir), (1, "commander", toothy), (98, "main", wastes)], "Commander"
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", pir), (1, "commander", tymna), (98, "main", wastes)], "Commander"
        )
    ] == ["commander_invalid_pairing"]

    # 5. Friends forever
    elmar = document(
        oracle_id="elmar",
        name="Elmar, Ulvenwald Informant",
        type_line="Legendary Creature — Human",
        oracle_text="Friends forever",
        keywords=["Friends forever"],
        color_identity=["R", "G"],
        legalities={"commander": "legal"},
    )
    hargilde = document(
        oracle_id="hargilde",
        name="Hargilde, Kindly Runechanter",
        type_line="Legendary Creature — Human",
        oracle_text="Friends forever",
        keywords=["Friends forever"],
        color_identity=["W", "U"],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", elmar), (1, "commander", hargilde), (98, "main", wastes)],
            "Commander",
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", elmar), (1, "commander", tymna), (98, "main", wastes)], "Commander"
        )
    ] == ["commander_invalid_pairing"]

    # 6. Choose a Background + Legendary Background (Background alone is ineligible)
    wilson = document(
        oracle_id="wilson",
        name="Wilson, Refined Grizzly",
        type_line="Legendary Creature — Bear Warrior",
        oracle_text="Choose a Background",
        keywords=["Choose a Background"],
        color_identity=["G"],
        legalities={"commander": "legal"},
    )
    noble_heritage = document(
        oracle_id="noble-heritage",
        name="Noble Heritage",
        type_line="Legendary Enchantment — Background",
        oracle_text="Commander creatures you own have...",
        color_identity=["W"],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", wilson), (1, "commander", noble_heritage), (98, "main", wastes)],
            "Commander",
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", noble_heritage), (99, "main", wastes)], "Commander"
        )
    ] == ["commander_ineligible"]

    # 7. Doctor's companion + Time Lord Doctor
    tenth_doctor = document(
        oracle_id="tenth-doctor",
        name="The Tenth Doctor",
        type_line="Legendary Creature — Time Lord Doctor",
        oracle_text="Allons-y!",
        color_identity=["U", "R"],
        legalities={"commander": "legal"},
    )
    rose_tyler = document(
        oracle_id="rose-tyler",
        name="Rose Tyler",
        type_line="Legendary Creature — Human",
        oracle_text="Doctor's companion",
        keywords=["Doctor's companion"],
        color_identity=["W"],
        legalities={"commander": "legal"},
    )
    assert (
        legality_warnings(
            [(1, "commander", tenth_doctor), (1, "commander", rose_tyler), (98, "main", wastes)],
            "Commander",
        )
        == []
    )
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", rose_tyler), (1, "commander", tymna), (98, "main", wastes)],
            "Commander",
        )
    ] == ["commander_invalid_pairing"]

    # 8. Two normal legendary creatures without pairing mechanics or duplicate commander
    assert [
        w["code"]
        for w in legality_warnings(
            [(1, "commander", esika), (1, "commander", teferi), (98, "main", wastes)], "Commander"
        )
    ] == ["commander_invalid_pairing"]
    assert [
        w["code"]
        for w in legality_warnings([(2, "commander", tymna), (98, "main", wastes)], "Commander")
    ] == ["commander_singleton", "commander_invalid_pairing"]
    # 9. Oversized commander quantity does not expand memory
    assert [
        w["code"] for w in legality_warnings([(10_000_000, "commander", tymna)], "Commander")
    ] == ["commander_singleton", "commander_size", "commander_count"]


def test_import_preview_uses_destination_format_or_embedded_metadata() -> None:
    async def scenario() -> None:
        auth = create_autospec(SessionAuth, instance=True)
        auth.require_actor.return_value = ACTOR
        catalog = create_autospec(Catalog, instance=True)
        catalog.get_catalog_printing.return_value = document(
            legalities={"modern": "legal", "commander": "legal"}
        )
        decks = create_decks(create_autospec(ConnectionPool), catalog, auth)
        payload = (
            f'{{"schema":"spellbook.deck","version":1,"name":"Cmd","format":"Commander",'
            f'"description":"","cards":[{{"catalogCardId":"{PRINTING}","quantity":4,"role":"main"}}]}}'
        )
        # Inline preview into a Modern deck uses the destination deck's format
        inline = await decks.preview_mtg_import(ACTOR, payload, "Modern")
        assert [w["code"] for w in inline["warnings"]] == ["main_under_60"]
        # Standalone preview with empty fallback uses embedded JSON format
        standalone = await decks.preview_mtg_import(ACTOR, payload, "")
        assert [w["code"] for w in standalone["warnings"]] == [
            "commander_singleton",
            "commander_size",
            "commander_count",
        ]

    asyncio.run(scenario())
