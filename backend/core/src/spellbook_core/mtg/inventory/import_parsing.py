"""Inventory import input parsing and catalog preview dispatch."""

from typing import cast

from spellbook_core.errors import ValidationError
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.inventory_csv_import import (
    assert_csv_profile,
    preview_inventory_csv_import,
)
from spellbook_core.mtg.inventory_import import (
    IMPORT_FORMATS,
    ImportFormat,
    ImportPreview,
    InventoryImportInput,
    preview_inventory_import,
)
from spellbook_core.validation import (
    assert_bounded_text,
    assert_condition,
    assert_finish,
    js_trim,
)


def import_format(value: object) -> ImportFormat:
    format = "arena" if value is None else value
    if not isinstance(format, str) or js_trim(format) not in IMPORT_FORMATS:
        raise ValidationError(f"Invalid format: {format}")
    return cast(ImportFormat, js_trim(format))


def import_input(
    text: object, format: object, profile: object, finish: object, condition: object
) -> InventoryImportInput:
    imported: InventoryImportInput = {
        "text": assert_bounded_text(text, "text", 200000),
        "finish": assert_finish("nonfoil" if finish is None else finish),
        "condition": assert_condition("NM" if condition is None else condition),
    }
    if (kind := import_format(format)) != "arena":
        imported["format"] = kind
        imported["profile"] = assert_csv_profile(profile)
    return imported


async def preview_import(catalog: Catalog, imported: InventoryImportInput) -> ImportPreview:
    if imported.get("format", "arena") == "arena":
        return await preview_inventory_import(catalog, imported["text"])
    return await preview_inventory_csv_import(
        catalog,
        imported["text"],
        assert_csv_profile(imported.get("profile")),
        assert_finish(imported["finish"]),
        assert_condition(imported["condition"]),
    )
