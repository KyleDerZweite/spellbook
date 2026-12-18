import json
from pathlib import Path

import pytest

from worker.transform import normalize_card_name, transform_card

FIXTURES = Path(__file__).parent / "fixtures"


def load_fixture(name: str) -> dict:
    return json.loads((FIXTURES / name).read_text())


@pytest.mark.parametrize(
    ("fixture_name", "expected", "contains"),
    [
        (
            "normal_card.json",
            {
                "id": "1a05204e-7f55-4bfe-8440-6be38b225c52",
                "oracle_id": "68954295-54e3-4303-a6bc-fc4547a4e3a3",
                "name": "Llanowar Elves",
                "normalized_name": "llanowar elves",
                "type_line": "Creature \u2014 Elf Druid",
                "oracle_text": "{T}: Add {G}.",
                "mana_cost": "{G}",
                "cmc": 1.0,
                "colors": ["G"],
                "color_identity": ["G"],
                "rarity": "common",
                "set_code": "dom",
                "set_name": "Dominaria",
                "collector_number": "168",
                "lang": "en",
                "released_at": "2018-04-27",
                "layout": "normal",
                "power": "1",
                "toughness": "1",
                "is_foil_available": True,
                "is_nonfoil_available": True,
            },
            {"image_uri": "normal", "image_uri_small": "small"},
        ),
        (
            "dfc_card.json",
            {
                "name": "Delver of Secrets // Insectile Aberration",
                "layout": "transform",
                "colors": ["U"],
                "back_face_name": "Insectile Aberration",
                "is_foil_available": False,
                "is_nonfoil_available": True,
            },
            {
                "image_uri": "front",
                "image_uri_small": "front",
                "oracle_text": "look at the top card",
                "back_face_image_uri": "back",
            },
        ),
        (
            "split_card.json",
            {
                "name": "Fire // Ice",
                "layout": "split",
            },
            {
                "oracle_text": "Fire deals 2 damage",
                "image_uri": "http",
            },
        ),
        (
            "adventure_card.json",
            {
                "name": "Bonecrusher Giant // Stomp",
                "layout": "adventure",
                "power": "4",
                "toughness": "3",
            },
            {"oracle_text": "becomes the target"},
        ),
    ],
)
def test_transforms_card_fixtures(fixture_name, expected, contains):
    doc = transform_card(load_fixture(fixture_name))
    for field, value in expected.items():
        assert doc[field] == value
    for field, substring in contains.items():
        assert substring in doc[field]


@pytest.mark.parametrize(
    "layout",
    ["token", "double_faced_token", "art_series", "emblem", "planar", "scheme", "vanguard"],
)
def test_skip_layout_returns_none(layout):
    card = {"object": "card", "id": "skip-1", "layout": layout, "name": "Skipped"}
    assert transform_card(card) is None


@pytest.mark.parametrize(
    "card",
    [
        {"object": "card", "oracle_id": "abc", "layout": "normal", "name": "X"},
        {"object": "card", "id": "abc", "layout": "normal", "name": "X"},
        {"object": "card", "id": "", "oracle_id": "abc", "layout": "normal", "name": "X"},
    ],
)
def test_missing_or_empty_identity_returns_none(card):
    assert transform_card(card) is None


def test_transform_edge_defaults_and_name_normalization():
    minimal = {
        "object": "card",
        "id": "abc",
        "oracle_id": "def",
        "layout": "normal",
        "name": "Vanilla Creature",
        "colors": [],
        "finishes": ["nonfoil"],
    }
    assert transform_card(minimal)["oracle_text"] == ""
    assert transform_card(minimal)["colors"] == []
    etched = {**minimal, "name": "Etched", "finishes": ["etched"]}
    document = transform_card(etched)
    assert document["is_foil_available"] is True
    assert document["is_nonfoil_available"] is False
    broken_dfc = {
        **minimal,
        "layout": "transform",
        "name": "Broken DFC",
        "card_faces": [],
    }
    document = transform_card(broken_dfc)
    assert document["oracle_text"] == ""
    assert document["image_uri"] == ""
    for raw, expected in [
        ("Fire / Ice", "fire // ice"),
        ("Ajani's Pridemate", "ajanis pridemate"),
        ("Fire // Ice", "fire // ice"),
        ("ラノワールのエルフ", "ラノワールのエルフ"),
        ("Éclair_Elf", "éclair elf"),
    ]:
        assert normalize_card_name(raw) == expected


def test_printed_names():
    card = load_fixture("normal_card.json")
    card.update(printed_name="Llanowarelfen", lang="de")
    doc = transform_card(card)
    assert doc["printed_name"] == "Llanowarelfen"
    assert doc["lang"] == "de"
    assert doc["name"] == "Llanowar Elves"
    assert doc["normalized_name"] == "llanowar elves"
    for printed_name in (None, ""):
        card = load_fixture("normal_card.json")
        card["printed_name"] = printed_name
        assert transform_card(card)["printed_name"] == ""
    dfc = load_fixture("dfc_card.json")
    assert transform_card(dfc)["printed_name"] == ""
    dfc["card_faces"][0]["printed_name"] = "Delver lokalisiert"
    dfc["card_faces"][1]["printed_name"] = "Insekt lokalisiert"
    assert transform_card(dfc)["printed_name"] == "Delver lokalisiert // Insekt lokalisiert"
    split = load_fixture("split_card.json")
    split["printed_name"] = "Feuer // Eis"
    split["card_faces"][0]["printed_name"] = "Feuer"
    assert transform_card(split)["printed_name"] == "Feuer // Eis"


def test_printed_colors():
    raw = load_fixture("aang_crossroads.json")
    assert "colors" not in raw
    assert transform_card(raw)["colors"] == ["W", "U", "G"]
    for colors in ([], ["G", "U"]):
        raw = {**load_fixture("aang_crossroads.json"), "colors": colors}
        assert transform_card(raw)["colors"] == colors
    for null_top_level in (False, True):
        raw = load_fixture("aang_crossroads.json")
        if null_top_level:
            raw["colors"] = None
        raw["card_faces"][0]["colors"] = ["G", "W", "U"]
        raw["card_faces"][1]["colors"] = ["R", "U", "B"]
        assert transform_card(raw)["colors"] == ["W", "U", "B", "R", "G"]
    raw = load_fixture("aang_crossroads.json")
    for face in raw["card_faces"]:
        face["colors"] = []
    assert transform_card(raw)["colors"] == []


@pytest.mark.parametrize("value", ["G", {}, 0, False, ["C"], ["g"], [None], [[]]])
def test_invalid_top_level_colors_are_rejected(value):
    raw = load_fixture("aang_crossroads.json")
    raw["colors"] = value
    with pytest.raises(ValueError, match="printed colors"):
        transform_card(raw)


@pytest.mark.parametrize("value", [None, "G", {}, ["C"], [None]])
def test_invalid_face_colors_are_rejected(value):
    raw = load_fixture("aang_crossroads.json")
    raw["card_faces"][1]["colors"] = value
    with pytest.raises(ValueError, match="printed colors"):
        transform_card(raw)


def test_missing_face_colors_are_rejected():
    raw = load_fixture("aang_crossroads.json")
    del raw["card_faces"][1]["colors"]
    with pytest.raises(ValueError, match="printed colors"):
        transform_card(raw)


@pytest.mark.parametrize("faces", [None, [], {}])
def test_missing_evidence_does_not_derive_from_mana_or_identity(faces):
    raw = load_fixture("normal_card.json")
    del raw["colors"]
    raw["card_faces"] = faces
    with pytest.raises(ValueError, match="printed color evidence"):
        transform_card(raw)


def test_null_top_level_without_face_evidence_is_rejected():
    raw = load_fixture("normal_card.json")
    raw["colors"] = None
    with pytest.raises(ValueError, match="printed color evidence"):
        transform_card(raw)


def test_direct_tokens_are_exact_printings_and_unresolved_without_index(tmp_path):
    from worker.tokens import build_token_index

    raw = load_fixture("normal_card.json")
    ids = ["c20e427c-efa5-476c-aa33-e3149648d207", "ca20548f-6324-4858-adbe-87303ff1ca52"]
    raw["all_parts"] = [{"component": "token", "id": i, "name": "Spirit"} for i in ids]
    raw["all_parts"].append(raw["all_parts"][0])
    assert len(transform_card(raw)["related_tokens"]["unresolved"]) == 2
    tokens = [
        dict(raw, id=i, name="Spirit", layout="token", colors=c, all_parts=[])
        for i, c in zip(ids, [["R"], []], strict=True)
    ]
    path = tmp_path / "cards.jsonl"
    path.write_text("\n".join(json.dumps(r) for r in [raw, *tokens]))
    index = build_token_index(path)
    projection = transform_card(raw, index)["related_tokens"]
    assert [t["catalogCardId"] for t in projection["items"]] == ids
    assert [t["faces"][0]["colors"] for t in projection["items"]] == [["R"], []]
    assert projection["unresolved"] == []
    assert all(transform_card(t) is None for t in tokens)


def test_dfc_token_keeps_face_specific_source_fields():
    from worker.tokens import project_token

    raw = load_fixture("normal_card.json")
    raw.update(
        layout="double_faced_token",
        card_faces=[
            dict(
                name="Vampire",
                type_line="Token Creature",
                colors=["B"],
                oracle_text="Lifelink",
                power="1",
                toughness="1",
                image_uris={"normal": "front", "small": "front-small"},
            ),
            dict(
                name="Treasure",
                type_line="Token Artifact",
                colors=[],
                oracle_text="Sacrifice",
                image_uris={"normal": "back", "small": "back-small"},
            ),
        ],
    )
    raw.pop("image_uris", None)
    faces = project_token(raw)["faces"]
    assert [f["imageUri"] for f in faces] == ["front", "back"]
    assert [f["oracleText"] for f in faces] == ["Lifelink", "Sacrifice"]
    assert faces[1]["power"] is None


@pytest.mark.parametrize(
    "parts", [[{"component": "token", "id": "invalid", "name": "X"}], [None], "invalid"]
)
def test_malformed_token_relations_fail(parts):
    raw = load_fixture("normal_card.json")
    raw["all_parts"] = parts
    with pytest.raises((ValueError, TypeError)):
        transform_card(raw)


def test_actual_vampire_treasure_source_has_independent_face_art():
    from worker.tokens import project_token

    raw = load_fixture("related_dfc_token.json")
    assert "image_uris" not in raw
    token = project_token(raw)
    assert token["catalogCardId"] == "05934d59-7e98-4fff-8ccb-70cd1a61c6fd"
    assert [f["name"] for f in token["faces"]] == ["Vampire", "Treasure"]
    for face, source in zip(token["faces"], raw["card_faces"], strict=True):
        assert face["imageUri"] == source["image_uris"]["normal"]
        assert face["imageUriSmall"] == source["image_uris"]["small"]
        assert face["colors"] == source["colors"]
        assert face["oracleText"] == source["oracle_text"]


def test_missing_target_stays_unresolved_with_an_index():
    raw = load_fixture("normal_card.json")
    raw["all_parts"] = [
        {"component": "token", "id": "c20e427c-efa5-476c-aa33-e3149648d207", "name": "Spirit"}
    ]
    assert transform_card(raw, {})["related_tokens"] == {
        "items": [],
        "unresolved": [
            {"catalogCardId": "c20e427c-efa5-476c-aa33-e3149648d207", "name": "Spirit"}
        ],
    }


@pytest.mark.parametrize("fixture", ["normal_card.json", "aang_crossroads.json"])
def test_preserves_provider_art_crop_in_flat_document(fixture):
    raw = load_fixture(fixture)
    images = raw.get("image_uris") or raw["card_faces"][0]["image_uris"]
    doc = transform_card(raw)
    assert doc["image_uri_art_crop"] == images["art_crop"]
    assert doc["image_uri_art_crop"] != doc["image_uri"]
    assert "image_uris" not in doc and "card_faces" not in doc
    assert doc["color_identity"] == raw["color_identity"]


def test_missing_art_crop_does_not_invent_url():
    raw = load_fixture("normal_card.json")
    del raw["image_uris"]["art_crop"]
    assert transform_card(raw)["image_uri_art_crop"] == ""
