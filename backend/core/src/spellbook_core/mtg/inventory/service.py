"""Composed Inventory application preserving every public use case."""

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool
from spellbook_core.mtg.catalog import Catalog
from spellbook_core.mtg.inventory.commands import InventoryCommands
from spellbook_core.mtg.inventory.read import InventoryReads


class Inventory(InventoryCommands, InventoryReads):
    """Composed read and mutation operations; transactions belong to each command."""


def create_inventory(pool: ConnectionPool, catalog: Catalog, auth: SessionAuth) -> Inventory:
    return Inventory(pool, catalog, auth)
