# Mobile and scan

- Status: Canonical
- Last Reviewed: 2026-12-11
- Source of Truth: code, accepted local-recognition direction, maintainer's 2026-10-15 client-scope
  clarification and accepted 2026-10-16 PWA/QR contract, primary documentation and the 2026-10-19
  independent mobile design clarification
- Update Triggers:
  - Client scope, parity, PWA delivery, QR authentication and independent mobile design
  - Versioned API ownership, Python runtime assembly, adapters and operator responsibilities
  - Inventory and Deck bounded reads, revisions, availability and wire contracts
  - Portable Deck exchange, missing-cards export, complete import rejection and Deck choice reads
  - Transient Scan uploads, validation, limits, metadata and receipt replay
  - Recognition pipelines, fixtures, device limits, local recognition and computation-host
    evaluation
  - Android APK release workflow, signing secrets and in-app update check
  - Public reference history, private value queries, source precision and calendar refresh
  - Continuous Lazy browsing, dialogs and selected versus implemented read limits
  - Paused web and mobile Scan presentation and acceptance evidence, including retired resource
    gates
- Related Docs:
  - [Application contract](./04_application_contract.md)
  - [Frontend](./10_frontend.md)
  - [ADR-0031](adr/0031-expo-mobile-app-replacing-kotlin-android.md)
  - [Mobile design handoff](17_mobile_handoff.md)
  - [Auth](./05_auth.md)
  - [Postgres](./07_postgres.md)
  - [Catalog](./06_catalog.md)
  - [Domain model](00_glossary.md)
  - [Deployment](../operations/00_development_and_deployment.md)
  - [Proposed card robot](18_cardstation.md)
  - [ADR-0003](adr/0003-pwa-first-mobile-and-server-side-scan.md)
  - [ADR-0023](adr/0023-local-recognition-in-scanner-clients.md)
  - [Mobile Settings Scan entry](https://github.com/KyleDerZweite/spellbook/issues/497)
  - [Independent applications](./03_applications_and_api.md)
  - [Worker](./09_worker.md)
  - [Historical P13 resource contract](https://github.com/KyleDerZweite/spellbook/issues/260)
  - [ADR-0027](adr/0027-python-functional-migration-acceptance.md)
  - [Pre-release policy](../../CONTRIBUTING.md#replacing-interfaces)

Spellbook retains its web client, including the initial installable, online-first, same-origin
SvelteKit PWA delivery. Its [manifest](../../frontend/static/manifest.webmanifest) launches `/app`;
`frontend/src/app.html` links it. The integrated service worker caches only immutable
JavaScript/CSS, existing public icons/logo and `offline.html`. Account pages, APIs, QR state and
card artifacts remain network-only. Scan presentation is paused; the retained authenticated
`/mtg/scan` route supports image upload, candidate review, manual printing selection and explicit
Inventory commit. Card camera capture and local MTG recognition are not implemented.
[ADR-0023](adr/0023-local-recognition-in-scanner-clients.md) records local recognition and the
intended allocation of new camera workflows to the phone app and Cardstation.

## Android APK releases and update check

[`mobile-apk.yml`](../../.github/workflows/mobile-apk.yml) builds the Expo app with `expo prebuild`
and Gradle for the `arm64-v8a` ABI only, which covers current Android phones, and caches Gradle
state between runs. A `v*` tag builds with `EXPO_PUBLIC_DEFAULT_SERVER_URL` set to
`https://spellbook.kylehub.dev`; a manual run accepts a `server_url` input. Every run uploads the
APK as a workflow artifact. Tag runs also attach it to the GitHub release that
[`images.yml`](../../.github/workflows/images.yml) creates, waiting up to 10 minutes for that
release and logging a notice instead of failing when it does not appear.

Before `expo prebuild`,
[`set-release-version.mjs`](../../apps/mobile/scripts/set-release-version.mjs) writes `version` and
`versionCode` into the CI copy of `app.json`. A tag `vX.Y.Z` sets `versionCode` to
`(X * 10000 + Y * 100 + Z) * 1000 + 999`. Pre-releases `prealpha.N`, `alpha.N`, `beta.N` and `rc.N`
replace `999` with `N`, `200 + N`, `400 + N` and `600 + N`, so each newer release installs over
older ones. The build fails for other tag formats, `Y` or `Z` above 99, or `N` above 199. Manual
runs keep the committed version and use the workflow run number as `versionCode`. They do not
install over a release, but any release updates them.

Release signing needs the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Without all four, the workflow builds a debug-signed
`spellbook-<ref>-debug.apk`. Android refuses to update an install signed with a different key, so
switching from debug to release signing requires a reinstall.

The app checks the latest GitHub release through
[`src/updates.ts`](../../apps/mobile/src/updates.ts) without new dependencies. On Android launch it
runs one non-blocking check and shows a dismissible banner with an Update button that opens the
release APK, or the release page when no APK is attached. Settings shows the installed version and a
manual check. Network errors, rate limits and timeouts after 5 seconds are silent on launch and show
a retry message in Settings.

Planned: Google Play Store distribution will replace the GitHub Releases download link, and
`expo-updates` may deliver JavaScript-only updates over the air.

## Client scope and open responsibilities

SvelteKit continues to deliver the website and PWA, including the existing QR routes.
[ADR-0031](adr/0031-expo-mobile-app-replacing-kotlin-android.md) selects Expo and React Native for
an independent iOS and Android app that uses the shared API.
[Issue #461](https://github.com/KyleDerZweite/spellbook/issues/461) owns the Expo MVP scope and
navigation. Public Search and details remain available before login. Capture and device contracts
remain open.

The earlier [Android Figma prototype](17_mobile_handoff.md) used compact toolbars, a Settings gear
and Cardstation entrypoints in Home and Settings. Online-first operation, bounded read/image caches
and account-scoped local drafts are the initial direction. Catalog generation/revision and HTTP
no-store policies remain authoritative. No offline mutation queue or automatic resubmission is
selected. Device registry/status/jobs and capture views in this prototype are identified
simulations, not new implemented API contracts. The paused website Scan presentation remains
unchanged.

The [Cardstation proposal](18_cardstation.md#current-app-geometry-and-box-proposal) now
distinguishes logical Inventory Boxes, optional physical container references and eight circular
device positions. Filter-derived Box previews and physical link/unlink are design simulations only.
They do not extend the implemented manual Box/query contract, establish physical placement or
activate device rules.

The phone app should offer the website's product functions, including Dashboard, Catalog, Inventory
and Deck Builder, plus app-specific capabilities. The maintainer's 2026-10-15 clarification
prioritizes Android and names two additions: scan a Cardstation QR to approve account login and
synchronization, and scan individual cards using the phone camera and local recognition. Further app
ideas remain unspecified. Equivalent user actions can use different layouts and input methods; the
accepted 2026-10-16 delivery selects the shared SvelteKit PWA for installation and QR authorization.
The current external API does not yet prove complete website feature parity.

The app should have a distinct mobile layout and navigation. The shared API must support both common
product functions and app extensions, including Cardstation authorization/sync and phone recognition
results, even when the ordinary website does not expose those workflows. The integrated QR API
supplies ordinary browser/device account sessions through the
[Auth contract](./05_auth.md#pwa-and-qr-sign-in-implementation-contract). Recognition results,
machine jobs, replay and synchronization still need separate reviewed contracts.

The 2026-10-15 scope explicitly allowed one web application to supply the ordinary website and an
installed PWA, with mobile layouts and additional app-mode workflows. App-specific visibility is a
presentation requirement, not a requirement for native code or a separate frontend. Viewport/input
adaptation and PWA launch mode are different signals. A standalone display-mode query can inform
presentation; account/device authorization remains in the backend. The current PWA delivery does not
select a packaged native client or recognition runtime. Retained web Scan upload/review behavior
remains compatibility functionality. Public reference preparation and authorized account mutations
remain distinct from local phone and Cardstation recognition.

The accepted `/app` install/launch hub, `/app/connect` camera/manual same-instance QR scanner and
`/auth/approve` signed-in decision page are defined in
[Frontend](./10_frontend.md#pwa-and-qr-presentation). QR sign-in appears alongside desktop password
login. The linked Frontend contract also owns responsive workspace navigation. Backend transport,
the manifest and worker are integrated; the PWA pages and navigation are implemented. Target
verification is recorded with the change.

During a sort run, the phone primarily provides login, operation and status. The Jetson Orin Nano
Super owns Cardstation capture, recognition, motors and sensors in the current research direction.
Earlier phone-host/controller alternatives remain background research. Low-level machine
implementation is outside this application pass. Retained work and behavior after disconnect still
need a contract. Loss of the backend and loss of the phone are different events.

Review each user action by supported client, durable-state owner, computation host, network and
hardware requirements and shared interface. The existing backend use cases remain implemented
responsibilities. QR device redemption is a shared API for a future Jetson client, not machine
enrollment, hardware control or implemented Cardstation synchronization. New machine and recognition
responsibilities are proposals until this review settles them.
[The client-responsibility decision](https://github.com/KyleDerZweite/spellbook/issues/205) tracks
the open split; the [sorter proposal](18_cardstation.md) owns its physical constraints. Final
reference-package, device-access, result and cross-client flow contracts depend on this review.
Simulator experiments, local hardware tests and 3D prototyping can compare variants separately. No
hardware test results have been supplied.

The
[scanner platform evaluation](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/scanner-platform-evaluation.md)
compares these options against primary sources and different operator/contributor perspectives. Its
recommendations and experiments do not settle this open split.

Scan UI development is paused by the product owner on 2026-10-07. Web navigation, Inventory and
Dashboard no longer expose Scan entrypoints. The mobile app omits the Scan action from Settings
while the server Scan pipeline is incomplete. The existing authenticated route, sessions, backend
contracts and API remain available to preserve prior work. The normal development launcher starts
the installed Python API, web application and independent workers, including the retained Scan
scaffold. Recognition changes are deferred.

Original phone images for later evaluation belong in `data/phone-scan-examples/`. Scan presentation
remains paused as described above. Git ignores images and annotations. This directory is not an
upload endpoint, Inventory import or active recognition pipeline; no accuracy result exists yet.

## Bounded Inventory HTTP reads

The accepted experimental v1 migration replaces `GET /api/v1/mtg/inventory` snapshot reads with an
InventoryPage DTO. It accepts normalized filters/order/group plus offset and limit, defaulting to 50
with a maximum of 500. Supplying `revision` pins the request; drift returns HTTP 409 with
`{ kind: 'RevisionChanged', revision }`. Entries, loaded memberships, query identity and complete
counts/set/group metadata share one snapshot. Timestamps are ISO strings and revisions are decimal
strings.

`GET /inventory/{entryId}` returns an owned entry, memberships and revision, or 404.
`GET /inventory/{entryId}/location` requires the expected revision and returns the matching absolute
index or null; drift returns the same 409 shape. All relative paths use the versioned MTG prefix.
Invalid queries return 400; invalid selected groups return 400 in the API and 404 in native page
loading. [The application contract](./04_application_contract.md#inventory-query-contract) owns
normalization and ordering; [OpenAPI](../../contracts/openapi.json) owns exact wire schemas.

If Inventory counts or a location index cannot be represented as a nonnegative safe JSON integer,
API reads and native page loading return HTTP 500 with
`Inventory totals cannot be represented exactly.` They never return rounded counts.
[Postgres](./07_postgres.md#inventory-read-and-write-consistency) owns decoding and SQL aggregate
rules.

Inventory POST/batch-add, PATCH/DELETE, bulk and import commit now return
`InventoryAcknowledgement`, replacing snapshots, nullable current entries and `{ ok: true }`
removals in experimental v1. Scan review wraps that original acknowledgement in the `Committed`
result described below. Every mutation requires a caller-retained request ID. PATCH supplies
quantity or signed delta and/or Notes; omitted fields remain unchanged. Notes requires
`notesRevision`. Ordinary delta reductions floor at one. Reviewed DELETE additionally requires
`expectedQuantity` in its JSON body. Import commits return compact resolved/unresolved/ambiguous
counts; preview retains review diagnostics.

New account-scoped Group routes are `GET/POST /inventory/groups`,
`PATCH/DELETE /inventory/groups/{groupId}` and `PUT /inventory/{entryId}/groups`; the latter
replaces complete whole-entry membership. Explicit `PATCH /inventory/{entryId}/position` reorders
entries. All relative paths use `/api/v1/mtg`. Unsupported Sources, enums and quantities fail with
controlled 400 before SQL. Missing owned subjects return 404; changed request intent, stale Notes
and reviewed-quantity drift return 409. Successful retries consume the original receipt and refetch
current bounded page/detail state separately. The
[application contract](./04_application_contract.md#inventory-query-contract) owns current-version
receipt replay, atomic lock order and exact replay semantics;
[OpenAPI](../../contracts/openapi.json) owns requests/responses. Scan uses the backend-owned module
and compact `Committed` response described below.

## Implemented API boundary

The independent Node API owns `/api/*` and `/openapi.json`; web forwards their public same-origin
paths with streaming bodies and separate Set-Cookie headers. The `/api/v1/mtg/...` API exposes
search, inventory, decks, import/export, and scan orchestration. The account routes expose Profile
read/patch, Dashboard summaries, password rotation and session inspection through the same backend
use cases as Settings/Dashboard. [Authentication](./05_auth.md#account-http-contract) owns their
exact contract; [route inventory](14_routing_and_games.md) lists their paths. External clients
authenticate with local session bearer tokens; the `/mtg/scan` workspace uses its browser cookie
with origin protection on mutations. See [authentication](./05_auth.md) for acquisition and
revocation. Its [credential form contract](./03_applications_and_api.md#authority-and-compatibility)
adds three fixed raw-form routes. Core form/schema verification remains in progress; these additions
preserve existing domain, receipt and cache semantics.

Authenticated clients can read `GET /api/v1/mtg/decks/{deckId}/availability`. The route checks deck
ownership and reuses the shared allocation function to compare that deck with current aggregate
inventory. Its response contains entry counts and totals for required, exact, alternate, and missing
copies. It makes no inventory changes or cross-deck reservations. See the
[product specification](02_product.md#deck-availability) for allocation semantics and
[OpenAPI](../../contracts/openapi.json) for the wire schema.

## Deck HTTP contract

Experimental v1 Deck responses now use explicit [Deck DTOs](../../contracts/src/decks.ts), ISO
timestamps and decimal revision strings. `GET /api/v1/mtg/decks` returns library metadata, totals
and covers; optional `deck=UUID` loads one owned composition and its relevant ownership aggregates.
It removes the previous full `inventoryCards` and `mutationRequests` fields. `GET /decks/{deckId}`
adds legality warnings and resolved safe documents. Existing authentication and ownership checks
apply to every Deck import and export.

`GET /decks/search?q=...` returns Catalog hits with account-owned aggregates. `GET /decks/ownership`
accepts repeated `canonicalCardId` values, at most 100, and returns owned-printing quantities.
Relative paths use `/api/v1/mtg`. These reads never transfer full Inventory. Availability keeps its
existing exact-before-alternate calculation.

Metadata PATCH changes supplied fields. Sending Description requires `descriptionRevision`; a stale
save returns 409 with `kind: DescriptionConflict`, saved `description` and `descriptionRevision`.
Card add/PATCH/DELETE, bulk and import commit return compact acknowledgements containing
`requestId`, `deckId`, `revision`, `changes` and `removedEntryIds`. Each change identifies the
entry, printing and role, with resulting quantity and applied delta. Add/PATCH require a
caller-stable request ID; card DELETE supplies it in the query. PATCH supports atomic signed delta
or the retained absolute quantity/role path. Ordinary negative deltas floor at one; explicit removal
and bulk decrement can delete.

Clients of the former snapshot mutations must retain the request ID for a failed intent, consume the
original acknowledgement and fetch current state separately. Changed-payload reuse returns 409
`RequestConflict`; Description conflict requires deliberate review/rebase.
[The application contract](./04_application_contract.md#implemented-deck-application-boundary) owns
replay and semantic replacement; [OpenAPI](../../contracts/openapi.json) owns exact schemas and
validation. Deck aggregate results outside the safe JSON integer range fail explicitly rather than
return rounded quantities.

## Portable Deck exchange

`POST /decks/import/preview` detects Arena/simple text, Spellbook CSV or Spellbook Deck JSON v1 from
the submitted `text`. It returns parsed records, resolved current Catalog documents,
unresolved/ambiguous records, warnings and optional Deck metadata. Arena supports `About` and `Name`
headers plus `Commander`, `Deck`, `Sideboard` and `Companion` sections. Set and collector-number
hints guide Catalog resolution; Arena text does not guarantee an exact Scryfall printing identity.
Simple quantity-name text intentionally loses printing choices, roles and Deck details.

`POST /decks/import/commit` creates a complete new Deck in the existing receipt transaction. The
`decks.importInto` web command adds every imported quantity to an owned existing Deck, merging
identical printing/role entries while retaining the target's name, format and description. Both
commands reject malformed, unsupported, ambiguous or unresolved records instead of dropping entries.
Commit resolves again, and the mutation transaction verifies every selected printing against the
current Catalog before writing. Existing request IDs, fingerprints, ownership checks and original
acknowledgement replay remain authoritative.

`GET /decks/{deckId}/export?format=arena|simple|csv|json` downloads the requested format with
`Cache-Control: no-store`. CSV and JSON preserve Deck name, format, description, exact
`catalogCardId`, quantity and all four roles. JSON has exactly `schema: "spellbook.deck"`, integer
`version: 1`, `name`, `format`, `description` and `cards`. Each card has exactly `catalogCardId`,
integer `quantity` and `role`. [OpenAPI PortableDeckV1](../../contracts/openapi.json) owns the
schema; unsupported versions, duplicate JSON keys and extra fields fail explicitly. Account IDs,
revisions, Inventory and derived Token requirements are excluded.

CSV requires the exact header `name,format,description,catalogCardId,quantity,role`. The first data
record supplies Deck metadata; later records leave all three metadata cells empty or repeat
identical values. Records use standard CSV quoting for commas, quotes and multiline descriptions. A
single metadata row with its three card fields empty represents an empty Deck. CSV and JSON metadata
supplies the new Deck's details; Arena `About`/`Name` supplies its name, and text without that
header requires the caller's name. Empty portable Decks are supported. Imports and exports are
bounded to 100,000 UTF-16 code units, 1,000 card records and quantities from 1 through 10,000 per
record. Merged quantities remain subject to the existing command limit. Web uploads additionally
require UTF-8, at most 400,000 file bytes and a total form body of at most 1 MiB.

`POST /decks/missing-export` accepts `{ deckIds, mode?, includePrinting? }` (1 to 50 owned Deck
UUIDs; `mode` defaults to `"sum"` and accepts `"max"`; `includePrinting` defaults to `false`) and
returns `Cache-Control: no-store` JSON containing aggregated missing items, Basic Land and budget
(`unitPriceEur < 0.50`) copy counts, `bulkHintEligible`, and formatted `cardmarket`, `tcgplayer` and
`text` outputs.

There is no PDF API, MTGO `.dek` adapter, hosted-URL fetch or share-code import. These formats have
parser/roundtrip coverage, not verified external-client acceptance. The
[frontend owner](./10_frontend.md#shared-deck-ui) records native browser printing and import
entrypoints.

## Deck choice read

`GET /api/v1/mtg/decks/choices` uses the existing cookie or bearer authentication and delegates to
backend Decks `getDeckChoices`. It returns `{ items, nextOffset, selected }`, with only
`{ id, name, format }` in each summary and `Cache-Control: no-store`. It loads neither Deck
entries/Description nor Inventory availability. Existing Deck snapshot and mutation routes retain
their contracts.

`query` is an optional literal case-insensitive Deck-name substring of at most 200 characters.
Percent, underscore and backslash are literal. `offset` defaults to 0 and accepts decimal integers
from 0 through 1,000,000. `limit` defaults to 20 and accepts decimal integers from 1 through 50.
Ordering uses the existing ICU root name collation followed by UUID. A limit-plus-one read returns
the next offset without counting all Decks. At the accepted offset ceiling, `nextOffset` is null
rather than an invalid continuation. This is an addressing bound, not a Deck membership cap; the
selected owned lookup remains independent of the visible page. Optional UUID `selectedDeckId` has a
separate bounded owned lookup, independent of the page and filter; missing and foreign IDs both
return `selected: null`. Omission never selects a Deck. Unknown/repeated parameters and invalid
values return 400, and invalid authentication returns 401. [OpenAPI](../../contracts/openapi.json)
owns exact wire schemas. The Card picker and native Card actions remain planned.

## Request validation

JSON handlers use the shared [request reader](../../backend/api/src/spellbook_api/http/parsing.py).
They require `application/json`, valid UTF-8, and a top-level object. The reader counts streamed
bytes and rejects bodies over 1 MiB, including requests without a trustworthy `Content-Length`.
Wrong media types return HTTP 415, malformed JSON or non-object bodies return HTTP 400, and
oversized bodies return HTTP 413.

Supplied scalar values keep their declared types. Strings are not coerced into numbers, and numeric
values must be finite. Route and domain validation enforce UUID identifiers, supported roles and
finishes, quantities, and ownership. Omitted or null optional values use only the handler's
documented defaults.

Search and printing pagination accept decimal integer query strings, not negative values, fractions,
exponent notation, or nonfinite values. Search `limit` defaults to 20 and accepts 0 through 500.
Printing `limit` defaults to 100 and accepts 1 through 100. Both offsets default to zero and accept
integers through 1,000,000. Invalid pagination returns HTTP 400.

[Postgres](./07_postgres.md#mutation-replay) owns request fingerprint storage and HTTP 409 replay
conflicts. The [OpenAPI route](../../backend/api/src/spellbook_api/http/application.py) owns
endpoint-specific fields and responses.

## Scan uploads

The authenticated Scan endpoint accepts a raw JPEG, PNG or WebP image body of at most 10 MiB at
`POST /api/v1/mtg/scan/sessions/{sessionId}/frames`. The `Content-Type` must match the image
signature. An upload is accepted only for an open, owned Scan session. Browser cookie requests
require the application Origin; bearer-only clients can omit Origin, but a foreign Origin is
rejected.

**No uploaded image is stored on disk, in S3, or in PostgreSQL.** The Python API keeps the validated
request bytes in memory, calls the Scan worker synchronously with base64-encoded bytes and a SHA-256
digest, validates the echoed digest and the worker result, and drops the image bytes when the
request ends. The worker also decodes and checks the digest only in memory. There is no durable
image queue, object-key reference or image download endpoint. No session image survives a restart or
is available to another browser/device.

The Scan worker currently returns a `stub-v1` `no_match` response. Recognition, OCR and embeddings
are not implemented there; the image handoff supports a future recognition implementation without
introducing storage. The 30-second worker deadline, 1 MiB response cap, candidate validation and
Catalog identity checks remain. Only the recognition metadata, candidate list, session/review
records and confirmed Inventory changes are persisted.

Upload processing and worker communication happen before the short PostgreSQL recording transaction.
Account and ScanSession authority are checked again before recording. On failure or cancellation, no
image cleanup job is necessary. A dropped COMMIT response can leave committed metadata, but never an
image object. The client can reread the Scan session; retries of uploads remain non-idempotent.

S3 storage, local scan volumes, the previous multipart Scan-upload protocol, and
`GET /scan/artifacts/{artifactId}/image` were removed together under the pre-release
interface-replacement policy. The browser may show its just-selected image through a temporary local
`blob:` URL and revokes that URL on teardown; after reload only review metadata remains. Existing
historical local/S3 objects from previous deployments are **not** deleted by the migration.
Operators should review and remove those separately under their retention policy.

## External scanner results

The [OpenAPI route](../../backend/api/src/spellbook_api/http/application.py) owns wire schemas.
Current scanner operations include:

| Operation          | Route under `/api/v1/mtg`                                       | Behavior                                                                |
| ------------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| List sessions      | `GET /scan/sessions`                                            | Up to 100 owned sessions, newest update first                           |
| Submit recognition | `POST /scan/sessions/{sessionId}/artifacts/{artifactId}/result` | Replace an owned artifact's candidate result without changing inventory |

A recognition submission includes `status`, `modelVersion`, and up to 20 distinct printing
candidates. Each candidate includes `catalogCardId`, finite `confidence` from 0 to 1, and optional
notes. The server resolves authoritative card metadata through the active
[catalog generation](./06_catalog.md); a client cannot choose ownership or substitute catalog names
and identities.

`matched` requires at least one candidate, `ambiguous` requires at least two, and `no_match` or
`failed` requires none. Writes lock the session and reject committed or cancelled sessions. Repeated
submissions replace the same artifact result and create no additional artifact or inventory entry.
The endpoint has no event ID, payload digest, or stale-result version check. A delayed result can
replace a newer candidate result while the session remains open for review.

Session creation and frame upload have no caller-supplied idempotency key. Review commits use the
existing `requestId` boundary. These are separate guarantees; commit idempotency does not make the
entire capture pipeline replay-safe.

This endpoint accepts results from an external recognizer, but Spellbook's own worker remains a
scaffold. Device jobs, tray routing, physical copies, locations, and deck assignments remain
proposed in the [card robot integration](18_cardstation.md).

## Selected reads and compact review commits

Selected session reads use a repeatable-read snapshot with independent artifact/review UUID cursors,
default 50 and maximum 100 rows per collection. Complete owned counts and the latest result are
included even when its artifact is outside the current page. Lists return at most 100 owned
sessions. All timestamps are ISO strings. Scan images are transient request bytes, never a saved
session resource or later download.

Experimental v1 changes in place: old database-shaped Scan rows and raw worker results become
explicit JSON-safe session, artifact, result and review DTOs. Review requests now send
`{requestId,sessionId,items:[{id?,scanArtifactId,catalogCardId,finish,condition,quantity}]}`.
Display metadata, scores and identity supplied by clients are not write authority. Manual Catalog
selection remains valid after `no_match`. The frontend retains an immutable attempted body and
request ID for network retry, preserves failure drafts and refetches only current bounded selected
state after success. A confirmed write retains its original acknowledgement while the separate
selected-state read runs. If that read fails, the saved state remains confirmed and
`Retry saved scan details` retries only the read. Read recovery updates saved results independently
of local selection, confirmation, quantity/variant and chosen files. Later choices and unmounted
session lifetimes cannot be overwritten. Workspace synchronization refreshes only bounded recent
sessions and the selected result; remote closure disables commit without discarding review choices.
A changed saved artifact requires explicit review before another commit; native no-JavaScript Scan
entry is not implemented.

Current Scan receipts use the `scan-intent-v3` fingerprint and return
`{kind:'Committed',sessionId,acknowledgement}` containing the original compact Inventory
acknowledgement. Scan persists selections, Inventory effects/revision, receipt and committed state
atomically with lock order Profile/account, ScanSession, Inventory parent, sorted entries, then
sorted groups. No full Inventory snapshot or unrelated position reflow occurs.

Within the current version, replay returns the original `Committed` result after account locking and
current authority revalidation, including after Catalog pruning or later Inventory changes. The
client retries its frozen original body and request ID; changed intent returns a request conflict.
Historical hashes, NULL acknowledgements and verification adapters have no fallback or upgrade
guarantee under the [pre-release policy](../../CONTRIBUTING.md#replacing-interfaces).

## Data boundaries

Binary uploads are processed in memory and discarded. Postgres stores account ownership, scan
session state, recognition metadata, review entries, and mutation request IDs, but never uploaded
image bytes or storage keys. Uploading an image never adds cards directly to inventory.

Recognition evidence does not itself authorize Inventory changes.
[ADR-0023](adr/0023-local-recognition-in-scanner-clients.md) replaces the former server-recognition
proposal with local scanner clients. Current upload, external-result and review-commit contracts
remain implemented; device intake, physical identity and any change to the review requirement need
separate decisions.

## Proposed recognition pipeline

[ADR-0023](adr/0023-local-recognition-in-scanner-clients.md) owns the local-recognition direction.
Capture, preprocessing, candidate recognition, exact-printing recognition and any Condition
estimation need a reviewed execution-host allocation across phone, sorter and potentially browser.
No production recognizer is implemented. The planned app follows the
[native mobile delivery](./03_applications_and_api.md#mobile-delivery) contract. The current backend
Scan worker remains a scaffold for the existing upload contract; it is not the chosen future
inference host.

The following are evaluation steps, not selected models or packages:

1. Capture one presented card, bound image dimensions and memory, correct orientation and
   perspective, and retain usable crops locally. Capture quality is separate from identification
   confidence.
2. Compare inexpensive text or image baselines and, where useful, visual candidate retrieval. Keep
   different printings distinct, including language and collector-number differences. Shared artwork
   is insufficient evidence for an exact printing.
3. Verify candidate evidence and preserve ambiguity, missing attributes and unknown cards. A phone
   client can show review immediately; the sorter can separate its time-critical attribute decision
   from a slower local exact result.
4. Send recognition evidence and agreed device outcomes through authorized backend contracts.
   Backend resolves Catalog identity and enforces account, validation and mutation rules. It does
   not interpret user pixels, run OCR or infer the printing. A results-only device protocol is not
   implemented by the current artifact-bound endpoint.
5. Keep confirmed ownership intake and physical placement distinct from recognition. Existing
   explicit review stays authoritative until a coherent device workflow selects any change. Unknown
   provenance and the strategy against duplicate physical-card intake remain open.

Machine timing and actuator control belong to the device project. Hosting recognition and job
planning on Jetson or a supporting phone is part of the open client comparison. The intended sorter
does not wait for Cloud inference. Backend availability can delay synchronization and account
effects, not create evidence of physical arrival. Recognition runtime, offline device authorization
and result recovery remain unselected.

## Proposed visual matching

Evaluate candidate methods on each intended client before choosing a package or runtime. A
comparison may include OCR clues, perceptual hashes or aligned image comparison, and learned image
embeddings. Their value depends on representative captures and exact-printing failures, not presumed
model quality. A shared logical recognition contract does not establish that the same executable,
model engine or index runs on phones and Jetson.

[OpenCV's transform API](https://github.com/opencv/opencv/blob/4.x/modules/imgproc/include/opencv2/imgproc.hpp)
provides perspective transforms, and its
[perceptual hash implementation](https://github.com/opencv/opencv_contrib/blob/4.x/modules/img_hash/include/opencv2/img_hash/phash.hpp)
is a baseline candidate.
[Tesseract's image-quality guidance](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html)
describes preprocessing and regional text recognition. These references identify available
techniques, not selected dependencies or measured MTG accuracy.

The concept allows central preparation of public reference images, features and embeddings for local
retrieval. Such artifacts would need Catalog generation, printing/face identity, source-image digest
and model/preprocessing versions. They are separate from inference on user captures. Build,
download, atomic activation, compatibility and recovery contracts remain unbuilt. Scryfall's
[card fields](https://scryfall.com/docs/api/cards) distinguish printing IDs, language, collector
numbers and artwork IDs shared across reprints.

The former PostgreSQL visual-retrieval and server OCR proposals are withdrawn. Catalog publication
remains in PostgreSQL; no vector package, local index format or model is selected. Keep client
reference requirements under a reviewed contract before adding preparation or distribution
infrastructure.

## Proposed owned-card indexing

The global catalog contains public printing reference data. An inventory entry records one account's
quantity, finish, and condition for a printing. The [domain model](00_glossary.md) owns these
definitions; an individual physical copy currently has no persistent identifier.

For server-side owned search, filter inventory by the authenticated account and join its printing
IDs to the active PostgreSQL catalog generation. Apply catalog text and printing filters there,
together with owned quantity, finish, and condition filters. Reuse existing indexes first and
inspect representative query plans before adding indexes. Never copy private quantities, notes,
images, or ownership markers into the global catalog or create a separate search document for each
owned copy.

Catalog publication does not remove owned entries. Current bounded Inventory search filters stored
entry metadata in SQL and uses the active catalog only for set metadata/progress. Rich catalog-field
joined owned search remains proposed. Candidate retrieval searches global printings, since an import
may identify a card the account does not yet own.

Catalog identity and image similarity cannot distinguish two physical copies of the same printing.
Deduplicating by printing ID would incorrectly discard a second legitimate copy; treating every
photograph as a copy would double-count recaptures. Proposed capture or event identifiers prevent
software replay, while a later physical-card cycle or copy record must establish whether the card
itself is new. The current candidate endpoint's missing stale-result and event protocol remains a
separate follow-up, as described above. A single ordinary capture does not reliably establish foil
treatment or condition. Keep those fields under user confirmation; do not infer them from a
printing's available finishes.

## Recognition evaluation and device limits

Before choosing a package or model, label captures from the intended cameras and cards. Include
sleeves, glare, blur, rotation, alternate frames, shared-art reprints, multiple languages,
double-faced cards, unreadable text, and cards absent from the catalog. Split evaluation by physical
copy and capture session so near-duplicate photographs cannot inflate the result.

Measure exact-printing top-one accuracy, shortlist recall, false matches on unknown cards, rejection
and correction rates, and end-to-end latency. Record preprocessing, inference, retrieval, peak RAM,
and GPU memory separately. Choose confidence thresholds from held-out data and the cost of a wrong
printing; scores from different methods are not interchangeable probabilities.

A Jetson remains an optional capture or recognition host.
[NVIDIA's Jetson PyTorch installation guide](https://docs.nvidia.com/deeplearning/frameworks/install-pytorch-jetson-platform/index.html)
ties its wheels to specified JetPack releases. Verify the exact board, ARM64 packages, Python
version, CUDA and runtime versions, model operators, and memory on that board. The current server
Python runtime does not establish compatibility with an OCR or GPU package. The existing API can
receive captures, but the selected future direction recognizes them locally. Neither that upload
capability nor server tests establish client inference performance.

The [card robot proposal](18_cardstation.md) owns physical jobs, movement events, and recovery.
Recognition can select candidates only for the stack actually fed into the device. Sorting already
owned cards must not import them again, and repeated images of one held card must not count as
additional copies. Inventory elsewhere does not establish physical access. Tray placement, copy
tracking, and deck assignment require their own confirmed device outcomes and future persistence.

External recognition sources above were reviewed on 2026-10-03. No OCR accuracy, embedding
advantage, Jetson compatibility, or robot throughput has been measured for Spellbook.

## Bounded Deck directory HTTP contract

Authenticated `GET /api/v1/mtg/deck-library` accepts `dirQ`, `dirFormat`,
`dirSort=updated:desc|name:asc|name:desc`, `offset`, `limit=1..200` and optional `expectedRevision`.
Default limit is 40. `revision` is a supported expected-revision alias. The directory query is
separate from the Web selected Deck's Catalog `q`. Responses include normalized query identity,
directory revision, unique matching/global totals and bounded metadata. Compositions and Inventory
are absent.

`GET /deck-library/locate?deckId=UUID` uses the identical normalized query and deterministic sort.
Expected-revision mismatches return 409 `RevisionChanged`.

Existing `GET /decks` and default `GET /decks/{deckId}` retain their public Snapshot contracts.
`GET /decks/{deckId}?selectedOnly=true` independently loads only the owned selected Deck and its
relevant composition/ownership/value evidence. Web selected reads use that explicit bounded option
and remain usable outside directory filters or cache ranges. The accepted narrow refresh projection
adds `includeLegality=false` only with literal `selectedOnly=true`, omitting `warnings` and
`deckDocuments` while retaining the coherent Composition/Availability/Value snapshot. Missing or
literal `true` preserves existing responses. Invalid or repeated `includeLegality` values and
invalid narrow combinations return 400. Both successful projections use `Cache-Control: no-store`.
The existing `selectedOnly` parser remains compatible.
[Frontend refresh ownership](./10_frontend.md#selected-deck-refresh-contract) defines which
consumers may retain previous Legality/documents.

## Reference price HTTP contract

Public `GET /api/v1/mtg/prices` requires one UUID `printingId` and `finish=nonfoil|foil`. This and
canonical Catalog reads are explicit public operations under the MTG prefix. Private MTG reads and
mutations retain authentication. No public POST batch exists without a caller need. Authenticated
`POST /api/v1/mtg/inventory/prices` accepts only `entryIds`, 1 to 100 distinct UUIDs. Backend
derives printing/finish/quantity from owned entries. Any missing/foreign entry produces a sanitized
404; invalid or extra fields, duplicate IDs and over-limit input produce 400. Cookie POST keeps the
existing same-origin check; bearer authority remains session-produced.

Reads return 200 for evaluated Known/Unknown market results and 503 for operational read failures.
Response-level evaluatedAt/publications are consistent across the batch. Coverage counts only
requested owned quantities; stale is a subset of covered. [OpenAPI](../../contracts/openapi.json)
owns exact schemas and [valuation](./08_valuation.md#implemented-market-references) owns observation
eligibility. All responses are JSON-safe and no-store. Responses expose enabled optional providers
and bounded public market history. Account totals and personal history use the private Inventory
value contract below.

Public `GET /api/v1/mtg/prices/history` accepts one printingId/finish, optional days 1 to 90
(default 30) and repeated source filters (at most three distinct configured sources). It returns at
most 270 dated public points with actual time precision and immutable source/point digests, never
private holdings. Invalid/extra queries return 400; operational reads return 503. Current reference
responses include safe sourceStatuses and distinguish Instant sourceTime from Day
sourceDate/asOf/freshnessPolicy.
[Valuation](./08_valuation.md#optional-references-and-public-source-history) owns provider selection
and history.

## Private Inventory value HTTP contract

Authenticated `GET /api/v1/mtg/inventory/value` returns the current estimate.
`GET /api/v1/mtg/inventory/value-history` accepts `days=1..366`, default 30, or paired `from` and
`to` ISO dates for at most 366 closed reporting dates. These modes are mutually exclusive. Optional
`printingId` is a UUID; `finish=nonfoil|foil` and `condition=NM|LP|MP|HP|DMG` require that printing.
Unknown or repeated parameters, invalid dates, reversed windows and future reporting dates
produce 400. Missing authentication produces 401; unavailable valuation produces 503. Both routes
use `private, no-store` and derive account identity from the authenticated actor.

History returns explicit `Gap` or `Captured` points, coverage and stored observation/calendar
metadata, without holdings or raw evidence. Required `nextDayBoundary` and `nextRefreshAt` support a
single boundary-triggered refresh. [Valuation](./08_valuation.md#reviewed-personal-history-contract)
owns stored closure and identity-filtered known-zero semantics. Dashboard and selected-Deck reads
include coherent optional valuation results; valuation errors preserve otherwise valid account and
Deck data.
