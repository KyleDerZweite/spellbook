"""All native Deck routes exercise native dispatch, validation and application calls."""

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any, cast
from unittest.mock import create_autospec

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from http_helpers import application, native_routes
from spellbook_core.auth import SessionAuth
from spellbook_core.errors import RequestConflictError
from spellbook_core.models import Actor
from spellbook_core.mtg.decks import DeckLibraryRevisionChanged, Decks
from spellbook_core.mtg.errors import DeckNotFoundError, DescriptionConflictError

from spellbook_api.http.mtg.routes_decks import create_deck_routes

ORIGIN = "https://spellbook.test"
BASE = "/api/v1/mtg"
DECK = "22222222-2222-4222-8222-222222222222"
ENTRY = "11111111-1111-4111-8111-111111111111"
TOKEN = "a" * 43
ACTOR = Actor("account", "test", "", "", "")
SNAPSHOT: dict[str, object] = dict(
    decks=[],
    deckTotals={},
    deckCovers={},
    deckCards=[],
    availability={},
    valueEstimates=None,
    valuationError=None,
    ownedByCanonical={},
    ownedPrintings=[],
)
ACK = dict(requestId="r", deckId=DECK, revision="2", changes=[], removedEntryIds=[])


@pytest.fixture(scope="module")
def assembled() -> tuple[FastAPI, Any, Any]:
    # Autospeccing these classes per test costs more than the requests themselves.
    auth = create_autospec(SessionAuth, instance=True)
    decks = create_autospec(Decks, instance=True)
    return application(create_deck_routes(auth, decks, ORIGIN), ORIGIN, auth), auth, decks


@pytest.fixture
def routes(assembled: tuple[FastAPI, Any, Any]) -> Iterator[tuple[Any, TestClient]]:
    app, auth, decks = assembled
    for mock in (auth, decks):
        mock.reset_mock(return_value=True, side_effect=True)
    auth.validate_session.return_value = ACTOR
    auth.require_actor.return_value = ACTOR
    defaults: dict[str, object] = dict(
        get_deck_library={"items": []},
        locate_deck={"offset": None},
        get_deck_snapshot=SNAPSHOT,
        create_deck_record={"id": DECK},
        get_deck_choices={"items": [], "selected": None, "nextOffset": None},
        import_text_deck=ACK,
        preview_mtg_import={"resolved": []},
        ownership=[],
        search={"hits": []},
        update_deck_card=ACK,
        remove_deck_card=ACK,
        update_deck={"id": DECK},
        delete_deck=None,
        get_deck=SNAPSHOT,
        get_deck_legality={"warnings": [], "deckDocuments": {}},
        availability={"entries": []},
        add_deck_card=ACK,
        bulk_mutate_deck_cards=ACK,
        export_decklist="Deck\n",
        export_missing_cards={
            "deckIds": [DECK],
            "decks": [{"id": DECK, "name": "Deck"}],
            "mode": "sum",
            "includePrinting": False,
            "totalMissingCopies": 0,
            "uniqueMissingCards": 0,
            "missingBasicLandCopies": 0,
            "missingBudgetCardCopies": 0,
            "bulkHintEligible": False,
            "items": [],
            "exports": {"cardmarket": "", "tcgplayer": "", "text": ""},
        },
    )
    for method, result in defaults.items():
        getattr(decks, method).return_value = result
    with TestClient(app, headers={"Authorization": "Bearer " + TOKEN}) as client:
        yield decks, client


def test_factory_matches_all_existing_deck_routes() -> None:
    root = Path(__file__).resolve().parents[3]
    oracle = json.loads((root / "contracts/openapi.json").read_text())
    expected = {
        (method.upper(), path)
        for path, methods in oracle["paths"].items()
        if path.startswith(BASE + "/deck")
        for method in methods
        if method in ("get", "post", "patch", "delete")
    }
    actual = {
        (method, r.path)
        for r in native_routes(
            create_deck_routes(
                cast(SessionAuth, create_autospec(SessionAuth)),
                cast(Decks, create_autospec(Decks)),
                ORIGIN,
            )
        )
        for method in r.methods or ()
    }
    assert actual == expected and len(actual) == 22


@pytest.mark.parametrize(
    ("method", "path", "body", "application_method"),
    [
        ("GET", "/deck-library", None, "get_deck_library"),
        ("GET", "/deck-library/locate?deckId=" + DECK, None, "locate_deck"),
        ("GET", "/decks", None, "get_deck_snapshot"),
        ("POST", "/decks", dict(name="Name"), "create_deck_record"),
        ("GET", "/decks/choices", None, "get_deck_choices"),
        (
            "POST",
            "/decks/import/commit",
            dict(name="Imported", text="1 Test", requestId="r"),
            "import_text_deck",
        ),
        ("POST", "/decks/import/preview", dict(text="1 Test"), "preview_mtg_import"),
        ("GET", "/decks/ownership?canonicalCardId=a&canonicalCardId=b", None, "ownership"),
        ("GET", "/decks/search?q=Test", None, "search"),
        ("PATCH", "/deck-cards/" + ENTRY, dict(requestId="r", delta=-2), "update_deck_card"),
        ("DELETE", "/deck-cards/" + ENTRY + "?requestId=r", None, "remove_deck_card"),
        ("PATCH", "/decks/" + DECK, dict(name="Renamed"), "update_deck"),
        ("DELETE", "/decks/" + DECK, None, "delete_deck"),
        ("GET", "/decks/" + DECK, None, "get_deck_snapshot"),
        ("GET", "/decks/" + DECK + "/availability", None, "availability"),
        (
            "POST",
            "/decks/" + DECK + "/cards",
            dict(catalogCardId=ENTRY, canonicalCardId=ENTRY, name="Test", requestId="r"),
            "add_deck_card",
        ),
        (
            "POST",
            "/decks/" + DECK + "/cards/bulk",
            dict(requestId="r", operations=[dict(op="remove", target=dict(entryId=ENTRY))]),
            "bulk_mutate_deck_cards",
        ),
        ("GET", "/decks/" + DECK + "/export", None, "export_decklist"),
        (
            "POST",
            "/decks/missing-export",
            dict(deckIds=[DECK], mode="sum", includePrinting=False),
            "export_missing_cards",
        ),
    ],
)
def test_every_adapter_calls_its_real_application_method(
    routes: tuple[Any, TestClient], method: str, path: str, body: object, application_method: str
) -> None:
    decks, client = routes
    response = (
        client.request(method, BASE + path, json=body)
        if body is not None
        else client.request(method, BASE + path)
    )
    assert response.status_code == 200, response.text
    operation = getattr(decks, application_method)
    operation.assert_awaited_once()
    assert operation.await_args.args[0] == ACTOR
    if application_method == "export_decklist":
        assert (
            response.text == "Deck\n"
            and response.headers["content-type"] == "text/plain; charset=utf-8"
        )
    if application_method in ("get_deck_choices", "availability", "export_missing_cards") or (
        method == "GET" and path == "/decks/" + DECK
    ):
        assert response.headers["cache-control"] == "no-store"


def test_missing_export_validates_body_fields(routes: tuple[Any, TestClient]) -> None:
    decks, client = routes
    invalid_bodies: tuple[dict[str, object], ...] = (
        {},
        {"deckIds": []},
        {"deckIds": ["not-a-uuid"]},
        {"deckIds": [DECK], "mode": "average"},
        {"deckIds": [DECK], "includePrinting": "true"},
    )
    for body in invalid_bodies:
        response = client.post(BASE + "/decks/missing-export", json=body)
        assert response.status_code == 400, (body, response.text)
    decks.export_missing_cards.assert_not_awaited()

    response = client.post(
        BASE + "/decks/missing-export",
        json={"deckIds": [DECK], "mode": "max", "includePrinting": True},
    )
    assert response.status_code == 200
    decks.export_missing_cards.assert_awaited_once_with(
        ACTOR, [DECK], mode="max", include_printing=True
    )


def test_scalar_queries_select_last_value(
    routes: tuple[Any, TestClient],
) -> None:
    decks, client = routes
    response = client.get(
        BASE
        + "/deck-library?dirQ=first&dirQ=second&offset=bad&offset=1"
        + "&expectedRevision=1&expectedRevision=2"
    )
    assert response.status_code == 200
    input = decks.get_deck_library.await_args.args[1]
    assert input["query"] == "second" and input["offset"] == 1
    assert input["expectedRevision"] == "2"
    assert client.get(BASE + "/decks/search?q=first&q=second").status_code == 200
    decks.search.assert_awaited_once_with(ACTOR, "second")
    assert (
        client.get(BASE + "/deck-cards/" + ENTRY + "?requestId=first&requestId=second").status_code
        == 405
    )
    assert (
        client.delete(
            BASE + "/deck-cards/" + ENTRY + "?requestId=first&requestId=second"
        ).status_code
        == 200
    )
    decks.remove_deck_card.assert_awaited_once_with(ACTOR, ENTRY, "second", "mobile")
    assert (
        client.get(BASE + "/decks/" + DECK + "/export?format=invalid&format=arena").status_code
        == 200
    )


@pytest.mark.parametrize(
    "suffix",
    [
        "?includeLegality=false",
        "?selectedOnly=true&includeLegality=false&includeLegality=false",
        "?selectedOnly=true&selectedOnly=true&includeLegality=false",
        "?includeLegality=0",
    ],
)
def test_detail_rejects_invalid_legality_flags_before_reading_deck(
    routes: tuple[Any, TestClient], suffix: str
) -> None:
    decks, client = routes
    response = client.get(BASE + "/decks/" + DECK + suffix)
    assert response.status_code == 400
    decks.get_deck_snapshot.assert_not_awaited()
    decks.get_deck.assert_not_awaited()


@pytest.mark.parametrize(
    ("query", "selected"),
    [
        ("true", True),
        ("false", False),
        ("TRUE", True),
        ("1", True),
        ("0", False),
        ("true&selectedOnly=false", False),
        ("false&selectedOnly=true", True),
        ("unexpected&selectedOnly=true", True),
    ],
)
def test_selected_only_uses_native_boolean_query_and_last_value(
    routes: tuple[Any, TestClient], query: str, selected: bool
) -> None:
    decks, client = routes
    response = client.get(BASE + "/decks/" + DECK + "?selectedOnly=" + query)
    assert response.status_code == 200
    if selected:
        decks.get_deck.assert_awaited_once_with(ACTOR, DECK)
        decks.get_deck_snapshot.assert_not_awaited()
    else:
        decks.get_deck_snapshot.assert_awaited_once_with(ACTOR, "mtg", DECK)
        decks.get_deck.assert_not_awaited()


@pytest.mark.parametrize("query", ["", "unexpected", "true&selectedOnly=unexpected"])
def test_selected_only_rejects_invalid_boolean_before_deck_read(
    routes: tuple[Any, TestClient], query: str
) -> None:
    decks, client = routes
    response = client.get(BASE + "/decks/" + DECK + "?selectedOnly=" + query)
    assert response.status_code == 400
    assert response.json() == {"status": 400, "message": "Invalid request"}
    decks.get_deck_snapshot.assert_not_awaited()
    decks.get_deck.assert_not_awaited()
    decks.get_deck_legality.assert_not_awaited()


@pytest.mark.parametrize("selected", ["true", "TRUE", "1"])
def test_selected_only_omits_legality_lookup_and_head_is_rejected(
    routes: tuple[Any, TestClient], selected: str
) -> None:
    decks, client = routes
    response = client.get(
        BASE + "/decks/" + DECK + "?selectedOnly=" + selected + "&includeLegality=false"
    )
    assert response.status_code == 200 and response.json() == SNAPSHOT
    decks.get_deck.assert_awaited_once_with(ACTOR, DECK)
    decks.get_deck_snapshot.assert_not_awaited()
    decks.get_deck_legality.assert_not_awaited()
    head = client.head(BASE + "/decks/" + DECK + "/export")
    assert head.status_code == 405 and head.content == b""
    assert head.headers["content-type"] == "application/json"


@pytest.mark.parametrize(
    ("path", "body", "message"),
    [
        ("/decks", dict(name=None), "name is required"),
        ("/decks", dict(name=1), "name must be a string"),
        ("/decks/import/preview", dict(text=None), "text must be a string"),
        (
            "/decks/" + DECK + "/cards",
            dict(name="Test"),
            "deckId, catalogCardId, canonicalCardId, and name are required",
        ),
        (
            "/decks/" + DECK + "/cards",
            dict(name="Test", catalogCardId=ENTRY, canonicalCardId=ENTRY, quantity=True),
            "quantity must be a finite number",
        ),
    ],
)
def test_json_presence_and_type_errors_match_node(
    routes: tuple[Any, TestClient], path: str, body: object, message: str
) -> None:
    _, client = routes
    response = client.post(BASE + path, json=body)
    assert response.status_code == 400 and response.json()["message"] == message


def test_patch_keeps_description_revision_and_delta(
    routes: tuple[Any, TestClient],
) -> None:
    decks, client = routes
    assert (
        client.patch(
            BASE + "/decks/" + DECK, json=dict(description="", descriptionRevision="3")
        ).status_code
        == 200
    )
    decks.update_deck.assert_awaited_once_with(
        ACTOR, dict(deckId=DECK, description="", descriptionRevision="3")
    )
    assert (
        client.patch(
            BASE + "/deck-cards/" + ENTRY,
            json=dict(requestId="r", delta=-2, role="sideboard"),
        ).status_code
        == 200
    )
    decks.update_deck_card.assert_awaited_once_with(
        ACTOR, ENTRY, None, "sideboard", "r", -2, "mobile"
    )


def test_deck_token_patch_forwards_settings_and_action(
    routes: tuple[Any, TestClient],
) -> None:
    decks, client = routes
    path = BASE + "/decks/" + DECK
    action = dict(op="quantity", catalogCardId=ENTRY, quantity=0)
    assert (
        client.patch(path, json=dict(autoRefreshTokens=False, tokenAction=action)).status_code
        == 200
    )
    decks.update_deck.assert_awaited_once_with(
        ACTOR, dict(deckId=DECK, autoRefreshTokens=False, tokenAction=action)
    )
    assert client.patch(path, json=dict(autoRefreshTokens="off")).status_code == 400


def test_assembled_flag_is_forwarded_and_type_checked(
    routes: tuple[Any, TestClient],
) -> None:
    decks, client = routes
    assert client.patch(BASE + "/decks/" + DECK, json=dict(assembled=True)).status_code == 200
    decks.update_deck.assert_awaited_once_with(ACTOR, dict(deckId=DECK, assembled=True))
    bad_patch = client.patch(BASE + "/decks/" + DECK, json=dict(assembled="yes"))
    assert (
        bad_patch.status_code == 400
        and bad_patch.json()["message"] == "assembled must be a boolean"
    )
    assert client.post(BASE + "/decks", json=dict(name="Built", assembled=True)).status_code == 200
    decks.create_deck_record.assert_awaited_once_with(
        ACTOR,
        dict(game="mtg", name="Built", description="", format="Commander", assembled=True),
    )
    bad_create = client.post(BASE + "/decks", json=dict(name="Built", assembled=1))
    assert (
        bad_create.status_code == 400
        and bad_create.json()["message"] == "assembled must be a boolean"
    )


@pytest.mark.parametrize(
    ("failure", "status", "kind"),
    [
        (DeckNotFoundError(), 404, "NotFound"),
        (RequestConflictError(), 409, "RequestConflict"),
        (DeckLibraryRevisionChanged("8"), 409, "RevisionChanged"),
        (
            DescriptionConflictError(dict(description="latest", descriptionRevision="4")),
            409,
            "DescriptionConflict",
        ),
    ],
)
def test_domain_failures_are_public_without_shared_error_changes(
    routes: tuple[Any, TestClient], failure: Exception, status: int, kind: str
) -> None:
    decks, client = routes
    decks.get_deck_library.side_effect = failure
    response = client.get(BASE + "/deck-library")
    assert response.status_code == status and response.json()["kind"] == kind


def test_choice_queries_reject_repeated_or_unknown_keys(routes: tuple[Any, TestClient]) -> None:
    decks, client = routes
    for suffix in ("?query=one&query=two", "?unknown=x", "?limit=0"):
        assert client.get(BASE + "/decks/choices" + suffix).status_code == 400
    decks.get_deck_choices.assert_not_awaited()


@pytest.mark.parametrize(
    ("format", "media", "extension"),
    [
        ("arena", "text/plain", "txt"),
        ("dec", "text/plain", "dec"),
        ("dck", "text/plain", "dck"),
        ("simple", "text/plain", "txt"),
        ("csv", "text/csv", "csv"),
        ("json", "application/json", "json"),
    ],
)
def test_all_portable_downloads_are_private_and_forward_format(
    routes: tuple[Any, TestClient], format: str, media: str, extension: str
) -> None:
    decks, client = routes
    response = client.get(BASE + "/decks/" + DECK + "/export?format=" + format)
    assert response.status_code == 200
    assert response.headers["content-type"] == media + "; charset=utf-8"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["content-disposition"] == f'attachment; filename="deck.{extension}"'
    decks.export_decklist.assert_awaited_once_with(ACTOR, DECK, format)


def test_unsupported_export_is_rejected_before_application(routes: tuple[Any, TestClient]) -> None:
    decks, client = routes
    assert client.get(BASE + "/decks/" + DECK + "/export?format=dek").status_code == 400
    decks.export_decklist.assert_not_awaited()


@pytest.mark.parametrize(
    "method,path",
    [
        ("GET", "/decks/" + DECK + "/export?format=json"),
        ("POST", "/decks/import/preview"),
        ("POST", "/decks/import/commit"),
    ],
)
def test_exchange_requires_authentication_before_application(method: str, path: str) -> None:
    auth = create_autospec(SessionAuth, instance=True)
    auth.validate_session.return_value = None
    decks = create_autospec(Decks, instance=True)
    app = application(create_deck_routes(auth, decks, ORIGIN), ORIGIN, auth)
    with TestClient(app) as client:
        response = client.request(method, BASE + path, json={})
    assert response.status_code == 401
    decks.preview_mtg_import.assert_not_awaited()
    decks.import_text_deck.assert_not_awaited()
    decks.export_decklist.assert_not_awaited()
