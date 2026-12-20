"""Inventory-based Reference deck discovery ("SuperBrew") with missing-card budget."""

import math
from datetime import datetime
from typing import cast

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, iso_timestamp, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.color_identity import color_identity_codes
from spellbook_core.mtg.decks.common import first, rows
from spellbook_core.mtg.decks.discovery_copy import DeckDiscoveryCopy
from spellbook_core.mtg.decks.discovery_ranking import rank_discovery_candidates
from spellbook_core.mtg.decks.discovery_support import (
    _iso,
    _load_claimed_by_oracle,
    _load_owned_by_oracle,
    _load_representative_printings,
)
from spellbook_core.mtg.decks.discovery_types import (
    ALLOWED_DISCOVERY_SORTS,
    ALLOWED_INVENTORY_MODES,
    MAX_BUDGET_EUR,
    DeckDiscoveryInventoryMode,
    DeckDiscoveryResponse,
    DeckDiscoverySort,
    ReferenceDeckCandidate,
)
from spellbook_core.mtg.decks.models import Document
from spellbook_core.mtg.formats import MTG_FORMATS, MtgFormat
from spellbook_core.mtg.inventory_value import pair_key
from spellbook_core.mtg.reference_decks import ReferenceDeckSourceStatus
from spellbook_core.mtg.valuation.service import Valuation
from spellbook_core.validation import js_trim, utf16_length

__all__ = [
    "DeckDiscovery",
    "ReferenceDeckCandidate",
    "rank_discovery_candidates",
]


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class DeckDiscovery(DeckDiscoveryCopy):
    pool: ConnectionPool
    auth: SessionAuth
    valuation: Valuation

    async def discover_reference_decks(
        self,
        actor: Actor,
        *,
        format: str | None = None,
        colors: list[str] | None = None,
        source: str | None = None,
        query: str | None = None,
        max_missing_cost: float | None = None,
        min_ownership: float | None = None,
        inventory_mode: str = "all",
        sort: str = "missing_cost:asc",
        limit: int = 50,
        offset: int = 0,
    ) -> DeckDiscoveryResponse:
        account_id = (await self.auth.require_actor(actor)).account_id

        if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 100:
            raise ValidationError("limit must be an integer between 1 and 100")
        if isinstance(offset, bool) or not isinstance(offset, int) or not 0 <= offset <= 100000:
            raise ValidationError("offset must be an integer between 0 and 100000")
        if inventory_mode not in ALLOWED_INVENTORY_MODES:
            raise ValidationError("inventoryMode must be 'all' or 'free'")
        if sort not in ALLOWED_DISCOVERY_SORTS:
            raise ValidationError("Unsupported discovery sort")
        if colors is not None:
            if len(colors) > 6 or any(
                not isinstance(c, str) or c.upper() not in ("W", "U", "B", "R", "G", "C")
                for c in colors
            ):
                raise ValidationError("Invalid colors")
            colors = [
                c for c in ("W", "U", "B", "R", "G", "C") if c in {x.upper() for x in colors}
            ]

        if max_missing_cost is not None:
            if (
                isinstance(max_missing_cost, bool)
                or not isinstance(max_missing_cost, int | float)
                or not math.isfinite(max_missing_cost)
                or not 0.0 <= float(max_missing_cost) <= MAX_BUDGET_EUR
            ):
                raise ValidationError("maxMissingCost must be a number between 0 and 1000000")
            max_missing_cost = float(max_missing_cost)

        if min_ownership is not None:
            if (
                isinstance(min_ownership, bool)
                or not isinstance(min_ownership, int | float)
                or not math.isfinite(min_ownership)
                or not 0.0 <= float(min_ownership) <= 100.0
            ):
                raise ValidationError("minOwnership must be a number between 0 and 100")
            min_ownership = float(min_ownership)

        conditions: list[str] = []
        parameters: list[object] = []

        if format is not None and js_trim(format):
            normalized_format = js_trim(format).lower()
            if normalized_format not in MTG_FORMATS:
                raise ValidationError("Unsupported reference deck format")
            conditions.append("d.format = %s")
            parameters.append(normalized_format)

        if source is not None and js_trim(source):
            normalized_source = js_trim(source)
            if len(normalized_source) > 64 or "\x00" in normalized_source:
                raise ValidationError("Invalid reference deck source")
            conditions.append("d.source = %s")
            parameters.append(normalized_source)

        if query is not None:
            if utf16_length(query) > 200 or "\x00" in query:
                raise ValidationError("query must be at most 200 characters")
            trimmed = js_trim(query)
            if trimmed:
                pattern = f"%{_escape_like(trimmed)}%"
                conditions.append(
                    "(d.name ILIKE %s ESCAPE '\\' "
                    "OR COALESCE(d.archetype, '') ILIKE %s ESCAPE '\\')"
                )
                parameters.extend([pattern, pattern])

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

        async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
            clock = await first(tx, "SELECT statement_timestamp() AS as_of")
            as_of = cast(datetime, clock["as_of"])

            assembled_row = await first(
                tx,
                (
                    "SELECT count(*)::int AS count FROM decks "
                    "WHERE account_id=%s AND game='mtg' AND assembled=true"
                ),
                (account_id,),
            )
            assembled_deck_count = cast(int, assembled_row["count"]) if assembled_row else 0

            source_rows = await rows(
                tx,
                """
                SELECT source, last_synced_at, deck_count
                FROM reference_deck_sources
                WHERE enabled = true OR deck_count > 0 OR last_synced_at IS NOT NULL
                ORDER BY source ASC
                """,
            )
            sources: list[ReferenceDeckSourceStatus] = [
                {
                    "source": cast(str, row["source"]),
                    "lastSyncedAt": _iso(row["last_synced_at"]),
                    "deckCount": cast(int, row["deck_count"]),
                }
                for row in source_rows
            ]

            deck_rows = await rows(
                tx,
                f"""
                SELECT
                    d.id::text AS id,
                    d.source,
                    d.external_id,
                    d.name,
                    d.format,
                    d.archetype,
                    d.source_url,
                    d.meta_share,
                    d.synced_at,
                    d.source_updated_at
                FROM reference_decks d
                {where_clause}
                ORDER BY d.meta_share DESC NULLS LAST, d.name ASC, d.id ASC
                """,
                tuple(parameters),
            )

            deck_ids = [cast(str, row["id"]) for row in deck_rows]
            cards_by_deck: dict[str, list[tuple[str, int]]] = {did: [] for did in deck_ids}
            cover_oracle_by_deck: dict[str, str] = {}
            all_oracle_ids: list[str] = []
            seen_oracles: set[str] = set()

            if deck_ids:
                card_rows = await rows(
                    tx,
                    """
                    SELECT
                        reference_deck_id::text AS deck_id,
                        oracle_id::text AS oracle_id,
                        quantity,
                        role,
                        card_name
                    FROM reference_deck_cards
                    WHERE reference_deck_id = ANY(%s::uuid[])
                    ORDER BY
                        reference_deck_id,
                        CASE role
                            WHEN 'commander' THEN 0
                            WHEN 'companion' THEN 1
                            WHEN 'main' THEN 2
                            WHEN 'sideboard' THEN 3
                            ELSE 4
                        END ASC,
                        card_name ASC,
                        oracle_id ASC
                    """,
                    (deck_ids,),
                )
                for row in card_rows:
                    did = cast(str, row["deck_id"])
                    oid = cast(str, row["oracle_id"])
                    qty = cast(int, row["quantity"])
                    cards_by_deck[did].append((oid, qty))
                    if did not in cover_oracle_by_deck:
                        cover_oracle_by_deck[did] = oid
                    if oid not in seen_oracles:
                        seen_oracles.add(oid)
                        all_oracle_ids.append(oid)

            owned_by_oracle = await _load_owned_by_oracle(tx, account_id, all_oracle_ids)
            claimed_by_oracle = (
                await _load_claimed_by_oracle(tx, account_id, all_oracle_ids)
                if inventory_mode == "free" and assembled_deck_count > 0
                else {}
            )

            # Determine which oracle_ids need representative printings (missing cards + covers)
            needed_oracles: list[str] = []
            seen_needed: set[str] = set()
            for oid in cover_oracle_by_deck.values():
                if oid not in seen_needed:
                    seen_needed.add(oid)
                    needed_oracles.append(oid)

            missing_oracles: set[str] = set()
            for did in deck_ids:
                req_map: dict[str, int] = {}
                for oid, qty in cards_by_deck[did]:
                    req_map[oid] = req_map.get(oid, 0) + qty
                for oid, req_qty in req_map.items():
                    avail = owned_by_oracle.get(oid, 0)
                    if inventory_mode == "free":
                        avail = max(0, avail - claimed_by_oracle.get(oid, 0))
                    if req_qty > avail:
                        missing_oracles.add(oid)
                        if oid not in seen_needed:
                            seen_needed.add(oid)
                            needed_oracles.append(oid)

            reps = await _load_representative_printings(tx, needed_oracles)
            oracle_to_printing = {oid: cast(str, rep["printing_id"]) for oid, rep in reps.items()}

            missing_printing_ids = list(
                dict.fromkeys(
                    oracle_to_printing[oid] for oid in missing_oracles if oid in oracle_to_printing
                )
            )
            price_references: dict[tuple[str, str], Document] = {}
            valuation_available = True
            if missing_printing_ids:
                pairs = [dict(printingId=pid, finish="nonfoil") for pid in missing_printing_ids]
                await tx.execute("SAVEPOINT discovery_missing_prices")
                try:
                    for batch_offset in range(0, len(pairs), 100):
                        frozen = await self.valuation.freeze_in_transaction(
                            tx, pairs[batch_offset : batch_offset + 100], as_of
                        )
                        price_references.update(
                            (pair_key(r), r) for r in frozen["response"]["results"]
                        )
                except Exception:
                    await tx.execute("ROLLBACK TO SAVEPOINT discovery_missing_prices")
                    price_references = {}
                    valuation_available = False
                await tx.execute("RELEASE SAVEPOINT discovery_missing_prices")

        identity_by_deck: dict[str, list[str]] = {}
        if deck_ids:
            identity_rows = await rows(
                tx,
                """
                SELECT c.reference_deck_id::text AS deck_id,
                    COALESCE(bit_or(p.color_identity_mask), 0)::int AS mask,
                    count(p.id)::int AS matched
                FROM reference_deck_cards c
                JOIN catalog_state cs ON cs.id = 1
                JOIN catalog_printings p
                  ON p.generation_id = cs.active_generation AND p.oracle_id = c.oracle_id
                WHERE c.reference_deck_id = ANY(%s::uuid[])
                  AND c.role <> 'companion'
                  AND (
                    c.role = 'commander'
                    OR NOT EXISTS (
                      SELECT 1 FROM reference_deck_cards cm
                      WHERE cm.reference_deck_id = c.reference_deck_id AND cm.role = 'commander'
                    )
                  )
                GROUP BY c.reference_deck_id
                """,
                (deck_ids,),
            )
            for row in identity_rows:
                identity_by_deck[cast(str, row["deck_id"])] = color_identity_codes(
                    row.get("mask"), cast(int, row.get("matched") or 0)
                )

        candidates: list[ReferenceDeckCandidate] = []
        for row in deck_rows:
            did = cast(str, row["id"])
            synced_at = _iso(row["synced_at"])
            assert synced_at is not None
            cover_oid = cover_oracle_by_deck.get(did)
            cover_rep = reps.get(cover_oid) if cover_oid else None
            cover_image = (
                cast(str | None, cover_rep.get("art_crop") or cover_rep.get("image_uri"))
                if cover_rep
                else None
            )
            candidates.append(
                {
                    "id": did,
                    "source": cast(str, row["source"]),
                    "externalId": cast(str, row["external_id"]),
                    "name": cast(str, row["name"]),
                    "format": cast(MtgFormat, row["format"]),
                    "archetype": cast(str | None, row["archetype"]),
                    "sourceUrl": cast(str | None, row["source_url"]),
                    "metaShare": float(row["meta_share"])
                    if isinstance(row["meta_share"], int | float)
                    else None,
                    "sourceUpdatedAt": _iso(row["source_updated_at"]),
                    "syncedAt": synced_at,
                    "coverImageUri": cover_image,
                    "cards": cards_by_deck[did],
                    "colorIdentity": identity_by_deck.get(did, []),
                }
            )

        ranked = rank_discovery_candidates(
            candidates,
            owned_by_oracle,
            claimed_by_oracle=claimed_by_oracle,
            inventory_mode=cast(DeckDiscoveryInventoryMode, inventory_mode),
            oracle_to_printing=oracle_to_printing,
            price_references=price_references,
            max_missing_cost=max_missing_cost,
            min_ownership=min_ownership,
            sort=cast(DeckDiscoverySort, sort),
            colors=colors,
        )
        total = len(ranked)
        page = ranked[offset : offset + limit]

        return {
            "decks": page,
            "total": total,
            "limit": limit,
            "offset": offset,
            "inventoryMode": cast(DeckDiscoveryInventoryMode, inventory_mode),
            "sort": cast(DeckDiscoverySort, sort),
            "assembledDeckCount": assembled_deck_count,
            "valuationAvailable": valuation_available,
            "evaluatedAt": iso_timestamp(as_of),
            "availableFormats": list(MTG_FORMATS),
            "sources": sources,
        }
