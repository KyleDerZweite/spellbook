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

You need Podman and podman-compose. No `.env` file or tunnel is needed.

1. Start the stack:

   ```sh
   podman-compose -f compose.yml up --build -d
   ```

2. Open `http://localhost:3000` and register an account.
3. Optional: import the full Scryfall catalog (English and German Printings). The database starts
   empty.

   ```sh
   podman-compose -f compose.yml --profile catalog run --rm worker
   ```

4. Stop the stack. Your data stays.

   ```sh
   podman-compose -f compose.yml down
   ```

Ports, storage and recovery:
[Deployment](docs/operations/00_development_and_deployment.md#standalone-self-hosting).

## Develop

| Task                                       | Command              |
| ------------------------------------------ | -------------------- |
| Install dependencies (Node, Python)        | `pnpm run setup`     |
| Start the development app                  | `pnpm dev`           |
| Stop it and keep its data                  | `pnpm dev:stop`      |
| Check what you changed                     | `pnpm check:changed` |
| Run core lint, type, unit and Python tests | `pnpm check:all`     |

- **Without** a root `.env`: runs a separate local project at `http://localhost:3000`.
- **With** a root `.env`: runs configured Development through its Newt tunnel.
- Development uses normal accounts. It has no Demo seed or reset.

Details:
[Development startup](docs/operations/00_development_and_deployment.md#stable-server-site-and-optional-development).
Before a pull request, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Hosted Demo and Production

<details>
<summary>For operators of a hosted instance</summary>

- Use one private root `.env` per checkout, with separate `PROD_*`, `DEMO_*` and `DEV_*` keys from
  `.env.example`.
- `compose.prod.yml` owns hosted Demo, Production and the independent stable connector.
- Start the connector after preparing the external ingress network: `pnpm compose site up`.
- Demo rollout:
  1. Set the full `DEMO_IMAGE_REVISION`.
  2. Build it from a clean checkout: `pnpm compose demo build`.
  3. Start it: `pnpm compose demo up`.
- Rollout uses the selected immutable local images and never rebuilds them.
- The Demo has its own database. Scan images are processed in memory and never stored.
- The Demo seed loads the bundled Catalog only when no active Catalog exists. Later full imports and
  private edits survive restarts.
- Hosted Demo and Production publish no application host port.
- A new Production installation stays stopped until you explicitly activate it.
- The hosted Demo follows published images automatically, see
  [Automatic Demo updates](docs/operations/00_development_and_deployment.md#automatic-demo-updates).

Full guide: [Deployment](docs/operations/00_development_and_deployment.md).

</details>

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
is licensed under the [GNU Affero General Public License v3.0](LICENSE).
