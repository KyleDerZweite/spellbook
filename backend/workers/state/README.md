# Python state worker

> **TL;DR**
>
> - Runs the daily ValueHistory capture in its own process. The API starts no schedulers.
> - On by default (`VALUE_HISTORY_ENABLED=true`). `VALUE_HISTORY_TIMEZONE` defaults to
>   `Europe/Berlin` and must match the API.
> - Needs `DATABASE_URL` and an already migrated database.
> - No HTTP listener, broker, migrations or `.env` loading.

## Ownership

`spellbook-state-worker` owns ValueHistory scheduling in one independent process.

HTTP owns synchronous reads and mutations; it imports neither this package nor its schedulers. Core
owns ValueHistory transactions and advisory leases. This package imports Core, never API, frontend
or other workers.

## Schedule

ValueHistory starts immediately when `VALUE_HISTORY_ENABLED=true`, default, and keeps the existing
ten-second cadence without overlapping captures. Core's advisory lease and reporting calendar
restrict observations to the accepted pre-midnight window; startup never backfills missing dates.
`VALUE_HISTORY_TIMEZONE` defaults to `Europe/Berlin` and must match API history reads.

## Toolchain

The runtime uses Python 3.14.8 and uv 0.12.23 with an independent frozen lock. Psycopg Pool is the
only runtime dependency besides Core and owns at most four connections with finite acquisition
waiting. There is no HTTP listener, password executor, broker, schema migration or environment-file
loader.

## Run

From the repository root:

```sh
uvx --from uv==0.12.23 uv sync --project backend/workers/state --frozen --extra dev --python 3.14.8 --reinstall-package spellbook-core
uvx --from uv==0.12.23 uv run --directory backend/workers/state --no-sync spellbook-state-worker --help
```

Actual startup requires `DATABASE_URL` in the protected caller environment and an already migrated
database. SIGTERM/SIGINT stop the process-owned scheduler, await transaction cleanup and close the
pool last. Startup failure also closes the runner and pool; repeated or cancelled close waiters
retain cleanup ownership.

Production Compose starts this independent scheduler as the `state-worker` service after the
one-shot `db-apply` migration job. The API starts no scheduled runner. Actual scheduled daily
ValueHistory observation, container acceptance and production cutover remain separate checks.

## Tests

Run package Ruff/format, strict Mypy and pytest from this package's working directory using the
frozen environment. Unit tests check enabled/disabled history composition, retries, concurrent
close, cancellation, startup failure and pool ordering. Mocks do not establish scheduled
real-database effects.
