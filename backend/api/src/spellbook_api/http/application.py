"""Explicit integrated routes; the neutral artifact remains the schema owner."""

import json
from importlib.resources import files
from pathlib import Path

from fastapi import FastAPI, Request
from spellbook_core.auth import LocalAuth, SessionAuth
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.dashboard import Dashboard
from spellbook_core.mtg.decks import Decks
from spellbook_core.mtg.inventory import Inventory
from spellbook_core.mtg.physical_boxes import PhysicalBoxes
from spellbook_core.mtg.power_search import PowerSearch
from spellbook_core.mtg.reference_decks import ReferenceDecks
from spellbook_core.mtg.scan import Scan
from spellbook_core.mtg.valuation import Valuation
from spellbook_core.profile import Profile
from starlette.responses import Response
from starlette.routing import WebSocketRoute

from spellbook_api.http import routes_account, routes_auth
from spellbook_api.http.admission import RequestAdmission
from spellbook_api.http.errors import json_response
from spellbook_api.http.mtg import (
    routes_cardstation,
    routes_catalog,
    routes_commands,
    routes_dashboard,
    routes_decks,
    routes_inventory,
    routes_physical_boxes,
    routes_power_search,
    routes_reference_decks,
    routes_scan,
    routes_valuation,
)
from spellbook_api.http.mtg.cardstation_relay import CardstationRelay
from spellbook_api.http.policy import configure_http
from spellbook_api.http.routes_saved_state import SavedStateRoutes
from spellbook_api.http.types import Configuration
from spellbook_api.mcp.routes import create_mcp_routes
from spellbook_api.mcp.server import McpServer
from spellbook_api.oauth import routes as oauth_routes
from spellbook_api.oauth.service import OAuthService


def create_http_application(
    configuration: Configuration,
    *,
    auth: SessionAuth | None = None,
    catalog: Catalog | None = None,
    power_search: PowerSearch | None = None,
    inventory: Inventory | None = None,
    saved_routes: SavedStateRoutes | None = None,
    admission: RequestAdmission | None = None,
    profile: Profile | None = None,
    valuation: Valuation | None = None,
    dashboard: Dashboard | None = None,
    scan: Scan | None = None,
    decks: Decks | None = None,
    physical_boxes: PhysicalBoxes | None = None,
    reference_decks: ReferenceDecks | None = None,
    cardstation: CardstationRelay | None = None,
    oauth: OAuthService | None = None,
) -> FastAPI:
    resource = files("spellbook_api").joinpath("openapi.json")
    schema_text = (
        resource.read_text(encoding="utf-8")
        if resource.is_file()
        else (Path(__file__).resolve().parents[5] / "contracts/openapi.json").read_text(
            encoding="utf-8"
        )
    )
    schema = json.loads(schema_text)
    schema["servers"] = [{"url": configuration.public_origin}]
    http = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, redirect_slashes=False)
    configure_http(http, configuration.public_origin, auth, admission)

    async def discovery(request: Request) -> Response:
        return json_response(schema, headers={"Cache-Control": "public, max-age=3600"})

    http.add_api_route("/openapi.json", discovery, methods=["GET"], response_model=None)
    dependencies = (auth, catalog, inventory, saved_routes)
    if any(item is not None for item in dependencies):
        if auth is None or catalog is None or inventory is None or saved_routes is None:
            raise ValueError("The HTTP dependencies must be supplied together")

        async def session(request: Request) -> Response:
            assert auth is not None
            return await routes_auth.get_session(request, auth, configuration.public_origin)

        async def events(request: Request) -> Response:
            assert saved_routes is not None
            return await saved_routes.handle(request)

        http.add_api_route("/api/v1/auth/session", session, methods=["GET"], response_model=None)
        http.add_api_route("/api/v1/account/events", events, methods=["GET"], response_model=None)
        http.include_router(routes_catalog.create_catalog_routes(catalog))
    if reference_decks is not None:
        http.include_router(routes_reference_decks.create_reference_deck_routes(reference_decks))
    if power_search is not None:
        if auth is None:
            raise ValueError("Power search routes require Auth")
        http.include_router(routes_power_search.create_power_search_routes(auth, power_search))
    if valuation is not None:
        if auth is None:
            raise ValueError("Valuation routes require Auth")
        http.include_router(
            routes_valuation.create_valuation_routes(auth, valuation, configuration.public_origin)
        )
    # Literal value reads must be registered before Inventory's {entryId} route.
    if inventory is not None:
        assert auth is not None
        http.include_router(
            routes_inventory.create_inventory_routes(auth, inventory, configuration.public_origin)
        )
    if physical_boxes is not None:
        if auth is None:
            raise ValueError("Physical Box routes require Auth")
        http.include_router(
            routes_physical_boxes.create_physical_box_routes(
                auth, physical_boxes, configuration.public_origin
            )
        )
    if scan is not None:
        if auth is None:
            raise ValueError("Scan routes require Auth")
        http.include_router(
            routes_scan.create_scan_routes(auth, scan, configuration.public_origin)
        )
    if decks is not None:
        if auth is None or inventory is None:
            raise ValueError("Deck and web routes require Auth and Inventory")
        http.include_router(
            routes_decks.create_deck_routes(auth, decks, configuration.public_origin)
        )
        http.include_router(
            routes_commands.create_command_routes(
                auth, inventory, decks, configuration.public_origin
            )
        )
    if isinstance(auth, LocalAuth):
        http.include_router(
            routes_auth.create_auth_routes(
                auth, configuration.public_origin, configuration.trusted_proxy_addresses
            )
        )
        if profile is not None:
            http.include_router(
                routes_account.create_account_routes(
                    auth,
                    profile,
                    configuration.public_origin,
                    configuration.trusted_proxy_addresses,
                )
            )
        if cardstation is not None:
            http.include_router(
                routes_cardstation.create_cardstation_routes(
                    auth, cardstation, configuration.public_origin
                )
            )
            http.router.routes.append(
                WebSocketRoute(
                    routes_cardstation.SOCKET,
                    routes_cardstation.create_cardstation_socket(auth, cardstation),
                )
            )
    elif profile is not None or dashboard is not None or cardstation is not None:
        raise ValueError("Account and Cardstation routes require LocalAuth")
    if dashboard is not None and profile is None:
        raise ValueError("Dashboard routes require Profile")
    if dashboard is not None:
        assert auth is not None
        http.include_router(
            routes_dashboard.create_dashboard_routes(auth, dashboard, configuration.public_origin)
        )
    if oauth is not None:
        if auth is None or catalog is None or inventory is None or decks is None:
            raise ValueError("OAuth and MCP routes require Auth, Catalog, Inventory and Decks")
        http.include_router(
            oauth_routes.create_oauth_routes(oauth, auth, configuration.public_origin)
        )
        http.include_router(
            create_mcp_routes(
                McpServer(
                    oauth=oauth,
                    auth=auth,
                    catalog=catalog,
                    inventory=inventory,
                    decks=decks,
                    origin=configuration.public_origin,
                )
            )
        )
    else:
        http.include_router(
            oauth_routes.create_oauth_discovery_routes(configuration.public_origin)
        )
    return http
