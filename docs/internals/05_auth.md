# Authentication

- Status: Canonical
- Last Reviewed: 2026-12-11
- Source of Truth: code
- Update Triggers:
  - Credentials, sessions, bearer tokens, origin checks and safe HTTP validation errors
  - Versioned account APIs, module ownership, Python runtime and interface removal
  - QR challenges, session-bound decisions, requester cookies and PWA delivery
  - Linked device sessions, device metadata, sliding device lifetime and device limits
  - Trusted actor authority, protected routes, agent discovery and post-login destinations
  - Preferences, profile validation, password changes and summary failure reporting
  - Workspace and application resource lifetime, native operators and SavedState authority
  - Environment isolation, Demo mode and Catalog-preserving private reset
- Related Docs:
  - [Postgres](./07_postgres.md)
  - [Frontend](./10_frontend.md)
  - [Routes](14_routing_and_games.md)
  - [Local authentication operations](../operations/01_local_auth.md)
  - [Deployment](../operations/00_development_and_deployment.md)
  - [ADR-0009](adr/0009-local-authentication.md)
  - [Application contract](./04_application_contract.md)
  - [Independent applications](./03_applications_and_api.md)
  - [Python migration](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md)

Spellbook authenticates local accounts by username and password. `user_profiles.account_id` remains
the stable ownership key for inventories, decks, and scans. Registration generates a new account ID;
operator enrollment preserves an existing account ID.

The Python API implements Auth, QR authorization, Profile preferences and password bridges in
[Core Auth](../../backend/core/src/spellbook_core/auth.py),
[QR](../../backend/core/src/spellbook_core/qr.py),
[Profile](../../backend/core/src/spellbook_core/profile.py) and the production
[HTTP registry](../../backend/api/src/spellbook_api/http/application.py). The candidate preserves
existing scrypt/session storage, trusted Actor methods, API error bodies and native credential
forms. Registration stores the profile, credential and initial session atomically. The guarded
[PostgreSQL regression suite](../../backend/core/tests/test_auth_profile_postgres.py) covers the
intended transaction and race scenarios; it requires an assigned disposable database. Component
tests with application doubles establish adapter behavior, not PostgreSQL acceptance. Dashboard uses
the integrated Valuation dependency; Python is the default API in the unmerged candidate. The
[Python migration contract](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md)
owns the remaining integration and production authority.

Canonical Auth/account operations use `/api/v1/auth/...` and `/api/v1/account/...`; MTG Dashboard
uses `/api/v1/mtg/dashboard`. [ADR-0029](adr/0029-remove-replaced-interfaces.md) removes previous
API paths without aliases or redirects. Browser QR cookies are created and cleared at
`/api/v1/auth/qr`; the account session cookie remains scoped to `/`.

## PWA and QR sign-in implementation contract

The authorized 2026-10-16 delivery is one PR against current `main`: an installable, online-first
SvelteKit PWA with mobile navigation, camera QR scanning, and QR sign-in beside the existing
password form. A signed-in phone explicitly approves a new browser session. The same JSON protocol
supports a later Jetson client obtaining an ordinary bearer session. This delivers account sign-in,
not physical device ownership, motor control, card recognition, complete offline account data or a
native Android package.

Backend Auth exposes `auth.qr.create`, `inspect`, `decide` and `redeem` through the shared
application interface. The [QR module](../../backend/core/src/spellbook_core/qr.py) owns
PostgreSQL-backed authorization; [migration 0024](../../backend/drizzle/0024_qr_authorization.sql)
adds challenge persistence without changing existing account or session identities. Contracts owns
JSON-safe request/result shapes. The API owns API Origin checks, QR handlers and separate Set-Cookie
headers. Frontend owns HttpOnly browser-cookie delivery, QR rendering, camera scanning, HTML forms
and the approval marker. Web runtime imports no backend implementation; local Account session
semantics remain authoritative. No external identity provider is introduced.

The protocol is:

- `POST /api/v1/auth/qr/requests` accepts `{ kind: 'browser' | 'device' }`. Device requests may add
  self-reported `deviceName` and `deviceType`, described under
  [linked device sessions](#linked-device-sessions); browser requests reject them. It creates a
  five-minute request with independent random 32-byte public `code` and private `requesterSecret`.
  Only their digests persist. Response includes `code`, `kind`, `expiresAt`, `interval: 3` and
  same-instance `verificationUri`. Browser requests store the code-bound private credential in the
  five-minute `spellbook_qr_requester` HttpOnly, SameSite=Lax cookie scoped to `/api/v1/auth/qr`,
  use Secure over HTTPS, and omit the secret from JSON. Device requests return the secret to that
  requester. Browser JavaScript never receives the account session token.
- `GET /api/v1/auth/qr/requests/{code}` requires an authenticated actor and returns only `code`,
  `kind`, `status`, `createdAt` and `expiresAt`, plus `deviceName` and `deviceType` for device
  requests. An owned account is not selected by client input. The approval page displays the
  signed-in username, same-instance origin, display code and request time, with a warning before
  explicit Approve or Deny. Scanning never approves automatically.
- `POST /api/v1/auth/qr/requests/{code}/decision` accepts only `{ decision: 'approve' | 'deny' }`
  and an optional boolean `confirmed` from an authenticated actor that is not a linked device
  session. Approving a device request requires `confirmed: true`; otherwise it returns HTTP 400 with
  kind `ConfirmationRequired` and leaves the request pending. The first decision is immutable and
  bound to the approver's exact live session. Identical repeats from that session remain idempotent
  after consumption and never issue another session; conflicting decisions or a different approver
  return 409.
- `POST /api/v1/auth/qr/token` accepts `code` and the device requester's secret, or the matching
  browser secret cookie. Pending requests return `{ status: 'pending' }`. Denied, expired and
  consumed requests return their explicit terminal status. Approved requests issue and consume at
  most one new session in one transaction. Browser success writes the normal session cookie and
  returns `{ status: 'authenticated', expiresAt }`; device success additionally returns `token` and
  creates a linked device session. It never grants a session to a caller knowing only the public QR
  code.

## Mobile link

A signed-in browser can sign in the mobile app. The link is a device request created by the owner
and claimed by the phone, so decisions, polling, expiry and issuance follow the protocol above.
[Migration 0034](../../backend/drizzle/0034_mobile_link_requests.sql) adds `owner_session_hash` to
`qr_authorizations` and leaves `secret_hash` null until the claim.

1. `POST /api/v1/auth/qr/links` with `{}` requires a password session. Linked device and shared Demo
   sessions receive HTTP 403. It returns `code`, `expiresAt`, `interval` and `qrUrl`, which is
   `<public origin>/#mobile-link=<code>`. The fragment keeps the code out of access logs.
2. The app scans `qrUrl`, selects that server and calls `POST /api/v1/auth/qr/links/claim` without a
   session, sending `code`, `deviceName` and optional `deviceType`. The first claim wins and
   receives `requesterSecret` and `comparisonCode`. Unknown, expired and claimed codes return
   HTTP 404.
3. The browser polls `GET /api/v1/auth/qr/requests/{code}`, which adds `comparisonCode` for a link
   (null before the claim), and shows the device name and code. Approval uses the decision endpoint
   with `confirmed: true`. Denial also cancels an unclaimed link.
4. The app polls `POST /api/v1/auth/qr/token` with its secret and receives one linked device
   session.

Only the session that created a link can inspect or decide it; others receive HTTP 404. Someone who
photographs the QR can claim it first but cannot redeem it without approval. The comparison code
derives from the claiming device's secret, so the owner's phone does not show the attacker's code.

## Linked device sessions

A card sorting robot such as the Cardstation signs in through the device QR flow and receives a
session for the approving person's own account.
[Issue #199](https://github.com/KyleDerZweite/spellbook/issues/199) tracks this design. A linked
device session is an `auth_sessions` row with a `device_id`; browser and password sessions keep the
device columns null.

**Device metadata.** A device request may send `deviceName`, trimmed to 1 to 64 UTF-16 units without
control, format (including bidirectional overrides) or line/paragraph separator characters, and
`deviceType` (`cardstation`, `scanner` or `other`). `deviceType` defaults to `other` when a name is
given and is otherwise null. Null values count as omitted. Browser requests with either field return
HTTP 400. [Migration 0028](../../backend/drizzle/0028_linked_device_sessions.sql) stores both on
`qr_authorizations`. The [devices module](../../backend/core/src/spellbook_core/devices.py) and the
[contract](../../contracts/src/devices.ts) own the shared validation.

**Approval.** The values are self-reported and unverified. `/auth/approve` labels the name as
reported by the device and shows the device type, the display code, the request time (`createdAt`)
and the warning "Only approve if this device is in front of you and shows the same code." Device
approval requires an explicit confirmation checkbox. The client sends it as `confirmed: true`, and
the decision API enforces it for every caller. The display code is the first 8 characters of the
public code, grouped as `XXXX-XXXX` with case preserved, so the person compares it with the code on
the device screen. A shared helper per platform formats it.

**Session row.** Redemption stores a new random `device_id`, the request's `device_name` and
`device_type`, and `last_seen_at`. `GET /api/v1/auth/session` returns `device: { id, name, type }`
for a linked device session and `device: null` otherwise.

**Lifetime.** Browser and password sessions keep the fixed 30-day expiry. Device sessions slide:
`expires_at = min(now + 90 days, created_at + 365 days)`. Session inspection stays a read-only
transaction. After a successful read, the credential entry point `inspect_session` renews a device
session in a separate short write when `last_seen_at` is at least 24 hours old, setting the new
expiry and `last_seen_at = now`. Renewal is best effort: a database error is logged as a warning
without token data, and the still valid session is returned unrenewed. The write skips a row locked
by another transaction and changes nothing for a younger `last_seen_at`, so at most one renewal
happens per session and day. A device session expires after 90 idle days and at the latest 365 days
after linking. The migration limits the `saved_state_auth` notification to inserts, deletes and
updates of other columns, so renewal and rename do not revalidate the account's SavedState streams,
while revocation still does.

**Limits.** One HTTP guard, `require_account_owner` in the
[router auth module](../../backend/api/src/spellbook_api/http/auth.py), returns HTTP 403
`{ kind: 'DeviceSessionForbidden' }` for linked device sessions on password changes (JSON and form
bridge), QR approve/deny decisions and every `/api/v1/account/devices` endpoint. Device sessions
keep the other account and MTG routes of an ordinary session. Logout, password change and operator
recovery delete device sessions like any other session.

**Management.** These routes accept a bearer token or browser cookie like the other account routes:

- `GET /api/v1/account/devices` returns
  `{ devices: [{ id, name, type, createdAt, lastSeenAt, expiresAt }] }` for the current account's
  live device sessions, newest first.
- `PATCH /api/v1/account/devices/{id}` accepts exactly `{ name }` with the same name validation and
  returns the updated device.
- `DELETE /api/v1/account/devices/{id}` deletes that session and returns HTTP 204. Bearer callers
  may omit Origin without a body.
- Unknown, malformed and other accounts' IDs return HTTP 404.

The `/settings` page lists linked devices with name, type, linked date and last activity, and offers
rename, revoke and [mobile link](#mobile-link) creation. Revocation asks for confirmation first.

Browser creation/redemption rejects an already authenticated browser rather than silently switching
accounts. An unsigned requester cannot assert a desired account; account choice happens on the
explicit signed-in approval screen. Cookie mutations require matching Origin. Native JSON callers
may omit Origin, but supplied foreign/null Origin is rejected. Authenticated operations retain
Authorization-before-cookie precedence. QR responses use `Cache-Control: no-store`. All `/auth/*`
and `/app*` page responses also use `no-store` and `Referrer-Policy: no-referrer`. URLs, QR images,
logs and LocalStorage contain no requester secret or session token.

The approval page returns the reviewed username and a code-scoped HMAC marker derived from that
exact session in the same server load. Its native and enhanced forms submit the marker with the
decision. A changed account or session returns 409 before deciding the challenge and requires
renewed review. The marker reveals no session token and cannot authorize another code. Inherited
layout data does not select the displayed approval account.

Approval/redeem follow existing Profile-first lock order. After locking the Profile and request,
recheck wall-clock expiry and acquire a live approver-session share lock before issuing a session.
Logout, password rotation/recovery and session expiry before redemption invalidate authorization.
Session issuance and consumption commit together; concurrent redemption creates one session. A lost
successful redemption response requires a new QR request, with no automatic reissuance from the
consumed request. The UI must explain this recovery.

Creation and decisions have separate bounded attempt limits; polling has a larger allowance and one
physical request at a time. Expired rows are removed opportunistically in bounded batches through an
expiry index. These limits are per process, as with existing password protection; multi-replica
public hosting retains its proxy rate-limit requirement.

The service worker caches only build-listed immutable JavaScript/CSS, existing public app icons/logo
and `offline.html`. Navigations use the network, with the public fallback only on a network error;
HTTP error responses retain their status and body. Private SSR pages, API responses, authentication,
QR state and card artifacts remain network-only. A fresh page activates a waiting worker and checks
for updates. Open pages check every 30 minutes and keep their drafts. The PWA uses HTTPS outside
localhost. Installation does not establish offline Inventory writes or recognition support.

The backend QR transport, manifest and service worker are integrated. The PWA pages and navigation
are implemented. [Frontend](./10_frontend.md#pwa-and-qr-presentation) owns the accepted page
contract; [repository verification](../operations/02_verification_and_ci.md#pwa-and-qr-verification)
owns commands and evidence limits. Record browser acceptance with the change.

Acceptance requires PostgreSQL and built-HTTP tests for browser/device issuance, bearer/cookie
precedence, Origin rejection, explicit approval/denial, wrong secret, expiry after lock waits,
conflicting accounts/decisions, revocation and concurrent redemption. Rendered desktop/mobile
journeys cover password fallback, QR waiting/expiry/retry, approval and PWA
installation/offline/update presentation. Native device acceptance belongs to the Expo delivery
under [ADR-0031](adr/0031-expo-mobile-app-replacing-kotlin-android.md).

## Application ownership

The backend [local-authentication use case](../../backend/core/src/spellbook_core/auth.py) owns
credential validation, hashing, rate/derivation limits and database sessions. The
[Python API host](../../backend/api/src/spellbook_api/main.py) supplies database and Demo
configuration to the
[backend application constructor](../../backend/api/src/spellbook_api/application.py) and owns
resource lifetime. [`contracts/src/auth.ts`](../../contracts/src/auth.ts) owns safe user/session
shapes; `expiresAt` is an ISO string. Frontend uses a request-bound
[remote client](../../frontend/src/lib/server/remote/client.ts), local error types, browser cookies
and native form results. It selects only the browser cookie for SSR/forms; incoming bearer headers
do not replace that identity. Public API paths retain Authorization-before-cookie selection.
Successful identity/session response shapes remain unchanged. The native HTTP adapter returns safe
structured errors with numeric HTTP `status`, `message`, optional `kind` and the reviewed conflict
or field details. It uses 400 for request validation and never exposes raw Pydantic inputs.

The shared [profile contract](../../contracts/src/profile.ts) owns avatar/artwork IDs, defaults, ID
validation, contact-email normalization and profile patch/read types.
[profile-card.ts](../../contracts/src/profile-card.ts) owns full card validation, limits, mana
grammar, defaults and KPI names. Frontend owns labels/image paths and current-metric rendering. The
backend [Profile use case](../../backend/core/src/spellbook_core/profile.py) owns preference/card
persistence and aggregate profile totals. Settings forms and account HTTP adapters call these same
use cases. Password handling delegates to backend Auth; the removed Settings/Profile persistence
imports no longer need boundary exceptions.

Backend authentication, session validation and inspection produce server-side actors associated with
their validated session. The backend's `requireActor` revalidates that session and derives current
account identity from the database, including when called inside a writing transaction. A copied or
fabricated `AuthUser` DTO has no actor authority. Changing a trusted object's account fields cannot
select a different account. HTTP adapters authenticate credentials again rather than accepting a
serialized actor as authority.

The backend also provides current-password-confirmed rotation and JSON-safe session inspection.
Rotation checks the verified credential again under the account-row lock, updates the hash, revokes
old sessions and creates its replacement in one transaction. Web password handling and the account
API both call this rotation use case. After a successful enhanced password form submission, the
browser reloads with the replacement cookie to establish a fresh SavedState workspace after the old
session's stream expires. Session inspection is exposed through the account HTTP adapter; the
entry-point table below lists implemented routes.

## Credentials and sessions

The explicit demo deployment supplies a Demo profile-card fallback only for username `demo` when no
valid card definition is stored. Saved definitions and normal account defaults take precedence. This
does not reset avatar, artwork, inventory or deck edits.

`local_credentials` stores a unique normalized username and salted scrypt password hash. Usernames
contain 3 to 32 ASCII letters, digits, underscores, or hyphens, start with a letter or digit, and
are trimmed and lowercased. Passwords contain 12 to 128 characters. Explicit `DEMO_MODE=true`
permits the seeded `demo` account to sign in with `demo`, still using password hashing and ordinary
sessions. This mode closes registration like `REGISTRATION_ENABLED=false`, rejects other usernames,
rejects existing non-Demo sessions and disables QR session issuance. The login page displays the
demo credentials; the registration page redirects to login. On a normal deployment,
`DEMO_LOGIN_ENABLED=true` (strict `true` or `false`, default `false`) lets the `demo` account sign
in with `demo` beside ordinary accounts. The API recognizes the shared account by its `demo`
username and stored credential, even if the switch is later turned off. An ordinary account named
`demo` with its own password keeps write access. In explicit Demo mode all admitted sessions are
read-only.

For a valid shared Demo bearer or cookie session, the API rejects writes before parsing their bodies
or calling the application. The response is HTTP 403 with
`{"kind": "DEMO_ACCOUNT_READ_ONLY", "message": "The shared Demo account is read-only.", "status": 403}`.
This covers account and credential changes, QR requests and decisions, linked device changes,
Inventory, Deck and Physical Box changes, import commits, and Scan uploads and review commits. Read
operations remain available, including POST Catalog search, Inventory price lookups, import
previews, Deck Token previews and missing-card export. Session inspection adds `readOnlyDemo: true`
for shared Demo sessions so the web can select its
[local workspace](./10_frontend.md#shared-demo-workspace). Demo device sessions do not slide their
expiry. Password sign-in and session sign-out may still create and revoke the caller's own session.
Unauthenticated QR requesters can use the ordinary challenge flow, but a previously approved shared
Demo challenge cannot issue a session.

[Demo setup](../operations/01_local_auth.md#demo-mode) and
[shared demo login](../operations/01_local_auth.md#shared-demo-login) own seeding and reset
commands. Scrypt uses `N=32768`, `r=8`, `p=3`, a random 16-byte salt, and a 64-byte result.

Sessions use random 32-byte opaque tokens. `auth_sessions` stores only the token's SHA-256 digest,
account ID, creation time and expiry: fixed 30 days for browser and password sessions, sliding for
[linked device sessions](#linked-device-sessions), which also store their device columns. Validation
checks the database on each request. Logout revokes the current session. Operator password recovery
and self-service password changes revoke every old session for that account.

`user_profiles.avatar_id` stores the account's selected sprite, with `wizard` as the default.
Migration `0007_profile_avatar.sql` adds this field for existing accounts without changing their
identities or sessions. Login, registration, and session validation return `avatarId` with the user.
The authenticated `/settings` action accepts `intent=avatar`, validates choices against the shared
[avatar IDs](../../contracts/src/profile.ts), and updates only the current account's avatar. Apply
the normal database migrations before deploying code that reads this field.

`user_profiles.artwork_id` stores the selected profile artwork, with `grove` as the default.
Migration `0008_profile_artwork.sql` adds the field for existing accounts. Registration accepts an
optional `artworkId` from the shared [artwork IDs](../../contracts/src/profile.ts). Omission uses
the default; an explicit invalid choice rejects registration before account creation. Login and
session validation return the stored `artworkId`. The authenticated `/settings/profile-card` form
requires artwork from that collection and delegates only edited artwork/card fields to the backend
Profile patch. It does not require or change an avatar. Submitted account IDs never select the
update target.

Migration `0009_profile_card.sql` adds nullable `user_profiles.profile_card` JSONB for the private
card design. The authenticated `/settings` and `/settings/profile-card` loads read it through the
account-scoped [Profile use case](../../backend/core/src/spellbook_core/profile.py), independently
of inventory totals. Missing or invalid stored designs use the shared username-based default without
writing it. Session and login responses retain their existing user shape.

The `/settings/profile-card` action validates complete card submissions through the shared
[card validator](../../contracts/src/profile-card.ts), including field types, limits, mana symbols
and KPI placeholders. Backend validates the saved card merged with supplied fields under the
account-row lock, then saves supplied preference/card changes atomically. Unknown fields or invalid
merged cards fail without partial changes. Invalid submissions return field errors, safe submitted
strings and the legendary boolean for correction. An omitted native legendary checkbox means false.
The database stores placeholder text, while the presentation resolves current account metrics.

The `/settings` action also accepts `intent=email`. It trims an optional contact email and accepts
an empty value or a valid email address of at most 254 characters. Email changes preserve the
avatar, artwork, card and username. Contact email is not verified and does not authenticate an
account or enable recovery. Each Settings action requires the same origin and forwards its
request-bound cookie credential. The API derives ownership from the validated session, never the
submitted account ID.

The `/settings/password` form requires the current password, a new password of 12 to 128 characters,
and matching confirmation. It reuses the authentication rate and derivation limits. Invalid fields
or an incorrect current password leave credentials and sessions unchanged. The credential update
checks that the verified hash is still current under the same account-row lock used by session
issuance and operator recovery. One transaction stores the new salted scrypt hash, revokes old
sessions and issues a fresh session with the expected new hash. The browser receives the replacement
cookie through the ordinary session helper. The action also replaces the remote client's bound token
before any later load in that request lifecycle. Responses contain only success, a message and field
errors, never submitted passwords. Explicit demo mode rejects password changes and preserves `demo`
/ `demo`.

The browser receives the `spellbook_session` cookie with `HttpOnly`, `SameSite=Lax`, and `Secure` on
HTTPS. The cookie contains the opaque token. The installed web app uses this same session. There is
no refresh token or identity-provider callback.

## Account HTTP contract

The backend [account routes](../../backend/api/src/spellbook_api/http/routes_account.py) and
[OpenAPI](../../backend/api/src/spellbook_api/http/application.py) own HTTP parsing, responses and
exact schemas. The web proxy forwards these responses without changing authentication or cache
policy. These routes accept a validated bearer session or browser cookie. An explicit Authorization
header takes precedence; invalid bearer credentials never fall back to cookies. Cookie mutations
require matching Origin. Successful account responses use HTTP 200 and `Cache-Control: no-store`.

`GET /api/v1/account/profile` returns `{ user, card, totals, statsError }`. Totals are aggregate
profile metrics, or null with a visible `statsError` when unavailable. `PATCH` accepts optional
`email`, `avatarId`, `artworkId` and partial `profileCard` fields. Omitted fields retain their saved
values. Backend revalidates the session-produced actor and merges card fields under the account
lock; disjoint edits survive, while the same supplied field uses the last successful save. Empty
patches are authenticated no-ops returning the current profile. Invalid/unknown fields return HTTP
400 with `{ kind: 'ValidationFailed', message, fields }`.

Enhanced card forms submit only edited fields. Native forms carry `baselineCard` and
`baselineArtworkId`, allowing the adapter to derive the user's edits from the submitted baseline
rather than overwrite disjoint later changes. Invalid baselines fail with retained inputs and a
reload instruction. An unchanged valid form remains an authenticated no-op. This baseline is a
change detector, not actor authority or an optimistic text revision.

If concurrent changes make the merged card invalid, native and enhanced saves return HTTP 400 with
field errors and the submitted draft. This includes changes committed between the adapter's read and
the backend write. The editor keeps the submitted fields available for correction and retry.

`GET /api/v1/mtg/dashboard` returns the [DashboardSummary](../../contracts/src/dashboard.ts)
contract. `GET /api/v1/auth/session` returns `{ user, expiresAt, device }` for the selected
validated session, without its token or stored hash. `POST /api/v1/account/password` accepts only
`currentPassword` and `newPassword`, rotates through backend Auth and returns
`{ token, expiresAt }`. Expiry is an ISO string. Cookie callers receive a replacement cookie; bearer
callers receive the replacement token without a cookie. Incorrect passwords or invalid fields return
HTTP 400; revoked/expired sessions return HTTP 401 and rate limits return HTTP 429. Existing demo
password immutability remains enforced.

If totals exceed the exact JSON-number reporting range, Dashboard returns HTTP 503 with
`{ status: 503, message: 'Your collection totals exceed the supported reporting range.' }`. Profile
reads remain HTTP 200 with `totals: null` and that message in `statsError`, so preferences remain
available. [Postgres](./07_postgres.md#dashboard-summary-reads) owns aggregate arithmetic and its
reporting boundary. Per-entry quantity limits remain unchanged.

## Saved-state stream

`GET /api/v1/account/events` uses the canonical Authorization-before-cookie authentication rule.
Malformed or invalid explicit Authorization never falls back to cookies. Native EventSource uses
same-origin cookies; header-capable clients use bearer authentication. The route rejects all query
parameters and supports no URL credentials or client-selected account identity.

A missing Origin is accepted. A supplied Origin must match the API's public `APP_ORIGIN`; foreign
and literal `null` Origins return 403. Missing/invalid sessions return 401 instead of a login
redirect. Listener startup failures return 503 with `Saved state temporarily unavailable`. Responses
use `Content-Type: text/event-stream`, `Cache-Control: no-store` and `X-Accel-Buffering: no`.
[OpenAPI](../../backend/api/src/spellbook_api/http/application.py) owns the additive route and
status contract. Existing versioned MTG paths remain unchanged.

Backend Auth `actorSession` derives the bound account and expiry from its private trusted-actor
binding and returns a safe session DTO without token/hash. Frontend-supplied identity or expiry
confers no stream authority. The server stream adapter frames only backend-authorized delivery;
reserved events receive a fresh session check at actual delivery. Request cancellation reaches
subscription setup before attachment and prevents a late setup completion from attaching it.
[The application contract](./04_application_contract.md#saved-state-synchronization) owns delivery
revalidation, expiry, queues and listener recovery.

## Entry points

| Endpoint                                                       | Behavior                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------- |
| `/settings`                                                    | Contact email, avatar and linked devices with separate form intents   |
| `/settings/profile-card`                                       | Private card definition and artwork load and form action              |
| `/settings/password`                                           | Current-password-confirmed change and fresh browser session           |
| `/auth/register`                                               | Local account registration page and form action                       |
| `/auth/login`                                                  | Local password form and accepted QR sign-in presentation              |
| `/auth/approve?code=CODE`                                      | Accepted signed-in explicit QR approval/denial page                   |
| `POST /api/v1/auth/qr/requests`                                | Create a browser or device authorization request                      |
| `GET /api/v1/auth/qr/requests/{code}`                          | Inspect a request as a signed-in actor                                |
| `POST /api/v1/auth/qr/requests/{code}/decision`                | Explicit signed-in approval or denial                                 |
| `POST /api/v1/auth/qr/token`                                   | Redeem with the private browser cookie or device secret               |
| `POST /api/v1/auth/qr/links`                                   | Create a mobile link as the account owner                             |
| `POST /api/v1/auth/qr/links/claim`                             | Claim a mobile link for the scanning device                           |
| `POST /auth/logout`                                            | Revoke the browser session and redirect to `/`                        |
| `POST /api/v1/auth/register`                                   | Accept JSON credentials and return a session token with HTTP 201      |
| `POST /api/v1/auth/login`                                      | Accept JSON credentials and return a session token with HTTP 200      |
| `GET /api/v1/account/profile`, `PATCH /api/v1/account/profile` | Read current profile and patch supplied preference/card fields        |
| `GET /api/v1/mtg/dashboard`                                    | Read account aggregates, deck availability and bounded recent entries |
| `POST /api/v1/account/password`                                | Rotate credentials and return a replacement session                   |
| `GET /api/v1/account/events`                                   | Session-bound SavedState event stream                                 |
| `GET /api/v1/auth/session`                                     | Inspect the selected authenticated session                            |
| `GET /api/v1/account/devices`                                  | List the account's linked device sessions                             |
| `PATCH /api/v1/account/devices/{id}`                           | Rename a linked device                                                |
| `DELETE /api/v1/account/devices/{id}`                          | Revoke a linked device session and return HTTP 204                    |
| `POST /api/v1/auth/logout`                                     | Revoke the supplied bearer token and return HTTP 204                  |

JSON credentials have `username` and `password` fields. Registration also accepts the optional
`artworkId` preference. Successful responses contain `user`, `token`, and `expiresAt`; JSON login
does not set a cookie. `/api/v1/mtg/...` accepts `Authorization: Bearer <token>` or a browser
session. An explicit invalid bearer header fails instead of falling back to a cookie.

Browser mutations require a matching request origin. JSON login and registration allow a missing
origin for non-browser clients but reject a foreign origin. Cookie-authenticated API mutations also
require the same origin.

SvelteKit delegates HTML form-origin checks through `csrf.trustedOrigins: ['*']` to its
[form guard](../../frontend/src/lib/server/auth/csrf.ts), before page redirects or session handling.
The API [router guard](../../backend/api/src/spellbook_api/http/auth.py) owns API requests and
matches native exceptions against explicit API paths. The web API catch-all does not evaluate
framework route IDs as native exceptions. It requires a matching origin for `POST`, `PUT`, `PATCH`,
and `DELETE` requests using URL-encoded, multipart, plain-text, or SvelteKit form data, requests
without a content type, and scan-frame uploads with any content type.

Native clients may omit `Origin` when they carry a well-formed bearer token in these narrow cases:

- `POST` to the exact scan-frame upload route, which accepts raw JPEG, PNG or WebP bodies.
- Requests with no body and no content type for deck, deck-entry, or inventory-entry `DELETE`,
  scan-session creation, `/api/v1/auth/logout` and linked-device `DELETE`.

The route then validates the token against the session database. An invalid token returns HTTP 401
even if a valid browser cookie is present. For guarded requests, a foreign or literal `null` origin
returns HTTP 403 even with a valid bearer token. Other guarded requests with a missing origin return
HTTP 403. These checks apply in development and production; JSON handlers retain their own origin
checks. The three [credential form routes](./03_applications_and_api.md#authority-and-compatibility)
stream original form bodies to API-owned validation and consume the original attempt before
decoding. Python Core and credential-form adapters are implemented in the activated Python
candidate; real PostgreSQL, proxy and current-head integration acceptance remain pending.
`API_INTERNAL_URL` changes only the transport destination, not the public Origin or secure-cookie
policy.

Login, registration and password changes share a per-API-process limit of 20 attempts per client
address within 15 minutes. At most four password derivations run concurrently. These limits do not
coordinate across API replicas; multi-replica deployments need a shared proxy rate limit. Client
identity comes from the API socket unless the peer is listed in `API_TRUSTED_PROXY_ADDRESSES`. Only
a trusted peer may supply `X-Spellbook-Client-Address`; arbitrary Forwarded/X-Forwarded-For headers
confer no identity. [Deployment](../operations/00_development_and_deployment.md#configuration) owns
both proxy trust settings.

## Access and recovery

`/mtg/dashboard`, `/mtg/inventory`, `/mtg/decks`, `/mtg/scan`, and `/settings`, including their
child routes, require authentication. The accepted `/app/connect` and `/auth/approve` pages also
require sign-in; `/app` remains a public install/launch hub. Catalog browsing at `/mtg/search` and
read-only `/api/v1/mtg/catalog/*` endpoints is public. Saving inventory or decks still requires
authentication. Replaced flat MTG and collection URLs have no compatibility redirects and return the
ordinary not-found response. The public root remains the landing after sign-in. Login and
registration default to `/mtg/inventory`; a safe explicit `returnTo` preserves its path and query,
including a deck selection or `/`. The guard supplies the protected destination with its query.
`returnTo` must start with one slash and contain no backslashes or control characters; absent or
rejected values use the inventory default.

Registration is public unless the operator sets `REGISTRATION_ENABLED=false` in both API and web.
The setting accepts only `true` or `false`, defaults to `true`, and invalid values fail startup.
Demo mode and the switch share one check (`LocalAuth.registration_open` in the API,
`registrationOpen()` in web). While registration is closed, `POST /api/v1/auth/register` and
`POST /api/v1/web/auth/register` return HTTP 403 with
`{"kind": "RegistrationDisabled", "message": "Registration is disabled on this instance."}` after
the Origin check and before consuming an authentication attempt, parsing the body or writing an
account. `/auth/register` redirects to login, the login page replaces the sign-up link with a short
note, and `/llms.txt` omits registration. Login, existing sessions, QR sign-in and the password
operator keep working. Email verification and emailed reset links are not implemented. The
[operator procedure](../operations/01_local_auth.md) covers password recovery for existing accounts.

## Agent account creation

`GET /llms.txt` provides a public Markdown overview, application and API links, and ordinary local
account registration and credential storage rules for agents. The shared HTML head discovers it
through `rel="describedby"`, following the [llms.txt proposal](https://llmstxt.org/). `/agents.md`
permanently redirects to `/llms.txt`. The current JSON API remains the authentication owner, with
full-account sessions rather than delegated scopes. Demo mode and closed registration publish a
guide without registration. The
[provider evaluation](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/auth-provider-evaluation.md#future-authmd-integration)
records the separate future auth.md protocol work.

Deck writes acquire the owning Profile lock before the internal `requireActorForWrite` session
fence. Auth locks the trusted session row `FOR SHARE` and checks live expiry after the wait. A
concurrent logout either revokes before validation, causing rollback, or waits until the authorized
transaction finishes. Ordinary `requireActor` remains nonlocking for read-only GET transactions.
