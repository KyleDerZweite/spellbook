set shell := ["bash", "-euo", "pipefail", "-c"]

api_url := env("API_URL", env("API_INTERNAL_URL", "http://127.0.0.1:3001"))
app_origin := env("APP_ORIGIN", "http://localhost:5173")

setup:
	pnpm install && pnpm setup:python

dev-web:
	cd frontend && APP_ORIGIN="{{app_origin}}" API_INTERNAL_URL="{{api_url}}" pnpm exec vite dev --host 127.0.0.1 --port 5173 --strictPort

check:
	pnpm check:all

test:
	pnpm test:python && pnpm --dir frontend test:unit

build:
	pnpm build
