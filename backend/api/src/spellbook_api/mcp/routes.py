"""Streamable HTTP MCP route factory."""

from fastapi import APIRouter
from starlette.requests import Request
from starlette.responses import Response

from spellbook_api.mcp.server import McpServer


def create_mcp_routes(server: McpServer) -> APIRouter:
    router = APIRouter()

    async def mcp_endpoint(request: Request) -> Response:
        return await server.handle(request)

    router.add_api_route("/mcp", mcp_endpoint, methods=["POST"], response_model=None)
    return router
