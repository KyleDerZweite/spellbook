"""Composed Valuation application over pricing calculations, snapshots and history."""

from collections.abc import Callable
from datetime import UTC, datetime

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool
from spellbook_core.mtg.valuation.history import ValuationHistory
from spellbook_core.mtg.valuation.inventory import ValuationInventory


class Valuation(ValuationHistory, ValuationInventory):
    def __init__(
        self,
        pool: ConnectionPool,
        auth: SessionAuth,
        clock: Callable[[], datetime] | None = None,
        *,
        timezone: str = "Europe/Berlin",
        demo_mode: bool = False,
    ):
        self.pool, self.auth = pool, auth
        self.clock = clock or (lambda: datetime.now(UTC))
        self.timezone = timezone
        self.demo_mode = demo_mode


def create_valuation(
    pool: ConnectionPool,
    auth: SessionAuth,
    clock: Callable[[], datetime] | None = None,
    *,
    timezone: str = "Europe/Berlin",
    demo_mode: bool = False,
) -> Valuation:
    return Valuation(pool, auth, clock, timezone=timezone, demo_mode=demo_mode)
