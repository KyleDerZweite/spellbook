# Routes and supported game, paused Scan entrypoints

- Status: Canonical
- Last Reviewed: 2026-12-12
- Source of Truth: route handlers and server hooks
- Update Triggers:
  - Deck import/download/print/playtest and Inventory CSV export routes
  - managed Category removal
  - removed standalone personal History page
  - shortcut-only global power-user search
  - ADR-0029 immediate removal of replaced API interfaces
  - versioned MTG routes and module ownership
  - Python source activation and server contraction
  - independent API/web ownership and relocated code references
  - PWA launch/connect and QR approval/API routes
  - route additions or removals
  - development preview routes and native task queries
  - HTTP methods
  - authentication protection
  - compatibility redirects
  - supported game
  - paused Scan entrypoints
  - private Inventory history routes
- Related Docs:
  - [Product specification](./02_product.md)
  - [Authentication](05_auth.md)
  - [Mobile and scan](11_mobile_and_scan.md)
  - [Frontend architecture](10_frontend.md)
  - [Catalog](06_catalog.md)
  - [Product index](../README.md#internals)

Scan presentation is paused. The existing `/mtg/scan` route and versioned Scan API are retained, but
Navigation, Inventory and Dashboard do not link to Scan. [Mobile and scan](11_mobile_and_scan.md)
owns retained capabilities and the later recognition scope.

Spellbook supports MTG. Game-specific pages use the `/mtg/` prefix. Public home, authentication,
account settings, and legal pages remain shared; canonical API operations use the versioned shared
and MTG namespaces selected by [ADR-0028](adr/0028-versioned-game-api.md). Previous API paths return
404 without aliases or redirects under [ADR-0029](adr/0029-remove-replaced-interfaces.md). The
header game icon sits immediately before the theme control and opens a menu of the available and
planned games. It identifies Magic with the Mana Font planeswalker symbol. The `/mtg/` layout owns
workspace game identity; the cookie retains the selection for shared pages. Unsupported cookie
values reset to MTG. Planned games (`pokemon`, `yugioh`, `digimon`) have public placeholder pages
only; they require their own catalog and workflow implementation before becoming selectable, and the
cookie never selects them. Cardstation remains MTG-only; the planned-game placeholders do not imply
sorter or recognition support for other games. Workspace navigation follows the game prefix of the
current page, so Search, Inventory and Decks switch together with the game; the Cardstation link
appears only in the MTG workspace. `/dashboard` is the shared all-games hub that links to each game
dashboard; per-game counts belong there once a game has data.

The [web routes](../../frontend/src/routes/) own pages and the same-origin API proxy. The
[backend route registry](../../backend/api/src/spellbook_api/http/application.py) owns API handlers;
[server hooks](../../frontend/src/hooks.server.ts) own page protection and redirects.
`/openapi.json` exposes authentication, account and versioned MTG API contracts.

## Pages and account routes

| Route                                                        | Access and behavior                                                                                                                                                   |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                          | Public landing for signed-out and signed-in users                                                                                                                     |
| `/mtg/dashboard`                                             | Authenticated account summaries and per-deck availability                                                                                                             |
| `/mtg/search`                                                | Public catalog search and printing details                                                                                                                            |
| `/mtg/inventory/[entryId]`                                   | Authenticated SSR owned-entry Notes/Groups/reviewed Remove forms                                                                                                      |
| `/mtg/inventory`                                             | Authenticated bounded Inventory pages, GET filters and form actions                                                                                                   |
| `/mtg/scan`                                                  | Authenticated image upload, candidate review, and explicit inventory commit                                                                                           |
| `/mtg/decks`                                                 | Authenticated deck library; `deck=ID` selects the editor; native tasks use `flow`                                                                                     |
| `/mtg/decks/import`                                          | Authenticated preview and explicit creation of a complete new Deck                                                                                                    |
| `/mtg/decks/[deckId]/print`                                  | Authenticated native browser print view of an owned Deck                                                                                                              |
| `/mtg/decks/[deckId]/print/cards`                            | Authenticated DIN A4 card image sheet of an owned Deck for browser printing                                                                                           |
| `/mtg/decks/[deckId]/playtest`                               | Authenticated ephemeral client-side Goldfish/Solitaire playtester of an owned Deck without persistence                                                                |
| `/mtg/decks/[deckId]/export`                                 | Authenticated Arena/simple text, CSV or Spellbook JSON download of an owned Deck                                                                                      |
| `/settings`                                                  | Authenticated contact email and Edit avatar dialog; excluded from indexing                                                                                            |
| `/settings/profile-card`                                     | Authenticated private card editor and artwork save; excluded from indexing                                                                                            |
| `/settings/password`                                         | Authenticated current-password-confirmed change; form disabled in disposable Demo mode, and Production rejects changes for the shared `demo` credential on submission |
| `/auth/login`                                                | Local password form; accepted delivery adds QR sign-in alongside it                                                                                                   |
| `/auth/login/demo`                                           | Pre-filled shared `demo` sign-in form; 404 unless demo login or Demo mode is on                                                                                       |
| `/demo`                                                      | Redirects to `/auth/login/demo`; 404 unless demo login or Demo mode is on                                                                                             |
| `/app`                                                       | Accepted public PWA launch/install hub and existing account/workspace links                                                                                           |
| `/app/connect`                                               | Accepted authenticated camera/manual same-instance authorization QR scanner                                                                                           |
| `/auth/approve`                                              | Accepted authenticated explicit Approve/Deny page, selected by `code` query                                                                                           |
| `/auth/register`                                             | Local account registration page and form action                                                                                                                       |
| `/auth/logout`                                               | POST revokes the browser session and clears its cookie                                                                                                                |
| `/dashboard`                                                 | Public `noindex` all-games hub; links to each game dashboard with its availability status                                                                             |
| `/pokemon`, `/yugioh`, `/digimon`                            | Public `noindex` placeholder pages for planned games; showcase cards only, no catalog, inventory or decks                                                             |
| `/pokemon/search`                                            | Public `noindex` empty Search stub for a planned game; disabled filter field, no catalog query                                                                        |
| `/pokemon/inventory`, `/pokemon/decks`, `/pokemon/dashboard` | Public `noindex` empty stubs for a planned game; no account data                                                                                                      |
| `/yugioh/search`                                             | Public `noindex` empty Search stub for a planned game; disabled filter field, no catalog query                                                                        |
| `/yugioh/inventory`, `/yugioh/decks`, `/yugioh/dashboard`    | Public `noindex` empty stubs for a planned game; no account data                                                                                                      |
| `/digimon/search`                                            | Public `noindex` empty Search stub for a planned game; disabled filter field, no catalog query                                                                        |
| `/digimon/inventory`, `/digimon/decks`, `/digimon/dashboard` | Public `noindex` empty stubs for a planned game; no account data                                                                                                      |
| `/privacy`, `/terms`                                         | Public information pages                                                                                                                                              |
| `/api/v1/auth/register`                                      | POST creates a local account and returns a bearer session                                                                                                             |
| `/api/v1/auth/login`                                         | POST verifies local credentials and returns a bearer session                                                                                                          |
| `/api/v1/auth/qr/requests`                                   | POST creates a five-minute browser/device authorization request                                                                                                       |
| `/api/v1/auth/qr/requests/[code]`                            | Authenticated GET inspects public request status                                                                                                                      |
| `/api/v1/auth/qr/requests/[code]/decision`                   | Authenticated POST explicitly approves or denies                                                                                                                      |
| `/api/v1/auth/qr/token`                                      | POST redeems with the private requester credential                                                                                                                    |
| `/api/v1/auth/qr/links`                                      | Owner POST creates a five-minute mobile link                                                                                                                          |
| `/api/v1/auth/qr/links/claim`                                | POST claims a mobile link for the scanning device                                                                                                                     |
| `/api/v1/account/profile`                                    | Authenticated GET profile read and PATCH supplied preference/card fields                                                                                              |
| `/api/v1/mtg/dashboard`                                      | Authenticated GET account aggregates and deck availability summaries                                                                                                  |
| `/api/v1/account/password`                                   | Authenticated POST password rotation and replacement session                                                                                                          |
| `/api/v1/account/events`                                     | Authenticated GET SavedState event stream                                                                                                                             |
| `/api/v1/auth/session`                                       | Authenticated GET selected-session inspection                                                                                                                         |
| `/api/v1/auth/logout`                                        | POST revokes the presented bearer session                                                                                                                             |
| `/openapi.json`                                              | API description                                                                                                                                                       |
| `/llms.txt`                                                  | Public Markdown overview, application links, and agent registration rules                                                                                             |
| `/agents.md`                                                 | Permanent same-origin redirect to `/llms.txt`                                                                                                                         |
| `/robots.txt`, `/sitemap.xml`                                | Search-engine metadata                                                                                                                                                |

The QR API is integrated. The `/app`, `/app/connect`, `/auth/approve` and login presentation rows
describe the accepted delivery; the PWA pages and navigation are implemented. Target verification is
recorded with the change. [Frontend](10_frontend.md#pwa-and-qr-presentation) owns presentation, and
[Authentication](05_auth.md#pwa-and-qr-sign-in-implementation-contract) owns the QR protocol. All
`/auth/*` and `/app*` page responses use `no-store` and `Referrer-Policy: no-referrer`.

`GET /llms.txt` provides a public Markdown overview and links to the application and API, with
instructions for creating a new account through the existing registration API. The shared HTML head
links to it with `rel="describedby"`. Demo deployments instead state that registration is disabled.
`/agents.md` returns HTTP 308 to `/llms.txt` without duplicating the guide. This guide does not
implement the proposed auth.md protocol.

The font comparison and numbered landing prototype routes are removed. The `review=landing`
composition override is removed; `/` is the landing review target for any session. The brand links
to `/`. Normal primary Search clicks open the shared catalog overlay above the current page. Ctrl+K
or Cmd+K opens the separate global power-user palette with Card Search, Inventory, Deck and Settings
destinations. Its only entry is the shortcut; Settings displays the binding as read-only text. The
landing form opens it with the submitted query. Search links retain `/mtg/search` for modified
clicks and no-JavaScript navigation. The visible query URL supports direct visits and reloads as a
full page; Full view replaces the overlay entry. Close, Escape and Back return to the background
page, and Forward reopens Search. [Frontend architecture](10_frontend.md) owns session, history and
page composition. The first navigation item is Dashboard for signed-in users and Home for guests.

Public `/mtg/search` native GET state includes `q`, repeated supported filters, `pageSize`,
one-based `page` and independent `printing` selection. Numeric modes and native Lazy links read one
bounded selected page. [Catalog](06_catalog.md#browser-result-window) owns limits and publication
coherence. The reusable native selected-printing panel remains a coordinated Card-stage integration.

The Deck page supports `flow=create|edit|import|delete|search` for native task entry.
[Frontend](10_frontend.md#shared-deck-ui) owns the form adapters and shared presentation
responsibilities. These queries add no API path or method.

Signed-out access to protected pages redirects to `/auth/login` with the local path and query
preserved. Login and registration default to `/mtg/inventory` when no safe destination is supplied.
An explicit safe `returnTo`, including `/` or `/mtg/decks?deck=ID`, remains authoritative. Versioned
MTG endpoints accept a bearer session or the authenticated browser session. An Authorization header
takes precedence and an invalid bearer token fails without cookie fallback. Unsafe
cookie-authenticated requests require same-origin protection. The
[authentication document](05_auth.md) owns credential and session rules.

There is no game-switching page, public deck page, MTG card camera-capture page or offline
workspace. `/mtg/decks/[deckId]/playtest` is a purely client-side, ephemeral solitaire playtester
with no backend persistence. Authorization QR camera scanning belongs to `/app/connect`. The public
`offline.html` fallback contains no account workspace.

Public read-only browser endpoints are `GET` and `POST /api/v1/mtg/catalog/search`,
`GET /api/v1/mtg/catalog/cards/{oracleId}/printings` and
`GET /api/v1/mtg/catalog/printings/{printingId}`. Inventory and deck mutations remain authenticated.

## Web adapter API

`POST /api/v1/mtg/commands` accepts exactly the nine typed intents owned by
[contracts/src/web.ts](../../contracts/src/web.ts). It is a closed mutation adapter, with unchanged
source, request-ID, receipt and conflict semantics. `POST /api/v1/web/auth/login`,
`/api/v1/web/auth/register` and `/api/v1/web/password` are the selected raw-form routes; the API
takes the original auth attempt before decoding. The
[implementation contract](03_applications_and_api.md#authority-and-compatibility) owns their
details. The form bridges, OpenAPI and canonical clients are implemented in the unmerged candidate.
Current-head integration verification remains Root-owned.

## Versioned MTG API

All paths below begin with `/api/v1/mtg`. Canonical Catalog reads are public; private MTG operations
accept bearer or browser sessions.

| Relative path                                              | Purpose                                                        |
| ---------------------------------------------------------- | -------------------------------------------------------------- |
| `/catalog/search`                                          | Catalog queries                                                |
| `/catalog/cards/[oracleId]/printings`                      | Printings for a canonical card                                 |
| `/inventory/value`                                         | Authenticated current Inventory estimate and coverage          |
| `/inventory/value-history`                                 | Authenticated closed daily checkpoints and explicit gaps       |
| `/inventory`                                               | Account inventory                                              |
| `/inventory/export`                                        | Authenticated full Inventory CSV download                      |
| `/inventory/batch-add`                                     | Batch additions                                                |
| `/inventory/bulk`                                          | Idempotent inventory mutations                                 |
| `/inventory/import/preview`                                | Text import interpretation                                     |
| `/inventory/import/commit`                                 | Resolved inventory import                                      |
| `/inventory/[entryId]`                                     | Owned entry reads and mutations                                |
| `/decks`                                                   | Account deck list and creation                                 |
| `/decks/search`                                            | Authenticated Catalog search with bounded ownership aggregates |
| `/decks/ownership`                                         | Owned-printing aggregates for at most 100 canonical identities |
| `/decks/[deckId]`                                          | Owned deck retrieval, metadata changes, and deletion           |
| `/decks/[deckId]/availability`                             | Owned deck availability counts without inventory mutation      |
| `/decks/[deckId]/cards`                                    | Deck entries and additions                                     |
| `/decks/[deckId]/cards/bulk`                               | Idempotent deck entry mutations                                |
| `/decks/[deckId]/export`                                   | Arena-style text export                                        |
| `/decks/import/preview`                                    | Deck text interpretation and warnings                          |
| `/decks/import/commit`                                     | Resolved deck import                                           |
| `/deck-cards/[entryId]`                                    | Deck entry mutation                                            |
| `/scan/sessions`                                           | Account scan session creation and latest-session listing       |
| `/scan/sessions/[sessionId]/frames`                        | Scan artifact submission                                       |
| `/scan/sessions/[sessionId]/result`                        | Candidate retrieval                                            |
| `/scan/sessions/[sessionId]/artifacts/[artifactId]/result` | Catalog-validated external candidate-result replacement        |
| `/scan/artifacts/[artifactId]/image`                       | Owned original image retrieval                                 |
| `/scan/review/commit`                                      | Explicit inventory commit of reviewed candidates               |

`GET /inventory/[entryId]/location` locates an owned entry within a normalized query at an expected
revision. [The Inventory HTTP contract](11_mobile_and_scan.md#bounded-inventory-http-reads) records
the experimental v1 snapshot-to-page migration and errors.

The [product specification](./02_product.md) owns import semantics and scan limitations. Refer to
the OpenAPI contract for methods, request bodies, response schemas, and error responses rather than
inferring them from this route list.

## Removed page paths and current redirects

Replaced flat paths `/search`, `/inventory`, `/decks`, `/scan` and `/collections`, including child
paths, have no handlers or compatibility redirects. Use the current `/mtg/...` pages; old links
return the ordinary not-found response. `/mtg` and `/mtg/` redirect to `/mtg/search`.

The game index redirect runs before the destination authentication guard. Planned game prefixes have
only their placeholder pages until their catalog and workflows are implemented; unknown child paths
return the ordinary not-found response, whose primary action links back to the placeholder.
[ADR-0013](adr/0013-game-prefixed-workspaces.md) owns game-prefixed pages;
[ADR-0029](adr/0029-remove-replaced-interfaces.md) removes their old aliases.
