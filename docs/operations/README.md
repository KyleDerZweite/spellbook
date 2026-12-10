# Operations

- Status: Canonical
- Last Reviewed: 2026-12-10
- Source of Truth: mixed
- Update Triggers:
  - Python functional migration verification
  - deployment
  - authentication
  - environment variables
  - repository verification and automation
- Related Docs:
  - [Deployment](./00_development_and_deployment.md)
  - [Local authentication](./01_local_auth.md)
  - [Private instance template](./03_private_instance.md)
  - [Repository verification and GitHub automation](./02_verification_and_ci.md)
  - [Issue labels](./04_issue_labels.md)
  - [Docs index](../README.md)

> **TL;DR**
>
> - How to run, deploy, recover and verify Spellbook.
> - Most readers need [Deployment](./00_development_and_deployment.md) first.
> - Keep live instance values and secrets **outside** this repository.

## Pick a guide

| I want to...                                        | Read                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| Self-host, develop or deploy Demo and Production    | [Deployment](./00_development_and_deployment.md)                             |
| Set or reset a password, run the Demo account setup | [Local authentication and account recovery](./01_local_auth.md)              |
| Record my instance's private operator notes         | [Private instance template](./03_private_instance.md)                        |
| Run the checks CI runs, understand automation       | [Repository verification and GitHub automation](./02_verification_and_ci.md) |
| Label GitHub issues                                 | [Issue label rules](./04_issue_labels.md)                                    |

## Python backend checks

[Repository verification](./02_verification_and_ci.md#python-api-and-core) owns the Python
functional checks under the
[current migration contract](https://github.com/KyleDerZweite/spellbook/blob/3eb6084016650ecc5408d84f6c59b7b17360fe4f/docs/architecture/python-backend-migration.md).
Strict P01 resource proof is retired, and production operations remain separate.
