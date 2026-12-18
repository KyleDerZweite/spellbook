"""Deck mutations and original receipts share one transaction."""

from datetime import UTC, datetime
from uuid import uuid4

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, transaction
from spellbook_core.errors import RequestConflictError
from spellbook_core.fingerprint import mutation_fingerprint, serialize_json
from spellbook_core.models import Actor
from spellbook_core.mtg.catalog import read_transaction_catalog_printing
from spellbook_core.mtg.decks.card_operations import Applied, apply_operation, change
from spellbook_core.mtg.decks.common import (
    authorize_write,
    card_identity,
    first,
    game,
    normalize_operations,
    read_acknowledgement,
    read_cards,
    require_deck,
)
from spellbook_core.mtg.decks.deck_records import DeckRecordMutations
from spellbook_core.mtg.decks.library import advance_deck_library_revision
from spellbook_core.mtg.decks.models import Change, DeckAcknowledgement, Document
from spellbook_core.mtg.decks.tokens import (
    calculate_tokens,
    merge_suggestions,
    save_tokens,
)
from spellbook_core.mtg.errors import DeckNotFoundError
from spellbook_core.mtg.models import CardDocument
from spellbook_core.validation import (
    DECK_SOURCES,
    MISSING,
    assert_deck_role,
    assert_request_id,
    js_trim,
    normalize_quantity,
    normalize_source,
)

__all__ = [
    "Applied",
    "DeckMutations",
    "apply_operation",
    "change",
]


class DeckMutations(DeckRecordMutations):
    pool: ConnectionPool
    auth: SessionAuth

    async def _mutation(
        self,
        actor: Actor,
        input: Document,
        *,
        create: Document | None = None,
        intent: Document | None = None,
        floor: int = 0,
        catalog_add: Document | None = None,
    ) -> DeckAcknowledgement:
        game(input["game"])
        request = assert_request_id(input.get("requestId", MISSING))
        source = normalize_source(input.get("source", MISSING), DECK_SOURCES, "web")
        normalized = (
            []
            if catalog_add or (create and input.get("operations") == [])
            else normalize_operations(input.get("operations"))
        )
        fingerprint = mutation_fingerprint(
            intent
            if intent is not None
            else {
                "kind": "deck.import" if create else "deck.bulk",
                **({"create": create} if create else {"deckId": input["deckId"].lower()}),
                "game": input["game"],
                "source": source,
                "operations": normalized,
                **({"decrementFloor": floor} if floor else {}),
            }
        )
        async with transaction(self.pool) as tx:
            account = await authorize_write(tx, self.auth, actor)
            await tx.execute(
                "SELECT pg_advisory_xact_lock(hashtextextended(%s,0))",
                (serialize_json([account, request]),),
            )
            previous = await first(
                tx,
                (
                    "SELECT * FROM deck_mutation_requests WHERE account_id=%s "
                    "AND request_id=%s LIMIT 1"
                ),
                (account, request),
            )
            if previous:
                if previous["request_hash"] != fingerprint:
                    raise RequestConflictError()
                return read_acknowledgement(
                    previous["acknowledgement"], request, str(previous["deck_id"])
                )
            resolved: dict[str, CardDocument] = {}
            if catalog_add:
                card = await read_transaction_catalog_printing(tx, catalog_add["catalogCardId"])
                resolved[card["id"]] = card
                normalized.extend(
                    normalize_operations(
                        [
                            dict(
                                op="add",
                                card=card_identity(card),
                                quantity=catalog_add["quantity"],
                                role=catalog_add["role"],
                            )
                        ]
                    )
                )
            for operation in normalized:
                printing_id = (
                    operation["card"]["catalogCardId"]
                    if operation["op"] == "add"
                    else operation["catalogCardId"]
                    if operation["op"] == "replace"
                    else None
                )
                if printing_id and printing_id not in resolved:
                    resolved[printing_id] = await read_transaction_catalog_printing(
                        tx, printing_id
                    )
            if create:
                deck = await first(
                    tx,
                    (
                        "INSERT INTO decks(id,account_id,game,name,description,format) "
                        "VALUES(%s::uuid,%s,'mtg',%s,%s,%s) RETURNING *"
                    ),
                    (
                        str(uuid4()),
                        account,
                        create["name"],
                        create["description"],
                        create["format"],
                    ),
                )
            else:
                deck = await require_deck(tx, account, input["deckId"], lock=True)
            deck_id = str(deck["id"])
            now = datetime.now(UTC)
            changes: list[Change] = []
            removed: list[str] = []
            semantic = False
            previous_tokens = deck["deck_tokens"]
            if previous_tokens is None and normalized and not create:
                previous_tokens = await calculate_tokens(
                    tx, await read_cards(tx, account, deck_id)
                )
            for operation in normalized:
                applied = await apply_operation(
                    tx, account, deck_id, operation, now, resolved, floor
                )
                changes.append(applied.change)
                semantic |= applied.changed
                if applied.removed:
                    removed.append(applied.removed)
            revision = int(deck["composition_revision"]) + int(semantic)
            if semantic:
                await tx.execute(
                    "UPDATE decks SET composition_revision=%s,updated_at=%s WHERE id=%s::uuid",
                    (revision, now, deck_id),
                )
            if semantic and deck["auto_refresh_tokens"]:
                current = await calculate_tokens(tx, await read_cards(tx, account, deck_id))
                await save_tokens(
                    tx,
                    deck_id,
                    merge_suggestions(previous_tokens, current)
                    if previous_tokens is not None
                    else current,
                )
            elif semantic and previous_tokens is not None and deck["deck_tokens"] is None:
                await save_tokens(tx, deck_id, previous_tokens)
            if semantic or create:
                await advance_deck_library_revision(tx, account)
            acknowledgement = DeckAcknowledgement(
                requestId=request,
                deckId=deck_id,
                revision=str(revision),
                changes=changes,
                removedEntryIds=removed,
            )
            await tx.execute(
                """INSERT INTO deck_mutation_requests(account_id,request_id,request_hash,
            deck_id,source,status,acknowledgement,created_at,updated_at)
            VALUES(%s,%s,%s,%s::uuid,%s,'applied',%s::jsonb,%s,%s)""",
                (
                    account,
                    request,
                    fingerprint,
                    deck_id,
                    source,
                    serialize_json(acknowledgement),
                    now,
                    now,
                ),
            )
            return acknowledgement

    async def bulk_mutate_deck_cards(self, actor: Actor, input: Document) -> DeckAcknowledgement:
        return await self._mutation(actor, input)

    async def _entry_deck(self, actor: Actor, entry_id: str, request_id: str) -> str:
        account = (await self.auth.require_actor(actor)).account_id
        async with transaction(self.pool, read_only=True) as tx:
            previous = await first(
                tx,
                (
                    "SELECT deck_id::text FROM deck_mutation_requests WHERE "
                    "account_id=%s AND request_id=%s LIMIT 1"
                ),
                (account, request_id),
            )
            if previous:
                return str(previous["deck_id"])
            entry = await first(
                tx,
                (
                    "SELECT deck_id::text FROM deck_cards WHERE id=%s::uuid AND"
                    " account_id=%s LIMIT 1"
                ),
                (entry_id, account),
            )
            if not entry:
                raise DeckNotFoundError()
            return str(entry["deck_id"])

    async def update_deck_card(
        self,
        actor: Actor,
        entry_id: str,
        quantity: int | None,
        role: str | None,
        request_id: str,
        delta: int | float | None = None,
        source: str = "web",
    ) -> DeckAcknowledgement:
        deck_id = await self._entry_deck(actor, entry_id, request_id)
        operations: list[Document] = []
        if quantity is not None or delta is not None:
            operations.append(
                dict(
                    op="set" if delta is None else "increment" if delta > 0 else "decrement",
                    target=dict(entryId=entry_id),
                    quantity=quantity if delta is None else abs(delta),
                )
            )
        if role:
            operations.append(
                dict(
                    op="move",
                    target=dict(entryId=entry_id),
                    role=assert_deck_role(role),
                )
            )
        return await self._mutation(
            actor,
            dict(
                deckId=deck_id,
                requestId=request_id,
                source=source,
                game="mtg",
                operations=operations,
            ),
            floor=1 if delta is not None and delta < 0 else 0,
        )

    async def remove_deck_card(
        self, actor: Actor, entry_id: str, request_id: str, source: str = "web"
    ) -> DeckAcknowledgement:
        deck_id = await self._entry_deck(actor, entry_id, request_id)
        return await self._mutation(
            actor,
            dict(
                deckId=deck_id,
                requestId=request_id,
                source=source,
                game="mtg",
                operations=[dict(op="remove", target=dict(entryId=entry_id))],
            ),
        )

    async def add_catalog_card_to_deck(self, actor: Actor, input: Document) -> DeckAcknowledgement:
        normalized = dict(
            kind="deck.catalog.add",
            deckId=input["deckId"].lower(),
            catalogCardId=js_trim(input["catalogCardId"]).lower(),
            quantity=normalize_quantity(input["quantity"]),
            role=assert_deck_role(input["role"]),
            source=normalize_source(input.get("source", MISSING), DECK_SOURCES, "web"),
        )
        return await self._mutation(
            actor,
            dict(
                deckId=input["deckId"],
                requestId=input["requestId"],
                source=normalized["source"],
                game="mtg",
                operations=[],
            ),
            intent=normalized,
            catalog_add=normalized,
        )

    async def add_deck_card(self, actor: Actor, input: Document) -> DeckAcknowledgement:
        return await self.add_catalog_card_to_deck(actor, {**input, "source": "mobile"})

    async def change_deck_printing(self, actor: Actor, input: Document) -> DeckAcknowledgement:
        deck_id = await self._entry_deck(actor, input["entryId"], input["requestId"])
        operation = dict(
            op="replace",
            target=dict(entryId=input["entryId"]),
            catalogCardId=input["catalogCardId"],
            quantity=input["quantity"],
            role=assert_deck_role(input["role"]),
        )
        return await self._mutation(
            actor,
            dict(
                deckId=deck_id,
                requestId=input["requestId"],
                source="web",
                game="mtg",
                operations=[operation],
            ),
        )
