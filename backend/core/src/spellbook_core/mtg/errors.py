"""MTG application failures mapped at the HTTP boundary."""

from spellbook_core.errors import ValidationError

from .models import DescriptionLatest, NotesLatest


class CatalogPrintingNotFoundError(ValidationError):
    def __init__(self) -> None:
        super().__init__("Catalog printing not found")


class InventoryNotFoundError(ValidationError):
    kind_of_failure = "NotFound"


class InventoryGroupNotFoundError(InventoryNotFoundError):
    kind_of_failure = "GroupNotFound"

    def __init__(self) -> None:
        super().__init__("Inventory group not found")


class InventoryGroupNameError(ValidationError):
    kind_of_failure = "GroupNameInvalid"

    def __init__(self) -> None:
        super().__init__("Group name must contain 1 to 64 characters")


class InventoryGroupConflictError(ValidationError):
    kind_of_failure = "GroupDuplicate"

    def __init__(self) -> None:
        super().__init__("A group with this name already exists")


class InventoryQuantityChangedError(ValidationError):
    kind_of_failure = "QuantityChanged"

    def __init__(self, latest_quantity: int | None):
        self.latest_quantity = latest_quantity
        super().__init__("This entry changed. Review its quantity before removing it.")


class NotesConflictError(ValidationError):
    kind_of_failure = "NotesConflict"

    def __init__(self, latest: NotesLatest):
        self.latest = latest.copy()
        super().__init__(
            "Notes changed. Your draft has been retained. "
            "Review the latest saved Notes before retrying."
        )


class DescriptionConflictError(ValidationError):
    kind_of_failure = "DescriptionConflict"

    def __init__(self, latest: DescriptionLatest):
        self.latest = latest.copy()
        super().__init__(
            "Description changed. Your draft has been retained. "
            "Review the latest saved description before retrying."
        )


class DeckNotFoundError(ValidationError):
    kind_of_failure = "NotFound"

    def __init__(self) -> None:
        super().__init__("Deck or entry not found")


class InventoryCountError(Exception):
    kind = "InvalidInventoryCount"

    def __init__(self) -> None:
        super().__init__("Inventory totals cannot be represented exactly.")


class PhysicalBoxNotFoundError(ValidationError):
    kind_of_failure = "NotFound"

    def __init__(self, message: str = "Physical Box not found") -> None:
        super().__init__(message)


class AllocationConflictError(ValidationError):
    kind_of_failure = "AllocationConflict"

    def __init__(self, message: str, allocated_quantity: int, requested_quantity: int) -> None:
        self.allocated_quantity = allocated_quantity
        self.requested_quantity = requested_quantity
        super().__init__(message)
