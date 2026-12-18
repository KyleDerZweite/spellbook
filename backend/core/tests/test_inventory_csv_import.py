"""CSV profile detection, row normalization, resolution and commit identity."""

import asyncio
from typing import cast
from unittest.mock import AsyncMock, patch

import pytest
from test_inventory import ACTOR, CARD
from test_inventory_import import ACK, application, no_receipt

from spellbook_core.errors import ValidationError
from spellbook_core.mtg.inventory import (
    InventoryIntent,
    PreparedInventoryMutation,
    RecordedInventoryMutation,
)
from spellbook_core.mtg.inventory_csv_import import (
    detect_csv_profile,
    parse_inventory_csv,
    preview_inventory_csv_import,
)

SCRYFALL = "0000579f-7b35-4ed3-b44c-db2a538066fe"
MANABOX = (
    "Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,"
    "Condition,Language\n"
)
MOXFIELD = "Count,Tradelist Count,Name,Edition,Condition,Language,Foil,Collector Number\n"
ARCHIDEKT = "Quantity,Name,Modifier,Condition,Edition Name,Edition Code,Collector Number\n"
SPELLBOOK = (
    "name,setCode,collectorNumber,finish,condition,language,quantity,boxes,scryfallId,oracleId\n"
)


@pytest.mark.parametrize(
    ("header", "profile"),
    [
        (MANABOX, "manabox"),
        ("Scryfall ID,Binder Name,Name\n", "manabox"),
        (ARCHIDEKT, "archidekt"),
        ("Edition Code,Collector Number,Scryfall ID,Name\n", "archidekt"),
        (MOXFIELD, "moxfield"),
        (SPELLBOOK, "generic"),
        ("Card Name,Qty\n", "generic"),
    ],
)
def test_detects_profiles_from_normalized_headers(header: str, profile: str) -> None:
    assert detect_csv_profile(header.strip().split(",")) == profile
    assert parse_inventory_csv(header, "auto", "nonfoil", "NM")[0] == profile


def test_manabox_rows_carry_printing_identity_and_attributes() -> None:
    profile, lines, unresolved, warnings = parse_inventory_csv(
        "\ufeff" + MANABOX + f"Opt,XLN,Ixalan,65,foil,common,3,1,{SCRYFALL.upper()},"
        "lightly_played,en\n",
        "auto",
        "nonfoil",
        "NM",
    )
    assert (profile, unresolved, warnings) == ("manabox", [], [])
    assert lines == [
        {
            "quantity": 3,
            "name": "Opt",
            "normalizedName": "opt",
            "setCode": "xln",
            "collectorNumber": "65",
            "role": "main",
            "raw": f"Opt,XLN,Ixalan,65,foil,common,3,1,{SCRYFALL.upper()},lightly_played,en",
            "finish": "foil",
            "condition": "LP",
            "scryfallId": SCRYFALL,
        }
    ]


def test_moxfield_archidekt_and_spellbook_exports() -> None:
    _, lines, _, _ = parse_inventory_csv(
        MOXFIELD + '2,0,"Opt",xln,Near Mint,English,etched,65\n', "moxfield", "nonfoil", "MP"
    )
    assert [(x["quantity"], x["setCode"], x["finish"], x["condition"]) for x in lines] == [
        (2, "xln", "foil", "NM")
    ]
    _, lines, _, _ = parse_inventory_csv(
        ARCHIDEKT + "1,Opt,Normal,GD,Ixalan,XLN,65\n", "auto", "foil", "NM"
    )
    assert [(x["setCode"], x["finish"], x["condition"]) for x in lines] == [
        ("xln", "nonfoil", "MP")
    ]
    _, lines, _, _ = parse_inventory_csv(
        SPELLBOOK + f'Opt,xln,65,foil,DMG,en,4,"[]",{SCRYFALL},x\n', "auto", "nonfoil", "NM"
    )
    assert [(x["quantity"], x["finish"], x["condition"], x.get("scryfallId")) for x in lines] == [
        (4, "foil", "DMG", SCRYFALL)
    ]


@pytest.mark.parametrize(
    ("finish", "expected"),
    [
        ("", "foil"),
        ("normal", "nonfoil"),
        ("Non-Foil", "nonfoil"),
        ("false", "nonfoil"),
        ("0", "nonfoil"),
        ("no", "nonfoil"),
        ("Etched", "foil"),
        ("TRUE", "foil"),
        ("yes", "foil"),
    ],
)
def test_finish_normalization(finish: str, expected: str) -> None:
    _, lines, _, warnings = parse_inventory_csv(f"Name,Foil\nOpt,{finish}\n", "auto", "foil", "NM")
    assert lines[0]["finish"] == expected and warnings == []


@pytest.mark.parametrize(
    ("condition", "expected"),
    [
        ("", "HP"),
        ("Mint", "NM"),
        ("near_mint", "NM"),
        ("EX", "LP"),
        ("Excellent", "LP"),
        ("good", "MP"),
        ("Played", "HP"),
        ("PO", "DMG"),
        ("Damaged", "DMG"),
    ],
)
def test_condition_normalization(condition: str, expected: str) -> None:
    _, lines, _, warnings = parse_inventory_csv(
        f"Name,Condition\nOpt,{condition}\n", "auto", "nonfoil", "HP"
    )
    assert lines[0]["condition"] == expected and warnings == []


def test_unknown_values_warn_and_use_defaults() -> None:
    _, lines, _, warnings = parse_inventory_csv(
        "Name,Foil,Condition\nOpt,shiny,pristine\n", "auto", "foil", "LP"
    )
    assert (lines[0]["finish"], lines[0]["condition"]) == ("foil", "LP")
    assert [w["code"] for w in warnings] == ["csv_unknown_finish", "csv_unknown_condition"]
    assert warnings[0]["message"].startswith("Row 2:")


@pytest.mark.parametrize("quantity", ["0", "-1", "1.5", "x", "2147483648", "9" * 40])
def test_invalid_quantities_are_unresolved_rows(quantity: str) -> None:
    _, lines, unresolved, _ = parse_inventory_csv(
        f"Name,Quantity\nOpt,{quantity}\n", "auto", "nonfoil", "NM"
    )
    assert lines == []
    assert unresolved == [
        {"line": {"raw": f"Opt,{quantity}", "role": "main"}, "reason": "Row 2: invalid quantity"}
    ]


def test_quantity_bounds_blank_default_and_missing_names() -> None:
    _, lines, unresolved, _ = parse_inventory_csv(
        "Name,Quantity\nOpt,2147483647\nIsland,\n,3\n\n", "auto", "nonfoil", "NM"
    )
    assert [line["quantity"] for line in lines] == [2147483647, 1]
    assert [item["reason"] for item in unresolved] == ["Row 4: missing card name"]


def test_duplicates_merge_by_identity_finish_and_condition() -> None:
    _, lines, _, _ = parse_inventory_csv(
        "Name,Set,Quantity,Foil,Condition\n"
        "Opt,XLN,1,,NM\nopt,xln,2,normal,near mint\nOpt,XLN,1,foil,NM\nOpt,XLN,4,,LP\n",
        "generic",
        "nonfoil",
        "NM",
    )
    assert [(x["quantity"], x["finish"], x["condition"]) for x in lines] == [
        (3, "nonfoil", "NM"),
        (1, "foil", "NM"),
        (4, "nonfoil", "LP"),
    ]
    assert lines[0]["raw"] == "Opt,XLN,1,,NM\nopt,xln,2,normal,near mint"


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ("Name\nOpt\x00\n", "NUL"),
        ('Name\n"Opt\n', "Invalid CSV"),
        ("Set,Quantity\nxln,1\n", "Name or Scryfall ID column"),
    ],
)
def test_rejects_invalid_documents(text: str, message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        parse_inventory_csv(text, "auto", "nonfoil", "NM")


def test_empty_document_previews_nothing() -> None:
    assert parse_inventory_csv("\ufeff\n", "auto", "nonfoil", "NM") == ("generic", [], [], [])


def test_preview_resolves_and_reports_detected_profile() -> None:
    async def scenario() -> None:
        _, _, catalog = application()
        preview = await preview_inventory_csv_import(
            catalog, MOXFIELD + "1,0,Opt,xln,NM,en,,65\n2,0,Bad,,x,en,,\n", "auto", "foil", "NM"
        )
        assert preview["detectedProfile"] == "moxfield"
        assert [item["card"] for item in preview["resolved"]] == [CARD]
        assert preview["resolved"][0]["line"]["quantity"] == 3
        assert [w["code"] for w in preview["warnings"]] == ["csv_unknown_condition"]

    asyncio.run(scenario())


def test_commit_fingerprints_format_and_profile() -> None:
    async def scenario() -> None:
        inventory, _, _ = application()
        with patch.object(
            inventory, "prepare", AsyncMock(return_value=RecordedInventoryMutation(ACK))
        ) as prepare:
            await inventory.commit_import(
                ACTOR, {"requestId": "r", "text": "Name\nOpt", "format": "csv"}
            )
            await inventory.commit_import(
                ACTOR,
                {"requestId": "r", "text": "Name\nOpt", "format": "csv", "profile": "generic"},
            )
        first, second = (call.args for call in prepare.await_args_list)
        assert first[1].import_input == {
            "text": "Name\nOpt",
            "finish": "nonfoil",
            "condition": "NM",
            "format": "csv",
            "profile": "auto",
        }
        assert first[2] != second[2]
        for body, message in [
            ({"format": "xml"}, "Invalid format"),
            ({"format": "csv", "profile": "other"}, "Invalid profile"),
        ]:
            with pytest.raises(ValidationError, match=message):
                await inventory.commit_import(ACTOR, {"requestId": "r", "text": "x", **body})

    asyncio.run(scenario())


def test_fresh_csv_commit_uses_per_row_finish_and_condition() -> None:
    async def scenario() -> None:
        inventory, _, _ = application()
        intent = InventoryIntent(
            "r",
            "import",
            (),
            {
                "text": "Name,Foil,Condition,Quantity\nOpt,foil,LP,2\nIsland,,,1",
                "finish": "nonfoil",
                "condition": "MP",
                "format": "csv",
                "profile": "auto",
            },
        )
        with patch("spellbook_core.mtg.inventory.mutation.transaction", no_receipt):
            prepared = await inventory.prepare(ACTOR, intent, "hash")
        assert isinstance(prepared, PreparedInventoryMutation)
        operations = cast(list[dict[str, object]], list(prepared.input.operations))
        assert [(op["finish"], op["condition"], op["quantity"]) for op in operations] == [
            ("foil", "LP", 2),
            ("nonfoil", "MP", 1),
        ]

    asyncio.run(scenario())


@pytest.mark.parametrize(
    ("value", "condition"),
    [
        ("mint", "NM"),
        ("near_mint", "NM"),
        ("excellent", "LP"),
        ("light_played", "LP"),
        ("good", "MP"),
        ("played", "HP"),
        ("poor", "DMG"),
    ],
)
def test_maps_manabox_condition_values(value: str, condition: str) -> None:
    _, lines, _, warnings = parse_inventory_csv(
        MANABOX + f"Opt,XLN,Ixalan,65,normal,common,1,1,{SCRYFALL},{value},en\n",
        "auto",
        "nonfoil",
        "HP" if condition != "HP" else "NM",
    )
    assert warnings == []
    assert lines[0].get("condition") == condition


def test_skips_leading_blank_rows_with_physical_row_numbers() -> None:
    _, _, unresolved, _ = parse_inventory_csv(
        "\n,\nName,Quantity\nOpt,x\n", "auto", "nonfoil", "NM"
    )
    assert unresolved[0]["reason"] == "Row 4: invalid quantity"


def test_preview_merges_rows_resolving_to_one_printing() -> None:
    async def scenario() -> None:
        _, _, catalog = application()
        preview = await preview_inventory_csv_import(
            catalog,
            MOXFIELD + "2147483640,0,Opt,xln,NM,en,,65\n5,0,Opt,,NM,en,,\n9,0,Opt,,NM,en,,x\n",
            "auto",
            "nonfoil",
            "NM",
        )
        assert [item["line"]["quantity"] for item in preview["resolved"]] == [2147483645]
        assert [item["reason"] for item in preview["unresolved"]] == [
            "Merged quantity exceeds 2147483647"
        ]

    asyncio.run(scenario())
