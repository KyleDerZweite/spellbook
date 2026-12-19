"""Streamable HTTP MCP resource server with read-only Spellbook tools."""

import json
import re
from typing import cast

from spellbook_core.auth import SessionAuth
from spellbook_core.errors import ActorError, ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.decks import Decks
from spellbook_core.mtg.errors import CatalogPrintingNotFoundError, DeckNotFoundError
from spellbook_core.mtg.inventory import Inventory
from starlette.requests import Request
from starlette.responses import Response

from spellbook_api.http.errors import HttpError, json_response
from spellbook_api.http.parsing import header, read_json_object
from spellbook_api.oauth.security import ALL_SCOPES, SUPPORTED_SCOPES, InvalidAccessToken
from spellbook_api.oauth.service import OAuthService

PROTOCOL_VERSION = "2026-07-28"
SERVER_INFO = {"name": "Spellbook", "version": "0.1.0"}
MAX_MCP_BYTES = 512 * 1024
TOOL_SCOPES = {
    "search_cards": "catalog:read",
    "get_card": "catalog:read",
    "get_inventory_summary": "inventory:read",
    "list_inventory": "inventory:read",
    "list_decks": "decks:read",
    "get_deck": "decks:read",
}
TOOL_DEFINITIONS: list[dict[str, object]] = [
    {
        "name": "search_cards",
        "title": "Search catalog cards",
        "description": "Search the public Magic: The Gathering catalog by name or rules text.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "maxLength": 300},
                "limit": {"type": "integer", "minimum": 1, "maximum": 50},
                "offset": {"type": "integer", "minimum": 0, "maximum": 1000000},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_card",
        "title": "Get card printing",
        "description": "Look up one catalog Printing by its UUID.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "printingId": {
                    "type": "string",
                    "format": "uuid",
                    "description": "Catalog Printing UUID.",
                }
            },
            "required": ["printingId"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_inventory_summary",
        "title": "Get inventory summary",
        "description": "Read the authenticated account's inventory totals and revision.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "list_inventory",
        "title": "List inventory",
        "description": "List and filter the authenticated account's inventory holdings.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "q": {"type": "string", "maxLength": 300},
                "finish": {"type": "string", "enum": ["all", "foil", "nonfoil"]},
                "condition": {
                    "type": "string",
                    "enum": ["all", "NM", "LP", "MP", "HP", "DMG"],
                },
                "set": {"type": "array", "items": {"type": "string"}, "maxItems": 100},
                "color": {
                    "type": "array",
                    "items": {"type": "string", "enum": ["W", "U", "B", "R", "G", "C"]},
                    "maxItems": 6,
                },
                "rarity": {
                    "type": "array",
                    "items": {"type": "string", "enum": ["common", "uncommon", "rare", "mythic"]},
                    "maxItems": 4,
                },
                "type": {"type": "array", "items": {"type": "string"}, "maxItems": 9},
                "sort": {"type": "string", "enum": ["name", "set", "newest"]},
                "dir": {"type": "string", "enum": ["asc", "desc"]},
                "group": {"type": "string", "format": "uuid"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
                "offset": {"type": "integer", "minimum": 0, "maximum": 1000000},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "list_decks",
        "title": "List decks",
        "description": "List the authenticated account's decks with ownership availability.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "maxLength": 200},
                "format": {"type": "string", "maxLength": 100},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
                "offset": {"type": "integer", "minimum": 0, "maximum": 1000000},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_deck",
        "title": "Get deck",
        "description": "Read one authenticated account deck with cards and availability.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "deckId": {
                    "type": "string",
                    "format": "uuid",
                    "description": "Deck UUID.",
                }
            },
            "required": ["deckId"],
            "additionalProperties": False,
        },
    },
]


class ToolError(Exception):
    pass


def _argument_object(value: object) -> dict[str, object]:
    if value is None:
        return {}
    if not isinstance(value, dict) or any(not isinstance(key, str) for key in value):
        raise ToolError("arguments must be an object")
    return cast(dict[str, object], value)


def _string_argument(
    arguments: dict[str, object], name: str, *, required: bool = False, maximum: int = 300
) -> str | None:
    value = arguments.get(name)
    if value is None:
        if required:
            raise ToolError(f"{name} is required")
        return None
    if not isinstance(value, str) or len(value) > maximum or "\0" in value:
        raise ToolError(f"Invalid {name}")
    return value


def _integer_argument(
    arguments: dict[str, object],
    name: str,
    default: int,
    minimum: int,
    maximum: int,
) -> int:
    value = arguments.get(name, default)
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise ToolError(f"{name} must be an integer between {minimum} and {maximum}")
    return value


def _list_argument(
    arguments: dict[str, object],
    name: str,
    allowed: set[str] | None = None,
    maximum_items: int = 100,
) -> list[str]:
    value = arguments.get(name)
    if isinstance(value, str):
        items = [value]
    elif isinstance(value, list) and all(isinstance(item, str) for item in value):
        items = [str(item) for item in value]
    else:
        raise ToolError(f"Invalid {name}")
    if len(items) > maximum_items:
        raise ToolError(f"Invalid {name}")
    if allowed is not None and any(item not in allowed for item in items):
        raise ToolError(f"Invalid {name}")
    return items


def _tool_result(payload: object, *, is_error: bool = False) -> dict[str, object]:
    text = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
    return {"content": [{"type": "text", "text": text}], "isError": is_error}


def _rpc_error(identifier: object, code: int, message: str) -> dict[str, object]:
    return {
        "jsonrpc": "2.0",
        "id": identifier
        if isinstance(identifier, (str, int, float)) or identifier is None
        else None,
        "error": {"code": code, "message": message},
    }


def _rpc_result(identifier: object, result: object) -> dict[str, object]:
    return {
        "jsonrpc": "2.0",
        "id": identifier
        if isinstance(identifier, (str, int, float)) or identifier is None
        else None,
        "result": result,
    }


class McpServer:
    def __init__(
        self,
        *,
        oauth: OAuthService,
        auth: SessionAuth,
        catalog: Catalog,
        inventory: Inventory,
        decks: Decks,
        origin: str,
    ) -> None:
        self._oauth = oauth
        self._auth = auth
        self._catalog = catalog
        self._inventory = inventory
        self._decks = decks
        self._origin = origin.rstrip("/")

    def _resource_metadata(self) -> str:
        return f"{self._origin}/.well-known/oauth-protected-resource"

    def _unauthorized(self) -> Response:
        return json_response(
            {"error": "invalid_token", "error_description": "A valid Bearer token is required"},
            status=401,
            headers={
                "WWW-Authenticate": (
                    f'Bearer resource_metadata="{self._resource_metadata()}", scope="{ALL_SCOPES}"'
                ),
                "Cache-Control": "no-store",
            },
        )

    def _insufficient_scope(self, scope: str) -> Response:
        return json_response(
            {
                "error": "insufficient_scope",
                "error_description": "The access token does not include the required scope",
                "scope": scope,
            },
            status=403,
            headers={
                "WWW-Authenticate": (
                    f'Bearer error="insufficient_scope", '
                    f'resource_metadata="{self._resource_metadata()}", scope="{scope}"'
                ),
                "Cache-Control": "no-store",
            },
        )

    @staticmethod
    def _bearer_token(request: Request) -> str | None:
        values = request.headers.getlist("authorization")
        if len(values) != 1:
            return None
        value = header(request, "authorization") or ""
        match = re.fullmatch(
            r"Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)", value, re.IGNORECASE
        )
        if not match or len(match[1]) > 4096:
            return None
        return match[1]

    def _visible_tools(self, scopes: tuple[str, ...]) -> list[dict[str, object]]:
        allowed = set(scopes)
        return [tool for tool in TOOL_DEFINITIONS if TOOL_SCOPES[str(tool["name"])] in allowed]

    async def _execute(self, actor: Actor, name: str, arguments: dict[str, object]) -> object:
        if name == "search_cards":
            return await self._catalog.search_catalog_request(
                {
                    "query": _string_argument(arguments, "query") or "",
                    "limit": _integer_argument(arguments, "limit", 10, 1, 50),
                    "offset": _integer_argument(arguments, "offset", 0, 0, 1000000),
                }
            )
        if name == "get_card":
            printing_id = _string_argument(arguments, "printingId", required=True, maximum=64)
            assert printing_id is not None
            return await self._catalog.get_catalog_printing(printing_id)
        if name == "get_inventory_summary":
            page = await self._inventory.page(actor, {"limit": 1})
            if page["kind"] != "Page":
                raise ToolError("Inventory snapshot changed. Try again.")
            return {
                "revision": page["revision"],
                "totals": page["totals"],
                "matching": page["matching"],
                "groupCount": page["groupCount"],
            }
        if name == "list_inventory":
            query: dict[str, object] = {
                "offset": _integer_argument(arguments, "offset", 0, 0, 1000000),
                "limit": _integer_argument(arguments, "limit", 25, 1, 100),
            }
            for key in ("q", "finish", "condition", "sort", "dir", "group"):
                value = _string_argument(arguments, key, maximum=300)
                if value is not None:
                    query[key] = value
            if "set" in arguments:
                query["sets"] = _list_argument(arguments, "set")
            if "color" in arguments:
                query["colors"] = _list_argument(
                    arguments, "color", {"W", "U", "B", "R", "G", "C"}, 6
                )
            if "rarity" in arguments:
                query["rarities"] = _list_argument(
                    arguments, "rarity", {"common", "uncommon", "rare", "mythic"}, 4
                )
            if "type" in arguments:
                query["types"] = _list_argument(arguments, "type")
            return await self._inventory.page(actor, query)
        if name == "list_decks":
            return await self._decks.get_deck_library(
                actor,
                {
                    "query": _string_argument(arguments, "query", maximum=200) or "",
                    "format": _string_argument(arguments, "format", maximum=100) or "",
                    "limit": _integer_argument(arguments, "limit", 20, 1, 100),
                    "offset": _integer_argument(arguments, "offset", 0, 0, 1000000),
                },
            )
        if name == "get_deck":
            deck_id = _string_argument(arguments, "deckId", required=True, maximum=64)
            assert deck_id is not None
            return await self._decks.get_deck(actor, deck_id)
        raise ToolError("Unknown tool")

    async def handle(self, request: Request) -> Response:
        if request.query_params:
            return json_response(
                {
                    "error": "invalid_request",
                    "error_description": "Query parameters are not supported",
                },
                status=400,
                headers={"Cache-Control": "no-store"},
            )
        token = self._bearer_token(request)
        if token is None:
            return self._unauthorized()
        try:
            claims = await self._oauth.verify_access_token(token)
        except InvalidAccessToken:
            return self._unauthorized()
        if not set(claims.scopes) & set(SUPPORTED_SCOPES):
            return self._insufficient_scope(ALL_SCOPES)
        try:
            message = await read_json_object(request, MAX_MCP_BYTES)
        except HttpError as cause:
            if cause.status == 413:
                raise
            return json_response(
                _rpc_error(None, -32700, "Parse error"),
                status=400,
                headers={"Cache-Control": "no-store"},
            )
        if "id" not in message:
            return Response(status_code=202, headers={"Cache-Control": "no-store"})
        identifier = message.get("id")
        method = message.get("method")
        if message.get("jsonrpc") != "2.0" or not isinstance(method, str):
            return json_response(
                _rpc_error(identifier, -32600, "Invalid Request"),
                status=400,
                headers={"Cache-Control": "no-store"},
            )
        if method == "initialize":
            result: object = {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": SERVER_INFO,
            }
        elif method == "ping":
            result = {}
        elif method == "tools/list":
            result = {"tools": self._visible_tools(claims.scopes)}
        elif method == "tools/call":
            params = message.get("params")
            if not isinstance(params, dict):
                return json_response(
                    _rpc_error(identifier, -32602, "Invalid params"),
                    headers={"Cache-Control": "no-store"},
                )
            name = params.get("name")
            if not isinstance(name, str) or name not in TOOL_SCOPES:
                return json_response(
                    _rpc_error(identifier, -32602, "Unknown tool"),
                    headers={"Cache-Control": "no-store"},
                )
            required_scope = TOOL_SCOPES[name]
            if required_scope not in claims.scopes:
                return self._insufficient_scope(required_scope)
            try:
                arguments = _argument_object(params.get("arguments"))
                actor = await self._auth.oauth_actor(claims.user_id)
            except ActorError:
                return self._unauthorized()
            except ValidationError as cause:
                result = _tool_result(str(cause), is_error=True)
            else:
                try:
                    payload = await self._execute(actor, name, arguments)
                    result = _tool_result(payload)
                except (
                    ValidationError,
                    CatalogPrintingNotFoundError,
                    DeckNotFoundError,
                    ToolError,
                ) as cause:
                    result = _tool_result(str(cause), is_error=True)
        else:
            return json_response(
                _rpc_error(identifier, -32601, "Method not found"),
                headers={"Cache-Control": "no-store"},
            )
        return json_response(
            _rpc_result(identifier, result), headers={"Cache-Control": "no-store"}
        )
