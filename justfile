set shell := ["bash", "-euo", "pipefail", "-c"]

api_url := env("API_URL", env("API_INTERNAL_URL", "http://127.0.0.1:3001"))
app_origin := env("APP_ORIGIN", "http://localhost:5173")

setup:
	pnpm install
	uv sync --locked --all-packages --extra dev --python 3.14.8

dev *args:
	node scripts/dev/main.mjs dev {{args}}

dev-backend *args:
	node scripts/dev/main.mjs dev-backend {{args}}

dev-stop:
	node scripts/dev/main.mjs dev-stop

db-reset *args:
	node scripts/dev/main.mjs db-reset {{args}}

dev-web:
	cd frontend && APP_ORIGIN="{{app_origin}}" API_INTERNAL_URL="{{api_url}}" pnpm exec vite dev --host 127.0.0.1 --port 5173 --strictPort

[parallel]
check: check-python check-lint check-frontend

# Root scripts/ boundary tooling borrows the API package's pinned Ruff config.
[private]
check-python:
	cd backend/api && uv run --package spellbook-api --no-sync mypy
	cd backend/core && uv run --package spellbook-core --no-sync mypy
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync mypy
	cd backend/api && uv run --package spellbook-api --no-sync ruff check && uv run --package spellbook-api --no-sync ruff format --check
	cd backend/core && uv run --package spellbook-core --no-sync ruff check && uv run --package spellbook-core --no-sync ruff format --check
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync ruff check && uv run --package spellbook-state-worker --no-sync ruff format --check
	cd backend/workers/catalog && uv run --package spellbook-worker --no-sync ruff check && uv run --package spellbook-worker --no-sync ruff format --check
	uv run --project backend/api --no-sync ruff check --config backend/api/pyproject.toml scripts/check_python_boundaries.py scripts/test_python_boundaries.py
	uv run --project backend/api --no-sync ruff format --check --config backend/api/pyproject.toml scripts/check_python_boundaries.py scripts/test_python_boundaries.py
	uv run --project backend/api --no-sync python scripts/check_python_boundaries.py

[private]
check-lint:
	pnpm lint

# Boundary checks read the tsconfig that svelte-kit sync rewrites, so these stay sequential.
[private]
check-frontend:
	pnpm check:boundaries
	pnpm --dir frontend check

test: test-node test-python-boundaries test-core-api test-workers

[private]
test-node:
	pnpm test:tooling
	pnpm test:compose
	pnpm test:docs
	pnpm test:contracts
	pnpm --dir frontend test:unit

[private]
test-python-boundaries:
	uv run --project backend/api --no-sync python -m unittest discover -s scripts -p test_python_boundaries.py

[parallel]
[private]
test-core-api: test-core test-api

[private]
test-core:
	cd backend/core && uv run --package spellbook-core --no-sync pytest -q

[private]
test-api:
	cd backend/api && uv run --package spellbook-api --no-sync pytest -q

# The catalog suite asserts deadlines down to 0.2 s, so nothing runs beside it.
[private]
test-workers:
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync pytest -q
	cd backend/workers/catalog && uv run --package spellbook-worker --no-sync pytest -q

test-db:
	node scripts/dev/main.mjs test-db

test-e2e *args:
	node scripts/dev/main.mjs test-e2e {{args}}

build:
	pnpm build
