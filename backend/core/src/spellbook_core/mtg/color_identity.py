"""Shared MTG color-identity codes and validation."""

from spellbook_core.errors import ValidationError

COLOR_IDENTITY_BITS: tuple[tuple[int, str], ...] = (
    (1, "W"),
    (2, "U"),
    (4, "B"),
    (8, "R"),
    (16, "G"),
)
COLOR_CODES: tuple[str, ...] = ("W", "U", "B", "R", "G", "C")


def normalize_color_codes(value: object, field: str = "colors") -> list[str]:
    """Validate WUBRG/C codes and return them deduplicated in canonical order."""
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > 6:
        raise ValidationError(f"Invalid {field}")
    if any(not isinstance(c, str) or c.upper() not in COLOR_CODES for c in value):
        raise ValidationError(f"Invalid {field}")
    selected = {str(c).upper() for c in value}
    return [code for code in COLOR_CODES if code in selected]


def color_identity_codes(mask: object, matched: int) -> list[str]:
    """Convert a catalog color_identity_mask to WUBRG codes ('C' when colorless)."""
    value = mask if isinstance(mask, int) and not isinstance(mask, bool) else 0
    codes = [code for bit, code in COLOR_IDENTITY_BITS if value & bit]
    if codes:
        return codes
    return ["C"] if matched > 0 else []


def color_mask(codes: list[str]) -> int:
    bits = {code: bit for bit, code in COLOR_IDENTITY_BITS}
    return sum(bits.get(code.upper(), 0) for code in codes)
