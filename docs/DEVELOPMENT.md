# Development

Containerless local development runs directly on the host with worktree-local state under
`.local/dev/` and dynamically selected free loopback ports.

## Requirements

- Node (`26.15.0`, see `.node-version`) and `pnpm` (`12.8.1`)
- Python (`3.14.8`, see `.python-version`) and `uv` (`0.12.23`)
- `just` (`1.42` or newer)
- PostgreSQL 18 binaries on `PATH` (`initdb`, `pg_ctl`, `psql`, `createdb`)

## Commands

| Command            | Purpose                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `just setup`       | Install Node and Python workspace dependencies (`uv sync --locked`)                           |
| `just dev`         | Start worktree-local PostgreSQL, API, state worker, and Vite dev                              |
| `just dev-backend` | Start only PostgreSQL, API, and state worker                                                  |
| `just dev-web`     | Start Vite HMR only (no Python or PostgreSQL required)                                        |
| `just dev-stop`    | Stop this worktree's dev processes gracefully                                                 |
| `just db-reset`    | Apply/reset the dev database schema from `backend/schema/`                                    |
| `just check`       | Run `mypy`, `ruff`, `pnpm lint`, JS and Python boundary checks, and `svelte-check`            |
| `just test`        | Run JS/Python boundary, Compose config, docs, contracts, frontend unit, and Python unit tests |
| `just test-db`     | Run disposable PostgreSQL 18 database suites across backend                                   |
| `just test-e2e`    | Run Playwright Chromium E2E suites against a disposable local stack                           |
| `just build`       | Build workspace artifacts                                                                     |

`just dev` accepts `--catalog` and `--demo`. It never auto-resets a changed schema; run
`just db-reset` explicitly after schema changes.

## Test Isolation

- `just test-db` starts a disposable PostgreSQL 18 instance and exports `TEST_DATABASE_URL`.
- Do not add ad-hoc test database environment variables.
- Frontend HTTP/saved-state tests allocate a free loopback port dynamically so parallel
  `just test-db` runs across git worktrees do not collide.
- `just check` and `just test` run Python tools with `--no-sync` against the workspace `.venv`
  created by `just setup`.
- The Compose configuration tests need `podman-compose` and Python PyYAML; they skip when either is
  missing. CI installs pinned `podman-compose` so the suite runs there.

`just check` runs its Python, lint and frontend checks in parallel, so their output interleaves.

## Continuous Integration

- `ci.yml` runs `just check` and `just test` in one job, `just test-db` and `just test-e2e` in
  another. It skips pull requests that only touch non-Markdown files in `apps/mobile/`.
- `mobile.yml` checks, tests and exports the mobile app when `apps/mobile/` changes.
- `docker.yml` builds the images on pull requests that change a Dockerfile or its dependency inputs.
- `.github/actions/setup` owns the toolchain versions and `just setup` for every CI job.

## Verification Before PR

1. Run `just check` and `just test`.
2. Run `just test-db` when changing backend, schema, worker, API, or HTTP integration behavior.
3. Update relevant docs in the same change when invariants, commands, or contracts change.
