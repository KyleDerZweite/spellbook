# Frontend

- Status: Canonical
- Last Reviewed: 2026-12-17
- Source of Truth: code, accepted design requirements and upstream runtime documentation
- Update Triggers:
  - Website shell and presentation:
    - Website language selection, bundled translations and locale formatting.
    - Routes, authentication, public landing, responsive layout and typography.
    - Design system documentation route, Slate & Signal tokens and font roles.
    - Shared controls, component choices and development review controls.
    - PWA installation, updates, cache policy, QR presentation and camera cleanup.
    - Client-side IndexedDB Scryfall card image LRU cache and Settings clear control.
    - Responsive workspace navigation and installed runtime compatibility.
  - Search and Card inspection:
    - Shared Catalog filter option labels for native controls, enhanced controls and chips.
    - Language filter placement, flags, multi-selection and result counts.
    - Color expressions, AND-only and NOT semantics, URL/session/cache ownership.
    - Printing deep links and opt-in shortcut-only search evaluation.
    - Native Search context hydration and feedback restoration.
    - Hybrid browsing, contextual Card dialogs and modal overflow.
  - Dashboard and valuation:
    - Selected Dashboard composition, Deck-first grid and panel responsibilities.
    - Quick Actions, activity, Deck summaries and card-local materials.
    - Shared daily metrics, direct detail links and leased History previews.
    - Private value presentation, inline disclosure and boundary refresh.
    - Static Demo valuation, native Demo evaluation and accessible D3 charts.
    - Session-scoped Demo workspace persistence and reset.
    - Mebius chart marks and selection behavior.
  - Inventory and Deck workspaces:
    - Inventory ordering, filters, metadata shortcuts and compact read-only rows.
    - Bounded loading, scale evidence and row measurement scheduling.
    - Deck builder, overview, artwork Stacks, SuperBrew Discovery tab and native task entry.
    - Deck summary responsibilities, Library Editor state and reactivity checks.
    - Portable imports, downloads, native printing, ephemeral playtesting and managed Category
      removal.
    - Guarded initial Deck Search activation and bounded Deck choice reads.
    - Shared Card addition adapters and retained caller drafts.
  - Browsing and saved state:
    - Continuous browsing, native range fallbacks and shared scroll viewports.
    - Native window scrolling, visited result extents and deep-range prepending.
    - Workspace SavedState consumers, feedback delay, leases and draft baselines.
    - Topic-aware selected Deck refresh and publication acknowledgement.
  - Application boundaries and verification:
    - Versioned MTG routes, module ownership and replaced-interface removal.
    - Python API activation and independent API/web ownership.
    - Backend application/transport interfaces and framework lifecycle hooks.
    - Root environment, local/build origins and relocated code references.
    - Accepted design contracts and implementation evidence.
  - Linked device approval details and the Settings Linked devices section
- Related Docs:
  - [System overview](./01_architecture.md)
  - [Auth](./05_auth.md)
  - [Routes](14_routing_and_games.md)
  - [Catalog](./06_catalog.md)
  - [Selected UI components](reference/ui-libraries.md)
  - [Design direction](16_ui_design.md)
  - [Application contract](./04_application_contract.md)
  - [ADR-0021](adr/0021-hybrid-browsing-and-contextual-card-dialog.md)
  - [Independent applications](./03_applications_and_api.md)

The SvelteKit application renders pages and owns native form presentation and browser cookies. Its
[server composition](../../frontend/src/lib/server/composition.ts) exposes a request-bound
[remote application](../../frontend/src/lib/server/remote/application.ts) over HTTP. The independent
Python API owns persistence, authentication, use cases and resource lifetime. Web runtime imports no
backend implementation, pg, Drizzle or password hashing.
[Local error types](../../frontend/src/lib/server/remote/errors.ts) reconstruct safe structured API
failures, including current conflict values and revision tokens. The
[application contract](./04_application_contract.md#implemented-application-lifecycle-and-operator-ownership)
owns lifecycle and operator boundaries. Svelte components and Tailwind styles implement the
interface; Bits UI supplies accessible interactive components and `@lucide/svelte` (via static
per-icon imports) supplies general UI SVG icons, while `mana-font` stays dedicated to MTG symbols.
The [selected component guidance](reference/ui-libraries.md) owns shadcn-svelte source adoption,
[UI icon conventions](reference/ui-libraries.md#ui-icons) and their boundary with existing Bits UI
controls. The shared stylesheet defines the neutral light and dark, icon-accented card workspace
design described in [design direction](16_ui_design.md).

The root `/` always renders the shared
[PublicLanding](../../frontend/src/lib/components/showcase/PublicLanding.svelte), including for
signed-in users. Its native GET search form targets public `/mtg/search` with the query in `q`. With
JavaScript, it opens the shared Search overlay above the mounted landing page. The private
`/dashboard` is a separate account workspace; it currently shows the MTG dashboard content.
[The product specification](02_product.md#dashboard) owns its summaries and limits.

The public root uses Background with an interactive Commander deckbox and shared design tokens. The
previous ownership example, isolated card-and-pack strip, oversized Spellbook headings, numbered
comparison routes and `/fonts` page are removed. The `review=landing` composition override is also
removed; local landing review uses `/`.

[LandingBackdrop](../../frontend/src/lib/components/showcase/LandingBackdrop.svelte) owns
Background. Its right-aligned diagonal field has six columns and six rows of decorative tiles mixing
Magic, Pokémon, Yu-Gi-Oh! and Digimon. Its 36 tiles contain 27 cards and nine packs. All four games
have pack artwork. Tile widths scale with the viewport. Partial cards remain visible at softly faded
edges. Desktop actions are vertically centered on the left, and the deckbox sits in the lower-right
corner. Mobile places the right-aligned deckbox after the actions in the normal page flow.

[LandingCommander](../../frontend/src/lib/components/showcase/LandingCommander.svelte) owns the
filled CSS 3D deckbox. Seven cards sit inside the open box; the Commander appears once in its front
window. Selecting a seated card partially withdraws it without changing its orientation, scale or
camera. Box walls cover the hidden portions and block pointer selection through them. Hover, focus
or tap selects one of eight real deck cards directly. Arrow keys, Home and End move focus; separate
previous and next controls provide 44-pixel targets. There is no automatic cycling. Reduced motion
removes the transition while preserving selection. The Commander format label reuses the deck
editor's `--color-role-commander` token. Deck name, format, 100-card count, color identity, creator
and Archidekt source remain visible. This is a complete static public snapshot, with no account
import, inventory comparison, internal public deck page or live synchronization. The
[asset reference](reference/website-icons.md#card-showcase-assets) owns provenance and refresh
boundaries.

The root [Shell](../../frontend/src/lib/components/layout/Shell.svelte) renders the same
[Nav](../../frontend/src/lib/components/layout/Nav.svelte), scrolling content and
[Footer](../../frontend/src/lib/components/layout/Footer.svelte) for every page, including login,
registration, legal and error pages. The footer always links to the Spellbook GitHub repository and
renders optional configured social links (such as `SOCIAL_DISCORD_URL`) only when set, with no empty
placeholders. Third-party project attributions belong in `README.md`, not the website footer. There
is no separate authentication header. The full-width header places the brand left, navigation in the
center, and game, theme and account controls right. Shared `nav-link` styles cover navigation and
the direct Sign in entry; the current entry uses the same underline state. Search, Inventory, Decks,
Scan and Settings share `.workspace-container`, with width
`min(calc(100% - 2rem), var(--layout-wide-width))`. The regular Dashboard retains the container base
but uses a route-owned wider four-column composition, capped at 100rem, with narrow-screen gutters.
The shared outer limit is `clamp(72rem, 84vw, 150rem)`. The landing uses this limit with responsive
padding. `.app-content` has a minimum height of one viewport (`100dvh`), so the footer always starts
below the fold. Public home and hero use column flex layouts to fill that first viewport. Short
viewports scroll naturally. Background tiles and the deckbox scale within separate bounds, while
action text stays at its normal size.

[AccountLayout](../../frontend/src/lib/components/auth/AccountLayout.svelte) owns the shared login
and registration form frame, selected logo and functional heading. Its narrow content centers within
the shell on desktop and starts beneath the header on mobile.
[PasswordInput](../../frontend/src/lib/components/auth/PasswordInput.svelte) owns the native
password input and its 44-pixel Show/Hide control. Visibility changes the type of the existing input
without replacing it. Callers retain labels, autocomplete, length constraints and error
associations. The pages retain their form actions, pending state and login destination. Legal text
and account forms keep readable content widths inside the common shell.

[The Settings layout](../../frontend/src/routes/settings/+layout.svelte) centers a bounded
1120-pixel composition inside the shared workspace. It supplies Profile, Profile Card and Password
route links, with an underline for the current page. Below 1100 pixels the links wrap above the
content. Profile owns optional contact email, the saved card and its Edit Card link.
[AvatarEditor](../../frontend/src/lib/components/profile/AvatarEditor.svelte) opens a Bits Dialog
around the shared sprite picker. It copies the saved avatar into a draft on open, discards cancelled
selections, retains failed selections and closes after a successful save. The selected radio
receives focus on open; the trigger receives it on close. Password uses the existing native
PasswordInput with current, new and confirmation fields, independent submission state and no
returned password values.

Scryfall card images in the web frontend use the browser-only IndexedDB LRU cache in
[image-cache.ts](../../frontend/src/lib/cards/image-cache.ts) through the shared
[card-image.ts](../../frontend/src/lib/cards/card-image.ts) attachment. The cache is bounded to
2,000 entries and 200 MiB, caches only HTTPS `cards.scryfall.io` image responses, deduplicates
concurrent fetches, ref-counts object URLs so they revoke cleanly on unmount, and falls back to
direct Scryfall URLs when IndexedDB is unavailable (SSR, private mode, quota errors or CORS/network
failures).
[ImageCacheSettings](../../frontend/src/lib/components/settings/ImageCacheSettings.svelte) on
`/settings` reports cached count and byte size and provides a Clear image cache action.
[The service worker](../../frontend/src/service-worker/index.ts) remains strictly same-origin with
no runtime writes, and the server stores or distributes no WotC card images.

[ProfileCard](../../frontend/src/lib/components/profile/ProfileCard.svelte) renders the private
MTG-style account card from a validated definition, username, avatar, artwork and account-scoped
totals. It owns no queries or persistence.
[ProfileFrameRegion](../../frontend/src/lib/components/profile/ProfileFrameRegion.svelte) displays
cropped regions of the lossless CardCraft frame while keeping content in normal DOM flow. Header,
type, rules and Power/Toughness regions can grow; crown, corner and footer slices retain their
geometry. Artwork uses the common transparent source rectangle with `object-fit: contain`. The
optional Power/Toughness capsule is a local crop of the corresponding Creature frame, not an
upstream standalone layer. [Asset provenance](reference/website-icons.md#profile-card-frames) owns
source hashes and preparation. The shared
[profile card contract](../../contracts/src/profile-card.ts) owns field limits, frame choices, mana
grammar, KPI names, defaults and validation. The frontend
[profile renderer helpers](../../frontend/src/lib/profile/card.ts) own current-metric resolution,
text segments and KPI insertion.
[ProfileCardEditor](../../frontend/src/lib/components/profile/ProfileCardEditor.svelte) owns
editable card controls. Shared
[ProfileTextField](../../frontend/src/lib/components/profile/ProfileTextField.svelte) and
[KpiInsert](../../frontend/src/lib/components/profile/KpiInsert.svelte) insert placeholders using
ActionMenu and restore field focus. The Profile Card route owns the reactive draft, saved/error
status, authenticated card/artwork submission and height-aware sticky preview. It retains rejected
inputs and focuses the first invalid field after controls are enabled. The shared
[ArtworkPicker](../../frontend/src/lib/components/profile/ArtworkPicker.svelte) supplies native
radios with complete 3:2 images in registration and the editor.
[AvatarPicker](../../frontend/src/lib/components/profile/AvatarPicker.svelte) owns sprite choices.
The backend Profile use case loads the stored definition independently of aggregate MTG totals so
unavailable metrics do not block customization. Enhanced submissions send edited fields; native
submissions include saved card/artwork baselines and derive the changed fields before calling the
same Profile patch. Unchanged submissions authenticate without writing. The artwork registry owns
allowed IDs and fallbacks; [authentication](./05_auth.md) owns independent account-scoped
persistence. Generated artwork and choice images remain local WebP assets with provenance in
[the asset manifest](../../frontend/brand/profile-artwork.json).

[SearchBar](../../frontend/src/lib/components/search/SearchBar.svelte) owns the shared labeled
search input and clear action. Optional `name` and `submitLabel` props support the landing form.
PublicLanding retains a native GET fallback and a SvelteKit snapshot that restores its input on
browser Back. Empty submission opens the unfiltered catalog. The accepted PWA delivery replaces App
coming soon with an App link to `/app` in the existing account/mobile menus.

[SearchOverlay](../../frontend/src/lib/components/search/SearchOverlay.svelte) owns ordinary Card
Search navigation. The global
[PowerSearch](../../frontend/src/lib/components/search/PowerSearch.svelte) owns the single Ctrl+K or
Cmd+K listener in the shared Shell. A normal primary Search navigation click opens its large desktop
dialog or full-height mobile dialog, keeping the underlying page mounted. Modified clicks retain the
real `/mtg/search` link. Query, the four filter categories and the logical range serialize into the
visible URL through SvelteKit shallow routing. Typing and Lazy anchor movement replace the entry;
explicit submissions and filter changes push one entry. Overlay entries retain their distance from
the background so Close returns there after those pushes. Close, Escape and browser Back restore the
background; Forward reopens Search. Full view replaces the overlay history entry with the real
Search route. A direct URL or reload renders that route. The
[root-layout Search session](../../frontend/src/lib/search/session.svelte.ts) is instance-scoped and
retains query, filters, catalog cache and result position across those transitions.
[SearchWorkspace](../../frontend/src/lib/components/search/SearchWorkspace.svelte) supplies the same
controls and results to both hosts. Opening Search on the full route focuses its existing workspace.
The deck editor retains its separate contextual search.

Shared application tokens use the selected Marcellus display face with a serif fallback, IBM Plex
Sans for the working interface and body copy, and IBM Plex Mono for data, codes and technical
metadata. Marcellus remains provisional, but only an explicit user instruction may change the
selected heading font; agents must not replace it autonomously. The `/design-system` route documents
the shared tokens, components, layout and agent rules; it is public but excluded from indexing and
disallowed in `robots.txt`. Font selectors, optional comparison font loading and the `font` and
`uiFont` query overrides are removed. [Design direction](16_ui_design.md) owns the accepted content
and visual requirements.

The synchronous `static/theme.js` bootstrap owns theme preference, local storage, system appearance
changes, and browser theme color. It runs before page content to avoid a mismatched initial palette.
The shared header's `ThemeToggle` controls that bootstrap through browser events on every page.
Storage failure leaves the control functional for the current page.

Shell now renders a semantic native `main`; the browser window owns page scrolling. Nav remains
sticky and uses window scroll position for label collapse. Shell snapshots restore the window
position on Back/Forward. Normal new pathnames start at the top, while same-page query/form changes
preserve position. Checked deep Search/Inventory ranges own initial geometry for their navigation,
suppressing the native Kit and Shell reset for that navigation. Initial range publication waits for
positioning. First ranges retain the visible toolbar at the top. Root CSS uses a stable native
scrollbar gutter and scroll padding for the header. Card Detail retains Bits Dialog's default body
lock and focus trap, with one native overflowing dialog viewport and no independently scrolling
Inspector columns. Pending dismissal guards and caller focus return remain unchanged.

Search uses the native window on its full route and one native overflow viewport for its whole
overlay. Inventory uses native window geometry for enhanced Lazy entries and Groups, with bounded
native SSR range fallbacks and set choices. Shared menus retain their existing scroll ownership
through [ScrollArea](../../frontend/src/lib/components/ui/scroll-area/ScrollArea.svelte).
[Selected UI components](reference/ui-libraries.md) owns retained controls. Search overlay history
remains with its existing owner.

Root CSS defines `--app-header-height` for desktop and mobile. `.app-main` contains normal
document-flow content; the root native scrollbar has a stable gutter. The initial header clearance
belongs to `.app-content`, so sticky descendants apply the header offset only once. The deck summary
and catalog use that shared value. Navigation underlines remain visible when labels collapse to
icons. Shared CSS retains themed native scrollbars for other scroll containers.

[Routing and games](14_routing_and_games.md) owns current routes and removed flat-page aliases.
[The product specification](02_product.md) owns workflow behavior and acceptance criteria.

The shared [error page](../../frontend/src/routes/+error.svelte) uses the existing shell and control
styles. Missing pages offer Search and Home links; server errors also offer a retry of the current
page.

[CardInspector](../../frontend/src/lib/components/cards/CardInspector.svelte) owns shared printing
selection and inspector content. Search hosts selection in CardDetail and retains the grid and
logical focus anchor behind the dialog. A valid ordinary `printing` deep link, including a Card
Search result from the global palette, opens this same dialog after hydration. Closing removes the
Printing target from the current history entry and returns focus to its result or the results
heading. Without JavaScript, the selected Printing remains in the native panel. Retained native
addition drafts, choice navigation, receipts and read errors keep their existing native action
surface. [CardDetail](../../frontend/src/lib/components/cards/CardDetail.svelte) owns that dialog
lifecycle for Search, Inventory and Decks. Callers supply action content and an explicit focus
return target. Its optional `callerPending` combines with the inspector's internal quick-add state
to block dismissal, Printing selection and tab changes during a caller save. CardDetail forwards
internal pending changes through its optional callback. Search supplies shared browsing actions and
owns their reactive addition drafts outside Inspector tabs. Native Search and contextual Inventory
use the same shared action adapters with their own caller lifetimes.

The Inventory route owns browser `page`/`pageSize` state, quantity/Notes drafts, stable inspector
documents, pending entry IDs and logical focus. Its server-only
[browser adapter](../../frontend/src/lib/server/data/inventory-browsing.ts) translates logical
200-result Lazy ranges into the unchanged backend offset/limit contract. Enhanced browsing always
uses [VirtualInventoryList](../../frontend/src/lib/components/inventory/VirtualInventoryList.svelte)
with native window geometry, finite adjacent page planning, pruned height measurements and preserved
entry/intra-row anchors.
[GroupDirectory](../../frontend/src/lib/components/inventory/GroupDirectory.svelte) uses the same
continuous browsing policy; Lazy renders bounded rows from existing complete group metadata without
additional HTTP windows. No-JavaScript Lazy remains a 200-result page with native Previous/Next
links. The shared native range navigation supplies accessible Previous/Next links only before
hydration. Enhanced surfaces have no pagination or size controls. Filters, sorting and view
transitions reset page 1; Back/Forward and deep links restore the addressed range. Current count
changes clamp the URL without changing editor drafts. The
[application contract](./04_application_contract.md#frontend-state-and-shared-controls) owns
admission and revision guards, and [card grouping](12_card_grouping.md) owns group semantics.

Inventory row quantity is read-only. Header and row grids share compact metadata and quantity
widths, retaining room for ten-digit quantities and the 44-pixel action menu. Set, Finish and
Condition badges are native filter links; enhanced primary clicks use the existing reactive controls
and bounded navigation owner. Mobile metadata links sit outside the Inspect button. Shortcuts
preserve query, ordering and Box scope and start at the first range. Details and Edit open
caller-owned modes in the existing CardDetail dialog; only the owned entry's original
printing/finish/condition and revision baselines can be edited. Add another printing uses an
explicit add mode and CardQuickAdd, without retargeting the owned entry. The route owns reactive
Deck and Inventory addition drafts outside the Inspector action panel. Details uses
CardBrowsingActions with Deck Primary and Inventory Secondary; Add another printing uses the same
Inventory draft through CardQuickAdd with a Primary task action. Serial action-panel unmounts during
mode, Info or All Printings changes preserve fields and the immutable original uncertain-request
journal. New openings, explicit close, account replacement and terminal SavedState expiry clear both
caller drafts even while actions are unmounted. Combined pending state reaches CardDetail and all
Inspector controls. Current source and isolated checks do not establish rendered original-retry or
scale acceptance.

Inventory enhanced forms retain unchanged unconfirmed intent IDs, drafts and their original
Notes/quantity baselines. Network/error action results stay inline and do not enter the framework
ErrorPage. Confirmed receipts clear their pending intent before bounded refetch; refresh failure
cannot turn a confirmed write into a new addition. Web forms derive only changed fields, preserving
concurrent disjoint quantity/Notes edits. Notes conflict exposes latest saved text and an explicit
rebase control. Native row Details links open the authorized SSR `/mtg/inventory/[entryId]` page
with Notes, Boxes and reviewed Remove forms, preserving filters and browser page/mode. Account
privacy clearing retains only checked query/range intent; private DTOs, drafts and targets still
clear. A current authorized leased read restores the selected range, uses its latest checked address
and consumes only matching pending intent. Expected native validation/conflict failures render the
submitted Notes/base in the Inventory page without hydration. An out-of-range native POST reload
reads the clamped 200-entry range once under the initial read revision and retains its action result
instead of redirecting. If that revision changes, one fresh page-one read supplies the complete
replacement snapshot without combining revisions. Ordinary GET range correction still redirects
with 307. The native Boxes directory supplies create/rename/delete forms.
[Slice 4](https://github.com/KyleDerZweite/spellbook/issues/177) records completed current-head
native/enhanced browser acceptance, including retained drafts, lost-response retry and reviewed
Remove.

[CardQuickAdd](../../frontend/src/lib/components/cards/CardQuickAdd.svelte) owns the enhanced
Inventory-add form and local feedback. Its named `actionRole` defaults to Primary;
[CardBrowsingActions](../../frontend/src/lib/components/cards/CardBrowsingActions.svelte) composes
the smaller Secondary Inventory action beside Primary
[CardDeckAdd](../../frontend/src/lib/components/cards/CardDeckAdd.svelte). Scan's existing Accept to
Inventory priority is unchanged. Both addition components accept caller-owned reactive drafts
created by [addition-drafts](../../frontend/src/lib/cards/addition-drafts.ts), so mode transitions
can retain controls and original retry payloads without moving persistence into CardInspector.
Callers retain one draft owner per opening and clear it on close or account replacement. Mounted
components clear private state on terminal expiry and require the matching active account before
writes.

CardDeckAdd starts with no selected Deck. Its searchable summary picker uses the bounded Deck-choice
use case with 20-result pages, a separate selected-owned lookup and one serialized SavedState read
resource. The component registers that resource once during initialization and disposes it on
destruction, outside reactive derived calculations. Query, page, account, draft owner and
response-body leases guard publication. It never loads Deck Composition or Inventory Availability.
Section and Quantity are explicit controls. Counted Inventory/Deck WriteHandles hold publication
during POST. Unconfirmed original intents remain immutable retry controls, separately from newer
fields; changed intent gets a new request ID. Only a matching original acknowledgement confirms an
addition. Optional read failure retains confirmed feedback, and newer drafts remain intact.

[The exported browsing adapters](../../frontend/src/lib/server/card-browsing-actions.ts) supply
`addToDeck` and `addBrowsingToInventory` to the Search route owner. They forward the selected
browser credential to existing authoritative Catalog mutation use cases, retain submitted native
drafts for controlled failures and return existing acknowledgements directly.
[NativeCardBrowsingActions](../../frontend/src/lib/components/cards/NativeCardBrowsingActions.svelte)
consumes explicit Printing, signed-in state, bounded choice page/errors, canonical Search URL and
action result props. Native POST URLs retain the selected Printing and canonical GET context for
post-action reloads. The panel also renders receipts and original retries when current Printing
evidence is unavailable. Optional `deckDraft` and `inventoryDraft` props restore validated original
snapshots after native choice GET navigation. The choice form forwards bounded nonsecret
`deckRetry*` and `inventoryRetry*` fields; `readNativeAdditionDrafts` decodes their exact strings
and rejects incomplete, repeated or oversized snapshots. These URL fields never confirm a command or
establish account/target authority. The loader maps malformed snapshots to controlled read errors.
An unchanged uncertain native submit keeps its original ID, while changed fields use the loader's
new ID. Original retry forms retain exact submitted identity; a new addition uses the loader's fresh
ID. A confirmed Deck receipt remains visible with View Deck when choice reads fail. CardDetail uses
the existing dialog layers 110/111 above SearchOverlay 40/50 and below shared Select/Menu 120.
Native Search route wiring has actual production-route HTML and PostgreSQL evidence. The contextual
Inventory caller is integrated; local composed rendered evidence is recorded with
[slice 19](https://github.com/KyleDerZweite/spellbook/issues/192). Shared fixture-route checks alone
do not establish production caller integration or rendered acceptance.

## Shared Demo workspace

The web server reads the API session's `readOnlyDemo` flag and provides a browser storage key
derived from the session token. The browser never receives the token. Inventory, Deck and Physical
Box forms switch to IndexedDB writes for that key. Reads combine prepared API data with the active
Demo state. Ordinary accounts continue to use the existing web actions and SavedState refresh.

The Demo workspace uses the `spellbook-demo` database, separate from the Catalog image cache. Reset
and sign-out delete the session's workspace records in a read-write transaction. A generation marker
prevents writes already in flight from restoring cleared records. A sign-out marker prevents an
older tab from saving for the revoked session. The reset button reloads the route from the API after
storage has cleared. Catalog lookups and Deck Token suggestions remain read-only API calls.

## Shared Deck UI

### Reviewed Deck summary contract

Core owns account-scoped requirement allocation and Library ownership predicates across the full
matching result set. Exact Printing quantities allocate before alternate Printings, with each owned
quantity consumed at most once within a Deck. An empty Deck has zero required and owned quantities,
displays 0%, and belongs to Complete because it has no missing requirements. The API and web
adapters retain typed DTOs; presentation never derives whole-Library filtering from a loaded page.
DashboardDecks shows only the first six summaries in Core's most-recently-edited order, with one,
two or three columns according to available width and no internal scrollbar. OwnershipProgress owns
the shared 4px exact, alternate and missing segments and monospace quantities. Commander thumbnails
consume provider-supplied art crops from the active Catalog document; absent art shows the existing
placeholder. The Worker owns flattening the supplied front-face art crop into `image_uri_art_crop`;
Core reads that field without deriving image URLs or changing Printing identity. Paired Commander
identity is the union of their Catalog color identities. DeckLibrary retains title clamping, full
accessible link text and hover titles, bounded LibraryWindow geometry/cache ownership, native links
and saved-state refresh for Deck and Inventory topics. Acceptance evidence must include transformed
single-face and double-face documents, seven-plus recent Decks, paired identity, allocation and
empty/complete/in-progress filters, long titles, both views, native/history/reset behavior and
Inventory refresh at narrow and wide widths. Source and unit evidence alone do not establish
rendered or target acceptance.

Deck server loads/actions now use the backend
[Deck application](./04_application_contract.md#implemented-deck-application-boundary). The route
loads library summaries and one selected composition, with contextual search and inspector ownership
requests rather than full Inventory. Inspector ownership has explicit loading/error state and
cancels replaced requests. Native metadata forms compare original field baselines. Enhanced network
or unexpected action errors retain mounted editors, drafts and pending request IDs without applying
the framework page update. The route shows an inline unconfirmed-save alert and releases busy
controls. It removes a pending request ID only after a successful update or redirect; an unchanged
lost-response retry keeps that ID. A stale Description keeps the draft open and offers an explicit
rebase to the saved revision. Native metadata failures with HTTP 409 or 400 return submitted details
and original field baselines in a labeled server-rendered recovery form. Rebase submits the shown
latest Description revision through the normal backend check, so another intervening save can
conflict again. Retained name/format baselines preserve disjoint patches. The shared UI is
implemented; current-head keyboard, focus, responsive and no-JavaScript browser acceptance remains
separate from source and built HTTP evidence.

[DeckLibrary](../../frontend/src/lib/components/decks/DeckLibrary.svelte) presents safe Deck
metadata, covers and totals. Enhanced browsing uses the bounded
[Library window](../../frontend/src/lib/decks/library-window.ts), measured variable-height tiles and
the shared signed anchor helpers with one native Window scrollbar. It admits at most three physical
fetch and body-decode requests, four contexts, twenty pages, 1000 resident metadata records
including seeds and retained focus, and 200 mounted tiles. Only successful contiguous ranges become
visible. `dirQ`, `dirFormat`, `dirSort` and `dirPage` restore directory state independently of the
selected Deck Catalog `q`; the selected composition remains mounted outside directory filters.
Native Previous/Next links render before hydration. Web loads and saved-state refreshes use bounded
metadata and an independent selected read; public Snapshot callers retain their existing default
directory cardinality. [DeckEntries](../../frontend/src/lib/components/decks/DeckEntries.svelte)
presents grouped entries, documents and availability with explicit native action fields and a caller
SubmitFunction. [DeckOverview](../../frontend/src/lib/components/decks/DeckOverview.svelte) composes
existing Deck entries, Catalog documents, availability and value estimates without additional reads
or mutation ownership. It uses the shared ProportionChart and the inline ValueSummary variant; the
latter retains native coverage details while existing panel and compact callers keep their layout.
DeckEntries uses intrinsic card aspect ratios and explicit title-strip rows rather than fixed
negative overlaps. Its Stacks and List presentations share the same QuantityControl forms,
inspection callback and availability records. DeckStatistics consumes the pure selected-composition
aggregation in decks/statistics.ts and the existing resolved Catalog documents. It lives below Add
cards in the wide Deck sidebar and below the Deck cards on narrow screens, independently of the
Search dialog's availability. D3 owns curve scaling; the shared ProportionChart owns color shares
and inspection. No additional Catalog, Inventory or ownership requests are introduced for
statistics. [DeckDiscovery](../../frontend/src/lib/components/decks/DeckDiscovery.svelte) presents
contextual Catalog results with explicit search/add inputs and callbacks. Separately from that
in-deck card search, the `/mtg/decks` root view provides a top-level `Deck library` / `Discovery`
tab switcher (`?tab=discovery`) backed by
[SuperbrewDiscovery](../../frontend/src/lib/components/decks/SuperbrewDiscovery.svelte) and
[discovery-query.ts](../../frontend/src/lib/decks/discovery-query.ts), querying
`GET /api/v1/mtg/decks/discovery` with format, budget, ownership, sort and `All inventory` /
`Free copies only` filters and copying selected Reference decks via the `copyReferenceDeck` action.
The route owns filtering, grouping, search and ownership requests, pending/error state, mutation
retry IDs, Description baselines, import previews, Inspector drafts and focus targets. These
components do not import Backend persistence or InventoryWindow.

WorkspaceHeader supplies title, metadata and actions slots to the Library and editor. Library New
deck uses the same Primary Button as Inventory Add cards.
[QuantityControl](../../frontend/src/lib/components/ui/QuantityControl.svelte) retains the caller's
native POST fields and enhancement callback. Its optional `maxQuantity` defaults to Infinity; Deck
supplies 10000 so Increase disables at the existing upper limit while Decrease remains usable.
Floor-one behavior and signed deltas retain their Backend owner.

[DeckDialog](../../frontend/src/lib/components/decks/DeckDialog.svelte) composes
[FormDialog](../../frontend/src/lib/components/ui/dialog/FormDialog.svelte) for create, details,
import and contextual search. The optional FormDialog `variant="import"` retains a wider working
area; the default geometry remains unchanged. Callers provide forms, pending state, cancellation and
return-focus targets. Delete uses ConfirmationDialog with initial Cancel focus and pending dismissal
protection. The shared Select's optional `native` input defaults to false; native Deck create/edit
uses a real select while existing callers retain Bits UI.

The Deck page accepts `flow=create|edit|import|delete|search` alongside the selected `deck` query.
Library New deck and the selected Deck's no-JavaScript task links reach server-rendered forms.
Native Search renders Catalog results with per-card section/quantity fields and Add forms. The same
existing web actions persist changes. Native create/import validation failures retain submitted
text; import preview and failure retain the original submitted request ID for retry. Description
recovery retains its original baselines. Enhanced saves preserve newer Description, Inspector
quantity/role/printing and import drafts; an unchanged unconfirmed retry retains its request ID. A
changed enhanced import intent receives a fresh ID. Genuine redirects retain normal navigation. The
[portable exchange contract](./11_mobile_and_scan.md#portable-deck-exchange) owns complete Deck
imports and download schemas.

The Library's Import deck link opens `/mtg/decks/import` for a complete new Deck. The native form
accepts pasted content or a bounded UTF-8 upload, shows every failed record and requires a separate
Create complete Deck submission. An unconfirmed new-Deck commit offers a retry with the original
content and request ID. The selected Deck's Import decklist dialog also accepts uploads and states
its additive semantics. Unresolved or unsupported records disable its commit, and Core independently
rejects partial imports. Deck actions exposes Arena, simple text, CSV and Spellbook JSON downloads
plus `/mtg/decks/[deckId]/print`, `/mtg/decks/[deckId]/print/cards` and
`/mtg/decks/[deckId]/playtest`. Native task links retain these entrypoints without JavaScript.

The authenticated `/mtg/decks/[deckId]/playtest` route loads the owned Deck and resolved Catalog
documents for an ephemeral, 100% client-side Goldfish/Solitaire playtester with zero backend
persistence. [playtest.ts](../../frontend/src/lib/decks/playtest.ts) owns the pure state and reducer
for deck expansion, Fisher-Yates shuffling, opening hands, London Mulligan, manual turn/phase
stepping without auto-skip or rules enforcement, free movement across Library, Hand, Battlefield,
Graveyard, Exile and Command Zone, tapping, counters, life tracking and hand summaries.
[PlaytesterBoard](../../frontend/src/lib/components/decks/PlaytesterBoard.svelte) and
[PlaytesterHelper](../../frontend/src/lib/components/decks/PlaytesterHelper.svelte) render the
interactive board and opening-hand/mana-curve helper using `deckStatistics`.

The authenticated print page uses the owned selected Deck read model and renders Commander, Main
Deck, Sideboard and Companion with actual quantities and stored printing IDs. A separate Deck Token
section shows effective quantities and any orphaned Tokens selected for print. A user-initiated
`window.print()` button invokes browser printing; the browser print command also works without
JavaScript. Print CSS removes application navigation/actions, uses paper colors, wraps long names
and printing IDs, repeats table headers and avoids splitting ordinary card rows. Rendered acceptance
must check page breaks, responsive layout and the native print dialog.

Both print views share one layout load of the owned Deck and mark their root with `print-document`,
which global print CSS uses to hide the application shell. The
[card sheet](02_product.md#deck-card-sheet) expands entries into copies and nine-card pages in
[print-sheet.ts](../../frontend/src/lib/decks/print-sheet.ts). Each page is a fixed 210 mm × 297 mm
grid on the named `card-sheet` page with zero browser margin, so the screen preview and the printout
share one geometry. Image `load` and `error` events, plus images already complete at hydration,
settle slots; Print cards stays disabled until all slots settle, and failed images fall back to the
card name. Verify changes with a headless Chromium PDF that checks A4 pages, the page count and 63
mm × 88 mm card boxes.

The feature-specific [DeckSaveLifecycle](../../frontend/src/lib/decks/save-lifecycle.ts) guards
completion by action, active account/Deck scope and exact editor or Inspector opening. Row saves
cannot dismiss an unrelated editor. Closing or reopening the same target invalidates an older
completion. Refresh checks scope before and after the framework update; replaced or unmounted
callbacks cannot change UI state. Successful details actions return the existing use case's
committed Deck as `savedDetails`. Only that acknowledgement advances the same opening's
name/format/Description bases and Description revision while newer drafts remain editable. A later
refetched Deck never substitutes for this acknowledgement, so an intervening remote Description save
still conflicts.

## Catalog presentation

Search color state owns disjoint OR, AND and NOT sets plus the Color/Identity field. The initial
click cycle includes Off; setting a second distinct color filter assigns NOT to every unassigned
color. The fully assigned palette cycles OR, AND, NOT; Clear filters resets it and individual
removal assigns NOT. `completeColorMatch` owns this completion for reactive state, URL parsing,
serialization and hydration. `formatColorExpression` renders the actual structured Catalog predicate
as visual operators and a spoken equivalent, without hidden palette restrictions. Context keys
retain all explicit groups, including automatic exclusions. Search URLs, session hydration, native
forms and result-context keys retain the field and all three color groups. Changing a color state or
field uses the existing filter navigation and resets the result anchor. The same SearchFilters
component serves the full route and overlay; native forms expose equivalent labelled selections.
Native Clear filters links preserve the query, selected field and browsing mode while resetting the
groups and page; filtered empty native results use the same working link.

Server loads and actions reach the same backend use cases as `/api/v1/mtg/...` through HTTP. Backend
derives account authority from validated sessions and scopes mutations and reads accordingly. The
API uses the canonical MTG namespace selected by [ADR-0028](adr/0028-versioned-game-api.md).
[ADR-0029](adr/0029-remove-replaced-interfaces.md) removes previous API paths; web callers use
current operations.

Public browser search, authenticated import resolution, and external API search use the same
API-owned PostgreSQL [catalog](./06_catalog.md). Browser paths retain the same-origin SvelteKit
proxy. Browser requests can carry the local session cookie, but public catalog reads do not require
it. No catalog key or separate search origin is required.

Search always uses continuous Lazy browsing without selected filters by default. The shared
[browser policy](../../frontend/src/lib/browsing/pagination.ts) covers native SSR, sessions,
overlay, full-route navigation and reload. Legacy numeric URLs normalize to the logical 200-result
range containing their former first entry.
[Native range navigation](../../frontend/src/lib/components/ui/pagination/NativeRangeNavigation.svelte)
supplies accessible Previous/Next links only before hydration. Enhanced surfaces have no pagination
or size controls. Lazy renders measured absolute slots through
[VirtualCardGrid](../../frontend/src/lib/components/cards/VirtualCardGrid.svelte), using an explicit
window or modal geometry host. [Catalog](./06_catalog.md#browser-result-window) owns page, cache and
physical-request bounds. Filters and results stay in normal flow without their own scrollers. Mobile
filters expand inline in the same host. Search prewarms up to 12 adjacent image URLs after a
120-millisecond delay, skips Save-Data and 2G, and retains at most 120 warmed URL identities.

[SearchWorkspace](../../frontend/src/lib/components/search/SearchWorkspace.svelte) supplies
controls, filters, status and results to both hosts. The native no-JavaScript fallback alone
supplies Previous/Next links. The session retains URL-backed logical ranges and bounded
address-to-position history across overlay, Full view and Back/Forward transitions. Deep links
restore the logical anchor directly without reading earlier ranges. Selection uses CardDetail's
existing lifecycle and action-snippet boundary rather than an absolute clipped inline Inspector.
Search forwards combined addition/Inspector pending state through the shared dialog and navigation
guards. Caller-owned drafts retain fields and original retries across Inspector tabs; explicit
close, opening, account replacement and terminal expiry clear them. Native route actions and the
inline selected-Printing panel are also implemented. Local composed rendered evidence is recorded
with [slice 19](https://github.com/KyleDerZweite/spellbook/issues/192); owner UI judgment remains
separate.

The public Search server loader accepts `q`, repeated supported filters, `pageSize`, `page` and an
independent `printing` UUID. It returns the selected result page, total, facets and publication
generation or an explicit read error. Its native GET form and 200-result Previous/Next links provide
the no-JavaScript fallback. Hydrated Lazy browsing has no pagination links or selector. A printing
read returns its exact document or an unavailable/invalid selection error. Pagination preserves a
valid native printing selection; changed queries and filters close it. The existing authenticated
Inventory action preserves its validation, original receipts and retry behavior. The loader now
supplies the reusable native panel and bounded owned Deck-choice seed. The conditional native panel
precedes results. Numeric and Lazy hydration/restoration give an active native panel precedence over
result anchors, so selection, read errors and confirmed receipts remain visible after native
navigation or submission. Retained loader data and action results display only when their original
path and raw query context match the effective URL, excluding the two named action transport keys.
While that panel is active, Lazy measured ranges retain the native route anchor rather than clearing
its context during restoration. Enhanced query/filter edits close that context; Back restores it
without treating optional read success as receipt authority. Local composed rendered evidence is
recorded with [slice 19](https://github.com/KyleDerZweite/spellbook/issues/192); physical touch,
true 200% zoom and deployment remain unverified.

[Mobile and scan](./11_mobile_and_scan.md) owns manifest capabilities, API validation, uploads, and
recognition boundaries.

## PWA and QR presentation

The retained PWA uses one same-origin SvelteKit presentation with remote server loads/actions and
ordinary account sessions. The API runs independently. The planned mobile app follows the
[mobile delivery contract](./03_applications_and_api.md#mobile-delivery). `/app` is the PWA
launch/install hub and the manifest start URL. It composes the shared InstallApp control. Signed-in
users see Connect device linking to `/app/connect`, Inventory and Decks; anonymous users see Sign
in. Installation remains optional. Existing account/mobile App links lead here. At widths up to
700px, signed-in users on MTG workspace routes, Settings and `/app/connect` have a bottom bar in
both browser and standalone windows. Search, Inventory and Decks are direct entries, and More opens
a bottom sheet with Dashboard, Settings, Physical Boxes, Connect device, App and the account
sign-out action. The bar reserves its height and the bottom safe-area inset in the document,
including for scrolling focused controls into view. Destinations use touch targets at least 44px
high. Public pages, auth pages, signed-out views and wider layouts use header navigation.

`/app/connect` requires sign-in and accepts a QR through the camera or manual input. The parser
accepts only this instance's `/auth/approve?code=CODE` link or its opaque public request code.
Foreign-instance URLs, embedded credentials and unrelated QR payloads fail validation. Scanning
opens the approval page without deciding the request. Camera access starts only on user action and
stops when scanning ends or the page loses its active scanning lifetime. Manual entry remains
available when camera access is unavailable or denied. This camera workflow decodes authorization QR
codes, not MTG cards.

`/auth/approve` requires sign-in and displays the signed-in username, instance origin, the
`XXXX-XXXX` display code from `formatQrDisplayCode` in `qr-code.ts`, request time and status, with
an explicit warning before Approve or Deny. Device requests also show the device name, labelled as
reported by the device, and the device type, the in-person warning and a required confirmation
checkbox, which the action forwards as `confirmed` to the decision API. The request time comes from
the inspect response's `createdAt`. If the device list fails to load, Settings still renders and the
Linked devices section shows an error message.
[Linked device sessions](./05_auth.md#linked-device-sessions) own these rules. Safe login return
paths preserve the request. All `/auth/*` and `/app*` page responses use `no-store` and
`Referrer-Policy: no-referrer`. The server-only `qr-page.ts` adapter calls remote
`auth.qr.inspect`/`decide` and maps the local `QrAuthError` to page errors/form failures. Pages
import no backend internals. `/settings` renders the Linked devices section from
`LinkedDevices.svelte`, with rename and confirmed revoke form intents. `MobileLink.svelte` in that
section creates a [mobile link](./05_auth.md#mobile-link), shows its QR and asks for Approve or
Deny. Backend Auth owns the decision and session binding described in
[authentication](./05_auth.md#pwa-and-qr-sign-in-implementation-contract).

Desktop login displays a locally rendered QR beside the existing password form. Polling follows the
server interval with at most one request in flight. Pending, denied, expired, consumed and failed
requests have explicit feedback and a new-request recovery path. A lost successful redemption
response requires a new challenge. Browser JavaScript receives neither the requester secret nor the
issued session token. Password sign-in remains available.

`qrcode` renders the public approval URL locally, avoiding an external QR service. `@zxing/browser`
supplies camera QR decoding across browsers without relying on native QR detection. The scanner
handles synchronous and asynchronous decoder-stop failures, including optional torch cleanup, while
independently releasing its owned camera tracks. This applies to explicit stop, scan completion and
superseded work. These dependencies add no recognition model or device controller.
[The shared parser](../../frontend/src/lib/auth/qr-code.ts) owns accepted input; backend
authorization never trusts a decoded QR as approval.

SvelteKit owns service-worker registration. [The worker](../../frontend/src/service-worker/index.ts)
and [cache policy](../../frontend/src/lib/pwa/cache.ts) restrict Cache Storage to build-listed
immutable JavaScript/CSS, existing public icons/logo and `offline.html`. Precache fetches omit
credentials and reject redirects, private/no-store responses and unexpected content types. API
responses, SSR pages, authentication, QR state and card artifacts remain network-only. Only failed
network navigation receives the offline fallback; HTTP errors pass through. No account data or write
queue is available offline.

Shell owns the shared [PWA state](../../frontend/src/lib/pwa/state.svelte.ts) listeners for
installation, display mode and connectivity. A fresh page checks for updates and activates a worker
that was already waiting. Open pages check every 30 minutes without reloading. Install guidance uses
the browser's available prompt or manual install instructions. HTTPS outside localhost is required.
[Deployment](../operations/00_development_and_deployment.md#pwa-installation-and-qr-use) owns
install/use steps.

The backend transport, manifest and worker are integrated. The PWA pages and navigation are
implemented. Rendered, installation and Android checks remain separate from automated coverage.
[Verification](../operations/02_verification_and_ci.md#pwa-and-qr-verification) distinguishes those
checks from automated evidence.

## Selected Deck refresh contract

The implemented contract was independently reviewed against parent revision `43cb7e3` for the
follow-up to [PR 231](https://github.com/KyleDerZweite/spellbook/pull/231). Current-head acceptance
evidence remains separate. The route keeps drafts, confirmed bases, original receipts and retry
intents. A route-owned `lib/decks/selected-refresh.ts` coordinates reads through the existing
SavedState lease and HTTP adapter. It does not own persistence or duplicate editor state.

| Read cause                                                          | Selected snapshot | Legality/documents      | Active Inspector ownership | Active Search |
| ------------------------------------------------------------------- | ----------------- | ----------------------- | -------------------------- | ------------- |
| Initial, explicit retry, context change, reset, reconnect or resume | Read              | Read                    | Read                       | Read          |
| `decks`                                                             | Read              | Read                    | Retain                     | Retain        |
| `inventory`                                                         | Read              | Retain                  | Read                       | Read          |
| `values`                                                            | Read              | Read                    | Retain                     | Read          |
| Mixed topics                                                        | Read              | Union of required reads | Union                      | Union         |

For confirmed optional results, the matrix above applies directly. A direct Inspector/Search request
that loses its resource publication lease still needs a result. The demand belongs to the exact
account, route, opening and query. The route retains it until matching current success, current
error or context closure. A discarded reply or failed combined attempt cannot consume it. The
coordinator also replaces such pending reads during an otherwise unrelated topic refresh. This
recovery cannot discard a newer opening or query. Final optional publication clears its matching
demand, loading and error state and cancels only its matching superseded direct request.

The selected snapshot retains the Backend repeatable-read transaction for Composition, owned
printings, Availability and Values. A normal public `values` event can accompany a new Catalog
generation. It therefore retains Legality/documents and Search refresh. No new transport topic or
source-stamp mechanism is selected.

GET `/api/v1/mtg/decks/{deckId}` adds `includeLegality=false` only with the literal
`selectedOnly=true`. Invalid values or an invalid narrow combination return 400. Missing
`includeLegality` or literal `true` preserves the existing response and permissive legacy
`selectedOnly` parsing. Narrow responses omit Legality/documents rather than inventing empty values.
Distinct local narrow/full DTOs expose optional Legality to the coordinator. Auth, account
isolation, UUID validation and NotFound retain their owners.

The coordinator stages every requested core and active optional read before publication. A current
optional infrastructure failure blocks the whole attempt through the existing error path. Only a
core Deck NotFound can mark the selected target unavailable. Optional Search/ownership NotFound
cannot imply Deck deletion. Replaced optional openings or queries may discard their own results
while a valid core publishes. Immediate opening/query epochs protect A/B/A changes; account, Deck,
flow and lease changes reject the whole core. Search opening and closing bindings advance the
opening epoch immediately. Search is active in native Search flow, an open dialog or the visible
Desktop sidebar; a closed narrow-screen dialog is inactive. A responsive activity change also
advances the epoch, with an owned media listener removed on disposal. Direct replies use the same
activity fences. A new active opening preserves or restarts any unanswered demand after an epoch
change. It also refreshes the last accepted Search query for that exact route, including successful
initial SSR Search results. Inactive Search keeps that demand without HTTP. Query edits alone remain
manual and cannot reactivate a different confirmed query. Scope replacement and disposal clear this
marker. Every awaited read and decode checks those identities.

After all awaits, the final synchronous merge rechecks Composition/Text bases and current dirty
fields. It suppresses any core that would regress confirmed state. It updates only fields still
clean at that merge and retains newer drafts and their bases. There is no intermediate draft
publication before an optional await. A rejected or superseded core returns `false` to SavedState.
Production-interface tests must cover the read matrix, held replies, errors, A/B/A replacement,
monotone revisions, late confirmed saves, dirty drafts and original uncertain retries. Built HTTP
and rendered evidence remain required by
[repository verification](../operations/02_verification_and_ci.md).

## Profile saved-state consumer

The root layout owns one cookie EventSource through
[workspaceSavedState](../../frontend/src/lib/saved-state/workspace.svelte.ts). Its
[transport and lease implementation](../../frontend/src/lib/saved-state/workspace.ts) owns account
activation, reset/recovery epochs, hidden/online resume, coalesced session probes and one bounded
read pipeline per mounted resource. Live requires OPEN plus an authorized reset; read failures
retain stale state without changing transport readiness. Terminal expiry clears protected state and
suppresses private SSR content, including header and Search mutation controls. Initial/native SSR
hydration remains available. The first layout activation preserves freshly hydrated subscribers
mounted before that activation; account replacement, stop and terminal expiry still clear their
protected state. Later mounted Inventory or Deck server-load completion requests a fresh leased read
instead of replacing synchronized snapshots or deleted-target state. Native Inventory context
transitions retain the requested offset through that bounded read. Direct Deck search captures the
submitted query through body decode. Ordinary rerenders cannot restart an expired activation; a
non-shallow navigation establishes a new activation only after a fresh no-store session response
proves the same account. Failed, unauthenticated, superseded or late proof retains terminal
clearing.

[SavedStateStatus](../../frontend/src/lib/saved-state/SavedStateStatus.svelte) delays routine
connecting and stale-read feedback for 400 milliseconds. Resolved reads remove feedback immediately.
Resource replacement and unmount cancel pending feedback; errors, offline recovery and
expired-session feedback remain immediate. Retry controls retain their existing refresh and
invalidation behavior.

The [Profile adapter](../../frontend/src/lib/saved-state/profile.svelte.ts) retains the saved
Profile/header interface and subscribes to Profile, Inventory and Deck changes. Dashboard reads
server aggregates, Inventory refreshes its current window and active details, Deck refreshes library
metadata plus the selected composition/availability and active contextual ownership, and Scan reads
bounded recent sessions plus the selected result. Inactive routes register no readers.
[The application contract](./04_application_contract.md#saved-state-synchronization) owns topic
dependencies and transport authority.

Read leases check account, registration, recovery epoch, desired freshness and local writes before
publishing and after decoding or awaited UI work. Writes acquire counted, idempotent handles before
POST and release after acknowledgement or failure handling. Completion requests current saved state
without changing original retry IDs or treating a lost response as confirmed. Ordinary Inventory
invalidation drains active page work within its existing three permits, prunes queued plans and
lazily restores the current logical anchor; true query or terminal changes retain their cancellation
ownership.

Read leases add an optional readonly cause, either `full` or a deduplicated bounded set of
registered topics. An absent cause means full for existing consumers. The workspace accumulates
causes until a current accepted publication; full dominates. An invalidation during a read
invalidates its lease and retains the union for one coalesced follow-up. Failures retain causes
without an automatic retry loop. Hidden/offline/write suspension preserves bounded causes; recovery,
reset and resume request full reads.

The additive refresh callback returns `Promise<void | false>`. Existing `void` consumers acknowledge
success. `false` retains causes and stale state without scheduling a retry or clearing an already
queued invalidation. Resource `invalidate` and `beginWrite` accept optional known topics; omitted
topics preserve the safe default. Workspace writes pass known completion causes through their
counted handles. Deck commands identify `decks`; completion still invalidates without an SSE event.
Topics reduce reads only. Account, registration, recovery, version and resource-wide counted-write
publication fences remain authoritative. The Deck route establishes its Resource subscription before
synchronous Search activity can start an optional request. A missing subscription denies
publication; every direct request captures the real Resource fence before its first await.

Settings email, card fields/artwork, avatar selection, Inventory Notes/quantity, Deck
Description/metadata/Inspector and Scan review choices remain separate from saved snapshots. Remote
reads update clean fields only and preserve dirty fields with their original bases. Local Profile
and Deck Inspector actions return compact confirmed field acknowledgements; only submitted fields
advance their bases, preserving newer drafts. Deleted targets retain drafts with unavailable
submission state. Scan candidate arrivals do not select or confirm a printing, and a changed photo
requires explicit review. Native forms retain their normal server loads and do not require
streaming. Source and automated integration evidence do not establish current-head rendered
acceptance or deployed proxy behavior; those remain separately recorded with
[slice 9](https://github.com/KyleDerZweite/spellbook/issues/182).

## Inventory bounded loading

Inventory now loads revisioned backend pages instead of a full read snapshot. Filtering, ordering,
matching counts and group metadata cover the complete owned dataset. Native GET filters and
one-based Previous/Next links provide bounded no-JavaScript navigation; enhanced rendering loads
visible and adjacent ranges using native window geometry. The
[query contract](./04_application_contract.md#inventory-query-contract) owns ordering and
consistency, and the
[state contract](./04_application_contract.md#frontend-state-and-shared-controls) owns cache, drafts
and focus. The declared local browser and representative-scale evidence is tied to the verified
implementation in [slice 3](https://github.com/KyleDerZweite/spellbook/issues/176); performance on
other hardware requires its own measurement. Compact Inventory mutation responses are implemented in
slice 4; Inventory workspace synchronization is implemented through the mounted resource adapter.

Form actions and Search background history follow the effective current URL rather than SvelteKit's
older rendered URL. Successful enhanced Inventory and Group forms refresh the current bounded window
without navigating to old filters. The
[state contract](./04_application_contract.md#frontend-state-and-shared-controls) owns offset,
anchor and submitted-draft guards; native forms and redirects retain their existing navigation.

## Selected hybrid browsing contract

The [selected interaction contract](16_ui_design.md#selected-hybrid-browsing-and-card-dialog)
replaces browser loading/navigation, scroll ownership, shared card-opening behavior and Inventory
row quantity actions. API maximum 500, native Shell scrolling, native range fallback links, bounded
Deck choices and both result-window implementations are present. Shared Card actions are wired into
native/enhanced Search and contextual Inventory callers.
[ADR-0021](adr/0021-hybrid-browsing-and-contextual-card-dialog.md) leaves account ownership,
publication, revision/receipt authority and Deck editing intact. The resource contract below is
settled; combined integration, scale and rendered evidence remain delivery gates. Earlier scale
evidence applies to its recorded revision.

| Module                               | Responsibility and interface                                                                                                                                                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route URL adapters and SearchSession | Normalize logical range and query identity, apply the product history/reset policy and retain logical position. Native loaders and links share the same addressing.                                                                                                     |
| InventoryWindow                      | Account/query/revision-scoped reads, authorized entry location, finite admission and cache eviction. Browser range alignment uses 200; backend offset/limit compatibility remains independent.                                                                          |
| CatalogWindow                        | Query/options/catalog-generation-scoped ranges, cancellation and bounded cache. It remains separate from Inventory revisions.                                                                                                                                           |
| Shell and result renderers           | Native window ownership outside modals, or the single native modal viewport for SearchOverlay. Header clearance, focus recovery and visible range geometry follow that host. Enhanced results use host-measured virtual spacers with at most 200 mounted cards or rows. |
| CardDetail                           | One dialog opening lifetime, context identity, pending dismissal protection, focus containment and return target.                                                                                                                                                       |
| CardInspector                        | Printing selection, card/details content and generation-checked printing reads.                                                                                                                                                                                         |
| Caller editors and CardQuickAdd      | Inventory entry drafts, Inventory-add intent or Deck intent, their respective baselines/receipts and existing backend commands. Dialog rendering does not own persistence.                                                                                              |

Use one explicit task/context at a time, carrying the selected printing and, where relevant, the
owned entry or Deck identity. The mode-specific caller supplies its editor/actions. Preserve the
existing action-snippet seam where it fits; review any smaller replacement interface before adding
it. Do not generalize the two result windows into one account/catalog state machine or add a
configurable dialog framework.

The logical anchor range uses size 200, with offset `(page - 1) * 200`. Legacy numeric URLs first
recover their checked former offset and normalize to its containing 200-result range. Validate
decimal positive page numbers and checked arithmetic before issuing requests; retain existing
backend offset limits. Once a coherent total proves the requested page is beyond the end, clamp once
to the last page, or page 1 for an empty result, and replace its URL. Invalid browser state
normalizes without changing HTTP validation. Query and logical range enter request and cache
identity. Every completion captures its actual query, range and ownership together before starting
work. Delayed responses cannot adopt another page or newer query.

Preserve Catalog generation checks across every result and printing range. A changed generation
discards mixed pages and resets to page 1 with the same filters/mode; a selected printing needs
current evidence before a fresh mutation. Inventory revision drift permits its existing one coherent
reset/retry and authorized location reanchor, never a scan of earlier pages. Mutation
acknowledgements, original retry identity and dirty field baselines remain separate from these fresh
reads. Deleted/moved targets retain disabled drafts. SavedState leases and counted write handles
remain the existing ownership mechanism. No additional EventSource is introduced.

Inventory and Catalog search now accept maximum `limit` 500 through their existing offset/limit
DTOs. Inventory's omitted-limit default remains 50 and Catalog search's remains 20, including search
limit 0. Printing-page limits/defaults, offset validation, unknown-option rejection, response
mapping, auth and error semantics remain unchanged. Uniform continuous browser loading uses fixed
200-result logical ranges and does not change API defaults. Validators, public and authenticated
GET/POST adapters and OpenAPI agree. Real PostgreSQL and built HTTP regression checks cover complete
counts, coherent revisions/generations and legacy request compatibility; browser adoption and
representative scale checks remain separate.

Each result-window owner has hard bounds of four query contexts, three physical requests, 1,000
resident result records globally across its contexts and 20 resident pages. Aborted requests occupy
their physical slot until actual settlement. Enhanced browsing renders at most 200 result
rows/cards. Outside the cache, retain at most eight distinct DTO snapshots for active focus, dialog,
deletion, group assignment and pending intents, sharing snapshots rather than cloning the same
target for each consumer. Preserve dirty drafts, saved baselines, confirmed receipts and immutable
retry intents under their explicit editor/command lifetimes. Eviction cannot discard these active
drafts or change logical position. No dataset membership cap or whole-result fetch follows from
these bounds.

The current SvelteKit SSR result array counts as a resident page while page data retains it. Adopt
that array by reference and reserve its record/page budget until the framework replaces it or its
owner is destroyed. It is not a small active Card snapshot. Range planning includes that
reservation, including any retained legacy seed in addition to current 200-record ranges.

Measure serialized cache bytes on admission and LRU eviction against targets of 8 MiB for Catalog
and 32 MiB for Inventory. Evict other cached pages first and preserve a valid current page even when
it alone exceeds the byte target. Report sole-active-page and metadata overflow in resource metrics;
record and page bounds remain hard. These targets introduce no hard HTTP response-byte rejection or
new group, membership or string limits. Existing groups, sets, memberships and Catalog facets retain
their current API contracts and can grow independently of result count. Serialized cache targets do
not guarantee bounded entire response size or browser heap.

[Loaded span](../../frontend/src/lib/browsing/loadedSpan.ts) owns pure absolute visited bounds
independently of retained records. CatalogWindow and InventoryWindow keep a span per query context
and publication, and expose it to their renderers. Search, both full route and overlay, and
Inventory allocate height only for that visited segment. A successful initial 200-record range does
not reserve height for the complete matching count. Absolute indices remain stable; local row
positions subtract the segment's start offset. Near-end geometry requests at most the next
contiguous range, and its successful admission extends the segment. Planning, failure, abort and
speculative adjacent data cannot extend it. Complete totals remain metadata.

A deep URL starts at its checked anchor without prefix height or preceding requests. Load earlier
admits one preceding range and retains the visible row and its intra-row position. Noncontiguous
location reanchors start a fresh segment instead of reserving an unfetched gap. Cache eviction
preserves visited bounds, so revisiting an evicted range reloads that range. Publication changes
reset the span under the existing revision/generation rules. The hydrated Boxes directory applies
the same visited-segment policy to the already supplied group metadata, without a new directory
transport contract. Inventory anchors preserve signed clearance above the first row, so ordinary
refresh does not move a visible toolbar beneath the sticky header. A coalesced size observation
preserves a scrolled row when transient SavedState feedback shifts the list origin. Inventory
prepend retains its original signed row anchor until the new rows finish initial measurement,
including removal of the earlier-range control. Row size notifications coalesce into one pending
animation frame per mounted row. That frame reads current geometry and rechecks query, index, entry
identity and DOM connectivity before publishing measurements or adjusting the anchor. Row teardown
disconnects its observer and cancels its pending frame. Prepend settling retains its signed anchor
while row measurement frames remain pending, then waits through its existing quiet window. Frame
execution and cancellation both release that pending count, including stale rows and query
replacement. The list/parent origin observation keeps its existing frame scheduling; measured
heights and offset arithmetic retain their existing owner.

Range planning fits the admitted cache rather than repeatedly fetching pages that LRU immediately
evicts. Adjacent plans stay inside visited bounds, apart from one explicitly requested reveal range.
Existing resident record, page, byte, context and physical request bounds remain unchanged. Source
tests cover admission, failure, deep requests, complete totals, bounded ownership and renderer
extents. Current-head composed browser journeys and large Inventory fixtures remain required
acceptance evidence.

The local engineering performance objective is a warm bounded 500-result HTTP read, both first and
deep page, under two seconds, and cold initial navigation under five seconds on an AMD Ryzen 7
7840HS with 32 GB RAM and desktop Chrome. These are objectives, not observed or accepted
performance. Record actual p50, p95 and worst latency, payload sizes and layout work, and correct
material stalls. Other hardware remains unverified. The accepted approximately two-second SavedState
synchronization target remains a separate requirement.

Native window position replaces Shell ScrollArea scrollTop and wheel-controller ownership outside
modals. The browser retains native wheel/touch behavior; no custom wheel controller moves the
window. The shared Shell change preserves accepted Home, Settings and authentication layout/content.
Full-route Search/Inventory lists and filter panes do not receive independent vertical overflow
viewports. Header collapse, snapshots, navigation resets and sticky clearance use the native window.
SearchOverlay retains its accepted modal/background history and uses one native modal overflow
viewport as its range geometry owner. Heading and saved-position restoration scroll only that
explicit host; modal heading restoration does not use ancestor-scrolling `scrollIntoView`. Kit 3
shallow navigation preserves scroll by default, while full Search route navigation retains its
ordinary window restoration. The installed Bits 2.19.5 standard body scroll lock and focus trap
remain in use while a modal is active, with one native overflow viewport for long dialog content. No
additional Inspector-column, results or list scrollers sit inside that viewport. Closing restores
the native window position and guarded return focus. This routine geometry interpretation adds no
owner approval or prerequisite for independent API implementation. Actual long-content, focus,
body-lock and restoration journeys remain rendered acceptance checks.

Acceptance requires current-head real PostgreSQL and built HTTP validation plus owner-rendered
journeys. Use genuine isolated Inventory fixtures at 1k, 10k and 50k distinct entries and the actual
full Catalog generation. Cover first/deep/end ranges, continuous traversal and revisits, URL
reload/Back/Forward, group/filter/order changes, source publication and concurrent Inventory edits.
Record source/revision, machine resources, cold/warm latency, payload bytes, query plans, resident
records/DOM/bytes and physical request peaks. Recheck single scrollbar, window restoration, Navbar,
keyboard focus, long names/rules, 360px mobile, 200% zoom, light/dark, pending/failed/uncertain
saves, deleted targets and account expiry. Native no-JavaScript navigation/edit/add flows and
original-receipt replay remain required. Source/interface and implementation-plan review establishes
readiness; current-head integration and rendered journeys establish delivery acceptance. Prior
source tests and old scale evidence do not establish replacement performance acceptance.

## Selected shared Card actions

The existing Card actions snippet keeps caller context and mutation ownership. Shared browsing
action modules now support an explicitly selected owned Deck; native/enhanced Search and Inventory
caller integration is implemented with separate draft ownership.
[Deck contracts](../../contracts/src/decks.ts) now provide `DeckChoice` and `DeckChoicePage`;
backend `getDeckChoices(actor, { query?, offset?, limit?, selectedDeckId? })` owns authorization,
literal name filtering and bounded metadata selection. The thin authenticated
`GET /api/v1/mtg/decks/choices` adapter is implemented. It returns only ID, name and format, plus
pagination and an optional explicitly selected owned summary. It does not load Description,
Composition or Inventory availability. [Mobile and Scan](./11_mobile_and_scan.md#deck-choice-read)
owns its HTTP parameters. The read supplies the shared bounded picker without changing Deck mutation
semantics. The Search route wires the shared native Deck and Inventory action adapters and an inline
selected-Printing panel. Its bounded choice GET validates literal query, offset and explicit
selected UUID, without deriving authority from URL values. Native canonical redirects preserve
repeated supported filters and validated choice/original-retry context. Controlled optional reads
retain confirmed acknowledgements and immutable original retry forms independently of current
Printing or choice evidence. Enhanced dialogs and Inventory callers keep their own opening and draft
lifetimes; local composed rendered evidence is recorded with
[slice 19](https://github.com/KyleDerZweite/spellbook/issues/192); physical touch, true 200% zoom
and deployment remain unverified.

## Runtime compatibility

The application targets Node 26 and pnpm 12, with the Node version in
[`frontend/.node-version`](../../frontend/.node-version) and package-manager pin in
[root package.json](../../package.json). Root pnpm workspace manifests and lockfile own installs
across frontend, backend and contracts. Node 26 is a stable Current release on 2026-10-03, not yet
LTS. The [Node schedule](https://github.com/nodejs/Release/blob/main/schedule.json) starts its LTS
phase on 2026-10-28 and supports the release through 2029-04-30.

The implemented stack uses Svelte 5, SvelteKit 3, adapter-node 6, and Tailwind 4. The
[Kit 3 migration](https://github.com/sveltejs/kit/blob/main/documentation/docs/60-appendix/35-migrating-to-sveltekit-3.md)
moves configuration into the SvelteKit Vite plugin. Application imports use the `#lib/*` package
mapping, and [`src/env.ts`](../../frontend/src/env.ts) declares environment variables exposed
through the framework's environment modules.

The 2026-10-18 registry and official release check retains current stable
[Svelte 5.57.2](https://github.com/sveltejs/svelte/releases/tag/svelte%405.57.2) and updates
compatible tooling to
[SvelteKit 3.1.0](https://github.com/sveltejs/kit/releases/tag/%40sveltejs%2Fkit%403.1.0) and
svelte-check 4.7.7. Svelte's [module runes](https://svelte.dev/docs/svelte/svelte-js-files) support
the per-mounted Library Editor state owner. Project checks still require both compilers:
[svelte-check's TypeScript 7 guidance](https://github.com/sveltejs/language-tools/blob/master/packages/svelte-check/README.md)
retains TypeScript 6 for the tools' compiler interface. Removing that compatibility dependency is
conditional on upstream support, not on the Editor refactor.

Application type checking uses TypeScript 7 through the `typescript-native` alias. Kit 3 and
svelte-check still require TypeScript 6's compiler API. Installing TypeScript 7 as that API
dependency fails because it does not provide the expected `ts.sys.readFile` interface. The
compatibility dependency supports those tools; it does not replace the project's TypeScript 7 check.
The [verification workflow](../operations/02_verification_and_ci.md#local-checks) owns the commands.

[Root pnpm-workspace.yaml](../../pnpm-workspace.yaml) allows esbuild's platform-binary installation
for Vite. Its scoped `runed` peer rule accepts the reviewed Kit 3.1.0 release because Bits UI uses
the framework-independent entry point, not `runed/kit`. The upstream optional peer still targets Kit
2; its removal requires a compatible upstream peer declaration or removal of that transitive
dependency. The [root lockfile](../../pnpm-lock.yaml) preserves these choices. Commands invoked from
`frontend/` resolve the same root workspace; there is no separate frontend lockfile.

`APP_ORIGIN` configures `paths.origin` at build time in
[`vite.config.ts`](../../frontend/vite.config.ts) and the API public Origin at runtime. Vite
development uses `DEV_APP_ORIGIN`, defaulting to `http://localhost:5173`. Web uses `envDir: '.'` and
framework `env.dir: '.'`; it does not load the root database/backend environment. The root launcher
loads protected configuration, starts API plus web and filters backend secrets from the web
environment. Safe `DEMO_MODE` presentation reaches web separately from API auth enforcement. A web
build needs no database or API process. Set `API_INTERNAL_URL` when starting web. Adapter-node 6
does not read runtime `ORIGIN`; rebuild web and update API runtime `APP_ORIGIN` when the public
Origin changes.
[Deployment](../operations/00_development_and_deployment.md#independent-build-and-start) owns
commands.

The application serves its machine-readable API contract at `/openapi.json`. It describes local
authentication, account Profile/Dashboard/password/session operations and MTG API operations,
including typed requests, responses, and cookie or bearer authentication. The route implementation
remains the source of truth for error conditions and transaction behavior.

Profile uses SSR only for the first active-account snapshot. Later same-account server data requests
a leased current read instead of replacing synchronized values. Profile Card adopts only clean saved
fields and preserves local drafts and their saved bases through enhanced validation failures or
delayed server data. Account changes clear the editor lifetime. Explicit editor close or account
expiry clears the draft. Main grouping remains based on current saved Main entries.

The Deck Library uses an artwork-led responsive grid with complete card frames and compact Deck
metadata. It retains the Inventory-style search, Filter and Sort toolbar. The shared ActionMenu
toolbar variant owns the compact border-free Sort trigger in Inventory and Deck Library. Its
existing Library state, measured row geometry, native directory query and SavedState
responsibilities remain unchanged. Dashboard metrics and panel headings omit decorative foreground
icons; the cards own subtle neutral material backgrounds and non-interactive object silhouettes,
without changing the page background.

## Private value presentation

Dashboard renders current Inventory value and bounded personal history. `InventoryHistoryDialog`
owns the date/identity-filtered History preview for Dashboard and Inventory Inspector. The Inspector
supplies printing, finish and condition rather than a live entry ID. The standalone History route is
removed without an alias or redirect; the authenticated History API and saved captures remain
unchanged. Shared [ValueSummary](../../frontend/src/lib/components/valuation/ValueSummary.svelte)
and
[InventoryValueHistory](../../frontend/src/lib/components/valuation/InventoryValueHistory.svelte)
distinguish covered subtotal, unknown and stale quantities, captured known zero and gaps. Selected
Deck shows whole-Deck and missing-card estimates, priced-copy coverage and the selected-printing
nonfoil EUR basis without changing availability or drafts.

Shared chart components under `frontend/src/lib/components/charts/` own responsive SVG and native
chart inspection. D3 owns scale and path construction; the exact-value helper chooses monetary
bounds and ticks before normalized positioning. Svelte owns rendering and application state. The
regular Dashboard composes four shared daily metric cards above `DashboardInsights`: exclusive
primary types, mana color identity, ranked Sets and `DashboardQuickActions` in one analysis row. The
lower row gives two thirds of its width to the `DashboardDecks` tile grid and one third to the
Recent activity list; below 1150px it stacks with Decks first. Recent activity presents the bounded
recently updated Inventory holdings and their real timestamps, without claiming a complete event
log. `DashboardQuickActions` links to existing Add cards, New deck, Scan and Box management routes.
`DashboardDecks` owns read-only Deck availability, larger Commander previews and a bounded native
scrolling list; narrow screens use its natural height. These presentation components consume the
existing account summary without new backend reads. `WorkspaceHeader` supplies an overview heading
variant while preserving ordinary workspace headings. `MetricCards` serves the ordinary Dashboard;
`metric-trends.ts` selects 30 closed daily reporting dates with exact BigInt changes and explicit
gaps/partial coverage. Shared navigation color tokens also color the four compact metric charts;
visible price-coverage explanations belong in the expanded History details. The shared
`mtg/type-symbol.ts` mapping supplies truthful Mana Font card-type symbols to Dashboard, Search and
Deck groups. `InventoryValueHistoryPreview` owns its mounted SavedState lease, period query and
reporting-boundary refresh; it reuses shared History controls and chart in the wider `history`
FormDialog variant. The existing exact-value normalizer retains gap, unknown and known-zero
semantics before value-history positioning. An accessible exact-data table remains available without
JavaScript; keyboard and touch users can inspect captured values through a native range control. The
[selected component reference](reference/ui-libraries.md#analytics-charts) owns dependency
rationale. Inventory value lives in the top metric row and opens History on demand; it is not
duplicated in a permanent History panel. Cards and Sets are native Inventory links; Decks is a
native Deck Library link. Only the Inventory value button opens History, and it remains disabled
until JavaScript mounts. The compact `MetricMiniChart` uses actual daily bars for counts and a short
line for value, without stretching a sparkline across the whole card. `HistoryFilters` preserves
printing identity and applies period/date choices through the leased preview callback, with custom
dates always visible. Coverage retains a native disclosure, the Daily observations disclosure is
removed, and an unknown-only history renders an explicit empty state without a synthetic line.
`ProportionChart` owns D3 Pie/ring/bar geometry and per-segment pointer, focus and tap inspection.
Its quantity unit defaults to physical copies; Deck-status callers provide deck/decks for accessible
labels, tooltips and native totals. Zero quantities remain available as native data; unknown and
empty states create no colored segment. The recent-entry panel uses existing account-scoped detail
links, full card thumbnails and stored edit timestamps. The Dashboard response supplies
account-scoped, quantity-weighted color, color-identity, rarity and exclusive primary-type
distributions from the active Catalog, plus bounded missing and alternate requirement previews.
Unmatched Printings remain Unknown, optional Catalog failures return an unavailable breakdown, and
previews retain stored Deck/Printing identities. The Dashboard and Deck reader share the same
exact-first allocator and stored-canonical ownership scope; only bounded requirement previews leave
Core. Browser consumers request no complete Inventory or additional Catalog objects for these
summaries. The [Mebius adaptation contract](16_ui_design.md#mebius-chart-adaptation) maps the
selected reference treatments to these four existing chart families. `--color-chart-track` owns the
neutral light/dark track fill. The regular Dashboard ranks five Sets with copy-count bars and
exposes full quantities through a native disclosure. Set symbols use the public Scryfall SVG assets
by validated Set code, with a code fallback if an asset fails. The existing prototype Set Pie
remains separate from this selected presentation. Finish, Condition and Extra copies share one panel
with separate proportional bars. Extra copies are total copies minus distinct Canonical Cards.
DeckAvailabilityRing composes ProportionChart with an owned/required readout; exact, alternate and
missing shares remain independently inspectable. Inspection stays within the chart, dismisses with
Escape or an outside click and pins on tap. Native data remains available without JavaScript.
Dashboard Deck rows include at most two account-scoped stored Commander-role Printing previews from
the same read-only Core snapshot. History adds a bounded exact-value callout and selected-point halo
to its existing cursor and native observation control. Adaptive lower/upper bounds and 1/2/5 ticks
use exact cents, so cent-sized changes remain visible without a forced zero baseline. Missing and
unknown values remain disconnected, and a constant or single known value gets a valid padded range.
The [Dashboard metric contract](16_ui_design.md#dashboard-metrics-and-inventory-value-preview) uses
real captured daily totals and compact adjacent charts; unknown legacy Deck counts remain explicit.

These consumers subscribe to `values` through existing SavedState read leases and account/selection
guards. History schedules one refresh at the server-provided `nextRefreshAt`; it does not poll.
Later same-account server data requests a leased history read instead of overwriting the
synchronized snapshot. Failed optional valuation leaves other Dashboard/Deck data usable. The shared
History dialog applies preset and custom-date choices through its leased read callback, without a
separate page or footer navigation. The module shows exact latest priced value, covered-value
change, coverage and missing days, with accessible exact chart data and no visible Daily
observations section. Demo price notices describe the API's static fixture scenario; the browser
does not create prices or history. [Valuation](./08_valuation.md#reviewed-personal-history-contract)
owns exact arithmetic and calendar boundaries. Rendered verification, owner acceptance and
deployment remain separate evidence.

## Development search evaluation

The opt-in `/__search-evaluation` lab compares real retrieval providers through a separate loopback
Python service. Web owns the existing Shell/Dialog/Command presentation and bounded HTTP forwarding;
it imports no database code. The route requires development mode and `SEARCH_EVALUATION_URL`, sends
no-store/noindex headers, and returns 404 in a production build even with that variable set. The lab
owns Ctrl/Cmd+K only on its route; elsewhere the global palette owns the shortcut. The Account menu
has no search launcher. The
[evaluation owner](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/search-evaluation.md)
records the disposable fixtures, provider boundaries, results and production proposals.

## Global power-user search

[The selected contract](16_ui_design.md#global-power-user-search-implementation-contract) owns the
T3 Code visual reference, shortcut-only entry and independent Catalog/Inventory/Deck contexts.
PowerSearch composes existing Bits Dialog/Command parts with filtering and Vim bindings disabled.
Its compact dark/light colors and interface font are scoped semantic tokens; other application
geometry and typography remain unchanged. Settings shows the binding as read-only text, and the
ordinary Search bar has no shortcut hint. The small frontend
[read owner](../../frontend/src/lib/search/power-search.ts) supplies local bilingual navigation,
context-specific destinations, debounce, cancellation and account/publication fencing. SavedState
clears terminal/private results and invalidates open reads for Inventory/Deck changes. The API/Core
provides bounded account-scoped candidates through the shared
[DTO](../../contracts/src/power-search.ts); Web performs no SQL. The normal Catalog overlay retains
URL/history ownership and pending-write guards. Other active modal dialogs retain their shortcuts
and focus; opening the power-user palette over ordinary Search does not discard its session.

## Search language selection

Search and the shared SearchOverlay place Language last in the filter panel, after Legality.
Language options keep their accessible text labels and include small decorative flags; fictional
languages use a neutral pennant. The native filter form uses the same order and decorations. German
and English are the browser defaults; clearing the selection means all languages. Clear filters
restores the defaults. The [Catalog contract](./06_catalog.md#search-behavior) owns URL, API,
grouping and facet semantics. The main result count shows matching Printings, with unique cards
secondarily. The grid and Lazy pagination still use the unique-card total. Language state belongs to
SearchSession and its normalized cache context, including later Lazy requests and native form
submissions.

## Website language

Web implements website localization with bundled [English](../../frontend/src/lib/i18n/en.json) and
[German](../../frontend/src/lib/i18n/de.json) JSON dictionaries. The dictionaries have identical
typed keys and interpolation parameters, full messages and explicit plural variants. UI language is
independent of Catalog Printing language filters, provider text and user-entered content. The
[Catalog filter options module](../../frontend/src/lib/search/filter-options.ts) owns the typed
translation keys and label lookup used by native controls, enhanced controls, accessible Color
labels and Color-expression presentation. Color expressions localize their full Color names while
preserving domain filter values, WUBRG abbreviations and logical operators. The
[presentation adapter](../../frontend/src/lib/i18n/presentation.ts) translates known complete API
messages. It preserves unknown API details, provider text and user-entered content.

Each request resolves a supported language cookie, then weighted browser preferences, then English.
The root layout passes the locale through reactive component context for SSR and browser rendering.
The HTML `lang`, `Content-Language` and `Vary` headers reflect language resolution. No mutable
server-global locale is used.

A compact selected-language flag beside the top-right header controls opens the Deutsch/English
choices. The control has accessible names and keyboard operation. Its native form posts to
`/language`, persists the cookie and redirects to the current safe local route and query. Enhanced
switching uses the same endpoint and updates the existing language context. It preserves mounted
pages and their independent drafts. Language changes follow existing Origin protection and safe
local redirect rules. Numbers and dates use the selected locale without changing exact monetary
arithmetic, EUR currency or reporting timezones. No translation service, backend schema change or
Android localization is part of this implementation.
[Issue #329](https://github.com/KyleDerZweite/spellbook/issues/329) tracks verification and owner
acceptance. Rendered guest and authenticated checks cover keyboard switching, reload persistence and
retained Login/Profile drafts at wide and narrow widths. This does not establish complete
translation-quality review or physical-device acceptance.
