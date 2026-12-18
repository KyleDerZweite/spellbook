"""Inventory operation, receipt and acknowledgement models plus request normalization."""

import re
from dataclasses import dataclass
from typing import Literal, NotRequired, TypedDict, cast

from spellbook_core.errors import RequestConflictError, ValidationError
from spellbook_core.models import Actor
from spellbook_core.mtg.inventory_import import InventoryImportInput, InventoryImportSummary
from spellbook_core.mtg.inventory_query import validate_revision
from spellbook_core.mtg.models import CardDocument
from spellbook_core.validation import (
    MISSING,
    VALID_CONDITIONS,
    VALID_FINISHES,
    InventorySource,
    assert_bounded_text,
    assert_condition,
    assert_finish,
    assert_uuid,
    js_utf8,
    normalize_quantity,
    positive_quantity,
)


class AddOperation(TypedDict):
    op: Literal["add"]
    catalogCardId: str
    finish: str
    condition: str
    quantity: int
    notes: NotRequired[str]
    notesRevision: NotRequired[str]


class PatchOperation(TypedDict):
    op: Literal["patch"]
    entryId: str
    floor: Literal[0, 1]
    quantity: NotRequired[int]
    delta: NotRequired[int]
    notes: NotRequired[str]
    notesRevision: NotRequired[str]


class RemoveOperation(TypedDict):
    op: Literal["remove"]
    entryId: str
    expectedQuantity: NotRequired[int]


class CreateGroupOperation(TypedDict):
    op: Literal["group-create"]
    name: str


class RenameGroupOperation(TypedDict):
    op: Literal["group-rename"]
    groupId: str
    name: str


class DeleteGroupOperation(TypedDict):
    op: Literal["group-delete"]
    groupId: str


class MembershipOperation(TypedDict):
    op: Literal["memberships"]
    entryId: str
    groupIds: list[str]


class ReorderOperation(TypedDict):
    op: Literal["reorder"]
    entryId: str
    position: int


type Operation = (
    AddOperation
    | PatchOperation
    | RemoveOperation
    | CreateGroupOperation
    | RenameGroupOperation
    | DeleteGroupOperation
    | MembershipOperation
    | ReorderOperation
)


class InventoryChange(TypedDict):
    entryId: str
    catalogCardId: str
    finish: str
    condition: str
    quantity: int
    delta: int
    notesRevision: str


class InventoryGroup(TypedDict):
    groupId: str
    name: NotRequired[str]


class InventoryMembership(TypedDict):
    entryId: str
    groupIds: list[str]


_ImportAcknowledgement = TypedDict(
    "_ImportAcknowledgement", {"import": NotRequired[InventoryImportSummary]}
)


class InventoryAcknowledgement(_ImportAcknowledgement):
    requestId: str
    inventoryId: str | None
    revision: str
    changes: list[InventoryChange]
    removedEntryIds: list[str]
    groups: list[InventoryGroup]
    removedGroupIds: list[str]
    memberships: list[InventoryMembership]


@dataclass(frozen=True, slots=True)
class InventoryIntent:
    request_id: str
    source: InventorySource
    operations: tuple[Operation, ...]
    import_input: InventoryImportInput | None = None


@dataclass(frozen=True, slots=True)
class PreparedInventoryMutation:
    actor: Actor
    account_id: str
    input: InventoryIntent
    hash: str
    printings: dict[str, CardDocument]
    import_summary: InventoryImportSummary | None = None


@dataclass(frozen=True, slots=True)
class RecordedInventoryMutation:
    acknowledgement: InventoryAcknowledgement


def _record(value: object) -> dict[str, object]:
    if not isinstance(value, dict):
        raise ValidationError("Invalid Inventory operation")
    return cast(dict[str, object], value)


def normalize_add(value: object) -> AddOperation:
    """Normalize the actual add intent, retaining only fields included in its hash."""
    item = _record(value)
    identifier = item.get("catalogCardId", MISSING)
    if identifier is MISSING or identifier is None:
        identifier = _record(item.get("card", MISSING)).get("catalogCardId", MISSING)
    operation: AddOperation = {
        "op": "add",
        "catalogCardId": assert_uuid(identifier, "catalogCardId"),
        "finish": assert_finish(item.get("finish", MISSING)),
        "condition": assert_condition(item.get("condition", MISSING)),
        "quantity": positive_quantity(item.get("quantity", MISSING)),
    }
    note = _notes(item)
    if "notes" in note:
        operation["notes"] = note["notes"]
    if "notesRevision" in note:
        operation["notesRevision"] = note["notesRevision"]
    return operation


def _notes(item: dict[str, object]) -> dict[str, str]:
    if "notes" not in item:
        return {}
    result = {"notes": assert_bounded_text(item["notes"], "notes", 4000)}
    if item.get("notesRevision", MISSING) is not MISSING:
        revision = assert_bounded_text(item["notesRevision"], "notesRevision", 20)
        if not re.fullmatch(r"0|[1-9][0-9]*", revision):
            raise ValidationError("Invalid Notes revision")
        result["notesRevision"] = revision
    return result


def normalize_patch(value: object, floor: Literal[0, 1] = 1) -> PatchOperation:
    item = _record(value)
    entry_id = assert_uuid(item.get("entryId", MISSING), "entryId")
    has_quantity = item.get("quantity", MISSING) is not MISSING
    has_delta = item.get("delta", MISSING) is not MISSING
    if has_quantity and has_delta:
        raise ValidationError("Supply quantity or delta, not both")
    if not has_quantity and not has_delta and "notes" not in item:
        raise ValidationError("Supply a changed field")
    delta = normalize_quantity(item["delta"]) if has_delta else None
    if delta == 0:
        raise ValidationError("Delta must not be zero")
    operation: PatchOperation = {"op": "patch", "entryId": entry_id, "floor": floor}
    if has_quantity:
        operation["quantity"] = normalize_quantity(item["quantity"])
    if delta is not None:
        operation["delta"] = delta
    note = _notes(item)
    if "notes" in note:
        operation["notes"] = note["notes"]
    if "notesRevision" in note:
        operation["notesRevision"] = note["notesRevision"]
    return operation


def normalize_bulk_operation(value: object) -> Operation:
    item = _record(value)
    if item.get("op") == "add":
        return normalize_add(item)
    entry_id = assert_uuid(_record(item.get("target", MISSING)).get("entryId", MISSING), "entryId")
    if item.get("op") == "remove":
        return {"op": "remove", "entryId": entry_id}
    if item.get("op") == "decrement":
        return normalize_patch(
            {
                **item,
                "entryId": entry_id,
                "quantity": MISSING,
                "delta": -positive_quantity(item.get("quantity", MISSING)),
            },
            0,
        )
    if item.get("op") == "set":
        return normalize_patch({**item, "entryId": entry_id}, 0)
    raise ValidationError("Unsupported Inventory operation")


def _sql_text(value: str) -> str:
    # Node's PostgreSQL driver encodes isolated UTF-16 surrogates as U+FFFD.
    return js_utf8(value).decode("utf-8")


def read_inventory_acknowledgement(value: object, request_id: str) -> InventoryAcknowledgement:
    """Check a stored current receipt without changing its original contents."""
    if (
        not isinstance(value, dict)
        or value.get("requestId") != request_id
        or "inventoryId" not in value
        or (value["inventoryId"] is not None and not isinstance(value["inventoryId"], str))
        or not isinstance(value.get("revision"), str)
    ):
        raise RequestConflictError()
    try:
        validate_revision(value["revision"])
    except ValidationError:
        raise RequestConflictError() from None
    changes, groups, memberships = (
        value.get("changes"),
        value.get("groups"),
        value.get("memberships"),
    )
    if (
        not isinstance(changes, list)
        or not isinstance(groups, list)
        or not isinstance(memberships, list)
    ):
        raise RequestConflictError()
    for change in changes:
        if (
            not isinstance(change, dict)
            or not all(
                isinstance(change.get(key), str)
                for key in ("entryId", "catalogCardId", "finish", "condition", "notesRevision")
            )
            or change["finish"] not in VALID_FINISHES
            or change["condition"] not in VALID_CONDITIONS
            or type(change.get("quantity")) is not int
            or change["quantity"] < 0
            or type(change.get("delta")) is not int
        ):
            raise RequestConflictError()
        try:
            validate_revision(change["notesRevision"])
            normalize_quantity(change["quantity"])
        except ValidationError:
            raise RequestConflictError() from None
    for group in groups:
        if (
            not isinstance(group, dict)
            or not isinstance(group.get("groupId"), str)
            or ("name" in group and not isinstance(group["name"], str))
        ):
            raise RequestConflictError()
    for membership in memberships:
        if (
            not isinstance(membership, dict)
            or not isinstance(membership.get("entryId"), str)
            or not isinstance(membership.get("groupIds"), list)
            or not all(isinstance(identifier, str) for identifier in membership["groupIds"])
        ):
            raise RequestConflictError()
    for key in ("removedEntryIds", "removedGroupIds"):
        identifiers = value.get(key)
        if not isinstance(identifiers, list) or not all(
            isinstance(identifier, str) for identifier in identifiers
        ):
            raise RequestConflictError()
    if "import" in value:
        summary = value["import"]
        if not isinstance(summary, dict) or not all(
            type(summary.get(key)) is int
            for key in ("resolvedCount", "unresolvedCount", "ambiguousCount")
        ):
            raise RequestConflictError()
    return cast(InventoryAcknowledgement, value)
