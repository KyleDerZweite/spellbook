"""Public printing price history reads with frozen evidence boundaries."""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from spellbook_core.db import iso_timestamp, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.mtg.valuation.models import PriceReadUnavailable
from spellbook_core.mtg.valuation.pricing import (
    decimal_amount,
    price_requests,
    reference_origin,
    request_object,
)
from spellbook_core.mtg.valuation.snapshots import ValuationSnapshots
from spellbook_core.mtg.valuation_query import (
    PUBLIC_HISTORY,
    Document,
    records,
    valuation_query,
)


class ValuationHistory(ValuationSnapshots):
    clock: Callable[[], datetime]
    demo_mode: bool

    async def printing_history(self, input: object) -> Document:
        value = request_object(input, ["printingId", "finish", "days", "sources"])
        pair = price_requests(
            [{"printingId": value.get("printingId"), "finish": value.get("finish")}]
        )[0]
        days = value.get("days", 30)
        if (
            isinstance(days, bool)
            or not isinstance(days, int | float)
            or not (1 <= days <= 90 and days == int(days))
        ):
            raise ValidationError("History days must be 1 to 90")
        days = int(days)
        selected = value.get("sources")
        if "sources" in value and (
            not isinstance(selected, list)
            or not 1 <= len(selected) <= 3
            or any(
                source
                not in (
                    ("Scryfall", "Cardmarket", "MTGJSON", "Demo")
                    if self.demo_mode
                    else ("Scryfall", "Cardmarket", "MTGJSON")
                )
                for source in selected
            )
            or len(set(selected)) != len(selected)
        ):
            raise ValidationError("Supply 1 to 3 distinct history sources")
        if self.demo_mode:
            from spellbook_core.mtg.demo_prices import history

            return history(pair, days, self.clock(), selected)
        try:
            async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
                now = self.clock()
                to = now.astimezone(UTC).date()
                start = to - timedelta(days=days - 1)
                frozen = await self.freeze_in_transaction(tx, [pair], now)
                sources = [
                    status["source"]
                    for status in frozen["response"]["sourceStatuses"]
                    if status["enabled"] and (selected is None or status["source"] in selected)
                ]
                mappings: list[Document] = []
                for source in sources:
                    selection = (
                        next(
                            (
                                s["selection"]
                                for s in frozen["evidence"][0]["sourceSelections"]
                                if s["source"] == source
                            ),
                            None,
                        )
                        or {}
                    )
                    mappings.append(
                        {
                            "id": str(selection["english_printing_id"]),
                            "key": selection["english_variant_key"],
                        }
                        if selection.get("supported")
                        and selection.get("english_supported")
                        and selection.get("english_printing_id")
                        and isinstance(selection.get("english_variant_key"), str)
                        else {"id": None, "key": None}
                    )
                ids = list(
                    dict.fromkeys([pair["printingId"], *[m["id"] for m in mappings if m["id"]]])
                )
                rows = await records(
                    tx,
                    valuation_query,
                    PUBLIC_HISTORY,
                    [
                        ids,
                        pair["finish"],
                        start.isoformat(),
                        to.isoformat(),
                        sources,
                        pair["printingId"],
                        [m["id"] for m in mappings],
                        [m["key"] for m in mappings],
                    ],
                    [
                        "source",
                        "printing_id",
                        "finish",
                        "day",
                        "time_precision",
                        "source_instant",
                        "amount",
                        "measure",
                        "provider_id",
                        "publication_id",
                        "evidence",
                    ],
                )
                if len(rows) > days * len(sources) or len(rows) > 270:
                    raise PriceReadUnavailable()
                publications: dict[str, Document] = {}
                points: list[Document] = []
                for row in rows:
                    source = row["source"]
                    saved = (row.get("evidence") or {}).get("publication")
                    if not saved or source not in sources:
                        raise PriceReadUnavailable()
                    time: Document
                    if row["time_precision"] == "Instant":
                        time = {
                            "timePrecision": "Instant",
                            "sourceTime": iso_timestamp(row["source_instant"]),
                        }
                    elif row["time_precision"] == "Day":
                        time = {"timePrecision": "Day", "sourceDate": row["day"]}
                    else:
                        raise PriceReadUnavailable()
                    origin = reference_origin(source, pair["finish"], row["provider_id"])
                    if row["measure"] != origin["measure"]:
                        raise PriceReadUnavailable()
                    artifact = saved.get(
                        "pointArtifact",
                        {
                            "Scryfall": "ScryfallBulk",
                            "Cardmarket": "CardmarketGuide",
                            "MTGJSON": "AllPrices",
                        }[source],
                    )
                    digest = saved.get(
                        "pointPayloadDigest",
                        (saved.get("descriptor", {}).get("history") or {}).get("digest")
                        if source == "MTGJSON"
                        else saved.get("payloadDigest"),
                    )
                    if artifact not in (
                        "ScryfallBulk",
                        "CardmarketGuide",
                        "AllPrices",
                    ) or not isinstance(digest, str):
                        raise PriceReadUnavailable()
                    publication_id = str(row["publication_id"])
                    publication: Document = {
                        "id": publication_id,
                        "source": source,
                        "bulkType": saved["descriptor"]["bulkType"]
                        if source == "Scryfall"
                        else "public-price-guide"
                        if source == "Cardmarket"
                        else "AllPricesToday",
                        "payloadDigest": saved["payloadDigest"],
                        "extractorVersion": saved["extractorVersion"],
                        "mappingVersion": saved["mappingVersion"],
                        "ingestedAt": saved["ingestedAt"],
                    }
                    publication.update(
                        {"timePrecision": "Day", "sourceDate": saved["descriptor"]["sourceDate"]}
                        if source == "MTGJSON"
                        else {
                            "timePrecision": "Instant",
                            "sourceTime": time.get(
                                "sourceTime", saved["descriptor"].get("sourceTime")
                            ),
                        }
                    )
                    publications[publication_id] = publication
                    points.append(
                        {
                            **pair,
                            **origin,
                            **time,
                            "day": row["day"],
                            "amount": decimal_amount(row["amount"]),
                            "currency": "EUR",
                            "publicationId": publication_id,
                            "observationId": ":".join(
                                [
                                    publication_id,
                                    str(row["printing_id"]),
                                    pair["finish"],
                                    row["measure"],
                                    row["day"],
                                ]
                            ),
                            "matchedPrintingId": str(row["printing_id"]),
                            "matchedFinish": pair["finish"],
                            "provenance": "Exact"
                            if str(row["printing_id"]) == pair["printingId"]
                            else "EnglishFallback",
                            "mappingVersion": saved["mappingVersion"],
                            "pointArtifact": artifact,
                            "pointPayloadDigest": digest,
                        }
                    )
                points.sort(key=lambda point: (point["day"], point["source"]))
                return {
                    "asOf": iso_timestamp(now),
                    "window": {"from": start.isoformat(), "to": to.isoformat(), "days": days},
                    "sourceStatuses": frozen["response"]["sourceStatuses"],
                    "publications": list(publications.values()),
                    "points": points,
                }
        except ValidationError:
            raise
        except Exception:
            raise PriceReadUnavailable() from None
