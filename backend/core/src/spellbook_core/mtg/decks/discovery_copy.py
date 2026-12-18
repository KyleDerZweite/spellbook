"""Reference Deck copy-to-library mutation with catalog resolution and receipts."""

from datetime import UTC, datetime
from uuid import uuid4

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.decks.common import (
    authorize_write,
    deck_dto,
    first,
    read_cards,
    rows,
)
from spellbook_core.mtg.decks.discovery_support import (
    _load_representative_printings,
)
from spellbook_core.mtg.decks.discovery_types import DeckDiscoveryCopyResult
from spellbook_core.mtg.decks.library import advance_deck_library_revision
from spellbook_core.mtg.decks.tokens import calculate_tokens, save_tokens
from spellbook_core.mtg.errors import DeckNotFoundError
from spellbook_core.validation import assert_uuid, js_trim


def _format_label(raw_format: str) -> str:
    trimmed = js_trim(raw_format)
    return trimmed.capitalize() if trimmed else "Commander"


def _build_copy_description(source: str, archetype: str | None, source_url: str | None) -> str:
    parts = [f"Copied from {source}"]
    if archetype:
        parts.append(archetype)
    header = " - ".join(parts)
    description = f"{header}\n{source_url}" if source_url else header
    return description[:4000]


class DeckDiscoveryCopy:
    pool: ConnectionPool
    auth: SessionAuth

    async def copy_reference_deck(
        self, actor: Actor, reference_deck_id: str
    ) -> DeckDiscoveryCopyResult:
        identifier = assert_uuid(reference_deck_id, "referenceDeckId")
        async with transaction(self.pool) as tx:
            account = await authorize_write(tx, self.auth, actor)
            joined_rows = await rows(
                tx,
                """
                SELECT
                    d.id::text AS id,
                    d.source,
                    d.name,
                    d.format,
                    d.archetype,
                    d.source_url,
                    c.oracle_id::text AS oracle_id,
                    c.role,
                    c.quantity,
                    c.card_name
                FROM reference_decks d
                LEFT JOIN reference_deck_cards c ON c.reference_deck_id = d.id
                WHERE d.id = %s::uuid
                ORDER BY c.role, c.card_name, c.oracle_id
                """,
                (identifier,),
            )
            if not joined_rows:
                raise DeckNotFoundError()

            ref_deck = joined_rows[0]
            ref_cards = [row for row in joined_rows if row["oracle_id"] is not None]
            oracle_ids = list(dict.fromkeys(str(row["oracle_id"]) for row in ref_cards))
            reps = await _load_representative_printings(tx, oracle_ids)
            if any(oid not in reps for oid in oracle_ids):
                raise ValidationError("Reference deck cards are unavailable in the active catalog")

            now = datetime.now(UTC)
            deck_id = str(uuid4())
            created = await first(
                tx,
                """
                INSERT INTO decks(id, account_id, game, name, description, format, assembled)
                VALUES(%s::uuid, %s, 'mtg', %s, %s, %s, false)
                RETURNING *
                """,
                (
                    deck_id,
                    account,
                    str(ref_deck["name"])[:200],
                    _build_copy_description(
                        str(ref_deck["source"]),
                        ref_deck.get("archetype"),
                        ref_deck.get("source_url"),
                    ),
                    _format_label(str(ref_deck["format"])),
                ),
            )

            copied_cards = 0
            for card in ref_cards:
                oid = str(card["oracle_id"])
                qty = int(card["quantity"])
                role = str(card["role"])
                rep = reps[oid]
                await tx.execute(
                    """
                    INSERT INTO deck_cards(
                        id, account_id, deck_id, game, catalog_card_id, canonical_card_id,
                        name, set_code, image_uri, quantity, role, created_at, updated_at
                    )
                    VALUES(%s::uuid, %s, %s::uuid, 'mtg', %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT(deck_id, catalog_card_id, role) DO UPDATE SET
                        quantity = deck_cards.quantity + EXCLUDED.quantity,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (
                        str(uuid4()),
                        account,
                        deck_id,
                        str(rep["printing_id"]),
                        oid,
                        str(rep["name"] or card["card_name"]),
                        str(rep["set_code"] or ""),
                        rep.get("image_uri"),
                        qty,
                        role,
                        now,
                        now,
                    ),
                )
                copied_cards += qty

            await save_tokens(
                tx, deck_id, await calculate_tokens(tx, await read_cards(tx, account, deck_id))
            )
            await advance_deck_library_revision(tx, account)
            return {
                "deck": deck_dto(created),
                "copiedCards": copied_cards,
                "skippedCards": 0,
            }
