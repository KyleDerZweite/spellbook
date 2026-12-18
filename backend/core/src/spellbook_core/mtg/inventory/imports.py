"""Authenticated Inventory import preview and commit operations."""

import re

from spellbook_core.models import Actor
from spellbook_core.mtg.inventory.import_parsing import import_input, preview_import
from spellbook_core.mtg.inventory.models import InventoryAcknowledgement, _record
from spellbook_core.mtg.inventory.mutation import InventoryMutationCore
from spellbook_core.mtg.inventory_import import ImportPreview
from spellbook_core.validation import (
    INVENTORY_SOURCES,
    MISSING,
    assert_request_id,
    js_trim,
    normalize_source,
)


class InventoryImports(InventoryMutationCore):
    async def preview_import(
        self,
        actor: Actor,
        text: object,
        format: object = None,
        profile: object = None,
        default_finish: object = None,
        default_condition: object = None,
    ) -> ImportPreview:
        await self._auth.require_actor(actor)
        return await preview_import(
            self._catalog, import_input(text, format, profile, default_finish, default_condition)
        )

    async def commit_import(self, actor: Actor, input: object) -> InventoryAcknowledgement:
        item = _record(input)
        request_id = assert_request_id(item.get("requestId", MISSING))
        source = item.get("source")
        normalized_source = normalize_source(
            "import" if source is None else source, INVENTORY_SOURCES, "web"
        )
        imported = import_input(
            item.get("text", MISSING),
            item.get("format"),
            item.get("profile"),
            item.get("defaultFinish"),
            item.get("defaultCondition"),
        )
        imported["text"] = js_trim(re.sub(r"\r\n?", "\n", imported["text"]))
        return await self._mutate(
            actor,
            request_id,
            [],
            normalized_source,
            import_input=imported,
        )
