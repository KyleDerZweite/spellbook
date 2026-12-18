"""Authenticated Inventory entry price reads with condition-aware ordering."""

from collections.abc import Callable
from datetime import datetime

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, Transaction, database_integer, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.valuation.models import (
    InventoryPriceNotFound,
    PriceReadUnavailable,
    PriceResponse,
)
from spellbook_core.mtg.valuation.pricing import price_uuid, request_object
from spellbook_core.mtg.valuation.snapshots import ValuationSnapshots
from spellbook_core.mtg.valuation_query import Document, records, valuation_query


class ValuationInventory(ValuationSnapshots):
    pool: ConnectionPool
    auth: SessionAuth
    clock: Callable[[], datetime]

    async def inventory_references(self, actor: Actor, input: object) -> Document:
        user = await self.auth.require_actor(actor)
        value = request_object(input, ["entryIds"])
        items = value.get("entryIds")
        if not isinstance(items, list) or not 1 <= len(items) <= 100:
            raise ValidationError("Supply 1 to 100 entry IDs")
        ids = [price_uuid(item) for item in items]
        if len(set(ids)) != len(ids):
            raise ValidationError("Duplicate entry ID")
        try:
            async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
                rows = await records(
                    tx,
                    valuation_query,
                    """
                    SELECT id, catalog_card_id, finish, quantity FROM inventory_cards WHERE
                    id=ANY($1::uuid[]) AND account_id=$2 AND game= 'mtg'
                    """,
                    [ids, user.account_id],
                    ["id", "catalog_card_id", "finish", "quantity"],
                )
                if len(rows) != len(ids):
                    raise InventoryPriceNotFound()
                by_id = {str(row["id"]): row for row in rows}
                ordered = [by_id[id] for id in ids]
                try:
                    pairs = [
                        {"printingId": price_uuid(row["catalog_card_id"]), "finish": row["finish"]}
                        for row in ordered
                    ]
                    if any(pair["finish"] not in ("nonfoil", "foil") for pair in pairs):
                        raise PriceReadUnavailable()
                except ValidationError:
                    raise PriceReadUnavailable() from None
                # Multiple conditions can share a printing/finish; internal reads retain order.
                response = await self._read_repeated(tx, pairs, self.clock())
                results: list[Document] = []
                coverage = {"coveredQuantity": 0, "staleQuantity": 0, "unknownQuantity": 0}
                for row, reference in zip(ordered, response["results"], strict=True):
                    quantity = database_integer(row["quantity"])
                    if quantity < 0:
                        raise PriceReadUnavailable()
                    key = "coveredQuantity" if reference["kind"] == "Known" else "unknownQuantity"
                    coverage[key] = database_integer(coverage[key] + quantity)
                    if reference.get("freshness") == "Stale":
                        coverage["staleQuantity"] = database_integer(
                            coverage["staleQuantity"] + quantity
                        )
                    results.append(
                        {"entryId": str(row["id"]), "quantity": quantity, "reference": reference}
                    )
                return {**response, "results": results, "coverage": coverage}
        except ValidationError, InventoryPriceNotFound:
            raise
        except Exception:
            raise PriceReadUnavailable() from None

    async def _read_repeated(
        self, tx: Transaction, pairs: list[Document], as_of: datetime
    ) -> PriceResponse:
        unique = list({(p["printingId"], p["finish"]): p for p in pairs}.values())
        response = await self.read_in_transaction(tx, unique, as_of)
        references = {(r["printingId"], r["finish"]): r for r in response["results"]}
        return {
            **response,
            "results": [references[(p["printingId"], p["finish"])] for p in pairs],
        }
