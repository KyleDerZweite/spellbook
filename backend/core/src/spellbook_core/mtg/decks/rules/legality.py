"""Deck format legality warnings for constructed and Commander decks."""

import re
from collections.abc import Sequence

from spellbook_core.mtg.decks.rules.commander import (
    _card_key,
    _is_background_pair,
    _is_eligible_primary_commander,
    _is_legendary_background,
    _is_valid_commander_pair,
)
from spellbook_core.mtg.models import CardDocument
from spellbook_core.validation import js_trim

DECK_RULES_VERSION = "v1"
CONSTRUCTED_FORMATS = frozenset({"standard", "pioneer", "modern", "legacy", "vintage", "pauper"})
BASIC_LAND_NAMES = frozenset({"plains", "island", "swamp", "mountain", "forest", "wastes"})


def legality_warnings(
    lines: Sequence[tuple[int, str, CardDocument]], format: str = ""
) -> list[dict[str, str]]:
    warnings: list[dict[str, str]] = []
    normalized = js_trim(format).lower()
    constructed = normalized in CONSTRUCTED_FORMATS

    def count(roles: tuple[str, ...]) -> int:
        return sum(quantity for quantity, role, _ in lines if role in roles)

    if constructed and count(("main",)) < 60:
        warnings.append(dict(code="main_under_60", message="Main deck has fewer than 60 cards."))
    if constructed and count(("sideboard", "companion")) > 15:
        warnings.append(
            dict(code="sideboard_over_15", message="Sideboard has more than 15 cards.")
        )
    included = (
        ("main", "commander") if normalized == "commander" else ("main", "sideboard", "companion")
    )
    copies: dict[str, tuple[CardDocument, int]] = {}
    for quantity, role, card in lines:
        if role in included:
            key = _card_key(card)
            previous, total = copies.get(key, (card, 0))
            copies[key] = previous, total + quantity
    for card, quantity in copies.values():
        legality = card.get("legalities", {}).get(normalized)
        basic = "Basic" in card["type_line"] or card["name"].lower() in BASIC_LAND_NAMES
        unlimited = re.search("deck can have any number of cards named", card["oracle_text"], re.I)
        limit = 1 if legality == "restricted" or normalized == "commander" else 4
        if match := re.search(
            "deck can have up to (seven|nine) cards named", card["oracle_text"], re.I
        ):
            limit = 7 if match[1].lower() == "seven" else 9
        if (
            (constructed or normalized == "commander")
            and not basic
            and not unlimited
            and quantity > limit
        ):
            code = (
                "restricted_copies"
                if legality == "restricted"
                else ("commander_singleton" if normalized == "commander" else "too_many_copies")
            )
            warnings.append(
                dict(
                    code=code,
                    message=f"{card['name']} exceeds the {limit}-copy limit in {format}.",
                    cardName=card["name"],
                )
            )
    checked: set[str] = set()
    for _, role, card in lines:
        key = _card_key(card)
        if role == "maybeboard" or key in checked:
            continue
        checked.add(key)
        legality = card.get("legalities", {}).get(normalized)
        if normalized and legality and legality not in ("legal", "restricted"):
            warnings.append(
                dict(
                    code="format_illegal",
                    message=f"{card['name']} is {legality} in {format}.",
                    cardName=card["name"],
                )
            )
    if normalized == "commander":
        if count(("main", "commander")) != 100:
            warnings.append(
                dict(
                    code="commander_size",
                    message=(
                        "Commander main deck and commanders should contain exactly 100 cards."
                    ),
                )
            )
        commander_entries = [
            (quantity, card)
            for quantity, role, card in lines
            if role == "commander" and quantity > 0
        ]
        commander_count = sum(quantity for quantity, _ in commander_entries)
        if commander_count not in (1, 2):
            warnings.append(
                dict(
                    code="commander_count",
                    message="Commander decks should have 1 or 2 commander cards.",
                )
            )
        commander_pair: tuple[CardDocument, CardDocument] | None = None
        if commander_count == 2:
            if len(commander_entries) == 1:
                commander_pair = (commander_entries[0][1], commander_entries[0][1])
            else:
                commander_pair = (commander_entries[0][1], commander_entries[1][1])
        valid_background_pair = commander_pair is not None and _is_background_pair(
            commander_pair[0], commander_pair[1]
        )
        checked_commanders: set[str] = set()
        for _, commander in commander_entries:
            key = _card_key(commander)
            if key in checked_commanders:
                continue
            checked_commanders.add(key)
            if not (
                _is_eligible_primary_commander(commander)
                or (valid_background_pair and _is_legendary_background(commander))
            ):
                warnings.append(
                    dict(
                        code="commander_ineligible",
                        message=f"{commander['name']} cannot be a commander.",
                        cardName=commander["name"],
                    )
                )
        if commander_pair is not None and not _is_valid_commander_pair(
            commander_pair[0], commander_pair[1]
        ):
            warnings.append(
                dict(
                    code="commander_invalid_pairing",
                    message=(
                        f"{commander_pair[0]['name']} and {commander_pair[1]['name']} "
                        "cannot be paired as commanders."
                    ),
                )
            )
        if commander_entries:
            allowed_identity = {
                color.upper()
                for _, commander in commander_entries
                for color in commander.get("color_identity", ())
                if color
            }
            checked_identity: set[str] = set()
            for _, role, card in lines:
                if role in ("maybeboard", "commander"):
                    continue
                key = _card_key(card)
                if key in checked_identity:
                    continue
                checked_identity.add(key)
                card_identity = {
                    color.upper() for color in card.get("color_identity", ()) if color
                }
                if not card_identity.issubset(allowed_identity):
                    warnings.append(
                        dict(
                            code="commander_color_identity",
                            message=f"{card['name']} is outside the commander's color identity.",
                            cardName=card["name"],
                        )
                    )
    return warnings
