# Scan worker

> **TL;DR**
>
> - Placeholder Scan service. Every response is `no_match` with `stub-v1`. No real recognition.
> - Its own lock, environment, image and process. Entrypoint: `scan_worker.main:app`.
> - Uses no database. Native commands do not load the root `.env`.

Independent HTTP scaffold with its own lock, environment, image and process. The ASGI entrypoint
remains `scan_worker.main:app`; responses remain `no_match` with `stub-v1`. Recognition and local
recognition are unchanged.

## Run and build

From the repository root, using Python 3.14.8 and uv 0.12.23:

```sh
uvx --from uv==0.12.23 uv sync --project backend/workers/scan --frozen --extra dev --python 3.14.8
uvx --from uv==0.12.23 uv run --project backend/workers/scan --no-sync uvicorn scan_worker.main:app --host 127.0.0.1 --port 8087
podman build -t spellbook-scan-worker backend/workers/scan
```

## Runtime

Use an explicit task-owned loopback port for local verification. The Demo Compose stack starts the
Scan scaffold alongside Python API, State and web. It owns and gracefully stops its Scan child.
Compose retains the `scan-worker` service, internal port 8080 and existing storage configuration.
The Scan process uses no database connection. Native commands do not load the root `.env`
automatically.

## Related docs

[Architecture](../../../docs/ARCHITECTURE.md) owns the request protocol and artifact lifecycle.
[Deployment](../../../docs/DEPLOYMENT.md) owns runtime configuration.
[Development](../../../docs/DEVELOPMENT.md) owns verification.
runtime configuration and storage.
[Verification](../../../docs/operations/02_verification_and_ci.md) owns package checks and the
manually invoked `test:scan` suite.
