"""Native Deck routes adapt typed queries and bounded request bodies."""

from typing import Annotated

from fastapi import APIRouter, Depends
from spellbook_core.auth import SessionAuth
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.decks import Decks
from spellbook_core.mtg.decks.library import parse_library_input
from spellbook_core.mtg.decks.models import TokenSource
from spellbook_core.validation import (
    DECK_SOURCES,
    MISSING,
    assert_request_id,
    normalize_quantity,
    normalize_source,
    positive_quantity,
)
from starlette.requests import Request
from starlette.responses import Response

from spellbook_api.http.dependencies import UUIDPath, actor_dependency, body_dependency
from spellbook_api.http.errors import HttpError, json_response
from spellbook_api.http.parsing import (
    drain_request_body,
    read_bool,
    read_number,
    read_query_integer,
    read_string,
    require_uuid,
)


def library_input(request: Request) -> dict[str, object]:
    try:
        result: dict[str, object] = dict(
            query=request.query_params.get("dirQ", ""),
            format=request.query_params.get("dirFormat", ""),
            colors=request.query_params.getlist("dirColor"),
            ownership=request.query_params.get("dirOwnership", "all"),
            sort=request.query_params.get("dirSort", "updated:desc"),
            offset=read_query_integer(request.query_params.get("offset"), "offset", 0),
            limit=read_query_integer(request.query_params.get("limit"), "limit", 40),
        )
        expected = request.query_params.get("expectedRevision")
        expected = request.query_params.get("revision") if expected is None else expected
        if expected is not None:
            result["expectedRevision"] = expected
        normalized = parse_library_input(
            {k: v for k, v in result.items() if k not in ("offset", "limit", "expectedRevision")}
        )["query"]
        return {**result, **normalized}
    except ValidationError, HttpError:
        raise HttpError(400, "Invalid Deck Library query") from None


def create_deck_routes(auth: SessionAuth, decks: Decks, origin: str) -> APIRouter:
    router = APIRouter()
    authenticated = actor_dependency(auth, origin)

    async def token_preview(
        actor: Annotated[Actor, Depends(authenticated)],
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 262144))],
    ) -> Response:
        source = body.get("cards")
        if not isinstance(source, list) or len(source) > 1000:
            raise ValidationError("Invalid Deck Token sources")
        cards: list[TokenSource] = []
        ids: set[str] = set()
        for item in source:
            if not isinstance(item, dict):
                raise ValidationError("Invalid Deck Token source")
            entry_id = require_uuid(item.get("id"))
            role = item.get("role")
            if entry_id in ids or role not in ("main", "commander", "companion", "sideboard"):
                raise ValidationError("Invalid Deck Token source")
            ids.add(entry_id)
            cards.append(
                {
                    "id": entry_id,
                    "catalogCardId": require_uuid(item.get("catalogCardId")),
                    "quantity": positive_quantity(item.get("quantity")),
                    "role": role,
                }
            )
        return json_response(
            await decks.preview_tokens(cards), headers={"Cache-Control": "private, no-store"}
        )

    router.add_api_route(
        "/api/v1/mtg/decks/token-preview", token_preview, methods=["POST"], response_model=None
    )

    async def library(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(await decks.get_deck_library(actor, library_input(request)))

    async def locate(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(
            await decks.locate_deck(
                actor, require_uuid(request.query_params.get("deckId")), library_input(request)
            )
        )

    async def snapshot(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(
            await decks.get_deck_snapshot(actor, "mtg", request.query_params.get("deck"))
        )

    async def create(
        request: Request,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        if not body.get("name"):
            raise HttpError(400, "name is required")
        input: dict[str, object] = dict(
            game="mtg",
            name=read_string(body["name"], "name"),
            description=read_string(body.get("description", MISSING), "description", ""),
            format=read_string(body.get("format", MISSING), "format", "Commander"),
        )
        if "assembled" in body:
            input["assembled"] = read_bool(body["assembled"], "assembled")
        existing = await decks.get_deck_snapshot(actor, "mtg")
        return json_response([*existing["decks"], await decks.create_deck_record(actor, input)])

    async def choices(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        for key in request.query_params:
            if (
                key not in ("query", "offset", "limit", "selectedDeckId")
                or len(request.query_params.getlist(key)) != 1
            ):
                raise HttpError(400, "Invalid Deck choice query")
        input: dict[str, object] = dict(
            offset=read_query_integer(request.query_params.get("offset"), "offset", 0, 1000000),
            limit=read_query_integer(request.query_params.get("limit"), "limit", 20, 50, 1),
        )
        for key in ("query", "selectedDeckId"):
            value = request.query_params.get(key)
            if value is not None:
                input[key] = value
        return json_response(
            await decks.get_deck_choices(actor, input), headers={"cache-control": "no-store"}
        )

    async def import_commit(
        request: Request,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        input: dict[str, object] = dict(game="mtg")
        for key, fallback in (
            ("requestId", ""),
            ("source", "import"),
            ("name", ""),
            ("description", ""),
            ("format", "Commander"),
            ("text", ""),
        ):
            input[key] = read_string(body.get(key, MISSING), key, fallback)
        return json_response(await decks.import_text_deck(actor, input))

    async def import_preview(
        request: Request,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        return json_response(
            await decks.preview_mtg_import(
                actor,
                read_string(body.get("text", MISSING), "text", ""),
                read_string(body.get("format", MISSING), "format", ""),
            )
        )

    async def ownership(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(
            await decks.ownership(actor, request.query_params.getlist("canonicalCardId"))
        )

    async def search(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(await decks.search(actor, request.query_params.get("q") or ""))

    async def patch_card(
        request: Request,
        entryId: UUIDPath,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        entry = entryId
        return json_response(
            await decks.update_deck_card(
                actor,
                entry,
                normalize_quantity(read_number(body["quantity"], "quantity"))
                if "quantity" in body
                else None,
                read_string(body["role"], "role") if "role" in body else None,
                read_string(body.get("requestId", MISSING), "requestId", ""),
                read_number(body["delta"], "delta") if "delta" in body else None,
                "mobile",
            )
        )

    async def remove_card(
        request: Request, entryId: UUIDPath, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        entry = entryId
        await drain_request_body(request)
        return json_response(
            await decks.remove_deck_card(
                actor, entry, request.query_params.get("requestId", "") or "", "mobile"
            )
        )

    async def patch(
        request: Request,
        deckId: UUIDPath,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        deck_id = deckId
        input: dict[str, object] = dict(deckId=deck_id)
        for key in ("name", "description", "format"):
            if key in body:
                input[key] = read_string(body[key], key)
        if "assembled" in body:
            input["assembled"] = read_bool(body["assembled"], "assembled")
        if "autoRefreshTokens" in body:
            input["autoRefreshTokens"] = read_bool(body["autoRefreshTokens"], "autoRefreshTokens")
        if "tokenAction" in body:
            input["tokenAction"] = body["tokenAction"]
        if "description" in body:
            input["descriptionRevision"] = read_string(
                body.get("descriptionRevision", MISSING), "descriptionRevision", ""
            )
        return json_response(await decks.update_deck(actor, input))

    async def delete(
        request: Request, deckId: UUIDPath, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        await drain_request_body(request)
        await decks.delete_deck(actor, deckId)
        return json_response(dict(ok=True))

    async def detail(
        request: Request,
        deckId: UUIDPath,
        actor: Annotated[Actor, Depends(authenticated)],
        selectedOnly: bool = False,
    ) -> Response:
        deck_id = deckId
        flags = request.query_params.getlist("includeLegality")
        flag = flags[0] if flags else None
        if (
            len(flags) > 1
            or flag not in (None, "true", "false")
            or (
                flag == "false"
                and (len(request.query_params.getlist("selectedOnly")) != 1 or not selectedOnly)
            )
        ):
            raise HttpError(400, "includeLegality=false requires selectedOnly=true.")
        state = (
            await decks.get_deck(actor, deck_id)
            if selectedOnly
            else await decks.get_deck_snapshot(actor, "mtg", deck_id)
        )
        if flag == "false":
            return json_response(state, headers={"cache-control": "no-store"})
        legality = await decks.get_deck_legality(actor, deck_id)
        return json_response({**state, **legality}, headers={"cache-control": "no-store"})

    async def availability(
        request: Request, deckId: UUIDPath, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        return json_response(
            await decks.availability(actor, deckId),
            headers={"cache-control": "no-store"},
        )

    async def add_card(
        request: Request,
        deckId: UUIDPath,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        deck_id = deckId
        if any(not body.get(k) for k in ("catalogCardId", "canonicalCardId", "name")):
            raise HttpError(400, "deckId, catalogCardId, canonicalCardId, and name are required")
        input: dict[str, object] = dict(
            deckId=deck_id,
            quantity=normalize_quantity(read_number(body.get("quantity", MISSING), "quantity", 1)),
        )
        for key, fallback in (
            ("catalogCardId", ""),
            ("canonicalCardId", ""),
            ("name", ""),
            ("setCode", ""),
            ("imageUri", ""),
            ("role", "main"),
            ("requestId", ""),
        ):
            input[key] = read_string(body.get(key, MISSING), key, fallback)
        return json_response(await decks.add_deck_card(actor, input))

    async def bulk(
        request: Request,
        deckId: UUIDPath,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        deck_id = deckId
        return json_response(
            await decks.bulk_mutate_deck_cards(
                actor,
                dict(
                    deckId=deck_id,
                    requestId=assert_request_id(
                        read_string(body.get("requestId", MISSING), "requestId", "")
                    ),
                    source=normalize_source(
                        read_string(body.get("source", MISSING), "source", "mobile"),
                        DECK_SOURCES,
                        "mobile",
                    ),
                    game="mtg",
                    operations=body["operations"]
                    if isinstance(body.get("operations"), list)
                    else [],
                ),
            )
        )

    async def missing_export(
        request: Request,
        body: Annotated[dict[str, object], Depends(body_dependency(authenticated, 1048576))],
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        raw_deck_ids = body.get("deckIds")
        if not isinstance(raw_deck_ids, list) or not raw_deck_ids:
            raise HttpError(400, "deckIds must be a non-empty array of UUIDs")
        deck_ids = [require_uuid(item, "deckIds") for item in raw_deck_ids]
        mode = read_string(body.get("mode", MISSING), "mode", "sum")
        if mode not in ("sum", "max"):
            raise HttpError(400, "mode must be 'sum' or 'max'")
        include_printing = body.get("includePrinting", False)
        if not isinstance(include_printing, bool):
            raise HttpError(400, "includePrinting must be a boolean")
        return json_response(
            await decks.export_missing_cards(
                actor, deck_ids, mode=mode, include_printing=include_printing
            ),
            headers={"cache-control": "no-store"},
        )

    async def export(
        request: Request, deckId: UUIDPath, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        deck_id = deckId
        format = request.query_params.get("format", "arena") or "arena"
        if format not in ("arena", "dec", "dck", "simple", "csv", "json"):
            raise HttpError(400, "Unsupported Deck export format")
        media = {"csv": "text/csv", "json": "application/json"}.get(format, "text/plain")
        extension = {"csv": "csv", "json": "json", "dec": "dec", "dck": "dck"}.get(format, "txt")
        return Response(
            await decks.export_decklist(actor, deck_id, format),
            headers={
                "content-type": media + "; charset=utf-8",
                "content-disposition": f'attachment; filename="deck.{extension}"',
                "cache-control": "no-store",
            },
        )

    async def discovery(
        request: Request, actor: Annotated[Actor, Depends(authenticated)]
    ) -> Response:
        def _optional_float(name: str) -> float | None:
            raw = request.query_params.get(name)
            if raw is None or raw == "":
                return None
            try:
                value = float(raw)
            except ValueError:
                raise HttpError(400, f"Invalid {name}") from None
            return value

        result = await decks.discover_reference_decks(
            actor,
            format=request.query_params.get("format"),
            source=request.query_params.get("source"),
            query=request.query_params.get("q"),
            max_missing_cost=_optional_float("maxMissingCost"),
            min_ownership=_optional_float("minOwnership"),
            colors=request.query_params.getlist("color") or None,
            inventory_mode=request.query_params.get("inventoryMode") or "all",
            sort=request.query_params.get("sort") or "missing_cost:asc",
            limit=read_query_integer(request.query_params.get("limit"), "limit", 50, 100, 1),
            offset=read_query_integer(request.query_params.get("offset"), "offset", 0, 100000, 0),
        )
        return json_response(result, headers={"Cache-Control": "private, no-store"})

    async def copy_discovery_deck(
        referenceDeckId: UUIDPath,
        request: Request,
        actor: Annotated[Actor, Depends(authenticated)],
    ) -> Response:
        await drain_request_body(request)
        return json_response(await decks.copy_reference_deck(actor, referenceDeckId))

    router.add_api_route("/api/v1/mtg/deck-library", library, methods=["GET"], response_model=None)
    router.add_api_route(
        "/api/v1/mtg/deck-library/locate", locate, methods=["GET"], response_model=None
    )
    router.add_api_route("/api/v1/mtg/decks", snapshot, methods=["GET"], response_model=None)
    router.add_api_route("/api/v1/mtg/decks", create, methods=["POST"], response_model=None)
    router.add_api_route(
        "/api/v1/mtg/decks/choices", choices, methods=["GET"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/discovery", discovery, methods=["GET"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/discovery/{referenceDeckId}/copy",
        copy_discovery_deck,
        methods=["POST"],
        response_model=None,
    )
    router.add_api_route(
        "/api/v1/mtg/decks/import/commit", import_commit, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/import/preview", import_preview, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/ownership", ownership, methods=["GET"], response_model=None
    )
    router.add_api_route("/api/v1/mtg/decks/search", search, methods=["GET"], response_model=None)
    router.add_api_route(
        "/api/v1/mtg/decks/missing-export", missing_export, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/deck-cards/{entryId}", patch_card, methods=["PATCH"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/deck-cards/{entryId}", remove_card, methods=["DELETE"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}", patch, methods=["PATCH"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}", delete, methods=["DELETE"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}", detail, methods=["GET"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}/availability",
        availability,
        methods=["GET"],
        response_model=None,
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}/cards", add_card, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}/cards/bulk", bulk, methods=["POST"], response_model=None
    )
    router.add_api_route(
        "/api/v1/mtg/decks/{deckId}/export", export, methods=["GET"], response_model=None
    )
    return router
