"""Reference Deck discovery SQL reads shared by queries and copy-to-library."""

from datetime import UTC, datetime
from typing import cast

from spellbook_core.db import Transaction
from spellbook_core.mtg.decks.common import aggregate_quantity, rows
from spellbook_core.mtg.decks.models import Document


def _iso(value: object) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.astimezone(UTC).isoformat().replace("+00:00", "Z")
    return str(value)


async def _load_owned_by_oracle(
    tx: Transaction, account_id: str, oracle_ids: list[str]
) -> dict[str, int]:
    if not oracle_ids:
        return {}
    result_rows = await rows(
        tx,
        """
        SELECT canonical_card_id, sum(quantity)::text AS quantity
        FROM inventory_cards
        WHERE account_id = %s AND game = 'mtg' AND canonical_card_id = ANY(%s::text[])
        GROUP BY canonical_card_id
        """,
        (account_id, oracle_ids),
    )
    return {
        cast(str, row["canonical_card_id"]): aggregate_quantity(row["quantity"])
        for row in result_rows
    }


async def _load_claimed_by_oracle(
    tx: Transaction, account_id: str, oracle_ids: list[str]
) -> dict[str, int]:
    if not oracle_ids:
        return {}
    result_rows = await rows(
        tx,
        """
        SELECT dc.canonical_card_id, sum(dc.quantity)::text AS quantity
        FROM deck_cards dc
        JOIN decks d
          ON d.id = dc.deck_id AND d.account_id = dc.account_id AND d.game = dc.game
        WHERE d.account_id = %s AND d.game = 'mtg' AND d.assembled = true
          AND dc.canonical_card_id = ANY(%s::text[])
        GROUP BY dc.canonical_card_id
        """,
        (account_id, oracle_ids),
    )
    return {
        cast(str, row["canonical_card_id"]): aggregate_quantity(row["quantity"])
        for row in result_rows
    }


async def _load_representative_printings(
    tx: Transaction, oracle_ids: list[str]
) -> dict[str, Document]:
    if not oracle_ids:
        return {}
    result_rows = await rows(
        tx,
        """
        WITH active AS MATERIALIZED (
            SELECT active_generation AS id FROM catalog_state WHERE id = 1
        )
        SELECT DISTINCT ON (p.oracle_id)
            p.oracle_id::text AS oracle_id,
            p.id::text AS printing_id,
            p.document->>'name' AS name,
            COALESCE(p.document->>'set', '') AS set_code,
            p.document->>'image_uri' AS image_uri,
            p.document->>'image_uri_art_crop' AS art_crop,
            p.color_identity_mask
        FROM catalog_printings p
        JOIN active a ON a.id = p.generation_id
        WHERE p.oracle_id = ANY(%s::uuid[])
        ORDER BY p.oracle_id, (p.lang = 'en') DESC, p.document->>'released_at' DESC, p.id ASC
        """,
        (oracle_ids,),
    )
    return {cast(str, row["oracle_id"]): row for row in result_rows}
