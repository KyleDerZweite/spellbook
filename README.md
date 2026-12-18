<p align="center"><img src=".github/readme/icon.png" alt="Spellbook" width="84" /></p>

<h1 align="center">Spellbook</h1>

<p align="center">
  Self-hosted, open-source Magic: The Gathering inventory, deck builder, and mobile companion.
</p>

<p align="center">
  <a href="docs/README.md">Docs</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href=".github/SECURITY.md">Security</a>
</p>

<p align="center">
  <img src=".github/readme/hero.webp" alt="Spellbook web and mobile overview" width="100%" />
</p>

> **Pre-1.0 breaking changes:** Spellbook is unreleased. APIs, configuration, stored data and
> development tooling may change at any commit without compatibility shims or migration history.
> Reset disposable development data with `just db-reset`.

Spellbook keeps track of the cards you actually own. Search the Scryfall catalog, record the exact
Printings in your Inventory, sort them into physical Boxes, build decks, and see what you are
missing. Terms like Printing, Inventory and Box have exact meanings, see the
[glossary](docs/internals/00_glossary.md).

## Status

Spellbook is **unreleased**. APIs and stored data may break at any commit, and you may need to reset
or reimport data. Read the [pre-release policy](CONTRIBUTING.md#replacing-interfaces) before you
rely on it.

| Area                                  | State                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------- |
| Website, API, PostgreSQL              | Working                                                                    |
| Mobile app (Expo, iOS & Android)      | Working MVP on `main` ([`apps/mobile/`](apps/mobile/README.md))            |
| Physical Boxes & quantity allocations | Implemented                                                                |
| Scan (image upload)                   | Upload and manual Printing selection kept, UI entry paused                 |
| Cardstation (physical sorter)         | Local device software in separate repo; two-way Spellbook integration next |

## Quick Start

### Local development

Requirements: Node 26.15.0, pnpm 12.8.1, Python 3.14.8, uv 0.12.23, `just`, and PostgreSQL 18
binaries (`initdb`, `pg_ctl`, `psql`, `createdb`) on `PATH`.

```sh
just setup      # install Node and Python workspace dependencies
just dev        # worktree-local PostgreSQL, API, state worker and Vite dev server
just dev-web    # Vite HMR only, no Python or PostgreSQL required
just test-db    # disposable PostgreSQL 18 database suites
```

`just dev` stores its state in gitignored `.local/dev/` and selects free loopback ports. Optional
flags: `--catalog`, `--scan` and `--demo`. Stop it with `just dev-stop`; reset the schema explicitly
with `just db-reset`. See `just --list` for all recipes.

### Container self-hosting

You need Podman and podman-compose. No `.env` file is needed.

1. Start the stack:

   ```sh
   podman-compose -f compose.yml up --build -d
   ```

2. Open `http://localhost:3000` and register an account.
3. Optional: import the full Scryfall catalog (English and German Printings). The database starts
   empty.

   ```sh
   podman-compose -f compose.yml --profile catalog run --rm catalog
   ```

4. Optional: enable the Scan worker profile with `--profile scan`. Stop the stack with
   `podman-compose -f compose.yml down`. Your data stays.

Ports, storage and recovery:
[Deployment](docs/operations/00_development_and_deployment.md#standalone-self-hosting).

## Architecture

| Part         | Technology                    | Where                                     |
| ------------ | ----------------------------- | ----------------------------------------- |
| Website      | SvelteKit                     | [`frontend/`](frontend)                   |
| API          | Python, FastAPI               | [`backend/api/`](backend/api/README.md)   |
| Domain logic | Python                        | [`backend/core/`](backend/core/README.md) |
| Workers      | Python (Catalog, State, Scan) | [`backend/workers/`](backend/workers)     |
| Mobile app   | Expo, React Native            | [`apps/mobile/`](apps/mobile/README.md)   |
| Data         | PostgreSQL                    | [Postgres](docs/internals/07_postgres.md) |
| API contract | OpenAPI                       | [`contracts/`](contracts/README.md)       |

## Where to read next

| I want to...                         | Read                                                                 |
| ------------------------------------ | -------------------------------------------------------------------- |
| Know what Spellbook does exactly     | [Product specification](docs/internals/02_product.md)                |
| See how the system fits together     | [Architecture](docs/internals/01_architecture.md)                    |
| Find any document                    | [Documentation index](docs/README.md)                                |
| Understand a domain term             | [Glossary](docs/internals/00_glossary.md)                            |
| Deploy or operate an instance        | [Deployment](docs/operations/00_development_and_deployment.md)       |
| Reset a password or recover accounts | [Local authentication](docs/operations/01_local_auth.md)             |
| Run the checks CI runs               | [Repository verification](docs/operations/02_verification_and_ci.md) |
| Contribute                           | [CONTRIBUTING.md](CONTRIBUTING.md)                                   |
| Report a vulnerability               | [Security policy](.github/SECURITY.md)                               |

## Credits and license

Card data comes from [Scryfall](https://scryfall.com/). UI icons use [Lucide](https://lucide.dev/)
(`@lucide/svelte`, ISC) and MTG symbols use Mana Font. Optional external deck playtesting links to
[phase.rs](https://github.com/phase-rs/phase) via standard `.dck` and `.dec` deck exports. Spellbook
is licensed under the [LICENSE](LICENSE).
