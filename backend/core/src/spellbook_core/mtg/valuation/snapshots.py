"""Reference price evaluation snapshots shared by public and private readers."""

import copy
from collections.abc import Callable
from datetime import datetime

from spellbook_core.auth import SessionAuth
from spellbook_core.db import (
    ConnectionPool,
    Transaction,
    iso_timestamp,
    transaction,
)
from spellbook_core.errors import ValidationError
from spellbook_core.mtg.valuation.models import FrozenResult, PriceReadUnavailable, PriceResponse
from spellbook_core.mtg.valuation.pricing import (
    choose_reference,
    price_requests,
    source_status,
)
from spellbook_core.mtg.valuation_query import (
    BASELINE_ROWS,
    OPTIONAL_ROWS,
    Document,
    ValuationQuery,
    records,
    valuation_query,
)

_BASE_COLUMNS = (
    "printing_id",
    "identity",
    "links",
    "supported",
    "amount",
    "measure",
    "raw_value",
    "english_printing_id",
    "mapping_reason",
    "english_variant_key",
    "english_identity",
    "english_links",
    "english_amount",
    "english_supported",
    "english_raw_value",
)
_OPTIONAL_COLUMNS = (
    "printing_id",
    "identity",
    "supported",
    "amount",
    "measure",
    "raw_value",
    "provider_id",
    "english_printing_id",
    "mapping_reason",
    "english_variant_key",
    "english_identity",
    "english_amount",
    "english_supported",
    "english_raw_value",
    "english_provider_id",
)


class ValuationSnapshots:
    pool: ConnectionPool
    auth: SessionAuth
    clock: Callable[[], datetime]
    timezone: str
    demo_mode: bool

    async def freeze_in_transaction(
        self,
        tx: Transaction,
        input: object,
        as_of: datetime,
        *,
        query: ValuationQuery | None = None,
    ) -> FrozenResult:
        pairs = price_requests(input)
        if not isinstance(as_of, datetime) or as_of.tzinfo is None:
            raise ValidationError("Invalid reference evaluation instant")
        # Node Date and the public timestamp contract use millisecond precision.
        as_of = as_of.replace(microsecond=as_of.microsecond // 1000 * 1000)
        if self.demo_mode:
            from spellbook_core.mtg.demo_prices import frozen

            return frozen(pairs, as_of)
        execute = query or valuation_query
        states = await records(
            tx,
            execute,
            """
            SELECT s.refresh_status, p.id, p.descriptor, p.source_type, p.source_updated_at,
            p.payload_digest, p.extractor_version, p.mapping_version, p.ingested_at FROM
            price_state s LEFT JOIN price_publications p ON p.id=s.active_publication WHERE s.id=1
            """,
            (),
            [
                "refresh_status",
                "publication_id",
                "descriptor",
                "source_type",
                "source_updated_at",
                "payload_digest",
                "extractor_version",
                "mapping_version",
                "ingested_at",
            ],
        )
        state = states[0] if states else {}
        publication: Document | None = None
        if state.get("publication_id"):
            publication = {
                "id": str(state["publication_id"]),
                "source": "Scryfall",
                "bulkType": state["source_type"],
                "sourceTime": iso_timestamp(state["source_updated_at"]),
                "timePrecision": "Instant",
                "payloadDigest": state["payload_digest"],
                "extractorVersion": state["extractor_version"],
                "mappingVersion": state["mapping_version"],
                "ingestedAt": iso_timestamp(state["ingested_at"]),
            }
        rows = (
            await records(
                tx,
                execute,
                BASELINE_ROWS,
                [
                    publication["id"],
                    [p["printingId"] for p in pairs],
                    [p["finish"] for p in pairs],
                ],
                _BASE_COLUMNS,
            )
            if publication
            else [{} for _ in pairs]
        )
        if len(rows) != len(pairs):
            raise PriceReadUnavailable()
        candidates: list[list[tuple[Document, Document | None]]] = [[] for _ in pairs]
        selections: list[list[Document]] = [[] for _ in pairs]
        for index, (pair, row) in enumerate(zip(pairs, rows, strict=True)):
            links = [
                {**link, "printingId": pair["printingId"], "provenance": "Exact"}
                for link in row.get("links") or []
            ]
            if row.get("english_printing_id"):
                for link in row.get("english_links") or []:
                    if not any(item["provider"] == link["provider"] for item in links):
                        links.append(
                            {
                                **link,
                                "printingId": str(row["english_printing_id"]),
                                "provenance": "EnglishFallback",
                            }
                        )
            reference, evidence = choose_reference(pair, row, publication, as_of, links)
            if evidence is not None:
                evidence["descriptor"] = state["descriptor"]
            candidates[index].append((reference, evidence))
            selections[index].append(
                {
                    "source": "Scryfall",
                    "enabled": True,
                    "publication": publication,
                    "descriptor": state.get("descriptor"),
                    "selection": row if publication else None,
                }
            )
        publications = [publication] if publication else []
        statuses = [
            source_status(
                "Scryfall", True, state.get("refresh_status"), state.get("publication_id")
            )
        ]
        optional_states = await records(
            tx,
            execute,
            """
            SELECT s.source, s.enabled, s.refresh_status, p.id, p.source, p.time_precision,
            p.source_instant, p.source_date::text, p.descriptor, p.payload_digest,
            p.extractor_version, p.mapping_version, p.ingested_at FROM optional_price_state s LEFT
            JOIN optional_price_publications p ON p.id=s.active_publication ORDER BY s.source
            """,
            (),
            [
                "source",
                "enabled",
                "refresh_status",
                "publication_id",
                "publication_source",
                "time_precision",
                "source_instant",
                "source_date",
                "descriptor",
                "payload_digest",
                "extractor_version",
                "mapping_version",
                "ingested_at",
            ],
        )
        for optional in optional_states:
            source = optional["source"]
            if source not in ("Cardmarket", "MTGJSON"):
                raise PriceReadUnavailable()
            statuses.append(
                source_status(
                    source,
                    optional["enabled"],
                    optional["refresh_status"],
                    optional["publication_id"],
                )
            )
            active: Document | None = None
            if optional["enabled"] and optional["publication_id"]:
                if optional["publication_source"] != source or optional["time_precision"] != (
                    "Instant" if source == "Cardmarket" else "Day"
                ):
                    raise PriceReadUnavailable()
                active = {
                    "id": str(optional["publication_id"]),
                    "source": source,
                    "bulkType": "public-price-guide"
                    if source == "Cardmarket"
                    else "AllPricesToday",
                    "payloadDigest": optional["payload_digest"],
                    "extractorVersion": optional["extractor_version"],
                    "mappingVersion": optional["mapping_version"],
                    "ingestedAt": iso_timestamp(optional["ingested_at"]),
                    "timePrecision": optional["time_precision"],
                }
                active.update(
                    {"sourceTime": iso_timestamp(optional["source_instant"])}
                    if source == "Cardmarket"
                    else {"sourceDate": optional["source_date"]}
                )
                publications.append(active)
            optional_rows = (
                await records(
                    tx,
                    execute,
                    OPTIONAL_ROWS,
                    [
                        active["id"],
                        [p["printingId"] for p in pairs],
                        [p["finish"] for p in pairs],
                    ],
                    _OPTIONAL_COLUMNS,
                )
                if active
                else [{} for _ in pairs]
            )
            if len(optional_rows) != len(pairs):
                raise PriceReadUnavailable()
            for index, (pair, row) in enumerate(zip(pairs, optional_rows, strict=True)):
                selections[index].append(
                    {
                        "source": source,
                        "enabled": optional["enabled"],
                        "publication": active,
                        "descriptor": optional.get("descriptor"),
                        "selection": row if active else None,
                    }
                )
                if not optional["enabled"]:
                    continue
                reference, evidence = choose_reference(
                    pair, row, active, as_of, candidates[index][0][0]["links"]
                )
                if evidence is not None:
                    evidence["descriptor"] = optional["descriptor"]
                candidates[index].append((reference, evidence))
        results: list[Document] = []
        outcomes: list[Document] = []
        priority = {"Cardmarket": 0, "Scryfall": 1, "MTGJSON": 2}
        for index, options in enumerate(candidates):
            known = sorted(
                (candidate for candidate in options if candidate[0]["kind"] == "Known"),
                key=lambda c: (c[0]["freshness"] == "Stale", priority[c[0]["source"]]),
            )
            selected, evidence = (
                known[0]
                if known
                else next(
                    (
                        candidate
                        for candidate in options
                        if candidate[0]["reason"] not in ("SourceUnavailable", "PrintingMissing")
                    ),
                    options[0],
                )
            )
            results.append(selected)
            outcomes.append(
                copy.deepcopy(
                    {
                        "reference": selected,
                        "evaluatedAt": iso_timestamp(as_of),
                        "publication": evidence["publication"] if evidence else publication,
                        "descriptor": evidence["descriptor"]
                        if evidence
                        else state.get("descriptor"),
                        "selection": rows[index] if publication else None,
                        "known": evidence,
                        "sourceSelections": selections[index],
                    }
                )
            )
        health = state.get("refresh_status") or {}
        refresh = {
            "kind": health.get("kind")
            if health.get("kind") in ("Succeeded", "Failed")
            else "NeverAttempted"
        }
        if isinstance(health.get("attemptedAt"), str):
            refresh["attemptedAt"] = health["attemptedAt"]
        return {
            "response": {
                "evaluatedAt": iso_timestamp(as_of),
                "publications": publications,
                "sourceStatuses": statuses,
                "refreshStatus": refresh,
                "results": results,
            },
            "evidence": outcomes,
        }

    async def read_in_transaction(
        self,
        tx: Transaction,
        input: object,
        as_of: datetime,
        *,
        query: ValuationQuery | None = None,
    ) -> PriceResponse:
        return (await self.freeze_in_transaction(tx, input, as_of, query=query))["response"]

    async def printing_references(self, input: object) -> PriceResponse:
        price_requests(input)
        try:
            async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
                return await self.read_in_transaction(tx, input, self.clock())
        except ValidationError:
            raise
        except Exception:
            raise PriceReadUnavailable() from None

    async def freeze_printing_references(self, input: object) -> FrozenResult:
        price_requests(input)
        async with transaction(self.pool, read_only=True, repeatable_read=True) as tx:
            frozen = await self.freeze_in_transaction(tx, input, self.clock())
        return {
            "response": frozen["response"],
            "evidence": [e["known"] for e in frozen["evidence"] if e["known"]],
        }
