"""Account-scoped Deck ownership reads shared by snapshots and exports."""

from spellbook_core.db import Transaction
from spellbook_core.mtg.decks.common import aggregate_quantity, rows
from spellbook_core.mtg.decks.models import AssembledDeckRequirement, OwnedPrinting


async def owned(tx: Transaction, account: str, canonical_ids: list[str]) -> list[OwnedPrinting]:
    if not canonical_ids:
        return []
    return [
        OwnedPrinting(
            catalogCardId=row["catalog_card_id"],
            canonicalCardId=row["canonical_card_id"],
            quantity=aggregate_quantity(row["quantity"]),
        )
        for row in await rows(
            tx,
            """SELECT catalog_card_id,canonical_card_id,sum(quantity)::text AS quantity
        FROM inventory_cards WHERE account_id=%s AND game='mtg' AND
            canonical_card_id=ANY(%s::text[])
        GROUP BY catalog_card_id,canonical_card_id ORDER BY catalog_card_id,canonical_card_id""",
            (account, canonical_ids),
        )
    ]


async def assembled_requirements(
    tx: Transaction,
    account: str,
    canonical_ids: list[str],
    *,
    exclude_deck_id: str | None = None,
) -> list[AssembledDeckRequirement]:
    if not canonical_ids:
        return []
    sql = (
        "SELECT dc.id,dc.deck_id,d.name AS deck_name,dc.catalog_card_id,"
        "dc.canonical_card_id,dc.quantity "
        "FROM deck_cards dc JOIN decks d "
        "ON d.id=dc.deck_id AND d.account_id=dc.account_id AND d.game=dc.game "
        "WHERE d.account_id=%s AND d.game='mtg' AND d.assembled=true "
        "AND dc.canonical_card_id=ANY(%s::text[])"
    )
    params: tuple[object, ...] = (account, canonical_ids)
    if exclude_deck_id is not None:
        sql += " AND d.id<>%s::uuid"
        params = (account, canonical_ids, exclude_deck_id)
    sql += " ORDER BY dc.id"
    return [
        AssembledDeckRequirement(
            id=str(row["id"]),
            deckId=str(row["deck_id"]),
            deckName=row["deck_name"],
            catalogCardId=row["catalog_card_id"],
            canonicalCardId=row["canonical_card_id"],
            quantity=row["quantity"],
        )
        for row in await rows(tx, sql, params)
    ]
