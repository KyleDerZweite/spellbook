"""Deck metadata creation, updates and deletion with library revision bumps."""

from datetime import UTC, datetime
from uuid import uuid4

from spellbook_core.auth import SessionAuth
from spellbook_core.db import ConnectionPool, transaction
from spellbook_core.errors import ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.decks.common import (
    authorize_write,
    boolean,
    deck_dto,
    first,
    game,
    read_cards,
    require_deck,
    text,
)
from spellbook_core.mtg.decks.library import advance_deck_library_revision
from spellbook_core.mtg.decks.models import Deck, Document
from spellbook_core.mtg.decks.tokens import (
    adjust_token,
    calculate_tokens,
    merge_suggestions,
    save_tokens,
)
from spellbook_core.mtg.errors import DescriptionConflictError
from spellbook_core.validation import MISSING


class DeckRecordMutations:
    pool: ConnectionPool
    auth: SessionAuth

    async def create_deck_record(self, actor: Actor, input: Document) -> Deck:
        game(input["game"])
        assembled = boolean(input.get("assembled", MISSING), "assembled", False)
        async with transaction(self.pool) as tx:
            account = await authorize_write(tx, self.auth, actor)
            deck = await first(
                tx,
                (
                    "INSERT INTO decks(id,account_id,game,name,description,format,assembled) "
                    "VALUES(%s::uuid,%s,'mtg',%s,%s,%s,%s) RETURNING *"
                ),
                (
                    str(uuid4()),
                    account,
                    text(input.get("name"), "name", 200),
                    text(input.get("description"), "description", 4000, ""),
                    text(input.get("format"), "format", 100, "Commander"),
                    assembled,
                ),
            )
            await advance_deck_library_revision(tx, account)
            return deck_dto(deck)

    async def update_deck(self, actor: Actor, input: Document) -> Deck:
        account = (await self.auth.require_actor(actor)).account_id
        async with transaction(self.pool) as tx:
            await authorize_write(tx, self.auth, actor)
            deck = await require_deck(tx, account, input["deckId"], lock=True)
            if "description" in input and input.get("descriptionRevision") != str(
                deck["description_revision"]
            ):
                raise DescriptionConflictError(
                    dict(
                        description=deck["description"],
                        descriptionRevision=str(deck["description_revision"]),
                    )
                )
            name = text(input["name"], "name", 200) if "name" in input else deck["name"]
            format = (
                text(input["format"], "format", 100, "Commander")
                if "format" in input
                else deck["format"]
            )
            description = (
                text(input["description"], "description", 4000, "")
                if "description" in input
                else deck["description"]
            )
            current_assembled = bool(deck.get("assembled", False))
            assembled = (
                boolean(input["assembled"], "assembled")
                if "assembled" in input
                else current_assembled
            )
            auto_refresh = boolean(
                input.get("autoRefreshTokens", MISSING),
                "autoRefreshTokens",
                deck["auto_refresh_tokens"],
            )
            action = input.get("tokenAction")
            if "tokenAction" in input and not isinstance(action, dict):
                raise ValidationError("Invalid Deck Token action")
            setting_changed = auto_refresh != deck["auto_refresh_tokens"]
            refresh = auto_refresh and setting_changed
            if setting_changed or action is not None:
                tokens = deck["deck_tokens"]
                if refresh or tokens is None or (action and action.get("op") == "refresh"):
                    current = await calculate_tokens(
                        tx, await read_cards(tx, account, str(deck["id"]))
                    )
                    tokens = merge_suggestions(tokens, current) if tokens is not None else current
                if action is not None and action.get("op") != "refresh":
                    tokens = adjust_token(tokens, action)
                await save_tokens(tx, str(deck["id"]), tokens)
            if action is None and (name, format, description, assembled, auto_refresh) == (
                deck["name"],
                deck["format"],
                deck["description"],
                current_assembled,
                deck["auto_refresh_tokens"],
            ):
                return deck_dto(deck)
            updated = await first(
                tx,
                (
                    "UPDATE decks SET "
                    "name=%s,format=%s,description=%s,assembled=%s,auto_refresh_tokens=%s,"
                    "description_revision=description_revision+%s,updated_at=%s"
                    " WHERE id=%s::uuid RETURNING *"
                ),
                (
                    name,
                    format,
                    description,
                    assembled,
                    auto_refresh,
                    int(description != deck["description"]),
                    datetime.now(UTC),
                    deck["id"],
                ),
            )
            await advance_deck_library_revision(tx, account)
            return deck_dto(updated)

    async def delete_deck(self, actor: Actor, deck_id: str) -> None:
        account = (await self.auth.require_actor(actor)).account_id
        async with transaction(self.pool) as tx:
            await authorize_write(tx, self.auth, actor)
            await require_deck(tx, account, deck_id, lock=True)
            await tx.execute(
                "DELETE FROM decks WHERE id=%s::uuid AND account_id=%s", (deck_id, account)
            )
            await advance_deck_library_revision(tx, account)
