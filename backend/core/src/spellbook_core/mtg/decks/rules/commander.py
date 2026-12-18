"""Commander eligibility and partner/background pairing rules."""

import re

from spellbook_core.mtg.models import CardDocument

_PARTNER_WITH_RE = re.compile(r"\bpartner with ([^\n(]+)", re.I)
_GENERIC_PARTNER_LINE_RE = re.compile(r"(?:^|\n)\s*partner(?:\s*\([^)]*\))?\s*(?:\n|$)", re.I)
_PARTNER_VARIANT_RE = re.compile(r"\bpartner(?:\s+with\b|\s*[\u2014\u2013-])", re.I)
_FRIENDS_FOREVER_RE = re.compile(r"\bfriends forever\b", re.I)
_CHOOSE_A_BACKGROUND_RE = re.compile(r"\bchoose a background\b", re.I)
_DOCTORS_COMPANION_RE = re.compile(r"\bdoctor['\u2019]s companion\b", re.I)
_CAN_BE_COMMANDER_RE = re.compile(r"\bcan be your commander\b", re.I)


def _card_key(card: CardDocument) -> str:
    return card["oracle_id"] or card["name"].lower()


def _front_type_line(card: CardDocument) -> str:
    return card["type_line"].split("//", 1)[0]


def _front_name(card: CardDocument) -> str:
    return card["name"].split("//", 1)[0].strip().lower()


def _has_type(type_line: str, token: str) -> bool:
    return bool(re.search(rf"\b{re.escape(token)}\b", type_line, re.I))


def _has_keyword(card: CardDocument, keyword: str) -> bool:
    return any(item.strip().lower() == keyword for item in card.get("keywords", ()))


def _is_legendary_creature(card: CardDocument) -> bool:
    front = _front_type_line(card)
    return _has_type(front, "Legendary") and _has_type(front, "Creature")


def _is_legendary_background(card: CardDocument) -> bool:
    front = _front_type_line(card)
    return _has_type(front, "Legendary") and _has_type(front, "Background")


def _is_eligible_primary_commander(card: CardDocument) -> bool:
    return _is_legendary_creature(card) or bool(
        _CAN_BE_COMMANDER_RE.search(card.get("oracle_text", ""))
    )


def _partner_with_target(card: CardDocument) -> str | None:
    match = _PARTNER_WITH_RE.search(card.get("oracle_text", ""))
    if not match:
        return None
    target = match[1].strip(" \t\r\n.,;").lower()
    return target or None


def _has_generic_partner(card: CardDocument) -> bool:
    oracle_text = card.get("oracle_text", "")
    if _GENERIC_PARTNER_LINE_RE.search(oracle_text):
        return True
    return _has_keyword(card, "partner") and not _PARTNER_VARIANT_RE.search(oracle_text)


def _has_friends_forever(card: CardDocument) -> bool:
    return _has_keyword(card, "friends forever") or bool(
        _FRIENDS_FOREVER_RE.search(card.get("oracle_text", ""))
    )


def _has_choose_a_background(card: CardDocument) -> bool:
    return _has_keyword(card, "choose a background") or bool(
        _CHOOSE_A_BACKGROUND_RE.search(card.get("oracle_text", ""))
    )


def _has_doctors_companion(card: CardDocument) -> bool:
    return (
        _has_keyword(card, "doctor's companion")
        or _has_keyword(card, "doctor\u2019s companion")
        or bool(_DOCTORS_COMPANION_RE.search(card.get("oracle_text", "")))
    )


def _is_time_lord_doctor(card: CardDocument) -> bool:
    front = _front_type_line(card)
    return (
        _is_legendary_creature(card)
        and _has_type(front, "Time Lord")
        and _has_type(front, "Doctor")
    )


def _is_background_pair(first: CardDocument, second: CardDocument) -> bool:
    return (_has_choose_a_background(first) and _is_legendary_background(second)) or (
        _has_choose_a_background(second) and _is_legendary_background(first)
    )


def _is_valid_commander_pair(first: CardDocument, second: CardDocument) -> bool:
    if _card_key(first) == _card_key(second):
        return False
    if _has_generic_partner(first) and _has_generic_partner(second):
        return True
    target_first = _partner_with_target(first)
    target_second = _partner_with_target(second)
    if (
        target_first
        and target_second
        and target_first in (second["name"].strip().lower(), _front_name(second))
        and target_second in (first["name"].strip().lower(), _front_name(first))
    ):
        return True
    if _has_friends_forever(first) and _has_friends_forever(second):
        return True
    if _is_background_pair(first, second):
        return True
    return (_has_doctors_companion(first) and _is_time_lord_doctor(second)) or (
        _has_doctors_companion(second) and _is_time_lord_doctor(first)
    )
