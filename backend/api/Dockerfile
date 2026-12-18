# syntax=docker/dockerfile:1.7
FROM python:3.14.11-slim-bookworm AS builder
COPY --from=ghcr.io/astral-sh/uv:0.12.23 /uv /uvx /bin/
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY backend/core/pyproject.toml backend/core/pyproject.toml
COPY backend/api/pyproject.toml backend/api/pyproject.toml
COPY backend/workers/state/pyproject.toml backend/workers/state/pyproject.toml
COPY backend/workers/catalog/pyproject.toml backend/workers/catalog/pyproject.toml
COPY backend/workers/scan/pyproject.toml backend/workers/scan/pyproject.toml
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --package spellbook-api --no-dev --no-install-workspace --python 3.14.11
COPY backend/core/src backend/core/src
COPY backend/api/src backend/api/src
COPY backend/api/hatch_build.py backend/api/hatch_build.py
COPY backend/schema backend/schema
COPY backend/scripts/demo/cards.json \
     backend/scripts/demo/upgrades-unleashed.json \
     backend/scripts/demo/catalog-default-en-20261102.manifest.json \
     backend/scripts/demo/catalog-default-en-20261102.jsonl.gz \
     backend/scripts/demo/
COPY contracts/openapi.json contracts/openapi.json
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --package spellbook-api --no-dev --no-editable --python 3.14.11

FROM python:3.14.11-slim-bookworm AS runtime
RUN groupadd --gid 10001 spellbook \
    && useradd --uid 10001 --gid spellbook --no-create-home --home-dir /app --shell /usr/sbin/nologin spellbook
WORKDIR /app
COPY --from=builder --chown=spellbook:spellbook /app/.venv /app/.venv
ENV PATH=/app/.venv/bin:$PATH \
    API_HOST=0.0.0.0 \
    API_PORT=3001
USER spellbook
EXPOSE 3001
CMD ["spellbook-api"]
