# Architecture

Spellbook separates an independent SvelteKit web runtime, a Python/FastAPI API, domain-focused
Python workers, and an Expo mobile companion. PostgreSQL 18 is the single source of truth for
account-owned state and published public catalog data.

```text
Browser / PWA -> SvelteKit SSR/forms & same-origin proxy -> Python API -> PostgreSQL 18
Mobile / API  -> Python API (linked-device bearer token)               -> PostgreSQL 18
Scryfall      -> Catalog worker -> staging tables -> atomic generation swap
Scan bytes    -> Python API -> Scan worker (in-memory only) -> recognition metadata
State worker  -> daily ValueHistory checkpoints & invalidation jobs
```

## Workspace Topology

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

- The Python workspace is managed with `uv` (`uv.lock` at repo root).
- The JavaScript workspace is managed with `pnpm` (`pnpm-workspace.yaml`).
- Web runtime imports of backend implementation, database drivers, or password hashing are forbidden
  and enforced by `pnpm check:boundaries`.
- `spellbook_core` imports neither FastAPI/Starlette/Uvicorn nor API, workers, or clients; enforced
  by `scripts/check_python_boundaries.py`.

## Live Invariants

- **Pre-1.0 clean slate:** Zero backward-compatibility shims, fallback env vars, deprecated flags,
  or migration ledgers. Reset disposable dev databases with `just db-reset`.
- **PostgreSQL 18 only:** Requires PostgreSQL 18 (`initdb`, `pg_ctl`, `psql`, `createdb`, ICU
  support). No SQLite or older-version compatibility layer.
- **Declarative schema:** `backend/schema/` is the single source of truth for tables, indexes, and
  triggers. There is no checked-in migration history.
- **`spellbook_core` subdomain DAG:** Domain modules under `spellbook_core` (including
  `spellbook_core.mtg.*`) stay strictly acyclic and own business logic shared by the API and
  workers. Constructors open no resources; explicit start/close methods manage lifetime.
- **`games/mtg/` UI seam:** Game-specific frontend components and logic live under `games/mtg/` so
  shell, routing, and auth concerns stay decoupled from MTG rules.
- **Contract-first API:** `contracts/` owns the OpenAPI contract. Frontend and mobile consume
  versioned `/api/v1/web/...` endpoints without legacy aliases or forwarders.
- **Transactional catalog publication:** The catalog worker imports Scryfall bulk data into staging
  and publishes generations atomically; live searches never observe partial imports.
- **Independent applications:** Web, API, workers, and mobile build and deploy independently and
  share no runtime process state outside PostgreSQL and HTTP.

## Auth and Session Boundaries

- Local accounts live in PostgreSQL using Node-compatible scrypt password hashes via the API's
  lifetime-owned executor.
- Web and installed PWA clients share one same-origin SvelteKit frontend and HTTP-only session
  cookie. The SvelteKit proxy forwards API paths, credential precedence, response headers, and SSE
  streaming to `API_INTERNAL_URL`.
- External and mobile clients authenticate with bearer tokens issued via linked-device QR
  authorization (channel-separated, one-use redemption, live-session fencing).
- Serialized actor DTOs never carry authority; the API always reauthenticates credentials.
- `APP_ORIGIN` is the canonical public origin; `API_INTERNAL_URL` selects only the internal proxy
  destination.

## Saved-State Sync and Concurrency

- Connected clients receive account-scoped invalidations over SSE backed by PostgreSQL
  `LISTEN`/`NOTIFY`, session revalidation, and bounded refetches (target under ~2 seconds).
- Concurrent edit semantics vary by data type:
  - Avatar and individual selection fields use last-write-wins per field; disjoint edits preserve
    both changes.
  - Inventory and Deck quantity mutations are atomic and idempotent via stored mutation receipts so
    retries never double-apply.
  - Stale saves of the same Notes or Description text return a conflict while preserving the
    client's draft for manual resolution.
- Offline writes and closed-app push notifications are outside current scope.

## Related Docs

- [Domain Glossary](GLOSSARY.md)
- [Product Overview](PRODUCT.md)
- [Development](DEVELOPMENT.md)
- [Deployment](DEPLOYMENT.md)
- [Design System](DESIGN_SYSTEM.md)
