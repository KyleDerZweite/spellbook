# Deployment

Public self-hosting uses Podman and `podman-compose` with the standalone root `compose.yml`. No
`.env` file is required for a default local instance.

## Quick Start

```sh
podman-compose -f compose.yml up --build -d
```

Open `http://localhost:3000` and register an account.

Optional profiles:

```sh
# Import the full Scryfall catalog (English and German Printings)
podman-compose -f compose.yml --profile catalog run --rm catalog

# Enable the Scan worker
podman-compose -f compose.yml --profile scan up -d scan
```

Stop the stack without removing data:

```sh
podman-compose -f compose.yml down
```

## `APP_ORIGIN` Contract

`APP_ORIGIN` must match the exact public origin users visit in the browser (scheme, host, and
non-default port). The frontend build embeds `APP_ORIGIN`, and the API uses it for origin checks,
session cookies, and OpenAPI server metadata. Rebuild the frontend image when `APP_ORIGIN` changes.

## Pre-1.0 Breaking Changes

Spellbook is unreleased. APIs, configuration, schemas, and stored data may change at any commit
without compatibility shims or migration history. If a schema change breaks an existing database,
recreate the database volume and reimport the catalog.

## Password Recovery

Spellbook stores local accounts in PostgreSQL. Operators can manage or reset accounts directly via
PostgreSQL or the API container tooling against the running database.
