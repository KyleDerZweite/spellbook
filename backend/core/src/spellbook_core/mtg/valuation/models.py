"""Valuation response types and domain exceptions."""

from typing import TypedDict

from spellbook_core.mtg.valuation_query import Document


class PriceReadUnavailable(Exception):
    kind = "PriceReadUnavailable"

    def __init__(self) -> None:
        super().__init__("Reference prices are temporarily unavailable.")


class InventoryPriceNotFound(Exception):
    kind = "InventoryPriceNotFound"

    def __init__(self) -> None:
        super().__init__("Inventory entry not found.")


class PriceResponse(TypedDict):
    evaluatedAt: str
    publications: list[Document]
    sourceStatuses: list[Document]
    refreshStatus: Document
    results: list[Document]


class FrozenResult(TypedDict):
    response: PriceResponse
    evidence: list[Document]
