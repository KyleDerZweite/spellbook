# Spellbook product specification

- Status: Canonical
- Last Reviewed: 2026-12-02
- Source of Truth: application code, tests, accepted product requirements
- Update Triggers:
  - Account and platform behavior:
    - Account access, preferences and browser website language selection.
    - Independent API/web ownership, versioned MTG routes and module ownership.
    - Supported platforms, client feature parity and release acceptance.
    - Mobile installation, responsive workspace navigation, PWA/QR delivery and pending
      browser/Android acceptance.
  - Dashboard and value:
    - Dashboard summaries, selected layout and compact Deck cards.
    - Daily metric cards, direct detail links and personal History previews.
    - Market reference values, Inventory history and native Demo evaluation.
  - Shared Demo actions, reset and sign-out behavior.
  - Catalog, Inventory and Decks:
    - Catalog identity, Inventory and Deck behavior, and import formats.
    - Deck export formats, missing-cards wants-list export and DIN A4 card sheet options.
    - Deck Library ownership filters and views, SuperBrew Reference deck discovery and managed
      Category removal.
    - Inventory metadata shortcuts, compact read-only rows, UTC New badges and CSV export.
    - Bounded Inventory loading, scaling evidence and API contracts.
    - Continuous Lazy browsing, Card dialogs and selected versus implemented read limits.
  - Scan and physical integration:
    - Scan capability, priorities and physical-card integration requirements.
    - Local recognition and client responsibilities.
    - Browser scanning and phone computation-host evaluation.
  - Linked device sessions for QR device sign-in
- Related Docs:
  - [Domain model](../../GLOSSARY.md)
  - [Routes](./routing-and-games.md)
  - [UI direction](./ui-design-direction.md)
  - [Value tracking](./value-tracking.md)
  - [System architecture](../architecture/system-overview.md)
  - [Authentication](../architecture/auth.md)
  - [Mobile and scan](../architecture/mobile-and-scan.md)
  - [Deployment](../operations/deployment.md)
  - [Card scanner and sorter](../integrations/card-robot.md)
  - [Product index](./README.md)
  - [Application contract](../architecture/application-contract.md)
  - [ADR-0023](../decisions/0023-local-recognition-in-scanner-clients.md)

Spellbook is an open-source MTG inventory and deck builder for private accounts on a self-hosted
instance. Visitors can search the local catalog and inspect printings without an account. Signed-in
users record owned printings, edit decklists, and compare deck requirements with inventory. Hosted
operation uses the same account boundaries and runtime services.

This document owns product requirements and implementation status. The glossary owns terminology.
Architecture documents own internal implementation details, and operations documents own
installation and recovery steps. Requirements marked planned are not shipped capabilities.

## Scope and users

The primary users are collectors maintaining a private owned-card ledger, players building decks
from their inventory, and developers importing or automating that work. MTG is the only supported
game. Existing game fields and the versioned API's `mtg` segment do not establish support for other
games.

The core workflow is to find a printing, record its owned quantity, build or import a deck, inspect
exact and alternate printing availability, edit the deck, and export it. Inventory ownership and
deck requirements remain separate throughout this workflow.

Public deck sharing, social feeds, collaborative editing, AI deck recommendations and gameplay
simulation remain outside this pass. Marketplace account connections are outside this pass.
Acquisition-cost tracking is removed from selected scope; personal Inventory value history is
implemented. Current Scryfall references and supplied product links are described in
[value tracking](./value-tracking.md#current-reference-presentation). Value-only reporting is
described below. The accepted PWA/QR delivery extends this same web application; independent Expo
delivery for iOS and Android is planned under the
[implementation contract](../architecture/independent-applications.md). A separate future play
application may consume catalog and deck data.

The accepted pass covers clearer frontend/backend modules, shared app-ready contracts, online-first
saved-state sync, UI consolidation, bounded Inventory loading and external marketplace links.
Workspace/application foundations, Account/Profile/Dashboard, bounded Inventory reads and retry-safe
mutations, Deck backend/shared UI, Scan contracts, SavedState transport and mounted consumers are
implemented. Current Scryfall and optional Cardmarket/MTGJSON references, supplied product links and
bounded public source history are implemented. Rendered acceptance and deployment remain separate
evidence.

Kyle changed value tracking to market reference values and personal Inventory history only on
2026-10-07. [Value tracking](./value-tracking.md) owns current coverage, implemented account
summaries, daily history and selected-Deck estimates;
[ADR-0020](../decisions/0020-value-only-inventory-history.md) records removal of purchase-cost
accounting. The former Costs slice remains excluded;
[ADR-0022](../decisions/0022-daily-value-observation-checkpoints.md) defines the implemented
replacement. The earlier nineteen-slice Q56 approval does not establish readiness for superseded
costs or history dependencies. [Valuation](../architecture/valuation.md) owns implemented reference
mechanics and the implemented private history boundary.

Bounded Deck Library reads are implemented. Physical locations and sorter integration, automatic
scan recognition and gameplay remain later work. Native Android implementation and acceptance are
tracked separately in the
[design handoff](./mobile-app-exploration.md#native-implementation-handoff). Preserve existing
workflows and ownership. The [application contract](../architecture/application-contract.md) owns
the reviewed mechanisms and acceptance evidence.
[Card grouping](./card-grouping.md#deck-presentation) owns the accepted Deck type groups and
persisted Deck Token list.

Scan UI development is paused for this pass. Navigation, Inventory and Dashboard omit Scan
entrypoints; the existing route, sessions and API remain available. The 2026-10-15 scope prioritizes
Android. The phone app should offer the website's functions plus QR scanning to authorize a
Cardstation account session and synchronization, and individual-card scanning with local
recognition. The app should have its own mobile layout/navigation. The shared API must support
common functions and app extensions; the ordinary website need not expose every workflow. The
accepted 2026-10-16 delivery selects an installable, online-first, same-origin SvelteKit PWA with an
`/app` launch/install hub, `/app/connect` camera/manual authorization QR scanning and explicit
signed-in approval/denial at `/auth/approve`. Desktop login keeps the password form and adds QR
sign-in alongside it. [Frontend](../architecture/frontend.md#pwa-and-qr-presentation) owns the
responsive workspace navigation contract.
[ADR-0023](../decisions/0023-local-recognition-in-scanner-clients.md) records local recognition and
the dated client-scope clarification.
[Mobile and scan](../architecture/mobile-and-scan.md#client-scope-and-open-responsibilities) owns
current status and unresolved contracts. The backend QR API, manifest and public-only service worker
are integrated. The PWA pages and navigation are implemented. Target verification is recorded with
the change. MTG card camera capture and production recognition remain unimplemented. The planned
Expo app has separate native acceptance under
[ADR-0031](../decisions/0031-expo-mobile-app-replacing-kotlin-android.md).

The public landing page links to the Android APK. The `/app` install hub and signed-in Settings
under Apps & Installation show the same APK link, available release metadata and installation steps.
Both include the browser PWA flow, Safari's Add to Home Screen instructions and optional TestFlight
and App Store links. See
[mobile app release configuration](../operations/deployment.md#mobile-app-release-configuration) for
the GitHub Releases fallback and runtime settings.

## Capability status

| Capability             | Current contract                                                                                                                | Boundary                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Catalog search         | Search locally indexed Scryfall cards and select printings                                                                      | Search quality and catalog freshness depend on successful worker ingestion         |
| Dashboard              | Current account inventory totals, distributions, recently edited entries, deck availability and pending scan reviews            | Covered value estimates and captured history; no reservation across decks          |
| Owned inventory        | Add, change, decrement, remove, bulk mutate, import CSV collections and export printing entries as CSV                          | No physical locations or per-copy identifiers                                      |
| Inventory presentation | List presentation, filters, sorting, and owned set progress                                                                     | No binder-style view or physical-location tracking                                 |
| Deck builder           | Private deck editing, catalog and printing selection, role moves, import/export, and exact/alternate/missing totals             | Availability allocates within one deck and does not reserve inventory across decks |
| Text exchange          | MTG Arena-style import preview and commit, Inventory CSV import profiles, plus deck text export                                 | No hosted-service scraping                                                         |
| Import warnings        | Lightweight size, copy-count, and catalog legality warnings                                                                     | No full MTG rules engine                                                           |
| Automation             | Versioned inventory, deck, import, printing, and scan endpoints                                                                 | The route and OpenAPI documents own wire contracts                                 |
| Scan review            | Retained photo upload, owned session review, candidate submission, manual printing choice and explicit inventory commit         | UI presentation is paused; no production recognizer, card camera capture or sorter |
| Mobile web             | Online-first PWA with an install hub and [responsive workspace navigation](../architecture/frontend.md#pwa-and-qr-presentation) | Public-only offline fallback; final browser/Android acceptance pending             |
| QR account sign-in     | Integrated five-minute browser/device challenge API; accepted camera/manual approval journey                                    | Explicit signed-in decision; one-use redemption; no hardware enrollment            |

Local authentication and the interactive deck workspace are implemented. The deck workspace includes
catalog and printing selection, quantity and role editing, per-deck availability, previewed imports,
and downloadable exports. Physical scanner and sorter integration is proposed; its preparation does
not establish hardware or per-copy tracking support.

## Account access and ownership

The application uses local usernames and passwords. The accepted QR journey lets an already
signed-in account explicitly authorize a new browser or a device client. A device receives a
[linked device session](../architecture/auth.md#linked-device-sessions) for the approving account,
with a self-reported name and type, a sliding lifetime and a Settings entry for rename and revoke.
It is not a separate machine account or ownership record.
[Authentication](../architecture/auth.md#pwa-and-qr-sign-in-implementation-contract) owns the
protocol and [deployment](../operations/deployment.md#pwa-installation-and-qr-use) owns install/use
steps. Users can register a local account, sign in, use the private workspace, and sign out without
an external identity provider. Registration is public on the instance; there is no invite-only or
first-user-only policy.

Signed-in users can choose a local sprite avatar and profile artwork in
[Settings](./routing-and-games.md). Both choices persist with their account. Registration also
offers the generated artwork library. The private profile card is editable in Settings and can
include actual account totals through KPI placeholders. Rank, public profile sharing and
set-completion claims are not implemented. Profile photo uploads and account-synchronized language
preferences are deferred. Website language selection uses a browser cookie for English or German
under the [frontend localization contract](../architecture/frontend.md#website-language). The
[UI direction](./ui-design-direction.md) owns account menu placement and avatar presentation.

An account's internal identifier owns its inventory, decks, scan sessions, and mutation requests. A
username is a login identifier, not a database ownership key. Renaming or recovering credentials
must preserve the owning account. Existing accounts require an explicit operator-controlled
migration that preserves their internal identifiers.

The server derives the account from the authenticated session. A client-supplied account identifier
must never grant access. Queries and mutations must constrain the parent object and its children to
that account. Knowledge of another account's deck, inventory entry, or scan identifier must not
expose or mutate it.

Passwords require a salted, memory-hard hash. The server stores only hashes of opaque session
tokens, checks expiry on each authenticated request, and revokes the session on logout. Browser
sessions use an HttpOnly cookie with the appropriate secure and same-site settings. JSON
authentication endpoints return a bearer token for API clients without setting a browser cookie.
Unsafe cookie-authenticated requests require origin protection. Authentication errors must not
reveal whether a username exists.

The [authentication architecture](../architecture/auth.md) owns the exact registration policy,
credential limits, session duration, rate limits, cookie behavior, bearer-token behavior, and
migration procedure. Email verification, email password recovery, MFA, and delegated identity
providers are not current features.

## Shared Demo account

The shared Demo sign-in opens prepared Inventory and Deck data. Visitors can edit Inventory entries
and Boxes, Decks and their cards, the Assembled flag, Deck Tokens, and the Physical Box registry.
Physical Box allocations are not available in the Demo. The browser keeps these changes for the
current Demo sign-in across reloads. Reset Demo restores the prepared data. Signing out discards the
browser's Demo changes.

Scan uploads, account and password edits, QR device linking, and server-side imports are disabled in
Demo mode. Inventory CSV import still previews in Demo mode, but its commit stays disabled. Personal
accounts save to the server as usual. The
[frontend architecture](../architecture/frontend.md#shared-demo-workspace) owns browser storage and
read behavior.

## Profile card editor

Settings separates account preferences from card customization. `/settings` owns optional contact
email and an Edit avatar dialog; `/settings/profile-card` owns only the card definition and artwork;
`/settings/password` owns current-password-confirmed credential changes. One centered layout
supplies Profile, Profile Card and Password links within the application Shell. Email is contact
data, not a verified login or recovery identity. Avatar cancel discards the dialog draft; each save
preserves the other preferences. Password changes revoke old sessions and issue a fresh session for
the current browser. Invalid requests do not change credentials or sessions. Demo passwords remain
immutable. The [authentication architecture](../architecture/auth.md) owns validation, concurrency
and session transaction details.

Settings provides a configurable regular MTG profile card with a live preview. Name, mana cost,
frame color, legendary frame, rarity, type line, rules text, flavor text and optional paired
Power/Toughness are editable. Legendary frame changes presentation without rewriting the free type
line. Artwork comes from the existing generated library; sprite selection remains an account
preference. Field-specific character limits, rules/flavor line limits and an eight-symbol mana-cost
limit are enforced by the shared contract. Power/Toughness accept numeric values, simple card
formulas, or one supported KPI, rather than free prose. No upload or specialized card layout is
included.

The card definition stores text templates and presentation fields separately from current inventory
totals. Supported placeholders are `{total_owned_cards}`, `{unique_card_names}`,
`{owned_printings}`, `{owned_sets}`, `{foil_copies}` and `{total_decks}`. Owned cards means summed
physical-copy quantities; represented sets does not mean completed sets. Values resolve from the
current authenticated account during rendering and remain unavailable when totals cannot load. They
are never saved back into the template.

One shared validator owns allowed fields, limits, mana grammar and placeholder names. Backend
Profile owns authenticated persistence through shared web/API use cases; the preview owns no queries
or writes. Save must retain all inputs on failure and persist them across reload without changing
account identity or visibility. UI and authenticated API clients use the same validated definition.
Profile patches change only supplied fields, preserving disjoint edits. Enhanced card saves submit
edits; native saves derive edits from the saved card/artwork baseline. Invalid submissions retain
inputs, and unchanged card submissions authenticate without writing.
[Authentication](../architecture/auth.md#account-http-contract) owns the HTTP and concurrency
details. Additional TCG templates, public sharing, image export and rank remain future work.

## Dashboard

The public `/` landing is stable across sessions. Signed-in users open their private account summary
at `/mtg/dashboard`; Inventory remains the default destination after login or registration without
an explicit safe return path.

Dashboard totals distinguish physical copies, canonical card names, printings, sets, foil copies and
decks. Set, finish and condition distributions use owned quantities. The regular Dashboard follows
the selected card reference: four metric cards above Card Types, Mana Color Identity, Collection by
Set and Quick Actions. The Set panel ranks the five largest owned-copy quantities with full Set
names, symbols and complete quantities in a disclosure. Card Types uses an exclusive primary-type
donut; Mana Color Identity retains actual WUBRG, Multicolor, Colorless and unknown quantities. The
recent panel displays four genuine recently edited holdings, not invented activity events. Below
that analysis row, a Deck grid occupies two thirds of the width and Recent activity occupies one
third, stacking in that order on narrow screens. Four actionable metric cards show Inventory value,
Total / unique cards, Sets and Decks. They combine current values with compact charts across 30
closed daily reporting dates and distinguish positive/negative changes. Cards and Sets link directly
to Inventory; Decks links directly to the Deck Library. Only Inventory value opens the wide History
preview, with visible period/custom-date filters and a top-corner Close control. There is no
separate personal History page or footer navigation from the preview. The combined Cards metric
distinguishes physical copies from distinct Canonical Cards. Missing history remains unavailable,
and historical price coverage stays explicit in the expanded details. Recent edits do not establish
an acquisition history.

Your decks shows the six most recently edited Decks in a responsive grid of horizontal mini cards,
with up to three columns and no internal scrolling. Commander art crops and mana color identity
accompany each summary when available from the active Catalog. A 4px segmented bar shows green Exact
printing matches, purple Alternate printings and yellow Missing quantities, with an owned count and
percentage. Each deck reports required, exact, alternate and missing quantities following the
existing [availability rules](#deck-availability), independently against the full inventory. The
summary does not reserve copies across decks. The API retains pending scan review counts for owned
sessions with `pending_review` status; the paused Scan presentation hides them in Dashboard. A
failed account load offers retry. Empty inventory and deck states link to their next actions.

Backend returns account aggregates and at most eight recent entries to both the page and
authenticated Dashboard API, without transferring the complete Inventory. The Dashboard also shows
current Inventory estimates, coverage and bounded captured personal history. Optional valuation
failures preserve other summaries. History uses separate daily checkpoint persistence, never
synthetic trends or inferred purchase growth. [Value tracking](./value-tracking.md) owns this
reporting contract.

## Catalog and printing identity

The [domain model](../../GLOSSARY.md) distinguishes the card's canonical identity from its printing
identity. Catalog search groups matching printings by canonical card; printing selection retains
individual printing identities. The [catalog architecture](../architecture/catalog.md) owns
PostgreSQL storage, publication, query contracts, and selection policy.

Search must show a recognizable card name and image and provide useful MTG filters. The printing
chooser must expose enough information to distinguish the available set, collector number, and
printing. Adding an owned card or deck entry records the selected printing and its canonical
identity together.

The web Search form reports the local result of adding an owned card. While a request is pending, it
prevents repeat submissions, printing changes and inspector dismissal. Completion or failure
preserves the selected printing, quantity, finish and condition for review or another explicit
action. It retains an unconfirmed request ID for an explicit unchanged retry, including a response
lost after commit. A confirmed subsequent Add is a new intent; there is no automatic retry.

Matching by display name alone is insufficient for availability. Two printings of one canonical card
can be interchangeable for a deck while remaining distinct inventory entries. Two different
canonical cards with similar names must remain distinct.

Catalog data is shared reference data. Owned quantities, notes, and deck membership belong to the
account and do not modify the shared catalog. Missing catalog images must not remove the accessible
card name or block quantity editing.

## Owned inventory

Each account has one MTG inventory. Entries group by inventory, printing, finish, and condition.
Repeated adds to the same group increase its quantity. Entries retain notes and an ordering
position. List sorting does not change that persisted identity or position.

Supported finishes are `nonfoil` and `foil`. Supported conditions are `NM`, `LP`, `MP`, `HP`, and
`DMG`. These are the persisted choices even when the source catalog describes additional finish
types.

The canonical bulk mutation path accepts add, set, decrement, and remove operations. Positive owned
quantities remain stored; setting or decrementing to zero or less removes the entry. Invalid
operations, Sources, finishes, conditions and quantities outside the per-entry signed 32-bit range
fail validation. Omitted Notes remain unchanged; editing Notes requires its independent revision and
stale edits retain the draft for explicit rebase. An error must not leave a partially applied bulk
request.

Users can inspect inventory as a compact list. The toolbar contains Search, Filter and Sort, with a
count of matching entries and their total copies. Search matches card names, set codes, conditions
and notes. Filter opens a shared popover with searchable set names and codes from the owned
inventory, plus finish and condition selectors. Set choices combine with OR; search, sets, finish
and condition combine with AND. Active set, finish and condition chips open the relevant filter
control for editing; their separate clear buttons remove only that value. Clear filters preserves
the selected ordering. Row Set badges add that set to the current selection; Finish and Condition
badges replace their respective single filter. These shortcuts retain search, ordering and Box
scope, start at the first range and support native links. Compact metadata and read-only quantity
columns leave more space for card names.

The list starts in card-name ascending order. Clicking Card selects name ordering or reverses its
active direction. Clicking Set groups entries by set code; repeated clicks reverse the set order
while names within each set remain ascending. Either base header clears the additional ordering.
Finish, Condition and Quantity apply one additional ordering at a time, before names and within sets
when set grouping is active. Repeated clicks reverse that ordering. Finish starts with Nonfoil
before Foil, Condition with `NM, LP, MP, HP, DMG`, and Quantity uses numeric order. The toolbar Sort
menu exposes the same ordering choices, including Newest first by the entry's `createdAt` descending
without a time filter. A variant click from that mode returns to name ascending with the chosen
variant ordering.

An entry displays New only on its displayed UTC creation calendar date from `createdAt`, provided
the timestamp is valid and not in the future. The badge explains its creation date and expires at
the end of that UTC date. Quantity or note edits, added copies merged into an existing entry and
internal reordering do not change this date. This is an entry-age indicator, not per-copy
acquisition history. The page uses its server load time as its clock anchor and refreshes badges
every minute and at UTC midnight while open.

Selecting exactly one set reveals owned-name progress. Selecting zero or multiple sets hides it.
Progress counts owned canonical cards across that set, ignores other list filters, and reports
unavailable catalog totals explicitly. Quantity edits preserve notes and the current filters. The
inspector edits quantity and notes for the selected owned entry. Add cards opens Search as an
overlay above the unchanged inventory. Add another in the row menu opens Card Details for the same
canonical card, starting with the owned printing. Users can select another printing, finish,
condition and quantity through the shared addition form. Matching entry identities merge quantities;
other combinations create separate entries. Closing returns focus to the row menu and preserves
inventory filters and ordering. The decrement control stops at one; the row action menu contains
Remove, which opens the shared confirmation dialog without expanding the row. The dialog identifies
the entry and quantity, focuses Cancel, blocks dismissal while pending and retains errors for retry.
Cancel returns focus to that menu; successful removal focuses a neighboring row menu or Search when
no matching rows remain. An empty inventory focuses Find your first card.

The additional Boxes view presents Inventory groups as named selections of inventory entries, with
assignment available from the normal row menu. [Card grouping](./card-grouping.md) owns their
membership, deletion and future scan-target contract.

The
[selected continuous browsing and Card dialog contract](./ui-design-direction.md#selected-hybrid-browsing-and-card-dialog)
replaces the affected browser interaction requirements on 2026-10-07. It requires continuous bounded
Lazy loading in 200-entry ranges across Search, Inventory and Boxes, one native page scrollbar,
contextual Card dialogs and read-only Inventory row quantity. Enhanced browsing exposes no
pagination or page-size selector. The API, Shell, result-window foundations and contextual actions
are implemented. Uniform Lazy browser-policy and caller integration are implemented. Search,
Inventory and Boxes reserve height only for successfully revealed ranges, with no full-count scroll
extent. Direct deep links begin at the addressed range; Load earlier preserves the visible anchor.
Local composed verification is recorded with
[slice 19](https://github.com/KyleDerZweite/spellbook/issues/192); earlier evidence applies only to
its recorded revision. Physical touch, true 200% zoom and deployment remain unverified.

Inventory uses bounded server-side loading and a native-window virtual list for continuous enhanced
browsing. Filters, sorting, matching counts, Inventory totals and group counts describe the complete
owned dataset. Native no-JavaScript GETs alone provide 200-entry Previous/Next navigation.
[Frontend architecture](../architecture/frontend.md#inventory-bounded-loading) owns rendering
responsibilities; the
[application contract](../architecture/application-contract.md#inventory-query-contract) owns
revisioned ranges, location reads and server ordering. Drafts, pending operations, inspector
selection and keyboard focus belong outside evictable pages. The earlier local browser and
representative-scale acceptance is recorded with
[slice 3](https://github.com/KyleDerZweite/spellbook/issues/176); it does not establish the
replacement's current-head acceptance. Performance on other hardware remains unmeasured.

Physical locations, binder or box assignment, loans, individual copy identifiers, per-copy
provenance, and physical movement history are planned. The inventory currently stores aggregate
quantities. Catalog printing identity includes language, but there is no separate physical-copy
language or location record.

Export Inventory (CSV) downloads all entries for the signed-in account, regardless of filters,
selected Box or loaded ranges. The UTF-8 CSV uses RFC 4180 escaping and includes one row per entry
with its canonical card name, set code, collector number, finish, condition, printing language,
quantity, Box names, Scryfall ID and Oracle ID. The Box names form a JSON array in one CSV field. If
the active Catalog lacks a Printing, the collector number and language are blank. An empty Inventory
downloads a header-only file.

Import CSV previews a collection file or pasted CSV before adding its cards. The importer reads
ManaBox, Moxfield and Archidekt exports, Spellbook's own Inventory CSV and generic CSV with
recognizable columns. Details are in [Import, export, and warnings](#import-export-and-warnings).

## Deck builder

The implemented workspace uses `/mtg/decks?deck=ID` to select an owned deck. Catalog queries use
`q`, and printing selection uses the canonical card identifier in `printing`. The Deck Library
supports name and format filtering, recently edited or name sorting, and live All, Complete and In
Progress ownership filters. Complete includes empty Decks and Decks with no Missing quantity; In
Progress includes Decks with Missing quantities. Grid and compact table views share integrated
ownership summaries. Grid titles reserve 2.6rem for two clamped lines, wrap unbroken names and
expose the full name on hover or opening the Deck. An owned-results filter narrows catalog results
without preventing users from adding an unowned card.

A user must be able to create, select, rename, describe, change the format of, and delete a private
deck. A deck entry records printing identity, canonical identity, quantity, and role. The supported
roles are main deck, sideboard, commander, and companion.

The editor must search the local catalog and let the user add a chosen printing without first adding
it to inventory. It must support changing quantities, removing entries, and moving entries between
roles. Adding the same printing to the same role combines quantities. Moving it into an existing
matching entry combines quantities without dropping copies.

Deck loads now contain library summaries and one selected composition with relevant ownership
aggregates.
[The application contract](../architecture/application-contract.md#implemented-deck-application-boundary)
owns shared backend responsibilities and compact mutation replay. Ordinary row decrement stops at
one atomically; explicit Remove remains separate. Description saves detect stale text independently
of quantities and retain the draft for explicit rebase. Printing replacement keeps the same
canonical identity, retaining source identity unless it merges into an existing destination. Shared
Deck UI and native task entry are implemented;
[Frontend](../architecture/frontend.md#shared-deck-ui) owns their component and form adapters.

The deck workspace must keep the selected deck, card search, role sections, and availability visible
or readily accessible. Show card counts and explicit save or mutation feedback. Users must be able
to distinguish an unsaved edit, an applied mutation, and a failed request. Format labels guide
warnings; they must not silently remove cards or block drafts.

Deletion requires an explicit confirmation that names the deck. Routine quantity and role edits must
not demand repeated confirmations. Disabled and pending controls must prevent accidental duplicate
submissions while preserving visible error recovery.

Import and export belong in this workspace. The user must review imported text before committing it.
The preview must show malformed, unresolved, ambiguous, or unsupported lines. An export must be a
downloadable or copyable plain-text decklist with supported sections. Deck actions also open the
[DIN A4 card sheet](#deck-card-sheet) for printing card images.

Drag-and-drop, deck tags, maybeboard persistence, playtesting, deck sharing, collaboration, and a
full rules engine are not required for this builder.

## Deck availability

Availability compares all entries of one deck against the same account's inventory. It must
distribute owned quantities across deck entries so one physical copy cannot satisfy multiple
required copies within that deck.

Perform exact-printing matching before alternate-printing matching. Reserve all exact matches before
distributing alternate printings, so an early flexible requirement does not consume a copy needed by
a later exact requirement. Aggregate finish and condition groups when the deck does not require
either attribute.

For each deck entry, expose its required quantity, exact owned quantity used, alternate quantity
used, and missing quantity. Totals must agree with entry results. The result must remain
deterministic for the same inventory and deck inputs.

For example, two deck entries requiring one copy each of the same canonical card cannot both report
available when the account owns only one copy. If the account owns the requested printing for one
entry and a different printing for the other, exact matches take precedence.

`GET /api/v1/mtg/decks/{deckId}/availability` exposes this calculation to authenticated clients. It
returns `deckId`, `entries` with `entryId`, `required`, `exact`, `alternate`, `missing`, `free`,
`inOtherDecks`, `conflict`, `ownedCanonical`, `assembledRequired`, and `sharedWith`, and matching
`totals` (`required`, `exact`, `alternate`, `missing`, `free`, `inOtherDecks`, and `conflict`).
Invalid deck identifiers return 400; absent or foreign decks return 404. The API allocates entries
in stable identifier order and marks the response `no-store`.

Each deck also carries an `assembled` boolean flag indicating whether it is currently built in
physical form (`Assembled deck` in [GLOSSARY.md](../../GLOSSARY.md)). Spellbook calculates
cross-deck availability automatically across all `assembled` decks of an account using the same
exact-first allocation rule, without manual booking of individual inventory entries or
`Physical box` coupling:

- For a non-assembled (draft) deck, owned copies already claimed by other `assembled` decks are
  reported in `inOtherDecks` alongside `sharedWith` deck names, distinguishing free inventory from
  cards currently in use elsewhere.
- For an `assembled` deck, when total required quantity across all `assembled` decks exceeds owned
  inventory, every affected `assembled` deck is symmetrically marked with `conflict` quantities and
  `sharedWith` deck names rather than silently awarding copies to an arbitrary deck.

This allocation does not move or decrement inventory. Explicit single-entry binding, storage
locations, and executable build plans remain planned.

### SuperBrew Reference deck discovery

Under `/mtg/decks`, a dedicated **Discovery** tab (`?tab=discovery`) compares global
`Reference deck`s against the authenticated account's `Inventory` via `Canonical card` (`oracle_id`)
so any owned printing counts. Discovery computes ownership percentage, missing card counts, and the
missing-card `Market value estimate` with explicit `Price coverage` whenever some missing cards lack
reference prices. Users can filter and sort by format, missing-card budget
(`Missing cost <= X EUR`), minimum ownership percentage, search query, and inventory scope
(`All inventory` versus `Free copies only`, which subtracts copies claimed by the account's
`Assembled deck`s). A one-click **Add to Deck library** action
(`POST /api/v1/mtg/decks/discovery/{referenceDeckId}/copy`) copies a Reference deck into a new
standalone account-owned `Deck`.

## Import, export, and warnings

Supported text inputs include MTG Arena-style text, `.dec` (MTGO/Apprentice/Moxfield), and `.dck`
(Forge/XMage) decklists with quantities, card names, and optional printing hints. Spellbook CSV and
Spellbook Deck JSON v1 remain lossless backup and migration formats that preserve exact printing
UUIDs, format, description, and roles. The text parser recognizes main, sideboard, commander,
companion, and maybeboard sections, as well as supported section aliases, bracketed `.dck` sections,
and `//` section comments. Blank lines and comment lines are ignored. Duplicate parsed lines with
matching identity hints and role combine quantities.

Preview returns parsed, resolved, unresolved, and ambiguous lines with warnings. Malformed lines
remain visible as unresolved input. Resolution uses the local catalog. A successful parse does not
establish a resolved printing.

Commit reparses and resolves submitted text on the server. It accepts only resolved lines in
supported roles; the client cannot replace server resolution with unverified preview results. Deck
imports accept the four persisted roles. Inventory imports accept main-section entries. Maybeboard
entries are preview-only and are not persisted.

The user must see which lines will be committed and which remain uncommitted. Editing the text
invalidates the displayed preview. Preview is not a durable catalog snapshot. Catalog changes
between preview and commit can change resolution. The commit response is authoritative.

Deck text export supports Arena, `.dck`, `.dec`, and lossy simple text alongside lossless Spellbook
CSV and JSON v1. Arena and `.dck` preserve quantities, role sections, and printing hints, enriching
entries with collector numbers when the local catalog provides them. `.dec` preserves quantities and
roles using standard section headers (`Commander`, `Deck`, `Sideboard`, `Companion`). The
Deckbuilder also provides an optional "Test / Play in phase.rs" action that downloads `.dck`/`.dec`
or copies `.dck` to the clipboard and opens the configured `phase.rs` URL (defaulting to
`https://phase-rs.dev` and overridable in Settings for a self-hosted `phase-server` instance),
without bundling Rust or WASM code in Spellbook.

### Missing-cards wants-list and shop export

Users can export missing cards for a single owned Deck or across multiple selected Decks in the Deck
Library. Multi-Deck aggregation defaults to **Sum** (`mode: "sum"`), allocating all selected Decks'
entries together against Inventory once so ordering staples and lands covers every selected Deck
simultaneously. An explicit **Share across decks (Max instead of Sum)** toggle (`mode: "max"`) takes
the maximum missing quantity per card across Decks for players who move copies between Decks.

Exports default to Canonical card names (any printing) and offer an explicit toggle to include the
requested set code and collector number. Supported formats are Cardmarket Wants-List, TCGplayer
Mass-Entry and plain text, with clipboard copy and `.txt` download. When at least 10 Basic Lands or
at least 20 cards with a known EUR reference price under `0.50 EUR` are missing, an unobtrusive
external eBay search link hint appears with no live eBay API integration; its domain follows the UI
locale (`de` uses `ebay.de`, otherwise `ebay.com`).

### Deck Tokens

The [Deck Token list](./card-grouping.md#deck-tokens) estimates quantities from Commander, Main and
Companion entries. Each Deck has automatic and manual refresh, and users can adjust the suggested
quantities or include orphaned Tokens in the printed Deck list. Deck Tokens are independent of Deck
size, format legality, valuation and Inventory ownership.

### Deck card sheet

The authenticated `/mtg/decks/[deckId]/print/cards` view prints the cards the Deck text export
covers: every entry in every Deck role, with one printed card per required copy, so an entry with
quantity three prints three cards. Copies follow Commander, Main Deck, Sideboard and Companion
order. Each card shows the stored image of the entry's selected Printing, the same image the Deck
workspace displays.

The preview offers three options, all off by default. Cut marks add corner guides outside each
occupied slot. Print back faces adds a separate slot immediately after each copy of a double-faced
Printing with a stored back image. Related Tokens adds one slot per eligible Deck Token using its
first face. Active Tokens qualify with a positive effective quantity. Orphaned Tokens qualify when
selected for printing. The separate printed Deck list shows quantities. The options apply to the
current preview and stay off the printed page.

Printing uses the browser print dialog on DIN A4 portrait paper. Each page holds 3 × 3 cards at the
real card size of 63 mm × 88 mm with 3 mm gaps, 7.5 mm left and right margins and 13.5 mm top and
bottom margins, so a Deck with `n` cards prints `ceil(n / 9)` pages and only the last page may be
partly filled. The layout uses fixed millimetre units and its own zero-margin A4 page rule, so it
does not depend on the viewport. Cards do not overlap, are not clipped and never split across pages.
The Print cards action stays disabled until every card image has loaded or failed. A card without a
stored image, or whose image fails to load, keeps its slot and shows its card name.

The sheet has no bleed and uses A4 portrait. To create a PDF, use the browser print dialog's Save as
PDF option. Print at 100% scale (actual size) to preserve the card dimensions.

Warnings follow the versioned [deck format legality rules (`deck-rules` v1)](./deck-rules.md),
covering constructed and Commander deck sizes, copy limits, Vintage restricted quantities, catalog
legality data, Commander color identity, and Commander eligibility and 2-commander pairings.
Validation is strictly non-blocking: warnings are displayed prominently in the Deckbuilder, import
preview, and before export, while always allowing users to save, import, print, and export.

Integrations should accept user-provided exports before depending on private remote APIs.

### Inventory CSV import

Inventory import also accepts CSV with the `csv` format and a profile: `auto`, `manabox`,
`moxfield`, `archidekt` or `generic`. Auto detection checks normalized headers in that order:
ManaBox (`Scryfall ID` with `Foil` or `Binder Name`), Archidekt (`Edition Code` and
`Collector Number` with `Modifier` or `Scryfall ID`), Moxfield (`Edition` and `Collector Number`
with `Count` or `Tradelist Count`), then generic. Preview reports the profile it used.

Every profile reads the same column aliases: name (`Name`, `Card Name`, `Card`), set (`Set Code`,
`Edition Code`, `Set`, `Edition`), collector number (`Collector Number`, `Collector #`, `Number`,
`CN`), printing ID (`Scryfall ID`, `ScryfallId`, `Catalog Card ID`, `Printing ID`), quantity
(`Quantity`, `Qty`, `Count`), finish (`Finish`, `Foil`, `Modifier`) and condition (`Condition`,
`Cond`). Header case, spaces, underscores and camelCase do not matter, so Spellbook's own Inventory
CSV imports as generic. A valid Scryfall ID resolves the exact active-Catalog printing first; the
name, set and collector number are the fallback.

Each row keeps its own finish and condition. Finish values `foil`, `etched`, `true`, `yes` and `1`
import as foil (etched has no separate finish), and `normal`, `nonfoil`, `non-foil`, `false`, `no`
and `0` import as nonfoil. Conditions ignore case and treat underscores as spaces, so ManaBox values
such as `near_mint` and `light_played` match:

| Condition | Accepted values                                     |
| --------- | --------------------------------------------------- |
| NM        | `NM`, `M`, Near Mint, Mint                          |
| LP        | `LP`, `EX`, Lightly Played, Light Played, Excellent |
| MP        | `MP`, `GD`, Moderately Played, Good                 |
| HP        | `HP`, `PL`, Heavily Played, Played                  |
| DMG       | `DMG`, `PO`, Damaged, Poor                          |

A blank finish or condition uses the chosen default, and an unrecognized value uses the default with
a non-blocking warning. A blank quantity means one; other quantities must be whole numbers from 1 to
2,147,483,647, and invalid ones leave the row unresolved. Rows with the same printing identity,
finish and condition combine, both before resolution and again after it, so a Scryfall ID row and a
name row for the same printing become one row. A combined quantity above 2,147,483,647 leaves the
extra row unresolved. A UTF-8 byte order mark and leading blank rows are ignored; NUL bytes and
malformed quoting reject the file. One commit adds at most 1,000 resolved rows; the dialog disables
its commit and explains the limit when a preview has more.

## Scan review

Scan presentation is paused. The retained authenticated `/mtg/scan` route creates and reopens
account-owned sessions, uploads a JPEG, PNG, or WebP photo, and displays recognition candidates. The
photo is processed in memory and never stored; only the just-selected local preview is shown. The
initial workflow uses one photo per session. Users can search the catalog, select a printing
manually, set quantity, finish, and condition, then confirm an explicit inventory commit. Draft
selections remain local until commit. Committed sessions are read-only.

Scan APIs list recent owned sessions, accept image uploads, return candidate matches, and accept
externally produced candidate results. No API serves uploaded images. External results identify a
model version and resolve submitted printing identifiers against the catalog. A result replaces the
artifact's current candidates under a session lock; identical retries do not create additional
artifacts, review entries, or inventory. Committed and cancelled sessions reject result changes.

Result submission has no event identifier, payload-digest conflict protocol, or stale-version
rejection. A late result can replace a newer result while the session remains reviewable. Session
creation and photo upload do not acquire replay safety from the later review commit's request
identifier.

A scan candidate does not count as inventory until the user explicitly commits it. The commit
validates ownership of the session and artifact and uses the canonical inventory mutation path.
Repeated matching commits do not duplicate quantities. Ambiguous and low-confidence results remain
visible and correctable; manual catalog selection permits review without a working recognizer.

The built-in recognizer remains a placeholder. OCR, trained embedding inference, validated automatic
recognition, MTG card camera capture, and physical sorting are not implemented. Authorization QR
scanning is a separate accepted PWA workflow. Candidate scores must not be presented as verified
recognition accuracy.

The [mobile and scan architecture](../architecture/mobile-and-scan.md) owns endpoint bodies,
candidate counts and score ranges, supported image signatures, upload limits, session listing
limits, storage behavior, and worker boundaries.

## Physical scanner and sorter preparation

The [Cardstation operating-mode decision](../decisions/0030-cardstation-physical-storage.md) selects
**Offline sorting** as the only current delivery target in the separate
[Cardstation repository](https://github.com/KyleDerZweite/spellbook-cardstation). The Jetson locally
captures, recognizes and physically sorts arbitrary mixed MTG stacks. It requires neither a
Spellbook Account nor an Internet connection and stores no card-level observations, scan results,
job histories or Inventory mutations from normal operation. Local reference assets, model weights,
configuration and calibration may persist.

Two distinct authenticated modes remain **deferred**:

1. **Inventory intake** accepts only cards explicitly declared new by the operator. A reviewed,
   authorized and replay-safe commit increases owned quantities once. Current Scan upload/review
   interfaces provide partial precedents but do not implement machine intake or reliable
   physical-copy identity.
2. **Online sorting** accepts arbitrary mixed stacks of **already owned** cards and eventually
   transfers quantities between physical storage Boxes. It never increases owned Inventory totals. A
   roughly 90% content match may suggest a source Box, but can never establish identity or source
   automatically; partial stacks require special care and operator confirmation.

Existing Inventory **Boxes** are virtual, overlapping whole-entry groups and remain unchanged. A
Physical Box has a stable identity independent of its current machine slot. An owner can allocate
each Inventory entry's quantity across several Physical Boxes and move copies between them by hand;
owned quantity always equals unallocated plus allocated copies, and a move never changes it.
Removing an entry, through `remove`, a quantity set to zero or less, or a bulk `decrement` that
reaches or overshoots zero, deletes the entry and cascades its Physical Box allocations. Reducing
quantity to a positive number below the allocated total returns 409 `AllocationConflict`. There is
no durable rule/slot binding API; the
[filter and label interface](../integrations/cardstation-filter-box-interface.md) owns the registry,
label and allocation behavior. One-time QR login credentials must never double as permanent physical
Box labels.

The [sorter integration document](../integrations/card-robot.md) retains the earlier mechanical
simulator and Deck assembly ideas as historical planning. They are **not** part of the three
selected Cardstation modes or current delivery. Offline filter editing and slot mapping belong to
Cardstation. Accounts, future Physical Boxes, authoritative quantities and relocation commits belong
to Spellbook. A Recognition result, commanded movement or observed QR is not proof that a card was
physically placed. Only confirmed placement or explicit reconciliation may support a future location
change. Actual sensors, performance, account/device protocol and later APIs still require design and
hardware evidence.

## API and consistency requirements

The [route inventory](./routing-and-games.md) owns supported paths. The
[mobile and scan architecture](../architecture/mobile-and-scan.md) links the versioned API contract.
Web actions and API handlers must call the same inventory and deck repositories rather than maintain
separate mutation semantics.

Bulk callers supply a nonempty `requestId` scoped to the account. They must retain it when retrying
the same operation and generate a new identifier for a new logical operation. New inventory, deck,
deck import, and scan review mutations persist a fingerprint of the normalized mutation. Matching
retries apply once; reusing an identifier for a different normalized mutation returns HTTP 409
without applying it. Legacy mutation records with a null fingerprint retain their earlier
deduplication behavior and cannot detect changed payloads. Idempotency does not provide optimistic
concurrency control or a historical response snapshot.

A bulk request validates its operations before writing, records the mutation request with its
writes, and rolls back on failure. Deck imports create the deck, mutation record, and entries in one
transaction. Deck mutations serialize writes to the same deck; concurrent retries have one effect.
Reusing a deck request identifier for a different deck is rejected. A role move preserves the total
quantity, including when its destination already exists.

Quantity validation accepts finite integer numbers within the signed 32-bit range; fractional values
and numeric strings are rejected. Additions and decrements require positive quantities. JSON
handlers validate scalar types rather than coercing arrays, objects, or booleans into strings or
quantities. The [API architecture](../architecture/mobile-and-scan.md) owns body-size, pagination,
upload, and field limits.

Authentication, validation, missing-resource, and unexpected-service failures must remain distinct.
Errors shown to users must describe the failed action without exposing passwords, session tokens,
SQL internals, or private data. Successful writes return persisted data or trigger a fresh
authoritative read.

The current API does not provide a general ETag or version-based editor conflict protocol.
Independently submitted replacement edits can overwrite an earlier edit. Real-time collaboration and
explicit stale-editor conflict resolution require additional work.

## Interface acceptance

The [UI design direction](./ui-design-direction.md) owns the base design and visual requirements.
The release must satisfy these workflow checks:

1. An authenticated user can find a card, choose a printing, and add an owned quantity with finish
   and condition.
2. The user can create a deck, search the catalog, add an unowned card, change its quantity and
   role, and remove it.
3. Availability reports exact, alternate, and missing quantities without reusing a copy within one
   deck.
4. Import preview shows unresolved and ambiguous input, and commit does not silently include
   unsupported lines.
5. A user can export a deck and sign out, and another account cannot see the first account's
   objects.
6. A user can upload a scan photo, review an external candidate or select a printing manually, and
   explicitly import it once. Another account cannot read the image.
7. The same workflows remain usable on a narrow mobile viewport and through keyboard navigation.

Controls require visible labels or accessible names. Forms associate validation errors with inputs.
Pending, empty, success, and failure states need readable text. Focus must be visible, dialogs must
return focus appropriately, and meaning must not depend on color alone.

A dense desktop layout may use columns and tables. Narrow screens must stack essential controls,
keep primary actions reachable, and avoid hiding required actions behind hover. Card images
supplement readable names and printing identifiers. Reduced motion preferences must be respected.

## Runtime and verification

The [system overview](../architecture/system-overview.md) owns the runtime boundaries. The
[deployment guide](../operations/deployment.md) owns required services, environment variables,
migration, and startup commands. Dependency versions belong to manifests and lockfiles rather than
copied version tables in this specification.

The [repository verification workflow](../operations/github-automation.md) owns local commands, CI
coverage, browser checks, and evidence. Apply it against the domain contracts and interface
acceptance criteria above. An acceptance requirement does not establish implemented or verified
behavior by itself.
