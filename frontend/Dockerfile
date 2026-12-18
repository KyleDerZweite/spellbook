# syntax=docker/dockerfile:1.7
FROM node:26.15.0-bookworm-slim AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/package.json
COPY contracts/package.json ./contracts/package.json
RUN npm install --global "$(node --print 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter spellbook-frontend...
COPY frontend/ ./frontend/
COPY contracts/ ./contracts/
COPY scripts/check-client.mjs ./scripts/check-client.mjs
ARG APP_ORIGIN
RUN pnpm --dir frontend build

FROM node:26.15.0-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/package.json
COPY contracts/package.json ./contracts/package.json
RUN npm install --global "$(node --print 'require("./package.json").packageManager')"
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --prod --frozen-lockfile --filter spellbook-frontend...
COPY contracts/src ./contracts/src

FROM node:26.15.0-bookworm-slim AS runtime
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    && groupadd --gid 10001 spellbook \
    && useradd --uid 10001 --gid spellbook --no-create-home --home-dir /app --shell /usr/sbin/nologin spellbook
WORKDIR /app
COPY --from=prod-deps --chown=spellbook:spellbook /app/node_modules ./node_modules
COPY --from=prod-deps --chown=spellbook:spellbook /app/frontend/node_modules ./frontend/node_modules
COPY --from=prod-deps --chown=spellbook:spellbook /app/contracts ./contracts
COPY --from=prod-deps --chown=spellbook:spellbook /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=prod-deps --chown=spellbook:spellbook /app/frontend/package.json ./frontend/package.json
COPY --from=builder --chown=spellbook:spellbook /app/frontend/build ./frontend/build
COPY --chown=spellbook:spellbook frontend/server.mjs frontend/ws-proxy.mjs ./frontend/
ENV NODE_ENV=production \
    HOST=127.0.0.1 \
    PORT=3000 \
    BODY_SIZE_LIMIT=12M
USER spellbook
EXPOSE 3000
CMD ["node", "frontend/server.mjs"]
