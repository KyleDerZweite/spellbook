# ADR-0025: Python for the API and server workers

- Status: Accepted
- Implementation: Complete Python source candidate implemented and unmerged; owner testing and
  production migration pending
- Date: 2026-10-19
- Last Reviewed: 2026-10-24
- Owners: Kyle
- Source of Truth: maintainer-selected shared API/worker language
- Update Triggers:
  - functional migration acceptance under ADR-0027
  - complete unmerged candidate status
  - Python migration design
  - framework or schema ownership selection
  - worker relocation
  - parity evidence
- Related Docs:
  - [Language evaluation](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/backend-language-evaluation.md)
  - [Independent applications](../03_applications_and_api.md)
  - [Worker](../09_worker.md)
  - [ADR-0024](./0024-independent-applications.md)
  - [ADR-0023](./0023-local-recognition-in-scanner-clients.md)
  - [Issue 211](https://github.com/KyleDerZweite/spellbook/issues/211)
  - [Functional Python acceptance](./0027-python-functional-migration-acceptance.md)

## Context

The maintainer wants to replace backend TypeScript and use one language for both the HTTP API and
server workers. The remaining choices were Go and Python. Catalog ingestion and the Scan
compatibility scaffold already use Python. A Go-only server would also require porting or replacing
those worker implementations. The earlier Go-API/Python-worker recommendation does not satisfy the
shared-language requirement.

## Decision

Select Python as the target language for the API and server workers. Keep Svelte/TypeScript for the
website and Kotlin/Compose for Android. Group server code under `backend/`; exact package layout and
relocation steps belong to migration planning.

API and workers keep independent process lifetimes, resource budgets and deployment ownership. Bulk
ingestion and CPU work must not block the HTTP event loop. The accepted phone/Jetson recognition
placement in ADR-0023 remains unchanged.

This advances the language direction without replacing ADR-0024's independent application
responsibilities. The TypeScript API remains the implemented baseline until a reviewed migration
preserves its contracts. No framework, ORM, schema generator or migration schedule is selected here.

## Consequences

Python reuses the existing worker implementation and avoids a second server language. The API still
needs a deliberate port of domain behavior, SQL access, validation and resource lifetime. Python
requires explicit handling of blocking work, cancellation, bounded pools and streams. The decision
favors maintenance consistency; it does not claim a measured speed or memory improvement over Node
or Go.

## Follow-up

[Issue 211](https://github.com/KyleDerZweite/spellbook/issues/211) records the migration design
discussion. The
[accepted migration contract](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md)
and [ADR-0026](./0026-python-migration-contract.md) settle framework, language-neutral contracts,
schema/migration ownership, staged delivery and rollback separately from this language direction.
The [functional acceptance decision](./0027-python-functional-migration-acceptance.md) removes
strict performance/resource proof prerequisites while preserving compatibility evidence before
replacing production behavior. Implementation tickets remain unready until their responsibilities,
interfaces and acceptance evidence are reviewed.
