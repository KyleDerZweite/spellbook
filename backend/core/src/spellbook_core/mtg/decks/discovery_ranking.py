"""Pure Reference Deck ownership, missing-value ranking and discovery sorting."""

from collections.abc import Mapping, Sequence

from spellbook_core.mtg.decks.discovery_types import (
    _UNKNOWN_REFERENCE,
    DeckDiscoveryInventoryMode,
    DeckDiscoveryItem,
    DeckDiscoverySort,
    ReferenceDeckCandidate,
)
from spellbook_core.mtg.inventory_value import value_estimate
from spellbook_core.mtg.valuation.pricing import exact_amount
from spellbook_core.mtg.valuation_query import Document


def rank_discovery_candidates(
    candidates: Sequence[ReferenceDeckCandidate],
    owned_by_oracle: Mapping[str, int],
    *,
    claimed_by_oracle: Mapping[str, int] = {},
    inventory_mode: DeckDiscoveryInventoryMode = "all",
    oracle_to_printing: Mapping[str, str] = {},
    price_references: Mapping[tuple[str, str], Document] = {},
    max_missing_cost: float | None = None,
    min_ownership: float | None = None,
    sort: DeckDiscoverySort = "missing_cost:asc",
    colors: Sequence[str] | None = None,
) -> list[DeckDiscoveryItem]:
    """Compute ownership, missing-card value estimates, filter, and sort Reference decks."""
    max_cost_scaled = (
        exact_amount(f"{max_missing_cost:.6f}") if max_missing_cost is not None else None
    )
    items: list[DeckDiscoveryItem] = []

    for candidate in candidates:
        if colors and not set(candidate.get("colorIdentity", [])) & set(colors):
            continue
        required_by_oracle: dict[str, int] = {}
        for oracle_id, quantity in candidate["cards"]:
            required_by_oracle[oracle_id] = required_by_oracle.get(oracle_id, 0) + quantity

        total_cards = sum(required_by_oracle.values())
        owned_cards = 0
        missing_holdings: list[Document] = []

        for oracle_id, req_qty in required_by_oracle.items():
            owned_qty = owned_by_oracle.get(oracle_id, 0)
            if inventory_mode == "free":
                owned_qty = max(0, owned_qty - claimed_by_oracle.get(oracle_id, 0))
            matched = min(req_qty, owned_qty)
            owned_cards += matched
            missing_qty = req_qty - matched
            if missing_qty > 0:
                printing_id = oracle_to_printing.get(oracle_id)
                reference = (
                    price_references.get((printing_id, "nonfoil"), _UNKNOWN_REFERENCE)
                    if printing_id
                    else _UNKNOWN_REFERENCE
                )
                missing_holdings.append({"quantity": missing_qty, "reference": reference})

        missing_cards = total_cards - owned_cards
        ownership_percent = (
            round((owned_cards / total_cards) * 100.0, 1) if total_cards > 0 else 0.0
        )
        missing_value = value_estimate(missing_holdings)

        if min_ownership is not None and ownership_percent < min_ownership:
            continue

        if max_cost_scaled is not None:
            if not missing_value["complete"]:
                continue
            if exact_amount(missing_value["coveredValue"]) > max_cost_scaled:
                continue

        items.append(
            {
                "id": candidate["id"],
                "source": candidate["source"],
                "externalId": candidate["externalId"],
                "name": candidate["name"],
                "format": candidate["format"],
                "archetype": candidate["archetype"],
                "sourceUrl": candidate["sourceUrl"],
                "metaShare": candidate["metaShare"],
                "sourceUpdatedAt": candidate["sourceUpdatedAt"],
                "syncedAt": candidate["syncedAt"],
                "cardCount": total_cards,
                "uniqueCardCount": len(required_by_oracle),
                "coverImageUri": candidate["coverImageUri"],
                "colorIdentity": candidate.get("colorIdentity", []),
                "ownedCards": owned_cards,
                "missingCards": missing_cards,
                "ownershipPercent": ownership_percent,
                "missingValue": missing_value,
            }
        )

    def _cost_sort_key(item: DeckDiscoveryItem) -> tuple[int, int, float, float, str, str]:
        mv = item["missingValue"]
        unpriced = 1 if item["missingCards"] > 0 and mv["coveredQuantity"] == 0 else 0
        cost_scaled = 0 if item["missingCards"] == 0 else exact_amount(mv["coveredValue"])
        meta = -(item["metaShare"] if item["metaShare"] is not None else -1.0)
        return (
            unpriced,
            cost_scaled,
            -item["ownershipPercent"],
            meta,
            item["name"].lower(),
            item["id"],
        )

    if sort == "missing_cost:asc":
        items.sort(key=_cost_sort_key)
    elif sort == "ownership:desc":
        items.sort(
            key=lambda item: (
                -item["ownershipPercent"],
                1
                if item["missingCards"] > 0 and item["missingValue"]["coveredQuantity"] == 0
                else 0,
                0
                if item["missingCards"] == 0
                else exact_amount(item["missingValue"]["coveredValue"]),
                -(item["metaShare"] if item["metaShare"] is not None else -1.0),
                item["name"].lower(),
                item["id"],
            )
        )
    elif sort == "meta_share:desc":
        items.sort(
            key=lambda item: (
                0 if item["metaShare"] is not None else 1,
                -(item["metaShare"] if item["metaShare"] is not None else 0.0),
                -item["ownershipPercent"],
                item["name"].lower(),
                item["id"],
            )
        )
    else:
        items.sort(key=lambda item: (item["name"].lower(), item["id"]))

    return items
