"""Valuation request validation, amount math and reference pricing rules."""

import re
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta

from spellbook_core.db import iso_timestamp
from spellbook_core.errors import ValidationError
from spellbook_core.mtg.valuation.models import PriceReadUnavailable
from spellbook_core.mtg.valuation_query import Document


def price_uuid(value: object) -> str:
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", value
    ):
        raise ValidationError("Invalid printing or entry UUID")
    return value.lower()


def request_object(value: object, keys: Sequence[str]) -> Document:
    if not isinstance(value, dict) or set(value) - set(keys):
        raise ValidationError("Unsupported price request fields")
    return value


def price_requests(input: object) -> list[Document]:
    if not isinstance(input, list) or not 1 <= len(input) <= 100:
        raise ValidationError("Supply 1 to 100 price requests")
    result: list[Document] = []
    for item in input:
        value = request_object(item, ["printingId", "finish"])
        if value.get("finish") not in ("nonfoil", "foil"):
            raise ValidationError("Invalid finish")
        result.append(
            {"printingId": price_uuid(value.get("printingId")), "finish": value["finish"]}
        )
    if len({(p["printingId"], p["finish"]) for p in result}) != len(result):
        raise ValidationError("Duplicate price request")
    return result


def decimal_amount(value: object) -> str:
    if (
        not isinstance(value, str)
        or len(value) > 128
        or not re.fullmatch(r"[0-9]+(?:\.[0-9]{1,18})?", value)
    ):
        raise PriceReadUnavailable()
    whole, _, fraction = value.partition(".")
    fraction = fraction.rstrip("0")
    return (whole.lstrip("0") or "0") + ("." + fraction if fraction else "")


def exact_amount(value: object) -> int:
    normalized = decimal_amount(value)
    whole, _, fraction = normalized.partition(".")
    return int(whole) * 10**18 + int(fraction.ljust(18, "0"))


def display_amount(value: int) -> str:
    cents = (value + 5 * 10**15) // 10**16
    return f"{cents // 100}.{cents % 100:02d}"


def reference_origin(source: str, finish: str, provider_id: object = None) -> Document:
    if source == "Scryfall":
        return {
            "source": source,
            "measure": "prices.eur" if finish == "nonfoil" else "prices.eur_foil",
        }
    valid = isinstance(provider_id, str) and bool(
        re.fullmatch(
            r"[1-9][0-9]{0,18}"
            if source == "Cardmarket"
            else r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}",
            provider_id,
        )
    )
    if source not in ("Cardmarket", "MTGJSON") or not valid:
        raise PriceReadUnavailable()
    measure = (
        ("trend" if finish == "nonfoil" else "trend-foil")
        if source == "Cardmarket"
        else (
            "paper.cardmarket.retail.normal"
            if finish == "nonfoil"
            else "paper.cardmarket.retail.foil"
        )
    )
    return {
        "source": source,
        "measure": measure,
        "providerId": provider_id,
        "upstream": "Cardmarket",
    }


def reference_freshness(publication: Document, now: datetime) -> str | None:
    if publication["timePrecision"] == "Day":
        raw = publication["sourceDate"]
        try:
            day = date.fromisoformat(raw)
        except ValueError, TypeError:
            raise PriceReadUnavailable() from None
        if day.isoformat() != raw or day > now.astimezone(UTC).date():
            raise PriceReadUnavailable()
        source = datetime.combine(day, datetime.min.time(), UTC)
    else:
        try:
            source = datetime.fromisoformat(publication["sourceTime"])
        except ValueError, TypeError:
            raise PriceReadUnavailable() from None
        if source.tzinfo is None or source > now + timedelta(minutes=5):
            raise PriceReadUnavailable()
    age = max(timedelta(0), now - source)
    return None if age > timedelta(days=7) else "Fresh" if age <= timedelta(days=1) else "Stale"


def source_status(
    source: str, enabled: bool, health: Document | None, publication_id: object
) -> Document:
    health = health or {}
    status: Document = {
        "source": source,
        "enabled": enabled,
        "kind": "Disabled"
        if not enabled
        else health.get("kind")
        if health.get("kind") in ("Succeeded", "Failed")
        else "NeverAttempted",
    }
    if isinstance(health.get("attemptedAt"), str):
        status["attemptedAt"] = health["attemptedAt"]
    if publication_id:
        status["lastSuccessfulPublicationId"] = str(publication_id)
    return status


def choose_reference(
    pair: Document,
    row: Document,
    publication: Document | None,
    now: datetime,
    links: list[Document],
) -> tuple[Document, Document | None]:
    def unknown(reason: str) -> tuple[Document, None]:
        return {**pair, "links": links, "kind": "Unknown", "reason": reason}, None

    # Validate all stored amounts before availability/freshness selection.
    exact = decimal_amount(row["amount"]) if row.get("amount") is not None else None
    english = (
        decimal_amount(row["english_amount"]) if row.get("english_amount") is not None else None
    )
    if publication is None:
        return unknown("SourceUnavailable")
    if not row.get("printing_id"):
        return unknown("PrintingMissing")
    if not row.get("supported"):
        return unknown("UnsupportedFinish")
    freshness = reference_freshness(publication, now)
    if freshness is None:
        return unknown("ReferenceExpired")
    fallback = exact is None and bool(
        row.get("english_printing_id") and row.get("english_supported")
    )
    amount = english if fallback else exact
    if amount is None:
        return unknown(
            row.get("mapping_reason") or "AmountMissing"
            if (row.get("identity") or {}).get("lang") != "en"
            else "AmountMissing"
        )
    matched = str(row["english_printing_id"]) if fallback else pair["printingId"]
    origin = reference_origin(
        publication["source"],
        pair["finish"],
        row.get("english_provider_id") if fallback else row.get("provider_id"),
    )
    if row.get("measure") != origin["measure"]:
        raise PriceReadUnavailable()
    reference: Document = {
        **pair,
        **origin,
        "links": links,
        "kind": "Known",
        "amount": amount,
        "currency": "EUR",
        "freshness": freshness,
        "publicationId": publication["id"],
        "observationId": ":".join([publication["id"], matched, pair["finish"], origin["measure"]]),
        "matchedPrintingId": matched,
        "matchedFinish": pair["finish"],
        "provenance": "EnglishFallback" if fallback else "Exact",
        "timePrecision": publication["timePrecision"],
    }
    if publication["timePrecision"] == "Instant":
        reference["sourceTime"] = publication["sourceTime"]
    else:
        reference.update(
            sourceDate=publication["sourceDate"],
            asOf=iso_timestamp(now),
            freshnessPolicy="day-upper-bound-utc-start-v1",
        )
    evidence: Document = {
        "reference": reference,
        "publication": publication,
        "requestedIdentity": row["identity"],
        "matchedIdentity": row["english_identity"] if fallback else row["identity"],
        "mappingVersion": publication["mappingVersion"],
        "rawValue": row.get("english_raw_value") if fallback else row.get("raw_value"),
    }
    return reference, evidence
