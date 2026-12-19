"""Reference Deck discovery request, response and candidate DTO boundaries."""

from typing import Literal, TypedDict

from spellbook_core.mtg.decks.models import Deck, Document
from spellbook_core.mtg.formats import MtgFormat
from spellbook_core.mtg.reference_decks import ReferenceDeckSourceStatus

DeckDiscoverySort = Literal["missing_cost:asc", "ownership:desc", "meta_share:desc", "name:asc"]
DeckDiscoveryInventoryMode = Literal["all", "free"]

ALLOWED_DISCOVERY_SORTS: frozenset[str] = frozenset(
    {"missing_cost:asc", "ownership:desc", "meta_share:desc", "name:asc"}
)
ALLOWED_INVENTORY_MODES: frozenset[str] = frozenset({"all", "free"})
MAX_BUDGET_EUR = 1_000_000.0
_UNKNOWN_REFERENCE: Document = {"kind": "Unknown"}


class DeckDiscoveryItem(TypedDict):
    id: str
    source: str
    externalId: str
    name: str
    format: MtgFormat
    archetype: str | None
    sourceUrl: str | None
    metaShare: float | None
    sourceUpdatedAt: str | None
    syncedAt: str
    cardCount: int
    uniqueCardCount: int
    coverImageUri: str | None
    colorIdentity: list[str]
    ownedCards: int
    missingCards: int
    ownershipPercent: float
    missingValue: Document


class DeckDiscoveryResponse(TypedDict):
    decks: list[DeckDiscoveryItem]
    total: int
    limit: int
    offset: int
    inventoryMode: DeckDiscoveryInventoryMode
    sort: DeckDiscoverySort
    assembledDeckCount: int
    valuationAvailable: bool
    evaluatedAt: str
    availableFormats: list[MtgFormat]
    sources: list[ReferenceDeckSourceStatus]


class DeckDiscoveryCopyResult(TypedDict):
    deck: Deck
    copiedCards: int
    skippedCards: int


class ReferenceDeckCandidate(TypedDict):
    id: str
    source: str
    externalId: str
    name: str
    format: MtgFormat
    archetype: str | None
    sourceUrl: str | None
    metaShare: float | None
    sourceUpdatedAt: str | None
    syncedAt: str
    coverImageUri: str | None
    cards: list[tuple[str, int]]
    colorIdentity: list[str]
