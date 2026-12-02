"""CSV collection parsing for Inventory import previews.

Profiles only select or detect a known export; every profile reads columns through the
same header aliases, so Spellbook's own CSV export imports through the generic profile.
"""

import csv
import io
import re
from typing import Literal, cast

from spellbook_core.errors import ValidationError
from spellbook_core.mtg.catalog import UUID_PATTERN, Catalog
from spellbook_core.mtg.inventory_import import (
    ImportLine,
    ImportPreview,
    ResolvedLine,
    UnresolvedLine,
    normalize_card_name,
    resolve_import_lines,
)
from spellbook_core.validation import CardCondition, CardFinish, js_trim

type CsvProfile = Literal["manabox", "moxfield", "archidekt", "generic"]
type CsvProfileInput = Literal["auto", "manabox", "moxfield", "archidekt", "generic"]

CSV_PROFILES: tuple[CsvProfileInput, ...] = ("auto", "manabox", "moxfield", "archidekt", "generic")
MAX_QUANTITY = 2_147_483_647

# Earlier aliases win when an export carries several, such as Archidekt's Edition Name/Code.
_COLUMNS: dict[str, tuple[str, ...]] = {
    "name": ("name", "card name", "card"),
    "setCode": ("set code", "edition code", "set", "edition"),
    "collectorNumber": ("collector number", "collector #", "number", "cn"),
    "scryfallId": ("scryfall id", "scryfallid", "catalog card id", "printing id"),
    "quantity": ("quantity", "qty", "count"),
    "finish": ("finish", "foil", "modifier"),
    "condition": ("condition", "cond"),
}
_FINISHES: dict[str, CardFinish] = {
    **dict.fromkeys(("normal", "nonfoil", "non-foil", "non foil", "false", "0", "no"), "nonfoil"),
    **dict.fromkeys(("foil", "etched", "true", "1", "yes"), "foil"),
}
_CONDITIONS: dict[str, CardCondition] = {
    **dict.fromkeys(("nm", "near mint", "mint", "m"), "NM"),
    **dict.fromkeys(("lp", "lightly played", "light played", "ex", "excellent"), "LP"),
    **dict.fromkeys(("mp", "moderately played", "gd", "good"), "MP"),
    **dict.fromkeys(("hp", "heavily played", "pl", "played"), "HP"),
    **dict.fromkeys(("dmg", "damaged", "po", "poor"), "DMG"),
}


def _header(value: str) -> str:
    """Normalize `Set code`, `set_code` and `setCode` to `set code`."""
    spaced = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", js_trim(value))
    return re.sub(r"[\s_]+", " ", spaced).lower()


def _value(value: str) -> str:
    return re.sub(r"[\s_]+", " ", js_trim(value)).lower()


def detect_csv_profile(headers: list[str]) -> CsvProfile:
    names = {_header(header) for header in headers}
    if "scryfall id" in names and ({"foil", "binder name"} & names):
        return "manabox"
    if {"edition code", "collector number"} <= names and ({"modifier", "scryfall id"} & names):
        return "archidekt"
    if {"edition", "collector number"} <= names and ({"tradelist count", "count"} & names):
        return "moxfield"
    return "generic"


def _columns(headers: list[str]) -> dict[str, int]:
    positions: dict[str, int] = {}
    for index, header in enumerate(headers):
        positions.setdefault(_header(header), index)
    columns: dict[str, int] = {}
    for field, aliases in _COLUMNS.items():
        for alias in aliases:
            if alias in positions:
                columns[field] = positions[alias]
                break
    return columns


def _quantity(value: str) -> int | None:
    text = js_trim(value) or "1"
    if not re.fullmatch(r"\+?[0-9]+", text):
        return None
    digits = text.lstrip("+").lstrip("0") or "0"
    if len(digits) > 10:
        return None
    quantity = int(digits)
    return quantity if 1 <= quantity <= MAX_QUANTITY else None


def _skipped(raw: str, reason: str) -> UnresolvedLine:
    return {"line": {"raw": raw, "role": "main"}, "reason": reason}


def parse_inventory_csv(
    text: str,
    profile: CsvProfileInput,
    default_finish: CardFinish,
    default_condition: CardCondition,
) -> tuple[CsvProfile, list[ImportLine], list[UnresolvedLine], list[dict[str, str]]]:
    if "\x00" in text:
        raise ValidationError("CSV must not contain NUL bytes")
    text = text.removeprefix("\ufeff")
    try:
        rows = list(csv.reader(io.StringIO(text, newline=""), strict=True))
    except csv.Error as cause:
        raise ValidationError(f"Invalid CSV: {cause}") from None
    first = next((i for i, row in enumerate(rows) if any(js_trim(cell) for cell in row)), None)
    if first is None:
        return ("generic" if profile == "auto" else profile), [], [], []
    headers = rows[first]
    detected: CsvProfile = detect_csv_profile(headers) if profile == "auto" else profile
    columns = _columns(headers)
    if "name" not in columns and "scryfallId" not in columns:
        raise ValidationError("CSV needs a Name or Scryfall ID column")

    merged: dict[tuple[str, ...], ImportLine] = {}
    unresolved: list[UnresolvedLine] = []
    warnings: list[dict[str, str]] = []
    for number, row in enumerate(rows[first + 1 :], start=first + 2):
        if not any(js_trim(cell) for cell in row):
            continue

        def cell(field: str, row: list[str] = row) -> str:
            index = columns.get(field)
            return js_trim(row[index]) if index is not None and index < len(row) else ""

        raw = ",".join(row)
        quantity = _quantity(cell("quantity"))
        name = cell("name")
        scryfall_id = cell("scryfallId").lower()
        if not UUID_PATTERN.fullmatch(scryfall_id):
            scryfall_id = ""
        if quantity is None:
            unresolved.append(_skipped(raw, f"Row {number}: invalid quantity"))
            continue
        if not name and not scryfall_id:
            unresolved.append(_skipped(raw, f"Row {number}: missing card name"))
            continue
        finish = default_finish
        if value := _value(cell("finish")):
            if value in _FINISHES:
                finish = _FINISHES[value]
            else:
                warnings.append(
                    {
                        "code": "csv_unknown_finish",
                        "message": f"Row {number}: unknown finish {value!r}, using {finish}",
                    }
                )
        condition = default_condition
        if value := _value(cell("condition")):
            if value in _CONDITIONS:
                condition = _CONDITIONS[value]
            else:
                warnings.append(
                    {
                        "code": "csv_unknown_condition",
                        "message": f"Row {number}: unknown condition {value!r}, using {condition}",
                    }
                )
        line: ImportLine = {
            "quantity": quantity,
            "name": name,
            "normalizedName": normalize_card_name(name),
            "setCode": cell("setCode").lower() or None,
            "collectorNumber": cell("collectorNumber") or None,
            "role": "main",
            "raw": raw,
            "finish": finish,
            "condition": condition,
        }
        if scryfall_id:
            line["scryfallId"] = scryfall_id
        key = (
            scryfall_id,
            line["normalizedName"],
            line["setCode"] or "",
            line["collectorNumber"] or "",
            finish,
            condition,
        )
        if existing := merged.get(key):
            total = existing["quantity"] + quantity
            if total > MAX_QUANTITY:
                unresolved.append(
                    _skipped(raw, f"Row {number}: merged quantity exceeds {MAX_QUANTITY}")
                )
                continue
            existing["quantity"] = total
            existing["raw"] += "\n" + raw
        else:
            merged[key] = line
    return detected, list(merged.values()), unresolved, warnings


def _merge_resolved(
    resolved: list[ResolvedLine], unresolved: list[UnresolvedLine]
) -> list[ResolvedLine]:
    """Merge rows that resolved to the same printing, such as a Scryfall ID and a name row."""
    merged: dict[tuple[str, str, str], ResolvedLine] = {}
    for item in resolved:
        line = item["line"]
        key = (item["card"]["id"], line.get("finish", ""), line.get("condition", ""))
        existing = merged.get(key)
        if existing is None:
            merged[key] = {"line": {**line}, "card": item["card"]}
            continue
        total = existing["line"]["quantity"] + line["quantity"]
        if total > MAX_QUANTITY:
            unresolved.append({"line": line, "reason": f"Merged quantity exceeds {MAX_QUANTITY}"})
            continue
        existing["line"]["quantity"] = total
        existing["line"]["raw"] += "\n" + line["raw"]
    return list(merged.values())


async def preview_inventory_csv_import(
    catalog: Catalog,
    text: str,
    profile: CsvProfileInput,
    default_finish: CardFinish,
    default_condition: CardCondition,
) -> ImportPreview:
    detected, lines, unresolved, warnings = parse_inventory_csv(
        text, profile, default_finish, default_condition
    )
    preview = await resolve_import_lines(catalog, lines, unresolved)
    preview["resolved"] = _merge_resolved(preview["resolved"], preview["unresolved"])
    preview["warnings"] = warnings
    preview["detectedProfile"] = detected
    return preview


def assert_csv_profile(value: object) -> CsvProfileInput:
    profile = "auto" if value is None else value
    if not isinstance(profile, str) or js_trim(profile) not in CSV_PROFILES:
        raise ValidationError(f"Invalid profile: {profile}")
    return cast(CsvProfileInput, js_trim(profile))
