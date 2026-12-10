"""Closed Cardstation relay models, mirroring contracts/src/cardstation-relay.ts."""

from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from spellbook_core.errors import ValidationError
from spellbook_core.mtg.cardstation_sort_rule import parse_sort_predicates

_CONFIG = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False, frozen=True)

Slot = Annotated[int, Field(ge=1, le=8)]
Count = Annotated[int, Field(ge=0)]
Text = Annotated[str, Field(max_length=200)]
Timestamp = Annotated[str, Field(min_length=1, max_length=40)]


class SortRule(BaseModel):
    model_config = _CONFIG
    when: list[dict[str, object]]
    slot: Slot

    @field_validator("when", mode="before")
    @classmethod
    def _predicates(cls, value: object) -> object:
        try:
            return parse_sort_predicates(value)
        except ValidationError as cause:
            raise ValueError(str(cause)) from None


class CardstationSortRuleV1(BaseModel):
    """Same acceptance as parseCardstationSortRule in the contracts package."""

    model_config = _CONFIG
    dsl: Literal["spellbook.cardstation.sort"]
    version: Literal[1]
    name: Annotated[str, Field(min_length=1, max_length=100)]
    rules: Annotated[list[SortRule], Field(max_length=64)]
    fallbackSlot: Slot

    @model_validator(mode="after")
    def _name(self) -> Self:
        if not self.name.strip():
            raise ValueError("Invalid Sort DSL name")
        return self


class CardstationSlotSnapshot(BaseModel):
    model_config = _CONFIG
    slot: Slot
    label: Text
    boxId: Text | None
    boxName: Text | None
    cardCount: Count
    available: bool
    stale: bool
    observedAt: Timestamp | None


class CardstationJobSnapshot(BaseModel):
    model_config = _CONFIG
    jobId: Text | None
    status: Literal["idle", "running", "paused", "stopping", "error"]
    ruleName: Text | None
    processedCount: Count
    error: Text | None


class CardstationDeviceSnapshot(BaseModel):
    model_config = _CONFIG
    revision: Count
    phase: Annotated[str, Field(min_length=1, max_length=32)]
    positionKnown: bool
    simulation: bool
    controlsEnabled: bool
    slots: Annotated[list[CardstationSlotSnapshot], Field(max_length=8)]
    activeRule: CardstationSortRuleV1 | None
    job: CardstationJobSnapshot | None
    updatedAt: Timestamp

    @model_validator(mode="after")
    def _unique_slots(self) -> Self:
        if len({item.slot for item in self.slots}) != len(self.slots):
            raise ValueError("Repeated Cardstation slot")
        return self


CommandType = Literal["set_sort_rule", "start", "pause", "stop"]


class CardstationCommandRequest(BaseModel):
    model_config = _CONFIG
    type: CommandType
    rule: CardstationSortRuleV1 | None = None

    @model_validator(mode="after")
    def _rule(self) -> Self:
        if self.type == "set_sort_rule":
            if self.rule is None:
                raise ValueError("A rule is required for set_sort_rule")
        elif "rule" in self.model_fields_set:
            raise ValueError("rule is forbidden unless type is set_sort_rule")
        return self


class SnapshotMessage(BaseModel):
    model_config = _CONFIG
    type: Literal["snapshot"]
    snapshot: CardstationDeviceSnapshot


class CommandResultMessage(BaseModel):
    model_config = _CONFIG
    type: Literal["command_result"]
    commandId: Annotated[str, Field(min_length=1, max_length=64)]
    status: Literal["accepted", "rejected"]
    reason: Text | None = None
    revision: Count | None = None


class PingMessage(BaseModel):
    model_config = _CONFIG
    type: Literal["ping"]


DeviceMessage = Annotated[
    SnapshotMessage | CommandResultMessage | PingMessage, Field(discriminator="type")
]
