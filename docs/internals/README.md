# Internals

- Status: Canonical
- Last Reviewed: 2026-12-10
- Source of Truth: mixed
- Update Triggers:
  - Numbered internals documents added, renamed or removed
  - Decision, reference or wiki section structure
- Related Docs:
  - [Docs index](../README.md)
  - [Operations](../operations/README.md)
  - [Architecture decisions](./adr/README.md)
  - [Reference](./reference/README.md)
  - [Historical wiki](./wiki/index.md)

> **TL;DR**
>
> - How Spellbook works: domain terms, product contracts, architecture and integrations.
> - Start with the [glossary](./00_glossary.md) and [architecture](./01_architecture.md).
> - Each topic has one owning document below.

## Documents

| Document                                                   | Topic                                               |
| ---------------------------------------------------------- | --------------------------------------------------- |
| [00_glossary.md](./00_glossary.md)                         | Spellbook                                           |
| [01_architecture.md](./01_architecture.md)                 | System overview                                     |
| [02_product.md](./02_product.md)                           | Spellbook product specification                     |
| [03_applications_and_api.md](./03_applications_and_api.md) | Independent applications implementation contract    |
| [04_application_contract.md](./04_application_contract.md) | Accepted application contract                       |
| [05_auth.md](./05_auth.md)                                 | Authentication                                      |
| [06_catalog.md](./06_catalog.md)                           | Catalog                                             |
| [07_postgres.md](./07_postgres.md)                         | Postgres                                            |
| [08_valuation.md](./08_valuation.md)                       | Valuation                                           |
| [09_worker.md](./09_worker.md)                             | Worker                                              |
| [10_frontend.md](./10_frontend.md)                         | Frontend                                            |
| [11_mobile_and_scan.md](./11_mobile_and_scan.md)           | Mobile and scan                                     |
| [12_card_grouping.md](./12_card_grouping.md)               | Card grouping                                       |
| [13_deck_rules.md](./13_deck_rules.md)                     | Deck format legality rules (`deck-rules` v1)        |
| [14_routing_and_games.md](./14_routing_and_games.md)       | Routes and supported game, paused Scan entrypoints  |
| [15_value_tracking.md](./15_value_tracking.md)             | Value tracking                                      |
| [16_ui_design.md](./16_ui_design.md)                       | UI design direction                                 |
| [17_mobile_handoff.md](./17_mobile_handoff.md)             | Spellbook website and Android design handoff        |
| [18_cardstation.md](./18_cardstation.md)                   | Card scanner and sorter                             |
| [19_cardstation_boxes.md](./19_cardstation_boxes.md)       | Cardstation filter and physical Box label interface |
| [20_cardstation_sort_dsl.md](./20_cardstation_sort_dsl.md) | Cardstation sort-rule DSL v1                        |
| [21_market_prices.md](./21_market_prices.md)               | Market price sources                                |

## Sections

- [Architecture decisions](./adr/README.md): accepted and superseded ADRs.
- [Reference](./reference/README.md): chosen dependencies, assets and external projects.
- [Historical wiki](./wiki/index.md): dated strategy history with pointers to original sources.
