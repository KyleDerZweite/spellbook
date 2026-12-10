# AI agent instructions

## Constraints

- Prioritize Simplicity, then Maintainability, then Features, preserving agreed scope and long-term
  needs.
- Keep changes within the requested scope and preserve project structure, naming and architectural
  boundaries.
- Keep code typed, modular and minimal. Apply KISS, YAGNI, DRY, SOLID and Separation of Concerns;
  avoid broad refactors during feature work.
- Document the rationale for new dependencies. Keep secrets out of code and tool output.
- Before replacing interfaces, changing schemas or cleaning up superseded code/tests, follow
  [the pre-release and replacement policy](CONTRIBUTING.md#replacing-interfaces).
- Never use SIGKILL or terminate the user's processes. Stop only verified task-owned processes
  gracefully. After a crash, verify repository state, preserved work and runtime ownership yourself
  before starting subagents.
- Use `main` as the base for PRs and merges.
- Do not pause for confirmation on non-destructive in-scope work (installing dependencies, deleting
  superseded files in scope, rebasing or `--force-with-lease` pushing a feature branch, running
  local builds, tests or browser checks). Pause only before truly destructive or irreversible
  actions (force-pushing `main`, wiping production data or deleting unbacked-up user data).
- Write short, technical responses without internal summaries or verbose feedback loops. Avoid em
  dashes and en dashes. Use emojis only when functional.

## Workflow

1. Read [the docs index](docs/README.md), then the owning documents from the routing table below.
   Resolve implementation questions against code, tests and configuration.
2. Make targeted changes and update their canonical documentation in the same change. For
   documentation edits, follow [maintenance rules](docs/README.md#maintenance), including metadata,
   indexes, ownership and decision records.
3. Run the checks required by [repository verification](docs/operations/02_verification_and_ci.md)
   for the changed behavior (`pnpm check:changed`, or `pnpm check:all`). Correct failures before
   concluding; report skipped checks and unavailable evidence.
4. Before preparing a PR, follow
   [contribution disclosure](CONTRIBUTING.md#pull-request-expectations) for actual AI assistance,
   review, validation and contributor responsibility.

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
| Dev startup, Compose, Demo and Production     | [Development and deployment](docs/operations/00_development_and_deployment.md) |
| Checks, CI, automation and tool output        | [Verification and CI](docs/operations/02_verification_and_ci.md)               |
| Issue triage and labels                       | [Issue labels](docs/operations/04_issue_labels.md)                             |

## Development startup

Requests to start "dev" or "development" mean the Development Compose stack. Use `pnpm dev` and
follow
[Development startup](docs/operations/00_development_and_deployment.md#stable-server-site-and-optional-development).
With a root `.env`, use `compose.dev.yml` for configured Development and its Newt tunnel. Without
`.env`, use `compose.yml` in the isolated localhost project with a loopback frontend port and no
Newt. `compose.prod.yml` owns hosted Demo, Production and the independent stable connector. Use the
explicit hosted launcher mode and selected immutable image revision; do not create overlays or
rebuild during rollout. Use native processes or Vite only when explicitly requested. Keep Demo and
production separate, and preserve existing processes and data.

## Task-specific rules

- When adding or changing website text, follow
  [translation maintenance](CONTRIBUTING.md#website-translations). Update English and German in the
  same change, including accessible labels, validation and pending states.
- Before strategic decisions or resuming strategic work, read the
  [historical wiki index](docs/internals/wiki/index.md) and relevant pages, then follow its query
  and ingestion rules.
- Before changing card identity, inventory, deck or scan terminology, read the
  [glossary](docs/internals/00_glossary.md). Before domain exploration, follow
  [domain consumer rules](docs/operations/02_verification_and_ci.md#domain-docs).
- Before GitHub tracker operations, read
  [engineering skill configuration](docs/operations/02_verification_and_ci.md#engineering-skill-configuration).
  Before triage or label changes, follow [issue label rules](docs/operations/04_issue_labels.md),
  including their
  [skill role mapping](docs/operations/04_issue_labels.md#engineering-skill-triage-roles).
- Before using or integrating BitsUI, read
  [the Bits UI reference](docs/internals/reference/bits-ui.md), then its relevant upstream
  documentation.
- Before catalog search or publication changes, read [Catalog](docs/internals/06_catalog.md),
  [worker ingestion](docs/internals/09_worker.md) and
  [deployment and recovery](docs/operations/00_development_and_deployment.md). Preserve the
  authenticated API contract and transactional generation publication.
- For browser or CI inspection and other large tool results, follow
  [tool output and evidence](docs/operations/02_verification_and_ci.md#tool-output-and-evidence).
  Inspect targeted fields and excerpts; avoid duplicate full payloads without dropping required
  checks or failure analysis.
