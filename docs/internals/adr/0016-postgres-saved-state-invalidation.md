# ADR-0016: PostgreSQL saved-state invalidation

- Status: Accepted
- Date: 2026-10-06
- Last Reviewed: 2026-10-07
- Owners: Kyle
- Source of Truth: Kyle's Q56 acceptance and implemented SavedState transport/workspace consumers
- Update Triggers:
  - saved-state transport
  - session expiry/revocation
  - replica recovery
  - frontend leases
  - bounded consumers and stream evidence
- Related Docs:
  - [Application contract](../04_application_contract.md#saved-state-synchronization)
  - [Auth](../05_auth.md)
  - [Realtime research](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/integrations/realtime-backends.md)
  - [ADR-0015](./0015-shared-backend-use-cases-and-client-contracts.md)
  - [Decisions](./README.md)

## Context

Slice 8 implements the SavedState transport and Profile consumer. Slice 9 implements one
layout-owned transport and mounted bounded workspace consumers. Current-head rendered workspace
acceptance remains separately recorded. Its
[acceptance record](https://github.com/KyleDerZweite/spellbook/issues/181) includes real two-process
HTTP/PostgreSQL and rendered Profile journeys. Deployed proxy verification remains separate.

Opened clients need prompt visibility of saved account changes while retaining unsaved drafts.
PostgreSQL remains authoritative. A hosted sync service or database migration adds dependencies and
account/auth integration work.

## Decision

Kyle accepted account-scoped SSE invalidation with PostgreSQL LISTEN/NOTIFY in Q56 on 2026-10-06.
Commit triggers emit coarse account topics. Each process owns a dedicated listener and fans
notifications to authenticated streams. Clients refetch bounded current reads on connect,
invalidation, reconnect and resume. The stream validates session expiry and revocation, including
revalidation after listener recovery. The application contract owns detailed ordering, cleanup and
error semantics.

## Consequences

Existing PostgreSQL, pg and Node capabilities support a single deployment with multiple replicas and
no sticky sessions. Notifications provide no durable replay; current-state refetch recovers missed
signals. Session revalidation, heartbeats, bounded queues and proxy behavior need real two-process
HTTP/browser evidence. The approximate two-second target applies to healthy connected clients.
Offline writes and closed-app push remain outside this pass.
