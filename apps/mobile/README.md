# Spellbook mobile

- Status: Current
- Last Reviewed: 2026-12-10
- Source of Truth: Expo configuration and mobile source
- Update Triggers:
  - Mobile development and EAS build commands
  - Default server URL and server switching
  - API generation, card images, local storage and native dependencies
  - Native navigation, search, filter overlays and applied pills, appearance and printing details
- Related Docs:
  - [Architecture](../../docs/ARCHITECTURE.md)
  - [Development](../../docs/DEVELOPMENT.md)

## Run locally

Use the repository's Node version in [.node-version](../../.node-version). The app has an
independent npm lockfile. From the repository root:

```sh
cd apps/mobile
npm ci
npm start
```

Open the project in an SDK 58-compatible Expo Go or a locally built Expo app. Open **More** and tap
**Sign in**. By default, the app uses `https://spellbook.kylehub.dev` for sign-in and guest Search.
While signed out, save another server URL in **More** or on the sign-in screen. The app keeps your
choice across launches. **Reset server URL** restores the build's default.

Set `EXPO_PUBLIC_DEFAULT_SERVER_URL` in `apps/mobile/.env.local` for local runs, in the build
environment for exports, or in the selected EAS environment for hosted builds. Use a server origin,
for example `EXPO_PUBLIC_DEFAULT_SERVER_URL=https://spellbook.example.com`. An empty or invalid
value leaves the app without a default, so users can configure a server manually.

To run against the repository's localhost stack, follow
[Development startup](../../docs/DEVELOPMENT.md#commands). Use `http://10.0.2.2:3000` from the
Android emulator, or `http://127.0.0.1:3000` from an iOS simulator. Use the actual frontend port if
you override it. An Android device connected over USB can use `adb reverse tcp:3000 tcp:3000` and
`http://127.0.0.1:3000`. When building the development app locally with `expo run:android` or
`expo run:ios`, set `SPELLBOOK_LOCAL_HTTP=1` to enable native HTTP access for that build. Production
JavaScript requires HTTPS. For QR approval on a second device, use a server whose public approval
URL is reachable from that device.

## Check a change

Run these commands from this directory. Regenerate and commit the generated file when its consumed
OpenAPI operations or referenced schemas change.

```sh
npm run generate:api -- --check
npm run typecheck
npm test
npm run export
```

The export produces Android and iOS bundles in `dist/`. It verifies Metro compilation. Install an
actual app build to check native permissions and the device flows against your server.

## Build with EAS

Run these from `apps/mobile` using an authenticated EAS CLI and the owning Expo account. Run
`eas init` to link the app to that account's project. Confirm the Android package and iOS bundle
identifier in `app.json` before registering store apps.

```sh
eas build --platform android --profile preview
eas build --platform all --profile production
```

The preview profile builds an installable Android APK. An iOS preview build uses internal
distribution and requires registered devices. Production builds an Android App Bundle and an App
Store-signed iOS archive. Upload the AAB to Play Console and use
`eas submit --platform ios --profile production` for TestFlight or App Store submission once Apple
signing and App Store Connect are configured.

The Mobile APK workflow also builds an installable arm64 APK for version tags and manual runs. Tag
builds attach the APK to the GitHub release; without the four `ANDROID_*` signing secrets it builds
a debug-signed APK, which cannot update a release-signed installation. Keep the keystore only in
GitHub Actions secrets. On Android, the app checks the latest GitHub release on launch and in
Settings. When the release has an HTTPS `.apk` asset, the app downloads it into the cache directory
and opens Android's package installer through `expo-intent-launcher`; the manifest declares
`REQUEST_INSTALL_PACKAGES` in `app.json`. Finish the system prompt and Android replaces and restarts
the app. If the asset is missing or installation fails, the UI falls back to the release download
page.

## Navigate the app

Open filters with the funnel in Search, Inventory or Decks. More's Catalog filters shortcut opens
Search with the filter picker visible. Tap outside the picker, use its close button or press system
Back to dismiss it and keep the current results and filters. A filter choice applies immediately and
closes the picker. Swipe across the pills below the search field or header to see applied filters.
Tap a pill to remove that value while keeping your search text and other filters.

Search filters the Catalog by Color or Color identity, rarity, card type, legality and printing
language. Choose the color field, select a color and choose its operator. The color pill shows the
complete expression, including automatic exclusions. Select filters with an empty search field to
browse the Catalog. Clear filters keeps your search text and applied color field. Search starts with
all printing languages.

Inventory's header opens card name search and filters for finish, condition and set code. The same
actions switch from Boxes or Physical Boxes to Cards. Submit a set code from the keyboard or tap
**Apply set code** to use it. Decks supports name search, format, ownership and sort order. Removing
a sort pill restores the most recently edited order. Use More to change the theme or language and
open Scan and QR approval when available.

Printing detail keeps the card image in view. Tap the handle or drag it upward to open Inventory,
Decks and Printings. Tap the handle again or drag it downward to collapse the panel. Selecting
another printing closes the panel and updates the image, set information and copied text. The Copy
and Close actions stay in the top navigation bar.

Cardstation in Settings shows the account's linked devices, live device state, eight slots and
remote controls. Live state uses the account-scoped SSE stream with a 45-second heartbeat watchdog,
exponential reconnect backoff and manual pull-to-refresh. If live updates are interrupted or closed,
remote controls are disabled until live state returns. The WebSocket at
`/api/v1/mtg/cardstation/ws` is for the linked Cardstation device session only; the app uses the
account REST and SSE routes. Pairing opens the existing QR approval screen. Job preparation,
Physical Box allocation and quantity reconciliation remain deferred until the contracts in #196,
#197, #199, #200 and #205 are decided.

## Dependencies and data

Expo Router provides native stacks and bottom tabs. The Expo SDK, React Native and their routing
peers supply the app runtime. Lucide supplies the navigation and quantity icons, and
`react-native-qrcode-svg` renders the public device approval URL. Image Picker opens the system
camera and photo library. Expo Camera shows a live QR scanner for approving QR sign-in requests,
because Image Picker cannot decode barcodes. Image Manipulator normalizes the selected image to
JPEG, and File System passes the temporary file to Expo's native fetch. Expo Crypto creates mutation
request IDs and local session cache IDs. Expo Intent Launcher opens Android's package installer for
in-app APK updates, and File System downloads the APK into the cache directory and exposes its
FileProvider content URI.

Card image requests to `cards.scryfall.io` identify Spellbook in the `User-Agent` header. The
printing detail uses Expo Clipboard to copy the card name, type line and available rules text to the
system clipboard.

The API client uses types generated by `openapi-typescript` from
[`contracts/openapi.json`](../../contracts/openapi.json). TypeScript stays on 5.9 to match the
generator's supported compiler versions. FastAPI owns account authorization, Inventory mutations,
Deck availability and Scan results.

Secure Store holds the bearer token with its server origin and session metadata. AsyncStorage holds
appearance and server preferences plus up to 12 recent Inventory pages, virtual Box pages and
Physical Box lists per active session. Cached data appears when a request cannot reach the server.
Offline Inventory controls are read-only. Physical Box lists require a password session. Sign-out, a
fixed password expiry and HTTP 401 clear the session and its cache. At the last known expiry of a
linked-device session, the app hides private data until the server confirms the token.

Writes go directly to the API. If a write is interrupted, the app retains its request ID and input
in memory for an explicit retry during that app session. If the app has restarted since the
interruption, refresh Inventory and check the result before making the change again.

Scan uploads a photo on explicit request and displays the returned status and candidates. On Android
it can recover a pending picker result after the system recreates the activity. The current Scan
worker can report that recognition is unavailable.

Approve QR sign-in, reached from More, scans or accepts a pasted approval link or 43-character code
for the configured server only. Scanning opens a review of the service, account, comparison code,
request time and, for device requests, the reported device name and type. Approval always needs an
explicit tap, and device requests also need the confirmation switch. Linked-device sessions cannot
approve requests, matching the server's `DeviceSessionForbidden` rule.

Scan QR on the sign-in screen also accepts the mobile link shown in the web Settings under Linked
devices. The app selects that server, shows a comparison code and signs in after approval on the
web. Any other Spellbook URL only selects its server.
