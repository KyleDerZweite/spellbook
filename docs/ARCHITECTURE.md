# Architecture

Spellbook is a self-hosted Magic: The Gathering inventory, deck builder, and mobile companion. Git
history preserves earlier docs and ADRs; this file holds the live invariants.

## Topology

| Layer        | Path                      | Stack / Responsibility                              |
| ------------ | ------------------------- | --------------------------------------------------- |
| Web          | `frontend/`               | SvelteKit, TypeScript, Tailwind CSS, Bits UI        |
| API          | `backend/api/`            | Python, FastAPI, versioned `/api/v1/web/...` routes |
| Domain core  | `backend/core/`           | Python `spellbook_core` package (subdomain DAG)     |
| Workers      | `backend/workers/catalog` | Scryfall catalog ingestion and atomic publication   |
|              | `backend/workers/state`   | Saved-state invalidation and value checkpoints      |
|              | `backend/workers/scan`    | Card image recognition and upload processing        |
| Mobile       | `apps/mobile/`            | Expo / React Native companion (iOS and Android)     |
| API contract | `contracts/`              | OpenAPI specification and generated client types    |
| Schema       | `backend/schema/`         | Declarative PostgreSQL 18 SQL schema                |

The Python workspace is managed with `uv` (`uv.lock` at repo root). The JS workspace is managed with
`pnpm` (`pnpm-workspace.yaml`).

## Live Invariants

- **Pre-1.0 clean slate:** No backward-compatibility shims, fallback env vars, deprecated flags, or
  migration ledgers. Reset disposable dev databases with `just db-reset`.
- **PostgreSQL 18 only:** The backend requires PostgreSQL 18 (`initdb`, `pg_ctl`, `psql`,
  `createdb`, ICU support). There is no SQLite or older-version compatibility layer.
- **Declarative schema:** `backend/schema/` is the single source of truth for tables, indexes, and
  triggers. There is no checked-in migration history.
- **`spellbook_core` subdomain DAG:** Domain modules stay strictly acyclic and own business logic
  shared by the API and workers.
- **`games/mtg/` UI seam:** Game-specific frontend code lives under `games/mtg/` so routing and
  shell concerns stay decoupled from MTG rules and components.
- **Contract-first API:** `contracts/` owns the OpenAPI contract. Frontend and mobile consume
  versioned `/api/v1/web/...` endpoints without legacy aliases or forwarders.
- **Transactional catalog publication:** The catalog worker imports Scryfall data into staging and
  publishes generations atomically; live searches never observe partial imports.
- **Local auth and sessions:** Accounts are self-hosted in PostgreSQL with hashed passwords,
  server-side sessions, and linked-device QR authorization for mobile clients.
- **Independent applications:** Web, API, workers, and mobile deploy independently and share no
  runtime process state outside PostgreSQL and HTTP.

## Domain Glossary

- **Card / Printing:** A Card is an abstract game entry (oracle identity); a Printing is a specific
  set release, collector number, language, and finish you can physically own.
- **Inventory:** Account-owned quantities of specific Printings, finishes, and languages.
- **Deck:** A named list of Cards/Printings with availability computed against Inventory.
- **Box:** A physical storage container with explicit quantity allocations from Inventory.
- **Cardstation:** External physical card sorter integrated via Spellbook APIs.
