# Product Overview

Spellbook is a self-hosted, open-source Magic: The Gathering inventory, deck builder, and mobile
companion. It helps collectors and players record the exact Printings they own, organize them into
physical Boxes, build decks, and see what they are missing.

Spellbook is **pre-1.0 and unreleased**. APIs, schemas, configuration, and stored data may change at
any commit without compatibility shims or migration history.

## Current Scope

| Area                 | State                                                                   |
| -------------------- | ----------------------------------------------------------------------- |
| Website & API        | Working (SvelteKit + Python FastAPI + PostgreSQL 18)                    |
| Mobile app           | Working MVP on `main` (Expo, iOS & Android in `apps/mobile/`)           |
| Catalog              | Scryfall bulk ingestion (English & German Printings), atomic publishing |
| Inventory & Boxes    | Virtual groups, Physical Boxes, quantity allocations, import preview    |
| Decks & Availability | Exact-first then alternate Printing matching, Deck Tokens, playtest exp |
| Valuation & History  | Reference prices, coverage indicators, daily aggregate value snapshots  |
| Scan (image upload)  | API/worker scaffold kept (in-memory only); UI entry paused              |
| Cardstation (sorter) | Separate local device repo; two-way Spellbook integration next          |

## Core Capabilities

- **Catalog browsing:** Public search and inspection across published Scryfall generations with
  language, set, rarity, color identity, and type filters.
- **Inventory ledger:** Track owned quantities by exact Printing, Finish (`nonfoil`/`foil`), and
  Condition (`NM`, `LP`, `MP`, `HP`, `DMG`). Quantities are updated atomically with idempotent
  mutation receipts.
- **Physical storage:** Separate virtual Inventory groups from real Physical Boxes with explicit
  quantity allocations and printable Box QR markers.
- **Deck building:** Manage named decks (`main`, `sideboard`, `commander`, `companion`), inspect
  exact-first availability against Inventory, compute missing quantities, and track Deck Tokens.
- **Market value tracking:** Value-only personal Inventory history (no acquisition cost ledger)
  using daily aggregate observations and explicit price-coverage indicators.
- **Accounts & mobile linking:** Self-hosted PostgreSQL accounts, session cookies for web/PWA,
  bearer tokens for API clients, and QR-based linked-device authorization.

## Design Boundaries

- **MTG only:** Only Magic: The Gathering is implemented functionally; routing and frontend seams
  (`games/mtg/`) keep shell and domain logic cleanly separated.
- **No acquisition cost ledger:** Personal history tracks market reference values only, never
  purchase cost, profit, or sale proceeds.
- **No retained scan images:** Uploaded scan images are processed in memory and discarded; only
  recognition metadata and candidates are stored.
- **Online-first sync:** Connected clients receive account-scoped invalidations via SSE within
  roughly two seconds under normal conditions. Offline writes and push notifications to closed apps
  are out of scope.
- **External playtesting:** Deck playtesting links out to `phase.rs` via standard `.dck` and `.dec`
  exports rather than duplicating a play engine.

## Open Roadmap Issues

- [#504](https://github.com/KyleDerZweite/spellbook/issues/504) — Roadmap: open decisions and parked
  work
- [#355](https://github.com/KyleDerZweite/spellbook/issues/355) — Cardstation two-way control from
  web and mobile
- [#499](https://github.com/KyleDerZweite/spellbook/issues/499) — Local OCR prototype and benchmark
  for phone card recognition
- [#516](https://github.com/KyleDerZweite/spellbook/issues/516) — Android APK release / update check
