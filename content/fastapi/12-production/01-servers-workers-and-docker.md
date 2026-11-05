---
title: Uvicorn, Gunicorn workers and Docker
description: Uvicorn vs Gunicorn with Uvicorn workers vs fastapi run, worker and thread sizing, proxy headers and root_path, graceful shutdown settings, and a production multi-stage Dockerfile.
minutes: 16
objectives:
  - Choose a process model per environment (VM vs Kubernetes)
  - Size workers, pools and threads from first principles
  - Write a secure, cache-friendly Dockerfile for a FastAPI service
---

## Explain it like I'm 10

In production, a server program runs your FastAPI app, often several copies at once to use all CPU cores. It usually sits behind a proxy, shuts down gracefully, and is packed into a Docker image.

Think of a busy café. Uvicorn is one barista. Running 4 workers is 4 baristas on 4 machines. A manager (Gunicorn) can watch the baristas and replace one who faints. The front door (proxy) greets customers and tells the baristas their real names.

Tiny example: on a 4-core VM, run 4 Uvicorn workers (about one per core). On Kubernetes, run one Uvicorn process per container and add pods instead. Behind a proxy at /api, set root_path so docs links are correct, and trust proxy headers so the real client IP is seen. On shutdown, workers finish requests in progress within a timeout. A multi-stage Dockerfile builds dependencies in one stage and copies only what is needed into a small final image.

**Words to know**
- **Uvicorn**: an ASGI server.
- **Gunicorn**: a process manager that can run Uvicorn workers.
- **fastapi run**: FastAPI's command that runs Uvicorn for production.
- **Worker**: one server process.
- **Proxy headers**: headers like X-Forwarded-For carrying the real client info.
- **root_path**: tells the app it is served under a path prefix.
- **Graceful shutdown**: finishing in-flight work before exit.
- **Multi-stage Dockerfile**: builds in one stage and ships a smaller final stage.

## Process models

```bash
# development
fastapi dev app/main.py                       # FastAPI CLI (0.111+): uvicorn with reload
uvicorn app.main:app --reload

# production, single process per container (preferred on Kubernetes)
uvicorn app.main:app --host 0.0.0.0 --port 8000 \
  --proxy-headers --forwarded-allow-ips="10.0.0.0/8" \
  --timeout-graceful-shutdown 20 --timeout-keep-alive 5 --no-server-header

# several workers in one container (VMs, or when you cannot scale pods)
uvicorn app.main:app --workers 4              # uvicorn's own supervisor (it restarts dead workers since 0.30)
gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w 4 -b 0.0.0.0:8000 \
  --graceful-timeout 20 --timeout 60 --max-requests 10000 --max-requests-jitter 1000
fastapi run app/main.py --workers 4           # thin wrapper over uvicorn
```

> `uvicorn.workers.UvicornWorker` was deprecated in Uvicorn 0.30 in favour of the separate
> **uvicorn-worker** package (`-k uvicorn_worker.UvicornWorker`). Both work, so check which one your image pins.

**On Kubernetes, prefer one Uvicorn process per container and scale with replicas.** Kubernetes already
supervises, restarts and load-balances. Per-pod resource limits, probes and HPA metrics stay meaningful,
and memory per pod is predictable. Use multiple workers per pod when per-pod overhead is significant
(sidecars, large shared images) or the CPU limit is more than about 1 core. Gunicorn's
`--max-requests` recycling remains useful against slow memory leaks.

## Sizing

```python run
def plan(cpu_cores: float, mem_mib: int, worker_rss_mib: int, pods: int,
         pool_size: int, max_overflow: int, pg_max_connections: int, reserved: int = 10):
    workers = max(1, min(int(cpu_cores) or 1, mem_mib // worker_rss_mib))   # async: ~1 per core
    conns = (pool_size + max_overflow) * workers * pods
    budget = pg_max_connections - reserved
    return {"workers_per_pod": workers, "total_db_conns": conns, "budget": budget, "fits": conns <= budget}

print(plan(cpu_cores=2, mem_mib=1024, worker_rss_mib=180, pods=6, pool_size=10, max_overflow=5, pg_max_connections=200))
print(plan(cpu_cores=1, mem_mib=512, worker_rss_mib=180, pods=6, pool_size=5, max_overflow=2, pg_max_connections=200))
```

* **Async workers:** about 1 per core. Concurrency comes from the event loop, not processes. The old "2 x cores + 1" rule is for sync Gunicorn workers.
* **Sync endpoints:** each worker also has the 40-token thread pool, so DB pool size should cover the threads that hold connections.
* Memory: each worker loads the whole app (and any ML model). `--preload` in Gunicorn shares memory copy-on-write, but **do not** create pools or clients before the fork.
* Measure: load-test (k6, Locust, vegeta) at the target p99 and tune, rather than guessing.

## Behind a proxy

* `--proxy-headers` with `--forwarded-allow-ips` makes `request.client.host` and `request.url.scheme` reflect the original client and https. Only trust IPs that really are your proxies. CIDR ranges such as `10.0.0.0/8` (and IPv6 networks) are accepted only since **Uvicorn 0.31.0** (September 2024); older versions need literal IPs or `*`, and `*` trusts any client to spoof `X-Forwarded-For`.
* Serving under a path prefix (`/api` stripped by the ingress)? Set the root path so the OpenAPI document and docs URLs are right. Prefer the server option (`uvicorn --root-path /api`, or the proxy sending `X-Forwarded-Prefix`): the `FastAPI(root_path=...)` constructor parameter was **deprecated in FastAPI 0.146.0** (October 2026).

## Dockerfile

```dockerfile
# syntax=docker/dockerfile:1.7
FROM python:3.12-slim AS build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
COPY requirements.lock .                          # dependency layer cached until the lockfile changes
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.lock

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH="/opt/venv/bin:$PATH"
WORKDIR /app
COPY --from=build /opt/venv /opt/venv
COPY app/ ./app/
USER 10001                                        # non-root; OpenShift assigns a random UID anyway (group 0)
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--timeout-graceful-shutdown", "20"]
```

* Use **exec form** `CMD [...]`, so Uvicorn is PID 1 and receives SIGTERM. With the shell form, `sh` swallows it and the pod is SIGKILLed after the grace period.
* On OpenShift, files the app writes must be group-writable by GID 0 (`chgrp -R 0 /app && chmod -R g=u /app`), because the UID is arbitrary.
* Pin dependencies with a lockfile (`uv pip compile`, `pip-tools`, Poetry), scan the image (Trivy, Grype), and prefer slim or distroless bases. Alpine's musl libc breaks many manylinux wheels and slows builds.
* `uv` (Astral) is increasingly the default installer: `uv sync --frozen --no-dev` in the build stage.

## Exercise: graceful-shutdown budget

Kubernetes sends SIGTERM, waits `terminationGracePeriodSeconds`, then sends SIGKILL. A `preStop` sleep
runs **before** SIGTERM reaches the app and counts toward the grace period. Write `shutdown_ok(grace,
prestop, graceful_timeout, lifespan_cleanup)`, which returns `(ok, slack)` where `slack = grace - (prestop +
graceful_timeout + lifespan_cleanup)` and `ok = slack >= 0`.

```python exercise id=grace
def shutdown_ok(grace, prestop, graceful_timeout, lifespan_cleanup):
    # TODO
    return (True, 0)

print(shutdown_ok(30, 5, 20, 3))
print(shutdown_ok(30, 10, 20, 5))
print(shutdown_ok(60, 10, 30, 5))
```

```text expect id=grace
(True, 2)
(False, -5)
(True, 15)
```

```python solution id=grace
def shutdown_ok(grace, prestop, graceful_timeout, lifespan_cleanup):
    slack = grace - (prestop + graceful_timeout + lifespan_cleanup)
    return (slack >= 0, slack)

print(shutdown_ok(30, 5, 20, 3))
print(shutdown_ok(30, 10, 20, 5))
print(shutdown_ok(60, 10, 30, 5))
```

## Interview check

**Q: Uvicorn workers or Gunicorn with Uvicorn workers on Kubernetes?**
> Usually neither: one Uvicorn process per container, scaled with replicas, because Kubernetes does the supervision and load balancing. Use multiple workers (Uvicorn's `--workers` or Gunicorn plus `UvicornWorker`, now the `uvicorn-worker` package) on VMs or when per-pod overhead justifies it. Gunicorn adds mature process management and `--max-requests` recycling.

**Q: How many workers per CPU for an async FastAPI app?**
> About one per core, because concurrency comes from the event loop. `2n+1` is the sync-worker rule. Then validate with load tests at your latency SLO, and check memory per worker and DB connections (pool times workers times pods).

**Q: Why must the container use the exec form of `CMD`?**
> So Uvicorn is PID 1 and receives SIGTERM directly to start graceful shutdown. A shell-form command makes `/bin/sh` PID 1, and it does not forward signals, so in-flight requests are killed by SIGKILL when the grace period ends.

**Q: `request.client.host` shows the ingress IP and redirects use http. Fix?**
> Run Uvicorn with `--proxy-headers` and `--forwarded-allow-ips` restricted to the proxy, so it honours `X-Forwarded-For` and `X-Forwarded-Proto`. Make sure the ingress sets those headers and strips client-supplied ones.

**Q: Anything special for OpenShift?**
> Containers run as a random UID in group 0, so make writable paths group-0 writable and don't rely on a fixed UID. Routes have a default 30 s timeout (raise it for SSE or WebSockets with annotations). Prefer Red Hat UBI Python images where support policy requires them.
