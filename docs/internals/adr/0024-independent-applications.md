# ADR-0024: Independent web, API and Android applications

- Status: Accepted; Node host selection superseded by ADR-0025, old-interface retention superseded
  by ADR-0029, Kotlin/Compose selection superseded by ADR-0031
- Date: 2026-10-19
- Last Reviewed: 2026-11-28
- Source of Truth: maintainer-selected implementation direction
- Update Triggers:
  - ADR-0029 immediate interface removal and current Python implementation
  - ADR-0028 route/module supersession
  - Python API/worker language selection and migration planning
  - independent API/web ownership and relocated code references
  - runtime ownership
  - Android stack
  - HTTP compatibility
  - deployment topology
- Related Docs:
  - [Implementation contract](../03_applications_and_api.md)
  - [System overview](../01_architecture.md)
  - [ADR-0015](./0015-shared-backend-use-cases-and-client-contracts.md)
  - [ADR-0023](./0023-local-recognition-in-scanner-clients.md)
  - [Backend language evaluation](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/backend-language-evaluation.md)
  - [Python direction](./0025-python-api-and-workers.md)

The shared SvelteKit deployment already separates backend use cases from web presentation, but it
cannot independently start the API or deliver the accepted native mobile experience. The maintainer
selected independent applications in one monorepo and accepted Kotlin/Compose for Android.

Retain the existing workspace owners and add `android/`. Extract a framework-independent Node HTTP
host around the current backend. Web rendering and forms call that host through HTTP. Android uses
the same authenticated API and owns its native layout and navigation. PostgreSQL, transaction
ownership, mutation receipts, credential authority and worker publication remain unchanged.

This advances ADR-0015 from package separation to separate runtimes. It selects Kotlin/Compose for
the Android client left open by ADR-0023. Existing PWA delivery remains compatibility behavior.
Neither a backend language rewrite nor hardware protocols are selected. The
[implementation contract](../03_applications_and_api.md) owns interfaces, scope and acceptance
evidence. Acceptance of this decision does not imply implementation or deployed verification.

## Implementation follow-up, 2026-10-19

[PR 243](https://github.com/KyleDerZweite/spellbook/pull/243) merged into
[PR 231](https://github.com/KyleDerZweite/spellbook/pull/231), then main at
`728703f391bc7d573819ce21ade621d97588b62b`.
[Issue 244](https://github.com/KyleDerZweite/spellbook/issues/244) tracks delivery from the reviewed
`2d640d0` foundation. Integrated `ff0b9a1` supplies separate Node API/web ownership and backend
migrations/operators without changing SQL or publication history. Raw forms, OpenAPI, remote web
adapters and the first Android slice are now integrated. Final native target acceptance remains
pending. The selected Android toolchain pins SDK 37 and Kotlin/Compose in the implementation
contract at the time. Producer build/JVM/lint passed; the root emulator attempt exited 139 before
boot. Installation/native journeys were not run, and no workaround, hardware or production
acceptance is claimed. The maintainer subsequently requested a non-TypeScript backend evaluation.
[ADR-0025](./0025-python-api-and-workers.md) now selects Python for the future API and workers
without changing this accepted separation of application responsibilities.
[Issue 211](https://github.com/KyleDerZweite/spellbook/issues/211) retains migration context. The
unmerged integration candidate now implements Python API/Core and workers; the Node host selection
above is historical.

[ADR-0028](./0028-versioned-game-api.md) supersedes prior API-path and module-location immutability
for the versioned shared/MTG API. [ADR-0029](./0029-remove-replaced-interfaces.md) removes replaced
API paths and supersedes old-interface retention. Bodies, SQL history, stored data, receipts and
separate production authority remain unchanged.

[ADR-0031](./0031-expo-mobile-app-replacing-kotlin-android.md) supersedes the Android stack
selection while retaining independent application ownership.
