# Card scanner and sorter

- Status: Proposed integration
- Last Reviewed: 2026-12-10
- Source of Truth: product requirements, scan API code, maintainer scope brief and supplied hardware
  concept
- Update Triggers:
  - versioned MTG routes and module ownership
  - Python source activation and server contraction
  - independent API/web ownership and relocated code references
  - circular eight-box app prototype
  - accepted Cardstation modes, physical Box quantities and later filter/QR interface
  - implemented QR API versus unimplemented machine integration
  - project responsibilities
  - integration planning
  - capture and recognition APIs
  - physical inventory schema
  - device protocol
  - construction choices
  - prototype results
  - local scanner recognition and device-login direction
  - client feature parity
  - browser scanning and phone computation-core variants
  - linked device sessions for machine login
  - Cardstation two-way relay routes, socket messages and relay boundaries
  - Expo Cardstation screen, polling interval and Sort Rule presets
- Related Docs:
  - [Product specification](02_product.md)
  - [Domain model](00_glossary.md)
  - [Android design handoff](17_mobile_handoff.md)
  - [Mobile and scan](11_mobile_and_scan.md)
  - [API routes](14_routing_and_games.md)
  - [Local authentication](../operations/01_local_auth.md)
  - [Sorter integration Wayfinder map](https://github.com/KyleDerZweite/spellbook/issues/194)
  - [ADR-0023](adr/0023-local-recognition-in-scanner-clients.md)
  - [ADR-0030](adr/0030-cardstation-physical-storage.md)
  - [Filter and label interface](./19_cardstation_boxes.md)

## Accepted Cardstation boundary, 2026-11-11

[ADR-0030](adr/0030-cardstation-physical-storage.md) and
[Cardstation ADR-0001](https://github.com/KyleDerZweite/spellbook-cardstation/blob/main/docs/adr/0001-offline-first-operating-modes.md)
supersede the open-ended modes and controller choices below:

- **Phase 1 is only Offline sorting** of arbitrary mixed stacks without an Account, Spellbook
  connection, persisted card-level results or job history. Local device rules, references, models
  and calibration may persist. The Jetson owns local recognition and machine control.
- **Inventory intake is deferred** and only supports explicitly declared new physical cards.
  Authenticated review and committed changes in Spellbook are required.
- **Online sorting is deferred** and moves quantities of already owned cards between physical Boxes;
  it must not increase ownership. A roughly 90% matching Box is only a source suggestion that
  requires confirmation, especially for partial stacks.
- Current Inventory **Boxes** are virtual overlapping whole-entry groups. The
  [Physical Box registry](./19_cardstation_boxes.md#physical-box-registry-for-preview) stores stable
  Box identities and conditions for preview. Output slots are temporary device positions. Quantity
  allocations are deferred.
- The current circular concept has eight output slots. Do not invent a ninth Reject position. The
  first sorting criterion and fallback assignment still need hardware confirmation.

The [filter and label interface proposal](./19_cardstation_boxes.md) separates the local offline
rule/slot editor from later authenticated QR-label and physical-storage management. The remaining
six-output, Eject, Deck-assembly, phone-computing and simulator descriptions are **historical
proposals**, not part of the current delivery. Spellbook is not the motor controller. The current
[Cardstation #26](https://github.com/KyleDerZweite/spellbook-cardstation/issues/26) owns the first
integrated device run.

The proposed device accepts a stack of MTG cards, separates one card at a time, captures an image,
and sorts cards into output trays. Spellbook supplies the review interface, inventory, decklist, and
selected sorting rule. A Jetson may run capture and recognition; a microcontroller may operate
motors and read position sensors. Construction and board selection remain undecided.

Sorting may use colour, card type, or set. Each job needs a fixed mapping from those values to
output trays, including multicolour, colourless, multiple card types, and unknown results. Name
sorting is a possible later rule. A deck-assembly job selects matching cards from the stack actually
fed into the machine and reports missing quantities. It cannot retrieve cards from arbitrary storage
boxes. Physical assembly does not include AI deck suggestions.

## Planning scope and supplied concept

The maintainer's 2026-10-07 concept extends the existing website, Dashboard, Inventory and Deck
Builder into an ecosystem with a phone scanner client and a physical sorter. The sorter is the
machine, not a replacement name for the website. This is a private project and a possible project
for the university's Embedded Systems module, which is not yet confirmed.

This effort prepares backend and client contracts, records the concept and plans an exploratory
simulator. Hardware construction, machine control, CAD and optimization belong to a separate
project, with eventual integration into this service. The maintainer has started local testing and
3D prototyping separately. No measurements or design revisions from that work have been incorporated
into this software contract. [ADR-0023](adr/0023-local-recognition-in-scanner-clients.md) records
local recognition as the direction; exact client responsibilities need another review. The backend
manages authorized account data and can prepare public references; it does not infer a presented
user's card from its images.

The eventual destination remains a buildable Spec with a simulator-based integration plan. Current
app design work shows eight boxes around a central input stack. The earlier straight-path concept
below remains background for the hardware investigation. The
[Sorter integration Wayfinder map](https://github.com/KyleDerZweite/spellbook/issues/194) indexes
the decisions. A completed Spec, implemented simulator and real hardware evidence do not yet exist.

The
[scanner platform evaluation](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/scanner-platform-evaluation.md)
researches client/runtime and host/controller alternatives, including OSS maintenance, self-hosting
and reproduction. It proposes experiments without selecting construction or implementation
contracts.

The maintainer proposed new-intake, re-sorting and possibly physical deck-assembly modes but kept
their semantics and the duplicate-counting strategy open. Arbitrary input stacks without known
source boxes must be supported. A known source box can help a workflow; it is not a prerequisite. A
capture identifier correlates a presentation and its processing, not a permanent physical-copy
identity or proof that the card is newly owned.

## Current app geometry and Box proposal

On 2026-10-19, the maintainer specified a circular Cardstation view with eight box positions around
the central input stack. This replaces the six-box-plus-Eject diagram in the Android prototype. It
does not establish a revised mechanical design. Eject's location and routing role in this geometry
remain open; no ninth output or reserved eighth position is selected.

The app shows a device name, stable device ID, connection/activity state and observation time. Each
recognized box shows its identity and a coarse Filter. Last reported device configuration stays
distinguishable from an edited draft. An unavailable or stale observation does not independently
prove absence or capacity.

Existing Inventory Boxes are manual, overlapping groups of whole Inventory entries. A proposed
Filter-Box would derive a matching Inventory view from a fixed criterion, initially card colour or a
selected Deck. Card colour is distinct from Commander colour identity. A Deck match does not reserve
copies or assemble that Deck. The current Inventory query has neither colour nor Deck predicates;
this is a prototype proposal, not an implemented filtering service.

Keep three identities separate: the implemented virtual Inventory Box, the **independent** physical
Box, and the temporary device position. An optional future navigation link does not convert a Group
into a location. Matching Inventory is not observed physical content. Previewing a rule or linking a
container does not change owned quantities, establish placement or activate a device rule.
Overlapping views must not inflate Inventory totals.

The prototype explores filter preview/confirmation/cancellation and physical link/unlink. Automatic
membership, overlap priority, rule activation/versioning, exact versus alternate Deck matching,
physical quantity allocation and intake duplicate handling still need reviewed contracts.
[The Android handoff](17_mobile_handoff.md) owns the screens and simulated flows.

## Earlier straight-path physical concept

Version 0 presents one card at a time. A weight presses the input stack downward and a motorized
roller extracts its bottom card through a narrow opening. Separation reliability and any additional
separator remain engineering questions. The card slides down a scanning ramp before an upper
conveyor grips it. The conveyor is intended to run continuously; pressure, guidance, timing and
arrival detection remain unproven construction choices.

Three positions along the straight path each contain a flap and a left/right rocker. An opened flap
releases the card downward to its rocker, producing six removable box destinations. With all flaps
closed, the card continues to a fixed end-of-line Eject. Exact geometry and actuation are undecided.
The available Jetson Orin Nano Super development kit and HD Logitech USB camera are test equipment,
not proof that a chosen control or recognition pipeline meets the movement deadline. Direct Jetson
actuation versus a separate microcontroller remains open.

In that earlier concept, Eject is a regular seventh output. It handles unmatched or uncertain cards,
absent/unavailable destinations, intentional output and proposed deck assembly. Logical uncertainty
should route a card there rather than stop the whole run, provided its physical position is known
and the machine can perform that routing. Jams, double feeds and unknown position still require safe
device handling; a straight path alone does not prove a safe outcome in those cases.

## Box identity and availability

The [Physical Box preview interface](./19_cardstation_boxes.md#physical-box-registry-for-preview)
defines the registry, identity-only QR and authenticated lookup. The concept puts a QR marker on the
rear inner wall, viewed at an angle. One camera or reader per position remains a design option.

The proposed availability rule uses a visible, recognized QR as evidence that the box is available.
In the earlier straight-path concept, cards hiding the QR cause further matching cards to go to
Eject; fallback routing for the circular geometry remains open. An unavailable QR does not establish
its cause. Occlusion due to capacity, a missing box and a failed read must not be presented as
independently verified observations. Whether additional presence/capacity sensing is necessary
remains a hardware decision. A box change before a queued card arrives requires correlation with the
observed outcome.

## Local fast and slow recognition

Installed box rules determine the attributes needed for a local fast decision before the routing
deadline. The earlier straight-path concept chose a box or Eject and used five monocolour
destinations plus colourless as a six-box example. This does not select the new eight-box mapping or
settle whether rules use card colour or Commander colour identity.
[Magic rules 105 and 903.4](https://media.wizards.com/2026/downloads/MagicCompRules%2020260925.txt)
distinguish both from frame colour and include rules-text and back-face contributions to colour
identity. Set or deck-membership rules may require stronger identification. No confidence thresholds
or measured classifier latency are selected.

Captured frames also feed a slower local queue for exact printing, language, finish evidence and
optional Condition estimation. Recognition candidates and estimates remain distinguishable from
confirmed data. The [scan architecture](11_mobile_and_scan.md#proposed-recognition-pipeline) owns
candidate methods and evaluation. No model, OCR package, local index or cross-platform runtime is
selected. Multiple frames and specialized crops are evaluation ideas, not proven improvements.

The mechanical path must not wait for Cloud inference. A temporary network loss should leave local
routing possible when the needed references, rules and credentials are available. Queue storage,
restart recovery, permitted offline actions and later sync remain to be designed. Sustained capture
faster than the slow path requires bounded backlog and admission control; a queue does not create
sustainable throughput.

Retain captures, rule/box context, selected targets and actual placement observations until exact
results and synchronization finish. A selected target is not confirmed arrival, and late recognition
may contradict the earlier physical decision. Neither result automatically establishes a new owned
copy. The existing review requirement and proposed placement constraints below remain the starting
point while the intake strategy is unresolved.

## Backend, phone and device responsibilities

Spellbook owns Accounts, Catalog, Inventory, Decks, linked device sessions and their authorized
mutations today. Machines, boxes, physical locations and movements are planned extensions. Public
reference preparation may include images, features, embeddings and versioned indices for local
recognition; preparation and distribution contracts are unbuilt. It concerns known reference data,
not processing user captures on the server.

The Android-first phone app should offer the website's product functions plus app-specific QR
authorization and individual-card local scanning, as clarified on 2026-10-15. During a sort run it
primarily provides login, operation and status. The machine-login concept displays a short-lived QR
on the sorter; the signed-in phone app scans and approves it through the backend, after which the
sorter obtains an authorized machine session and synchronizes authorized state. Keep default machine
ownership, the active account and the current machine session distinct. Guest/shared use and resale
are future considerations, not required Version 0 features. The accepted
[Auth contract](05_auth.md#pwa-and-qr-sign-in-implementation-contract) now supplies five-minute,
session-bound, one-use browser/device challenges. After explicit approval the backend returns a
bearer token for a [linked device session](05_auth.md#linked-device-sessions) of the approving
account. The session carries a device ID and the self-reported device name and type, slides for 90
idle days up to one year, appears in Settings for rename and revoke, and cannot change the password,
decide QR requests or manage linked devices. It is not machine enrollment, ownership or scoped data
authority. Synchronization scope and offline recovery remain open. No passwords, requester secrets
or existing bearer tokens belong in a public QR.

The existing website and Dashboard remain useful for Inventory, Deck and later machine/job
management. QR and individual-card camera workflows are intended for the app presentation, with the
accepted install/QR delivery using a same-origin SvelteKit PWA.
[Frontend](10_frontend.md#pwa-and-qr-presentation) owns responsive workspace navigation. The shared
API must support those extensions even when the ordinary website does not display them. A machine
display and phone interface are proposed additional views of authorized state. The initial
install/QR client is selected; device-to-phone communication, recognition runtimes and reuse remain
open. The backend QR API, manifest and public-only worker are integrated; the PWA pages and
navigation are implemented. Target verification is recorded with the change. No Jetson client,
hardware control or local MTG recognition is implemented by that delivery. The existing
image-upload/review route and API remain available; Scan UI development and navigation entrypoints
are paused. [Mobile and scan](11_mobile_and_scan.md#client-scope-and-open-responsibilities) owns the
current allocation and unresolved contracts.

The current research direction gives the Jetson Orin Nano Super responsibility for Cardstation
capture, recognition, local job processing, motors and sensors. Low-level control and component
selection remain in the separate hardware project. Earlier phone-as-computation-core alternatives
are background research rather than the selected application direction. The command/result
transport, retained work and disconnect behavior still need evidence.

The proposed meaning of a "stateless" backend is that a service process does not own motor timing or
depend on its memory to resume machine work. Account Inventory, accepted-event evidence and review
state still require durable storage. Machine-process state and durable account state must have
separate owners in the integration contract.

For proposed deck assembly, the user chooses a Deck and may empty relevant boxes into the input. The
earlier straight-path concept sent matching required cards to Eject as the assembly output, with
remaining cards following available sorting rules. The new geometry's assembly output remains open.
The machine cannot retrieve from arbitrary storage. A new pass must not add already owned cards
again, and actual allocations still depend on the unresolved physical-location model and confirmed
outcomes.

## Exploratory simulator

The desired concept surface follows the current eight-box app geometry and can expose active rules,
QR availability, local fast/slow results, retained captures, queue depth and backend sync. Vary
local recognition delay, uncertainty, a later contradictory result and a network interruption
without turning an open physical-identity rule into an assumed Inventory effect. Earlier phone
computation-core comparisons remain background research; the current direction gives the Jetson
local processing responsibility.

The former server-inference and waiting-for-server variants are withdrawn after the maintainer's
correction. Simulate local scheduling and deferred synchronization instead. This surface is an
exploratory model before CAD and hardware, not a measured motion model or a completed integration
acceptance suite. The rough component inventory below distinguishes known equipment from conceptual
requirements.

### Earlier straight-path component inventory

This is a concept checklist, not a selected bill of materials. Counts describe the supplied
mechanism; they do not select parts or prove a workable design.

| Item                                                              | Concept count or status                                | Remaining choice                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------- |
| Jetson Orin Nano Super development kit and HD Logitech USB camera | Available test equipment                               | Actual capture and inference limits                         |
| Weighted input stack and bottom-card feed                         | One input and one proposed motorized feed roller       | Separation, drive and double-feed detection                 |
| Ramp and Scan area                                                | One proposed scan area                                 | Lighting, geometry and any holding point                    |
| Upper conveyor and card guidance                                  | One proposed conveyor                                  | Pressure mechanism, drive and card-position observations    |
| Flaps and left/right rockers                                      | Three of each                                          | Actuation, geometry and position confirmation               |
| Removable boxes and fixed Eject                                   | Six boxes and one Eject                                | Capacity and arrival observations                           |
| Box QR identification                                             | One marker per box; one camera per position is an idea | Shared versus individual readers and availability detection |
| Machine-control electronics, power, wiring and mounts             | Required functions; exact parts and counts open        | Controller, interfaces and construction choices             |

## Current software and proposed work

Spellbook has account-owned scan sessions, image uploads, stored artifacts, candidate-shaped
results, and an explicit review commit to inventory. The scan worker remains a placeholder with no
production recognition. Inventory entries group quantities by printing, finish, and condition.
Physical copy identifiers, locations, movements, and deck assignments are not implemented.

The retained `/mtg/scan` route implements image upload, candidate review, manual catalog selection,
and explicit inventory confirmation. Scan UI development is paused and navigation entrypoints are
removed. External recognizers can replace candidates for an owned artifact. The
[scan architecture](11_mobile_and_scan.md) and
[OpenAPI source](../../backend/api/src/spellbook_api/http/application.py) own those implemented
contracts. Direct camera capture, device controllers, sorting jobs, motor protocols,
sensor-confirmed outcomes, and construction remain proposed.

The existing authenticated API supports:

| Operation                     | Existing route                                                              |
| ----------------------------- | --------------------------------------------------------------------------- |
| List recent sessions          | `GET /api/v1/mtg/scan/sessions`                                             |
| Read an owned image           | `GET /api/v1/mtg/scan/artifacts/{artifactId}/image`                         |
| Submit recognition candidates | `POST /api/v1/mtg/scan/sessions/{sessionId}/artifacts/{artifactId}/result`  |
| Create a session              | `POST /api/v1/mtg/scan/sessions`                                            |
| Upload an image               | `POST /api/v1/mtg/scan/sessions/{sessionId}/frames`, multipart field `file` |
| Read artifacts and candidates | `GET /api/v1/mtg/scan/sessions/{sessionId}/result`                          |
| Commit reviewed selections    | `POST /api/v1/mtg/scan/review/commit`                                       |

External clients use an opaque local session token in `Authorization: Bearer ...`, following the
[authentication contract](05_auth.md). Device-specific credentials and permissions are future work.
Keep tokens in the device's protected configuration and omit them from images, job records, and
logs.

For the first prototype, use one session per presented card. Artifact recording currently changes an
open session to `pending_review`, and further frame uploads require an open session. Session
creation and frame upload do not currently accept a caller's idempotency key. The review commit's
`requestId` does not make either operation replay-safe.

Candidate submission replaces the artifact result and does not mutate inventory. It has no event
identifier, payload fingerprint, or stale-result rejection. A delayed submission can replace newer
candidates before the session closes. The proposed event protocol below is additional work, separate
from the implemented inventory commit fingerprint.

## Minimal device contract

Plan phone and simulated device adapters around locally produced recognition evidence. The current
image-upload API is available for compatibility, but a results-only device contract is not
implemented. Recognition output is evidence for review, not permission to add inventory. Manual
selection of a catalog printing must remain possible when recognition returns no result. The initial
robot integration must retain explicit confirmation before importing a newly owned card.

The following records are proposed and need versioned API definitions before implementation:

| Record             | Minimum information                                                                   | Meaning                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Job                | `jobId`, requested handling intent, rule or deck snapshot, destination mapping        | The operator's requested work. Mode semantics and permitted Inventory effects remain unresolved.                |
| Capture            | `captureId`, `jobId`, sequence number, capture digest, optional Scan/image references | One observed card presentation. Recapturing the same held card must not create another owned copy.              |
| Recognition result | `eventId`, `captureId`, model version, status, candidates, optional `artifactId`      | Locally computed printing candidates and evidence. The server validates account ownership and Catalog identity. |
| Move command       | `commandId`, `captureId`, target tray                                                 | Permission to attempt a physical movement, not proof of arrival.                                                |
| Placement result   | `eventId`, `commandId`, `captureId`, outcome, observed tray, sensor evidence          | Confirmed arrival, a jam, or an unknown outcome requiring reconciliation.                                       |

Reuse the scan candidate vocabulary for printing and canonical card identifiers. Keep language,
finish, and condition separate from recognition confidence. Do not invent confidence thresholds
before evaluating labeled images. The existing result endpoint requires an artifact owned by the
authenticated account. A future results-only contract instead needs an authorized
machine/job/capture binding, with its image-retention policy still open. Optional references in this
proposed table do not change today's API. Clients cannot choose another account through a payload
field.

For proposed event endpoints, persist the event identifier and accepted payload digest with the
result. Replaying the same identifier and payload returns the recorded outcome without another
effect. Reusing an identifier with changed content is a conflict. A device persists pending events
and their identifiers before transmission. A server acknowledgement confirms durable receipt, not
physical arrival.

The device-to-microcontroller transport is undecided. Whichever transport is chosen must correlate
commands and results, reject duplicate movement commands, and stop feeding when card position is
unknown. Spellbook should exchange job intent and outcomes with the device controller; browser
timing must not control individual motor pulses.

## Two-way relay contract

The API relays live state and operator commands between a linked Cardstation and the owning
account's clients. [Relay types](../../contracts/src/cardstation-relay.ts) and
[the OpenAPI schema](../../contracts/openapi.json) own the wire shapes. The relay is in memory per
API process: it keeps the latest snapshot, which survives a disconnect but not an API restart, and
it persists nothing.

The Cardstation opens an outbound socket at `/api/v1/mtg/cardstation/ws` with
`Authorization: Bearer <token>` of a linked device session whose type is `cardstation`. The API
closes with 4401 for missing or invalid sessions and 4403 for other session kinds. A reconnect of
the same device replaces the previous socket, which closes with 4409. Invalid messages close
with 1008. The device sends `snapshot`, `command_result` and `ping` messages; `ping` re-checks the
session and receives `pong`. The API sends `command` messages with a fresh `commandId`.

| Route                                                      | Behavior                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| `GET /api/v1/mtg/cardstation/devices`                      | Linked `cardstation` devices with live connection state     |
| `GET /api/v1/mtg/cardstation/devices/{deviceId}/state`     | One device summary                                          |
| `GET /api/v1/mtg/cardstation/devices/{deviceId}/events`    | SSE `state` events: current summary first, then each change |
| `POST /api/v1/mtg/cardstation/devices/{deviceId}/commands` | Forwards `set_sort_rule`, `start`, `pause` or `stop`        |

Client routes accept bearer or browser sessions of the owning account. Missing, foreign and
non-Cardstation device IDs return the same 404. A command returns HTTP 200 with the device decision,
`accepted` or `rejected`. HTTP 409 with kind `DeviceOffline` means no socket was connected or it
closed before answering; kind `CommandTimeout` means no answer within 10 seconds. A disconnect marks
the device offline at once, fails pending commands and notifies event streams.

The relay never moves hardware itself and never changes Inventory or Physical Boxes. Snapshot slot
Box fields are device reports, not registry updates. The device validates and executes the Sort DSL
offline and stays responsible for motion safety.

The website page `/mtg/cardstation` loads the device list on the server, then follows the selected
device's SSE stream. It shows the eight slots around the input hub with label, reported Box, card
count, availability, staleness and active rule mapping, plus status and remote controls. Controls
stay disabled while the device is offline, a command is pending or the snapshot reports
`controlsEnabled: false`. Built-in Color and Rarity presets send `set_sort_rule` with slot 8 as
Reject. The page only reads state and relays commands.

The Expo app's Cardstation screen, reached from Settings, uses the list, state and command routes.
It polls the selected device's state every 3 seconds while focused instead of the SSE route, so the
app needs no EventSource dependency. It shows connection, simulation, phase, position, job and the
eight slots as a ring, and sends `start`, `pause`, `stop` and the `set_sort_rule` presets from
[the Cardstation helpers](../../apps/mobile/src/cardstation.ts). Each preset puts one printed color
or rarity group per slot and uses slot 8 as fallback. Controls are disabled while the device is
offline, a command is pending or the snapshot reports `controlsEnabled: false`. Pairing opens the
existing QR approval screen, which only password sessions can use.

## State, inventory, and recovery

Physical routing and digital interpretation progress separately. A presented card can be captured,
receive a fast target, move and arrive while exact recognition, review or synchronization remains
pending. The earlier straight-path concept sent logical uncertainty to regular Eject when physical
routing remained possible; the circular geometry needs its own fallback decision. A jam, double
feed, lost position or uncertain placement requires device handling and reconciliation. These are
conceptual lifecycles, not selected protocol enums or new values for the current Scan-session status
column.

For **deferred authenticated modes**, a digital lifecycle may retain authorized captures or
Recognition evidence according to a future privacy and API contract. The current **Offline sorting**
mode retains no card-level captures, results or job history. Physical arrival alone does not
authorize a new owned quantity, and a Recognition result does not establish arrival. The new-only
intake and quantity-only relocation decisions replace the former mode proposals.

An approved import records a newly owned copy only after the required physical outcome is confirmed.
For a scan-only phone flow, the operator confirms the held card and its import. For a sorter, the
device must report arrival at the output tray, or the operator must reconcile the card manually.
Once location and assignment storage exists, update it from successful placement results, never from
a commanded movement or motor acknowledgement.

Sorting an already owned card must not call inventory add again. Recognition identifies a printing,
not a uniquely owned copy. A future physical-inventory model must distinguish the same printing held
in different places and quantities assigned to different decks. It must retain printing, language,
finish, condition, location, and assignment without merging incompatible copies. Decide whether
individual copy identifiers or quantity allocations are sufficient when the handling workflow is
known.

Current supported finishes are `nonfoil` and `foil`; additional finishes require an explicit schema
and validation change. Do not silently map an unsupported finish to one of those values. A printing
ID carries catalog identity, including its language, but the current inventory model is not a
physical tracking system. Spellbook display positions are not box or tray locations.

A deck job freezes the requested deck entries for the run. Allocate each fed card at most once,
prefer exact printing matches, and require an explicit policy for alternate printings. Report the
selected output, rejected or uncertain cards, and requirements missing from the fed stack. Inventory
elsewhere does not prove that the robot can access those cards. Finishing the job must not claim a
physical deck assignment until confirmed placements and assignment storage support it.

After a network failure, retry recorded software events with their original identifiers. After a
controller restart or lost movement acknowledgement, reconcile the card's observed position before
moving again. Do not blindly replay motor commands. Recovering software state cannot reverse a card
that already moved. Retain an unresolved placement until sensor evidence or the operator establishes
its destination.

## Historical prototype acceptance ideas

The following earlier simulator, six-box and Deck-assembly ideas are **not** the accepted Phase 1
scope. Current device acceptance belongs to
[Cardstation #26](https://github.com/KyleDerZweite/spellbook-cardstation/issues/26).

1. A phone or simulated client creates a session, submits an image, shows candidates or manual
   catalog selection, and imports only after confirmation. A repeated commit has one inventory
   effect, and another account cannot read the artifact.
2. External recognition submits results for an owned artifact with a stable event identifier. Tests
   cover duplicate and conflicting events, stale results, unknown printings, and interrupted
   delivery. No automatic inventory mutation occurs.
3. A bench device demonstrates one-card separation, capture, and confirmed arrival in one tray.
   Double feeds, jams, restart, and uncertain position pause the run without inventing inventory or
   location changes.
4. Sorting applies a fixed colour, type, or set rule to a labeled evaluation stack, including input
   without known source boxes. Every card is accounted for in a confirmed destination or unresolved
   outcome. Simulated placements remain marked simulated and do not establish physical movement.
5. Deck assembly selects from a known fed stack and reports missing requirements. Repeated canonical
   cards, alternate printings, and duplicate delivery events cannot allocate or record the same copy
   twice.

Construction, sleeved versus unsleeved cards, sleeve dimensions, card protection, separation
reliability, sensor placement, tray capacity, throughput targets, and recognition accuracy remain
open. Jetson model, camera, lens, lighting, OCR or embedding model, and microcontroller interfaces
also require prototype evidence. The available Calliope mini 3 is an option to assess against those
interfaces, not a selected controller. No hardware ADR is warranted until a real construction
tradeoff is resolved.
