# Cardstation filter and physical Box label interface

- Status: Physical Box preview interface and manual quantity allocation implemented; online sorting
  proposed
- Last Reviewed: 2026-12-02
- Source of Truth: accepted Cardstation modes in
  [ADR-0030](../decisions/0030-cardstation-physical-storage.md), current Inventory group behavior,
  [OpenAPI](../../contracts/openapi.json), and the accepted preview scope in
  [Spellbook #197](https://github.com/KyleDerZweite/spellbook/issues/197)
- Update Triggers:
  - Offline filter editor and actual output-slot count
  - Physical Box registration, quantity allocation and authorization
  - Sort rule and device-slot binding, versioning and conflict handling
  - QR identity payload, printable label and camera/sensor evidence
  - Deferred UI/API implementation decisions
- Related Docs:
  - [Sorter integration](./card-robot.md)
  - [Inventory groups](../product/card-grouping.md)
  - [Product specification](../product/specification.md)
  - [Domain glossary](../../GLOSSARY.md)
  - [QR Auth](../architecture/auth.md)
  - [Cardstation ADR-0001](https://github.com/KyleDerZweite/spellbook-cardstation/blob/main/docs/adr/0001-offline-first-operating-modes.md)

Spellbook owns the account's Physical Box registry, printable labels and manual quantity allocation.
Cardstation owns the local offline editor, slot confirmation and preview. Online sorting and
reconciliation are deferred.

## Current UI and strict separation

| User-facing concept                    | Currently available                                              | Proposed later responsibility                                       |
| -------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Boxes** in Inventory                 | Virtual, overlapping groups of whole entries                     | Keep unchanged and separately named                                 |
| **Physical Boxes** / storage locations | Registry, sort conditions, SVG labels, manual quantity moves     | Machine-confirmed relocation and reconciliation                     |
| **Sort filters**                       | Inventory/Catalog search filters exist, but are query predicates | Device-executable rule snapshots with explicit slot mapping         |
| **QR sign-in**                         | Short-lived, one-use credential for authentication               | Never reuse as physical Box identification                          |
| **Scan review**                        | Authenticated upload, result and explicit new-inventory commit   | Reuse review concepts for new-only intake, not as location transfer |

The Inventory `?view=groups` query, Group IDs, multi-memberships and existing Box CRUD **must not**
change meaning. A proposed UI may eventually link a group to a physical Box for navigation, but that
link does not allocate copies or make the group's apparent count a physical count.

## Phase 1: local offline filter editor

The Cardstation's local UI starts with one deterministic, network-independent sorting workflow.
Spellbook's later filter editor must emit the **same versioned data-only JSON DSL** defined by
[the canonical Sort Rule v1](https://github.com/KyleDerZweite/spellbook/pull/352) in
`contracts/schemas/cardstation-sort-rule.v1.schema.json`. The
[Cardstation Python interpreter](https://github.com/KyleDerZweite/spellbook-cardstation/pull/31)
consumes identical fixtures and never needs Spellbook for an offline job.

1. Select **Offline sorting** without Account login.
2. Choose only fields the installed local Recognition can reliably return. `printedColor` is a
   proposed first feature, not Commander color identity.
3. Map ordered predicates to actual numbered output slots 1 through 8. Reserve an accessible
   Reject/Fallback slot among those eight; no ninth slot exists.
4. Preview first-match priority and AND conditions. Missing or unreliable observations always use
   Reject, even when some other fields are known.
5. Validate the full rule and machine capabilities, then freeze a snapshot for the run. Editing a
   preset cannot change a running machine job.
6. Save only presets and hardware configuration locally, never images, recognized cards, run history
   or Account data.

The canonical v1 example is:

```json
{
  "dsl": "spellbook.cardstation.sort",
  "version": 1,
  "name": "Printed color",
  "rules": [
    { "when": [{ "field": "printedColor", "oneOf": ["white"] }], "slot": 1 },
    { "when": [{ "field": "printedColor", "oneOf": ["blue"] }], "slot": 2 }
  ],
  "fallbackSlot": 8
}
```

The DSL also defines `rarity` and `setCode` for future compatible editors, but device capability
validation must prevent using unsupported classifier output. Unknown fields, unsupported versions
and arbitrary executable code are rejected. Neither a preview nor a JSON match proves that a
physical output occurred. This shared configuration format is **not yet** an authenticated API, an
editor UI, a physical Box assignment or an Inventory operation.

## Physical Box registry for preview

In **Settings > Physical Boxes**, an account owner can list and create Boxes, rename them, set or
clear their sort conditions, and download printable SVG labels. Spellbook assigns an immutable UUID
on creation and trims the name to 1 to 64 characters. A Box belongs to one account. Its identity is
independent of the sort condition and the Cardstation slot.

`GET /api/v1/mtg/physical-boxes/{boxId}` returns:

```json
{
  "id": "6f107d8b-8f65-4f4e-9834-70b5d4b86612",
  "name": "Blue cards",
  "condition": [{ "field": "printedColor", "oneOf": ["blue"] }]
}
```

`condition` is `null` when unset. A condition uses one to three
[Sort Rule v1 predicates](./cardstation-sort-rule-v1.md#document). Fields are unique and joined with
AND. Each predicate matches any of its `oneOf` values. The Box condition ends at the predicate list.
Cardstation resolves each label with its linked bearer session, confirms the slot with the operator
and adds an explicit Reject destination. Conflicts require explicit ordering or a revised mapping
before preview.

The lookup accepts same-account sessions, including linked device bearer sessions. Missing and
foreign UUIDs receive the same 404. An account owner's session can also list Boxes with
`GET /api/v1/mtg/physical-boxes`, create one with `POST`, and update it with
`PATCH /api/v1/mtg/physical-boxes/{boxId}`.

```json
{ "name": "Blue cards", "requestId": "efe8899c-ef69-44d8-b07c-021a87631c61" }
```

Retrying the same name and request UUID under the same account returns the original creation result.
Changing the name with the same request UUID returns 409. PATCH accepts `name`, `condition`, or
both. An explicit `null` clears the condition and omitted fields retain their values. Registry
responses use `Cache-Control: private, no-store`.

### QR payload

The printable SVG encodes exactly `sbx:1:<canonical lowercase uuid>`, for example:

```text
sbx:1:6f107d8b-8f65-4f4e-9834-70b5d4b86612
```

Renaming a Box or changing its condition leaves the QR payload unchanged. The label shows the name
and a short ID. The QR payload carries the format version and Box ID. It grants no access and
provides no evidence of physical presence, capacity, contents or placement. Authentication uses the
separate linked-device session flow.

### Quantity allocation and manual relocation

Allocation references the Inventory entry, which already owns Printing, Finish and Condition, rather
than individual Physical Copy IDs. For each Inventory entry:

```text
owned_quantity = unallocated_quantity + sum(allocated_quantity_by_physical_box)
```

Spellbook stores only positive per-Box rows and derives `unallocated_quantity`. Existing entries
start fully unallocated. Inventory **Boxes** (groups) are unaffected. An owner moves copies with
`POST /api/v1/mtg/physical-boxes/relocations`:

```json
{
  "requestId": "efe8899c-ef69-44d8-b07c-021a87631c61",
  "entryId": "8c0b8a4e-1d1f-4c38-9a8e-3f0e5d6c7b21",
  "fromBoxId": null,
  "toBoxId": "6f107d8b-8f65-4f4e-9834-70b5d4b86612",
  "quantity": 2
}
```

A `null` or omitted `fromBoxId` assigns unallocated copies, and a `null` or omitted `toBoxId`
unallocates them. The two must differ. A move never changes the owned quantity. Moving the last copy
out of a Box deletes its row. Requesting more than the source holds returns 409 `AllocationConflict`
with `allocatedQuantity` (the copies available at the source) and `requestedQuantity`. The response
carries the updated entry summary. Spellbook stores one receipt per account and `requestId`: the
same payload replays the original acknowledgement, and a different payload returns 409
`RequestConflict`.

`GET /api/v1/mtg/inventory/{entryId}/physical-allocations` returns `ownedQuantity`,
`allocatedQuantity`, `unallocatedQuantity` and the per-Box rows.
`GET /api/v1/mtg/physical-boxes/{boxId}/contents` lists the entries allocated to one Box. Both are
owner-only, return the same 404 for missing and foreign IDs, and use
`Cache-Control: private, no-store`. Linked device sessions receive 403.

Removing an Inventory entry deletes the entry and cascades its allocations. This applies to
`remove`, to setting or patching quantity to zero or less, and to a bulk `decrement` that reaches or
overshoots zero. Reducing quantity to a positive number below the allocated total, including by a
bulk `decrement`, returns 409 `AllocationConflict` with `allocatedQuantity` and `requestedQuantity`
until the owner unallocates or relocates enough copies. Allocation and Inventory writes serialize on
the account's profile row.

The Inventory entry page shows a **Physical Storage** section with the summary, the current Boxes
and a move form. **Settings > Physical Boxes** can expand a Box to list its contents with links to
each entry. The shared Demo keeps only its local registry and has no allocations.

Future online sorting must preserve the same invariant. If the source is unknown, the system asks
for clarification or uses an explicitly reconciled unallocated source; it must not quietly subtract
from an arbitrary Box. Box candidate matching around 90% is only a **prompt** and must consider
partial stacks and competing Boxes.

## Screen states and acceptance

| Screen                     | Draft / success                                                 | Uncertain / blocked behavior                                                      |
| -------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Offline rule editor        | Dirty draft, preview, validated snapshot, running read-only     | Unknown classifier value routes to configured fallback; missing slot blocks Start |
| Physical Box directory     | Create, rename, set or clear condition, and print an SVG label  | Account mismatch denied without revealing metadata                                |
| Physical Box contents      | Allocated entries and total, linked to each entry               | Missing or foreign Box shows no contents                                          |
| Entry Physical Storage     | Owned, allocated and unallocated counts; manual move form       | Over-allocation and reused request IDs show a conflict without changing counts    |
| Reconciliation (future)    | Last reconciled observation                                     | Show stale, unknown or unresolved counts separately                               |
| Job setup (future)         | Select existing box IDs and saved preset, inspect rule snapshot | Missing/ambiguous QR or moved Box requires operator attention                     |
| Completion/review (future) | Explicit confirmed relocation and unchanged Inventory total     | Jam, duplicate event, uncertain source or output cannot commit silently           |

The Spellbook registry has English and German UI. Cardstation preview uses its local UI for slot
confirmation and rules.

## Delivery boundary

- **Now:** Cardstation local offline rule/slot draft and physical sorting, owned by
  [Cardstation #26](https://github.com/KyleDerZweite/spellbook-cardstation/issues/26) and
  [local web issue #5](https://github.com/KyleDerZweite/spellbook-cardstation/issues/5).
- **Later:** New-card intake under
  [Cardstation #27](https://github.com/KyleDerZweite/spellbook-cardstation/issues/27).
- **Preview:** Physical Box registry, conditions, labels and account-scoped lookup under
  [Spellbook #197](https://github.com/KyleDerZweite/spellbook/issues/197). Preview does not actuate.
- **Now:** Manual per-Box quantities and relocation under
  [Spellbook #196](https://github.com/KyleDerZweite/spellbook/issues/196).
- **Later:** Machine-driven online relocation under
  [Cardstation #28](https://github.com/KyleDerZweite/spellbook-cardstation/issues/28) and existing
  Spellbook issues [#199](https://github.com/KyleDerZweite/spellbook/issues/199),
  [#200](https://github.com/KyleDerZweite/spellbook/issues/200) and
  [#201](https://github.com/KyleDerZweite/spellbook/issues/201).
