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

check:
	uv sync --locked --package spellbook-core --package spellbook-api --package spellbook-state-worker --extra dev --python 3.14.8
	cd backend/api && uv run --package spellbook-api --no-sync mypy
	cd backend/core && uv run --package spellbook-core --no-sync mypy
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync mypy
	cd backend/api && uv run --package spellbook-api --no-sync ruff check && uv run --package spellbook-api --no-sync ruff format --check
	cd backend/core && uv run --package spellbook-core --no-sync ruff check && uv run --package spellbook-core --no-sync ruff format --check
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync ruff check && uv run --package spellbook-state-worker --no-sync ruff format --check
	uv sync --locked --package spellbook-worker --extra dev --python 3.14.8
	cd backend/workers/catalog && uv run --package spellbook-worker --no-sync ruff check && uv run --package spellbook-worker --no-sync ruff format --check
	uv sync --locked --package spellbook-scan-worker --extra dev --python 3.14.8
	cd backend/workers/scan && uv run --package spellbook-scan-worker --no-sync ruff check && uv run --package spellbook-scan-worker --no-sync ruff format --check
	pnpm lint
	pnpm check:boundaries
	pnpm --dir frontend check

test:
	pnpm test:tooling
	pnpm test:docs
	pnpm test:contracts
	pnpm --dir frontend test:unit
	uv sync --locked --package spellbook-core --extra dev --python 3.14.8
	cd backend/core && uv run --package spellbook-core --no-sync pytest -q
	uv sync --locked --package spellbook-api --package spellbook-state-worker --extra dev --python 3.14.8
	cd backend/api && uv run --package spellbook-api --no-sync pytest -q
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync pytest -q
	uv sync --locked --package spellbook-worker --extra dev --python 3.14.8
	cd backend/workers/catalog && uv run --package spellbook-worker --no-sync pytest -q
	uv sync --locked --package spellbook-scan-worker --extra dev --python 3.14.8
	cd backend/workers/scan && uv run --package spellbook-scan-worker --no-sync pytest -q

test-db:
	node scripts/dev/main.mjs test-db

build:
	pnpm build
