# Spellbook documentation

- Status: Canonical
- Last Reviewed: 2026-12-10
- Source of Truth: mixed
- Update Triggers:
  - Documentation ownership, product contracts and section structure
  - Architecture, API ownership and application/worker boundaries
  - Backend migration contracts and superseding decisions
  - Development, hosted deployment and operational references
  - Historical wiki discovery and source provenance
  - Markdown formatting, metadata, review dates and documentation health
  - Reader orientation: TL;DR summaries and question-based navigation
- Related Docs:
  - [Product](./internals/02_product.md)
  - [Architecture](./internals/01_architecture.md)
  - [Internals index](./internals/README.md)
  - [Internals index](./internals/README.md)
  - [Operations](./operations/README.md)
  - [Decisions](./internals/adr/README.md)
  - [Reference](./internals/reference/README.md)
  - [Issue labels](./operations/04_issue_labels.md)

> **TL;DR**
>
> - New here? Read the [product specification](./internals/02_product.md) first.
> - Each topic has **one owning document**. Find it in the tables below.
> - Unsure about a word? Check the [glossary](internals/00_glossary.md).
> - Code, tests and configuration settle implementation questions.
> - Editing docs? Follow [Maintenance](#maintenance) and run `pnpm format:docs` and
>   `pnpm lint:docs`.

## Find a document by question

| I want to know...                             | Read                                                                                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| What Spellbook does, and what is planned      | [Product specification](./internals/02_product.md)                                                       |
| How Deck format legality warnings work        | [Deck format legality rules](./internals/13_deck_rules.md)                                               |
| What a domain term means                      | [Glossary](internals/00_glossary.md)                                                                     |
| How market value and Inventory history work   | [Value tracking](./internals/15_value_tracking.md)                                                       |
| How value references and checkpoints are made | [Valuation](./internals/08_valuation.md)                                                                 |
| How web, API and mobile are split             | [Independent applications](./internals/03_applications_and_api.md)                                       |
| Which API paths exist                         | [ADR-0028: versioned game API](./internals/adr/0028-versioned-game-api.md)                               |
| Why old interfaces are removed immediately    | [ADR-0029](./internals/adr/0029-remove-replaced-interfaces.md)                                           |
| How the Python backend migration is accepted  | [ADR-0027: Python functional acceptance](./internals/adr/0027-python-functional-migration-acceptance.md) |
| How to start, build and deploy                | [Deployment](./operations/00_development_and_deployment.md#independent-build-and-start)                  |
| Which checks to run before a pull request     | [Repository verification](./operations/02_verification_and_ci.md)                                        |
| How to label issues                           | [Issue label rules](./operations/04_issue_labels.md)                                                     |
| How to contribute and disclose AI use         | [Contribution policy](../CONTRIBUTING.md)                                                                |
| Why a past strategy choice was made           | [Historical strategy wiki](./internals/wiki/index.md)                                                    |

## Internals

The [internals index](./internals/README.md) lists every numbered document.

- Product and design: [Glossary](./internals/00_glossary.md),
  [product specification](./internals/02_product.md),
  [card grouping](./internals/12_card_grouping.md), [Deck rules](./internals/13_deck_rules.md),
  [routing and games](./internals/14_routing_and_games.md),
  [value tracking](./internals/15_value_tracking.md), [UI design](./internals/16_ui_design.md), and
  [mobile handoff](./internals/17_mobile_handoff.md).
- Architecture: [System overview](./internals/01_architecture.md),
  [applications and API](./internals/03_applications_and_api.md),
  [application contract](./internals/04_application_contract.md),
  [authentication](./internals/05_auth.md), [catalog](./internals/06_catalog.md),
  [Postgres](./internals/07_postgres.md), [valuation](./internals/08_valuation.md),
  [worker](./internals/09_worker.md), [frontend](./internals/10_frontend.md), and
  [mobile and scan](./internals/11_mobile_and_scan.md).
- Integrations: [Cardstation](./internals/18_cardstation.md),
  [filter boxes](./internals/19_cardstation_boxes.md),
  [sort rules](./internals/20_cardstation_sort_dsl.md), and
  [market prices](./internals/21_market_prices.md).
- Background: [Architecture decisions](./internals/adr/README.md),
  [reference material](./internals/reference/README.md), and
  [historical wiki](./internals/wiki/index.md).

## Operations

The [operations index](./operations/README.md) covers deployment, account recovery, private instance
notes, repository verification, and issue labels.

## Good to know

- **Value:** [Value tracking](./internals/15_value_tracking.md) owns market value, coverage and
  personal Inventory history. [Valuation](./internals/08_valuation.md) owns reference mechanics,
  public source history and private daily checkpoints.
  [ADR-0020](./internals/adr/0020-value-only-inventory-history.md) keeps history value-only and
  supersedes the cost-dependent design.
- **Python backend:** [ADR-0027](./internals/adr/0027-python-functional-migration-acceptance.md)
  records functional acceptance of the Python migration.
  [Repository verification](./operations/02_verification_and_ci.md#python-api-and-core) owns current
  checks.
- **Interfaces:** [ADR-0028](./internals/adr/0028-versioned-game-api.md) owns the versioned
  shared/MTG API. [ADR-0029](./internals/adr/0029-remove-replaced-interfaces.md) removes replaced
  interfaces immediately, so older clients must update.
- **Runtime and evidence:**
  [Deployment](./operations/00_development_and_deployment.md#independent-build-and-start) owns
  runtime commands. [Verification](./operations/02_verification_and_ci.md) owns current-artifact
  evidence and unavailable native checks.
- **History vs. current:** The [wiki](./internals/wiki/index.md) keeps dated decisions and
  preferences. Current contracts stay with the owners above.

## Maintenance

**Checklist for every documentation change:**

- [ ] Change the owning document. Link to it instead of copying a contract.
- [ ] Update `Last Reviewed`, `Update Triggers` and `Related Docs`.
- [ ] Add new files to their section index. Repair links after moves or renames.
- [ ] Run `pnpm format:docs`, then `pnpm lint:docs`.

The rules in detail:

Update the owning document when behavior, routes, schemas, authentication, environment variables, or
operator steps change. Keep requirements and planned work distinct from implemented behavior. Link
to the owning document instead of duplicating a contract.

Record significant architectural or product decisions in `docs/internals/adr/`. Keep durable project
knowledge in its canonical document, with links from issues or commits rather than leaving that
knowledge only there. If no owner fits, create a document in the appropriate typed section.

Content changes require an updated `Last Reviewed` date, relevant `Update Triggers`, and checked
`Related Docs`. Source-only line-break changes retain review dates because they do not establish a
new factual review. Repair links affected by moves or renames in the same change. Add new files to
their section index. Remove replaced documentation and rely on git history; do not create archives
of replaced documents or competing descriptions of the current system. `docs/internals/wiki/` may
retain dated strategy history with pointers to original sources; current contracts remain with their
canonical owners. Cite original sources without copying or archiving them in the wiki. Keep
decisions that still apply in their ADR files. For fully superseded ADRs, retain the index entry and
use Git history for the original text.

Review documentation health at each milestone or release, or monthly during active development.
Check claims against code, broken links, orphaned documents, duplicate contracts, and superseded
decisions. Use plain repository Markdown with readable source lines. Wrap prose and metadata to the
configured 100-character width with `pnpm format:docs`. The Markdown formatter uses
`proseWrap: always`; preserve paragraph breaks and let it place soft line breaks. Keep Update
Triggers as a concise nested list of current review topics, not a running delivery changelog. Put
each Related Docs link in its own nested list item. Keep headings, code blocks, tables and
indivisible links or code tokens syntactically intact; these structural elements may exceed the
prose width. Formatting does not rewrite code examples or establish a new factual review date.

Run `pnpm lint:docs` to check all tracked and new nonignored Markdown files, including root and
hidden directories. This dependency-free check also runs in CI Scope before suite classification, so
documentation-only changes cannot skip it.
