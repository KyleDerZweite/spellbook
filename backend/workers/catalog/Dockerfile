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
    uv sync --locked --package spellbook-worker --no-dev --no-install-workspace --python 3.14.11
COPY backend/workers/catalog/src backend/workers/catalog/src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --package spellbook-worker --no-dev --no-editable --python 3.14.11

FROM python:3.14.11-slim-bookworm AS runtime
RUN groupadd --gid 10001 spellbook \
    && useradd --uid 10001 --gid spellbook --no-create-home --home-dir /app --shell /usr/sbin/nologin spellbook \
    && mkdir -p /app/data \
    && chown spellbook:spellbook /app/data
WORKDIR /app
COPY --from=builder --chown=spellbook:spellbook /app/.venv /app/.venv
ENV PATH=/app/.venv/bin:$PATH
USER spellbook
CMD ["python", "-m", "worker.main"]
