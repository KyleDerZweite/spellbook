# Domain Glossary

Spellbook describes MTG catalog identities, owned cards, deck requirements, physical storage, and
scan review in one shared vocabulary.

## Profile and Identity

**Profile card**: A user-designed digital card representing an account, with chosen artwork and text
that may include current account metrics. _Avoid_: Canonical card, printing, inventory entry.

**KPI placeholder**: A named marker in profile-card text that refers to a current measured account
value rather than a fixed user-written number. _Avoid_: Rank, historical trend, completed-set claim.

**Canonical card**: A Magic: The Gathering identity shared across printings, identified by
Scryfall's `oracle_id` and recorded as `canonicalCardId` in inventory and deck entries. _Avoid_:
Catalog card, printing, owned card.

**Printing**: A particular Scryfall record identified by its `id` and recorded as `catalogCardId` in
inventory and deck entries. Its identity includes its set, collector number, and language. _Avoid_:
Canonical card, inventory entry.

**Catalog**: The shared reference data for canonical cards and their printings, independent of any
account's ownership. _Avoid_: Inventory, collection.

**Catalog generation**: A complete transformed catalog snapshot from one Scryfall bulk source. The
active generation is the published snapshot used for current catalog lookups. _Avoid_: Inventory
version, search session.

## Inventory and Storage

**Inventory**: An account's ledger of owned physical MTG cards, represented by grouped inventory
entries. _Avoid_: Collection as a separate domain object, deck.

**Inventory group**: A named selection of inventory entries within one inventory. An entry can
belong to multiple groups, and all its copies share that membership. _Avoid_: Deck, physical
location, scan batch, owned quantity.

**Box (virtual Inventory group)**: A named selection of whole entries with overlapping membership.
It does not allocate copies to a physical location and must not be confused with a Physical box.
_Avoid_: Physical box allocation, copy location, separate ownership.

**Physical box**: An account-owned real storage container with a stable identity independent of its
sorter slot. Spellbook records its name, optional sort condition, and the quantity of each Inventory
entry allocated to it. _Avoid_: Virtual Inventory group, display position, Inventory entry.

**Unallocated quantity**: The derived portion of an owned Inventory entry not assigned to a known
Physical box. It is not a new owned copy or proof of its current physical location. _Avoid_: Missing
Inventory, automatically available source.

**Group membership**: An association between an inventory entry and an inventory group, without
changing ownership. _Avoid_: Deck entry, copy allocation, physical reservation.

**Inventory entry**: A quantity of one printing with one finish and condition in an account's
inventory. It represents interchangeable copies rather than individually identified physical cards.
_Avoid_: Printing, physical copy.

**Physical copy**: One physical MTG card, potentially sharing its printing, finish, and condition
with other copies. Individual copy identifiers are not part of the current inventory model. _Avoid_:
Inventory entry, printing.

**Finish**: An inventory entry's recorded surface treatment, currently `nonfoil` or `foil`. _Avoid_:
Printing, condition.

**Condition**: An inventory entry's recorded physical grade: `NM`, `LP`, `MP`, `HP`, or `DMG`.
_Avoid_: Finish, availability.

**Display position**: An inventory entry's stored ordering value (`spellbookPosition` in code). It
is not a physical binder, box, or tray location. _Avoid_: Physical location, copy identifier.

## Valuation and History

**Reference price**: A source's dated market measure for a printing and finish in a stated currency.
It is an estimate reference, not the owner's purchase cost or a guaranteed sale amount. _Avoid_:
Acquisition cost, sale proceeds, exact condition price.

**Market value estimate**: The sum of eligible reference values for specified card quantities, with
unknown quantities shown as incomplete coverage. _Avoid_: Purchase cost, sale proceeds, profit.

**Price coverage**: The quantities for which an eligible market reference is known, distinguished
from quantities with an unknown reference. _Avoid_: Ownership coverage, complete value when some
quantities are unknown.

**Personal Inventory history**: An account's dated record of aggregate held card quantities and
their captured market reference evidence. _Avoid_: Public source history, acquisition ledger,
current holdings.

**Public source history**: Dated market observations for printings and finishes, independent of any
account's holdings. _Avoid_: Personal Inventory history, sale history.

**Captured reference evidence**: The selected market reference and its source, measure, date, and
printing/finish match retained with a personal history observation. _Avoid_: Today's reference
relabeled as historical, purchase evidence.

## Decks and Availability

**Deck**: An account-owned named decklist with a format, description, and deck entries. It expresses
card requirements without establishing ownership or physical assignment. _Avoid_: Inventory,
assembled physical deck, reference deck.

**Reference deck**: A shared, account-independent decklist indexed from an external or local deck
source (such as a metagame feed) for browsing and discovery against an account's inventory. Copying
a reference deck creates a separate account-owned Deck. _Avoid_: Deck, Catalog, Inventory.

**Assembled deck**: An account-owned Deck marked as currently built in physical form. Spellbook
virtually claims its required quantities across the owner's Inventory to distinguish free copies
from copies currently in use. _Avoid_: Physical box allocation, Inventory group, Deck entry.

**Deck entry**: A required quantity of one printing in one deck role. _Avoid_: Owned card, inventory
entry.

**Deck role**: A deck entry's section: `main`, `sideboard`, `commander`, or `companion`. _Avoid_:
Physical location, card type.

**Deck type group**: A presentation group of Main entries sharing an actual card type. _Avoid_: Deck
role, Inventory group.

**Deck Token**: A per-Deck Token printing with a suggested quantity, source Deck entries, and a
signed user adjustment. Independent of Deck requirements and Inventory ownership. _Avoid_: Deck
entry, Inventory entry.

**Deck availability**: A comparison of one deck's required quantities with its owner's inventory,
allocating exact printing matches before alternate printings. _Avoid_: Legality, physical
reservation.

**Exact printing match**: An owned copy whose printing identifier matches the printing required by a
deck entry. _Avoid_: Same name, same canonical card.

**Alternate printing**: A printing with the same canonical card identifier as the requested printing
but a different printing identifier. _Avoid_: Similar card, substitute card.

**Missing quantity**: The required quantity left after allocating eligible owned copies across the
entries of one deck. _Avoid_: Not legal, unowned printing.

**Import preview**: The parsed and resolved interpretation of submitted import text before
commitment, retaining ambiguous, unresolved, and malformed lines for review. _Avoid_: Saved deck,
completed import.

## Scan and Cardstation

**Scan session**: An account-owned grouping of scan artifacts and their review lifecycle. _Avoid_:
Physical sorting job, ownership record.

**Scan artifact**: A stored recognition-metadata record and candidate list within a scan session.
The original uploaded image is processed only in memory and is not retained. _Avoid_: Physical copy,
inventory entry, saved image.

**Recognition candidate**: A proposed printing match for a captured card, with optional evidence
such as a score or recognized text. It is not confirmation of ownership or physical placement.
_Avoid_: Confirmed import, physical copy identifier.

**Scan review item**: A reviewed printing selection associated with a scan artifact, including
quantity, finish, and condition. _Avoid_: Recognition candidate, inventory entry.

**Confirmed import**: Explicit acceptance of reviewed scan selections for addition to owned
inventory. This confirmation does not establish a physical location. _Avoid_: Recognition result,
deck import, output placement.

**Sorter**: A physical machine that routes presented MTG cards into configured output destinations.
_Avoid_: Backend, scan worker, Inventory.

**Offline sorting**: Cardstation's anonymous local sorting mode for mixed stacks without persisted
card-level results or account inventory changes. _Avoid_: Scan session, new-ownership import.

**Inventory intake**: Deferred authenticated Cardstation mode for a stack declared to contain only
new physical cards. Reviewed accepted copies add to owned Inventory. _Avoid_: Re-sorting, physical
relocation.

**Online sorting**: Deferred authenticated mode for relocating already owned quantities between
Physical boxes without adding to total ownership. _Avoid_: Inventory intake, automatic ownership
increase.

**Sort filter preset**: Saved rule for classifying presented cards and mapping recognized values to
physical output slots. _Avoid_: Inventory search filter, ownership.

**Box QR marker**: A printable label identifying a Physical box by format version and stable UUID.
Account authorization governs lookup. _Avoid_: QR login token.

**Deck assembly**: Physical selection of required cards from a fed stack for one fixed decklist.
_Avoid_: Deck editing, deck availability.
