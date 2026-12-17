set shell := ["bash", "-euo", "pipefail", "-c"]

api_url := env("API_URL", env("API_INTERNAL_URL", "http://127.0.0.1:3001"))
app_origin := env("APP_ORIGIN", "http://localhost:5173")

setup:
	pnpm install
	uv sync --locked --all-packages --extra dev --python 3.14.8

dev-web:
	cd frontend && APP_ORIGIN="{{app_origin}}" API_INTERNAL_URL="{{api_url}}" pnpm exec vite dev --host 127.0.0.1 --port 5173 --strictPort

check:
	uv sync --locked --package spellbook-core --package spellbook-api --package spellbook-state-worker --extra dev --python 3.14.8
	cd backend/api && uv run --package spellbook-api --no-sync mypy
	cd backend/core && uv run --package spellbook-core --no-sync mypy
	cd backend/workers/state && uv run --package spellbook-state-worker --no-sync mypy
	pnpm lint
	pnpm check:boundaries
	pnpm --dir frontend check

test:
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

build:
	pnpm build
