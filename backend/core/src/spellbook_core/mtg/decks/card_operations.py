"""Single-operation Deck card SQL mutations and applied-change records."""

from dataclasses import dataclass
from datetime import datetime
from uuid import uuid4

from spellbook_core.db import Transaction
from spellbook_core.errors import ValidationError
from spellbook_core.mtg.decks.common import card_identity, first
from spellbook_core.mtg.decks.models import Change, Document
from spellbook_core.mtg.errors import DeckNotFoundError
from spellbook_core.mtg.models import CardDocument
from spellbook_core.validation import normalize_quantity


@dataclass
class Applied:
    change: Change
    changed: bool
    removed: str | None = None


def change(row: Document, quantity: int, delta: int) -> Change:
    return Change(
        entryId=str(row["id"]),
        catalogCardId=row["catalog_card_id"],
        role=row["role"],
        quantity=quantity,
        delta=delta,
    )


async def apply_operation(
    tx: Transaction,
    account: str,
    deck_id: str,
    operation: Document,
    now: datetime,
    resolved: dict[str, CardDocument],
    floor: int,
) -> Applied:
    op = operation["op"]
    if op == "add":
        printing = resolved.get(operation["card"]["catalogCardId"])
        if printing is None:
            raise ValidationError("Printing not found")
        identity: Document = dict(card_identity(printing))
        role = operation.get("role") or "main"
        before = await first(
            tx,
            (
                "SELECT * FROM deck_cards WHERE deck_id=%s::uuid AND "
                "catalog_card_id=%s AND role=%s LIMIT 1"
            ),
            (deck_id, identity["catalogCardId"], role),
        )
        normalize_quantity(before.get("quantity", 0) + operation["quantity"])
        saved = await first(
            tx,
            """INSERT INTO deck_cards(id,account_id,deck_id,game,catalog_card_id,
            canonical_card_id,name,set_code,image_uri,quantity,role,created_at,updated_at)
            VALUES(%s::uuid,%s,%s::uuid,'mtg',%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON CONFLICT(deck_id,catalog_card_id,role) DO UPDATE SET
            canonical_card_id=EXCLUDED.canonical_card_id,name=EXCLUDED.name,
            set_code=EXCLUDED.set_code,image_uri=EXCLUDED.image_uri,
            quantity=deck_cards.quantity+EXCLUDED.quantity,updated_at=EXCLUDED.updated_at
            RETURNING *""",
            (
                str(uuid4()),
                account,
                deck_id,
                identity["catalogCardId"],
                identity["canonicalCardId"],
                identity["name"],
                identity["setCode"],
                identity["imageUri"],
                operation["quantity"],
                role,
                now,
                now,
            ),
        )
        return Applied(
            change(saved, saved["quantity"], saved["quantity"] - before.get("quantity", 0)),
            True,
        )
    entry = await first(
        tx,
        (
            "SELECT * FROM deck_cards WHERE id=%s::uuid AND "
            "deck_id=%s::uuid AND account_id=%s LIMIT 1"
        ),
        (operation["target"]["entryId"], deck_id, account),
    )
    if not entry:
        raise DeckNotFoundError()
    if op in ("move", "replace"):
        identity = dict(
            catalogCardId=entry["catalog_card_id"],
            canonicalCardId=entry["canonical_card_id"],
            name=entry["name"],
            setCode=entry["set_code"],
            imageUri=entry["image_uri"],
        )
        if op == "replace":
            printing = resolved.get(operation["catalogCardId"])
            if printing is None:
                raise ValidationError("Printing not found")
            if printing["oracle_id"] != entry["canonical_card_id"]:
                raise ValidationError("Choose a printing of the same card")
            identity = dict(card_identity(printing))
        quantity = operation["quantity"] if op == "replace" else entry["quantity"]
        role = operation["role"]
        destination = await first(
            tx,
            (
                "SELECT * FROM deck_cards WHERE deck_id=%s::uuid AND "
                "catalog_card_id=%s AND role=%s LIMIT 1"
            ),
            (deck_id, identity["catalogCardId"], role),
        )
        if destination and destination["id"] != entry["id"]:
            normalize_quantity(destination["quantity"] + quantity)
            saved = await first(
                tx,
                "UPDATE deck_cards SET quantity=%s,updated_at=%s WHERE id=%s::uuid RETURNING *",
                (destination["quantity"] + quantity, now, destination["id"]),
            )
            await tx.execute("DELETE FROM deck_cards WHERE id=%s::uuid", (entry["id"],))
            return Applied(
                change(saved, saved["quantity"], quantity), True, removed=str(entry["id"])
            )
        changed = (
            quantity != entry["quantity"]
            or identity["catalogCardId"] != entry["catalog_card_id"]
            or role != entry["role"]
        )
        if not changed:
            return Applied(change(entry, quantity, 0), False)
        saved = await first(
            tx,
            (
                "UPDATE deck_cards SET "
                "catalog_card_id=%s,canonical_card_id=%s,name=%s,set_code=%s,image_uri=%s,quantity=%s,role=%s,updated_at=%s"
                " WHERE id=%s::uuid RETURNING *"
            ),
            (
                identity["catalogCardId"],
                identity["canonicalCardId"],
                identity["name"],
                identity["setCode"],
                identity["imageUri"],
                quantity,
                role,
                now,
                entry["id"],
            ),
        )
        return Applied(
            change(saved, quantity, quantity - entry["quantity"]),
            changed,
        )
    if op == "remove":
        quantity = 0
    elif op == "increment":
        quantity = entry["quantity"] + operation["quantity"]
    elif op == "decrement":
        quantity = max(floor, entry["quantity"] - operation["quantity"])
    else:
        quantity = operation["quantity"]
    normalize_quantity(quantity)
    if quantity <= 0:
        await tx.execute("DELETE FROM deck_cards WHERE id=%s::uuid", (entry["id"],))
    elif quantity != entry["quantity"]:
        await tx.execute(
            "UPDATE deck_cards SET quantity=%s,updated_at=%s WHERE id=%s::uuid",
            (quantity, now, entry["id"]),
        )
    return Applied(
        change(entry, max(0, quantity), max(0, quantity) - entry["quantity"]),
        max(0, quantity) != entry["quantity"],
        removed=str(entry["id"]) if quantity <= 0 else None,
    )
