# AI agent instructions

## Constraints

- Prioritize Simplicity, then Maintainability, then Features, preserving agreed scope and long-term
  needs.
- Keep code typed, modular and minimal. Apply KISS, YAGNI, DRY, SOLID and Separation of Concerns.
- Follow the [pre-release and replacement policy](CONTRIBUTING.md#replacing-interfaces): zero
  backward compatibility shims, fallback env vars, deprecated flags or migration ledgers.
- Never use SIGKILL or terminate the user's processes. Stop only verified task-owned processes
  gracefully.
- Use `main` as the base for PRs and merges.
- Do not pause for confirmation on non-destructive in-scope work. Pause only before destructive or
  irreversible actions such as force-pushing `main`, wiping production data or deleting unbacked-up
  user data.
- Write short, technical responses without internal summaries or em dashes.
- Document the rationale for new dependencies. Keep secrets out of code and tool output.

## Commands

| Task                                 | Command            |
| ------------------------------------ | ------------------ |
| Install dependencies                 | `just setup`       |
| Start worktree-local dev stack       | `just dev`         |
| Start only API, state worker and DB  | `just dev-backend` |
| Start Vite HMR only                  | `just dev-web`     |
| Stop this worktree's dev processes   | `just dev-stop`    |
| Apply/reset the dev database schema  | `just db-reset`    |
| Static checks and Python type checks | `just check`       |
| Non-database tests                   | `just test`        |
| Database-backed test suites          | `just test-db`     |
| Build artifacts                      | `just build`       |

`just dev` accepts `--catalog`, `--scan` and `--demo`. It never auto-resets a changed schema; run
`just db-reset` explicitly. Use `TEST_DATABASE_URL` for database tests. Do not add ad-hoc test
database environment variables.

## Workflow

1. Read [the docs index](docs/README.md), then the owning document from the routing table.
2. Make targeted changes and update canonical documentation in the same change. Follow
   [maintenance rules](docs/README.md#maintenance), including metadata, indexes and ownership.
3. Run the checks required by [repository verification](docs/operations/02_verification_and_ci.md)
   for changed behavior (`just check`, `just test`, and `just test-db` for database work).
4. Before preparing a PR, follow
   [contribution disclosure](CONTRIBUTING.md#pull-request-expectations).

## Routing table

| Topic                                         | Owning document                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| Card identity, inventory, deck and scan terms | [Glossary](docs/internals/00_glossary.md)                                      |
| System overview and boundaries                | [Architecture](docs/internals/01_architecture.md)                              |
| Product scope and planned work                | [Product](docs/internals/02_product.md)                                        |
| Web, API and mobile split, API paths          | [Applications and API](docs/internals/03_applications_and_api.md)              |
| Local accounts and sessions                   | [Auth](docs/internals/05_auth.md)                                              |
| Catalog search and generation publication     | [Catalog](docs/internals/06_catalog.md)                                        |
| Worker ingestion                              | [Worker](docs/internals/09_worker.md)                                          |
| Physical sorter integration                   | [Cardstation](docs/internals/18_cardstation.md)                                |
| Past strategy decisions                       | [Historical wiki](docs/internals/wiki/index.md)                                |
| Bits UI components                            | [Bits UI reference](docs/internals/reference/bits-ui.md)                       |
| Development, Compose and deployment           | [Development and deployment](docs/operations/00_development_and_deployment.md) |
| Checks, CI, automation and tool output        | [Verification and CI](docs/operations/02_verification_and_ci.md)               |
| Issue triage and labels                       | [Issue labels](docs/operations/04_issue_labels.md)                             |

## Task-specific rules

- Website text changes update English and German together, including accessible labels, validation
  and pending states. Follow [translation maintenance](CONTRIBUTING.md#website-translations).
- Before strategic decisions or resuming strategic work, read the
  [historical wiki index](docs/internals/wiki/index.md) and relevant pages.
- Before changing card identity, inventory, deck or scan terminology, read the
  [glossary](docs/internals/00_glossary.md). Follow
  [domain consumer rules](docs/operations/02_verification_and_ci.md#domain-docs).
- Before using or integrating BitsUI, read
  [the Bits UI reference](docs/internals/reference/bits-ui.md) and relevant upstream docs.
- Before catalog search or publication changes, read [Catalog](docs/internals/06_catalog.md),
  [worker ingestion](docs/internals/09_worker.md) and
  [deployment and recovery](docs/operations/00_development_and_deployment.md). Preserve the
  authenticated API contract and transactional generation publication.
- For large tool results, follow
  [tool output and evidence](docs/operations/02_verification_and_ci.md#tool-output-and-evidence).
