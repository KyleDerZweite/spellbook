# AI agent instructions

## Constraints

- Prioritize Simplicity, then Maintainability, then Features, preserving agreed scope and long-term
  needs.
- Keep code typed, modular and minimal. Apply KISS, YAGNI, DRY, SOLID and Separation of Concerns.
- Pre-1.0 clean slate: zero backward compatibility shims, fallback env vars, deprecated flags or
  migration ledgers. See [CONTRIBUTING.md](CONTRIBUTING.md#replacing-interfaces).
- Never use SIGKILL or terminate the user's processes. Stop only verified task-owned processes
  gracefully.
- Use `main` as the base for PRs and merges.
- Do not pause for confirmation on non-destructive in-scope work. Pause only before destructive or
  irreversible actions such as force-pushing `main`, wiping production data or deleting unbacked-up
  user data.
- Write short, technical responses without internal summaries or em dashes.
- Document the rationale for new dependencies. Keep secrets out of code and tool output.
- Website text changes update English and German together, including accessible labels, validation
  and pending states.

## Commands

See [Development](docs/DEVELOPMENT.md) for the full `just` workflow (`setup`, `dev`, `dev-backend`,
`dev-web`, `dev-stop`, `db-reset`, `check`, `test`, `test-db`, `build`). Use `TEST_DATABASE_URL` for
database tests; do not add ad-hoc test database environment variables.

## Routing table

| Topic                                        | Owning document                        |
| -------------------------------------------- | -------------------------------------- |
| Product scope, features, and boundaries      | [Product](docs/PRODUCT.md)             |
| Domain terminology and entity definitions    | [Glossary](docs/GLOSSARY.md)           |
| Topology, invariants, DAG, schema, sync      | [Architecture](docs/ARCHITECTURE.md)   |
| Local dev, `just` commands, test isolation   | [Development](docs/DEVELOPMENT.md)     |
| Self-hosting, `compose.yml`, `APP_ORIGIN`    | [Deployment](docs/DEPLOYMENT.md)       |
| UI tokens, i18n rule, Bits UI `wrapperProps` | [Design System](docs/DESIGN_SYSTEM.md) |
| PR expectations and pre-release policy       | [CONTRIBUTING.md](CONTRIBUTING.md)     |
