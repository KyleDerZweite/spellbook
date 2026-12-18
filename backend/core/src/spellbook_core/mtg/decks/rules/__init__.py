"""Deck domain rules: availability allocation, legality warnings and formats."""

from spellbook_core.mtg.decks.rules.availability import (
    allocate_deck_availability,
    canonical_quantities,
)
from spellbook_core.mtg.decks.rules.formatting import (
    format_arena_decklist,
    format_dck_decklist,
    format_dec_decklist,
)
from spellbook_core.mtg.decks.rules.legality import (
    BASIC_LAND_NAMES,
    CONSTRUCTED_FORMATS,
    DECK_RULES_VERSION,
    legality_warnings,
)

__all__ = [
    "BASIC_LAND_NAMES",
    "CONSTRUCTED_FORMATS",
    "DECK_RULES_VERSION",
    "allocate_deck_availability",
    "canonical_quantities",
    "format_arena_decklist",
    "format_dck_decklist",
    "format_dec_decklist",
    "legality_warnings",
]
