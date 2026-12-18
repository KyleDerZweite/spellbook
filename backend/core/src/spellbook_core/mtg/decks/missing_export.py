"""Missing-cards Deck export over one read-only ownership/value snapshot."""

import asyncio
from collections.abc import Sequence
from typing import cast

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.decks.common import card_dto, first, rows
from spellbook_core.mtg.decks.missing import (
    MAX_MISSING_EXPORT_DECKS,
    MissingCardsExport,
    MissingDeckSummary,
    MissingExportMode,
    build_missing_cards_export,
)
from spellbook_core.mtg.decks.models import DeckCard, Document, OwnedPrinting
from spellbook_core.mtg.decks.ownership import owned
from spellbook_core.mtg.decks.rules import allocate_deck_availability
from spellbook_core.mtg.errors import CatalogPrintingNotFoundError, DeckNotFoundError
from spellbook_core.mtg.inventory_value import pair_key
from spellbook_core.mtg.models import CardDocument
from spellbook_core.mtg.valuation.service import Valuation
from spellbook_core.validation import assert_uuid


class MissingCardsExportMixin:
    pool: ConnectionPool
    auth: SessionAuth
    catalog: Catalog
    valuation: Valuation

    async def _resolve_best_effort(self, cards: Sequence[DeckCard]) -> dict[str, CardDocument]:
        ids = list(dict.fromkeys(c["catalogCardId"] for c in cards))
        result: dict[str, CardDocument] = {}

        async def fetch(printing_id: str) -> CardDocument | None:
            try:
                return await self.catalog.get_catalog_printing(printing_id)
            except CatalogPrintingNotFoundError:
                return None

        for offset in range(0, len(ids), 8):
            documents = await asyncio.gather(*(fetch(i) for i in ids[offset : offset + 8]))
            for document in documents:
                if document is not None:
                    result[document["id"]] = document
        return result

    async def export_missing_cards(
        self,
        actor: Actor,
        deck_ids: Sequence[str],
        *,
        mode: str = "sum",
        include_printing: bool = False,
    ) -> MissingCardsExport:
        if mode not in ("sum", "max"):
            raise ValidationError("mode must be 'sum' or 'max'")
        if not isinstance(include_printing, bool):
            raise ValidationError("includePrinting must be a boolean")
        if not isinstance(deck_ids, Sequence) or isinstance(deck_ids, str | bytes) or not deck_ids:
            raise ValidationError("Select at least one Deck to export missing cards.")
        normalized_ids = list(dict.fromkeys(assert_uuid(value, "deckIds") for value in deck_ids))
        if len(normalized_ids) > MAX_MISSING_EXPORT_DECKS:
            raise ValidationError(
                f"Missing-cards export supports at most {MAX_MISSING_EXPORT_DECKS} Decks."
            )
        account = (await self.auth.require_actor(actor)).account_id
        async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
            clock = await first(tx, "SELECT statement_timestamp() AS as_of")
            deck_rows = await rows(
                tx,
                (
                    "SELECT id::text, name FROM decks "
                    "WHERE account_id=%s AND game='mtg' AND id=ANY(%s::uuid[])"
                ),
                (account, normalized_ids),
            )
            decks_by_id = {row["id"].lower(): row["name"] for row in deck_rows}
            if len(decks_by_id) != len(normalized_ids):
                raise DeckNotFoundError()
            ordered_decks = [
                MissingDeckSummary(id=deck_id, name=decks_by_id[deck_id])
                for deck_id in normalized_ids
            ]
            card_rows = await rows(
                tx,
                (
                    "SELECT * FROM deck_cards "
                    "WHERE account_id=%s AND game='mtg' AND deck_id=ANY(%s::uuid[]) "
                    "ORDER BY deck_id, role, name, id"
                ),
                (account, normalized_ids),
            )
            cards_by_deck_id: dict[str, list[DeckCard]] = {
                deck_id: [] for deck_id in normalized_ids
            }
            all_cards: list[DeckCard] = []
            for row in card_rows:
                card = card_dto(row)
                cards_by_deck_id[card["deckId"].lower()].append(card)
                all_cards.append(card)
            owned_printings: list[OwnedPrinting] = await owned(
                tx, account, list(dict.fromkeys(c["canonicalCardId"] for c in all_cards))
            )
            deck_cards_by_deck = [cards_by_deck_id[deck_id] for deck_id in normalized_ids]
            # Collect candidate printings that have missing copies to keep valuation reads bounded.
            missing_printing_ids: list[str] = []
            seen_printings: set[str] = set()
            if all_cards:
                if mode == "sum":
                    allocs = allocate_deck_availability(all_cards, owned_printings)
                    for card in all_cards:
                        if (
                            allocs[card["id"]]["missing"] > 0
                            and card["catalogCardId"] not in seen_printings
                        ):
                            seen_printings.add(card["catalogCardId"])
                            missing_printing_ids.append(card["catalogCardId"])
                else:
                    for cards in deck_cards_by_deck:
                        allocs = allocate_deck_availability(cards, owned_printings)
                        for card in cards:
                            if (
                                allocs[card["id"]]["missing"] > 0
                                and card["catalogCardId"] not in seen_printings
                            ):
                                seen_printings.add(card["catalogCardId"])
                                missing_printing_ids.append(card["catalogCardId"])
            price_references: dict[tuple[str, str], Document] = {}
            if missing_printing_ids:
                pairs = [
                    dict(printingId=printing_id, finish="nonfoil")
                    for printing_id in missing_printing_ids
                ]
                await tx.execute("SAVEPOINT missing_cards_prices")
                try:
                    for offset in range(0, len(pairs), 100):
                        frozen = await self.valuation.freeze_in_transaction(
                            tx, pairs[offset : offset + 100], clock["as_of"]
                        )
                        price_references.update(
                            (pair_key(r), r) for r in frozen["response"]["results"]
                        )
                except Exception:
                    await tx.execute("ROLLBACK TO SAVEPOINT missing_cards_prices")
                    price_references = {}
                await tx.execute("RELEASE SAVEPOINT missing_cards_prices")
        missing_cards_for_catalog = [
            card for card in all_cards if card["catalogCardId"] in seen_printings
        ]
        documents = (
            await self._resolve_best_effort(missing_cards_for_catalog)
            if missing_cards_for_catalog
            else {}
        )
        return build_missing_cards_export(
            ordered_decks,
            deck_cards_by_deck,
            owned_printings,
            mode=cast(MissingExportMode, mode),
            include_printing=include_printing,
            documents=documents,
            price_references=price_references,
        )
