---
title: Performance and Kubernetes deployment
description: Where time goes in a FastAPI request, serialization costs and ORJSONResponse, connection pools and caching, profiling, and a Kubernetes/OpenShift Deployment with probes, resources, graceful shutdown and HPA.
minutes: 18
objectives:
  - Find and remove the real bottlenecks in a FastAPI service
  - Apply caching with correct invalidation and HTTP caching headers
  - Deploy with sensible probes, resources, shutdown handling and autoscaling
---

## Explain it like I'm 10

To make an API fast, first find where time goes: the database, other services, or turning data into JSON. Then fix the biggest part. Finally, run it properly on Kubernetes with health checks, resource limits and auto-scaling.

Think of a school lunch queue that moves slowly. Before buying a faster till, time each step: is it choosing food, paying, or finding a tray? Fix the slowest step first.

Tiny example: a request takes 100 ms: 70 ms in the database, 20 ms in JSON conversion, 10 ms in other code. Adding an index cuts the database part to 10 ms. Letting Pydantic turn a response model into JSON in one fast call shrinks the JSON part. In Kubernetes, each pod asks for 0.5 CPU and 256 MB (with a 512 MB memory limit), and the autoscaler adds pods when average CPU passes 65 percent.

**Words to know**
- **Latency**: how long a request takes.
- **Serialization**: turning objects into JSON.
- **ORJSONResponse**: a faster JSON response using the orjson library.
- **Profiling**: measuring where code spends time.
- **Deployment**: a Kubernetes object that runs copies of your app.
- **Probes**: Kubernetes health checks.
- **Requests / limits**: the resources a pod asks for, and the most it may use.
- **HPA**: Horizontal Pod Autoscaler, adds or removes pods based on load.

## Where the time goes

```text
per request:  network/TLS ─► uvicorn parse ─► middleware ─► routing ─► dependency graph
              ─► body validation (pydantic-core) ─► handler (your I/O!) ─► response validation
              ─► serialization (jsonable_encoder + json) ─► send
```

In nearly every real service, **I/O dominates**: DB round trips, N+1 queries, downstream calls without
connection reuse. Fix those first. Then:

* **Response serialization.** Historically FastAPI ran `jsonable_encoder` and then `json.dumps`. Returning a large list of models is CPU-heavy. Options: declare a `response_model` or return type, so Pydantic serializes in Rust. Newer FastAPI releases (0.130+) serialize response models straight to JSON bytes with Pydantic, skipping `jsonable_encoder`. For hot endpoints, return `Response(content=TypeAdapter(list[Item]).dump_json(items), media_type="application/json")`.
* **`ORJSONResponse` / `UJSONResponse`** (`default_response_class=ORJSONResponse`) were the classic speed-up for dict returns. Since the Pydantic serialization path landed (0.130), the gain is small, and `ORJSONResponse`/`UJSONResponse` are deprecated as of 0.131 in favour of response models.
* **Middleware count**: each `BaseHTTPMiddleware` adds overhead. Use pure ASGI middleware for hot paths.
* **Validation**: deep nested models with many validators on big payloads cost CPU. Validate at the edge once, and `model_construct()` trusted internal data.
* **Event-loop alternatives**: `uvloop` and `httptools` are used automatically by `uvicorn[standard]`.

## Measuring serialization cost (deterministically)

```python run
import json
from pydantic import BaseModel, TypeAdapter
from fastapi.encoders import jsonable_encoder

class Item(BaseModel):
    id: int
    name: str
    tags: list[str]

items = [Item(id=i, name=f"item{i}", tags=["a", "b"]) for i in range(3)]

slow = json.dumps(jsonable_encoder(items), separators=(",", ":")).encode()   # Python walks every object
fast = TypeAdapter(list[Item]).dump_json(items)                              # one call into Rust
print(slow == fast, fast[:40])
```

Same bytes, but one path recurses through Python for every field. With 10,000 items that is the difference
between milliseconds and hundreds of milliseconds. **Profile** before optimising: `py-spy record -o
profile.svg --pid <pid>` in production, `pyinstrument` in development (it has async support), and
load tests with k6 or Locust.

## Caching

| Layer | Tool | Notes |
|---|---|---|
| HTTP | `Cache-Control`, `ETag` and `If-None-Match` returning 304 | free CDN and browser caching for GETs |
| App, per process | `functools.lru_cache`, `async-lru`, cachetools TTLCache | not shared across workers or pods |
| Shared | Redis (`redis.asyncio`), fastapi-cache2 | cache-aside, TTL plus jitter, avoid stampedes |

```python run
import hashlib, json
from fastapi import FastAPI, Request, Response

app = FastAPI()
PRODUCT = {"id": 1, "name": "Lamp", "price": 20}

@app.get("/products/1")
async def product(request: Request, response: Response):
    body = json.dumps(PRODUCT, sort_keys=True).encode()
    etag = '"' + hashlib.sha256(body).hexdigest()[:16] + '"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=30"
    return PRODUCT

async def main():
    async with client(app) as c:
        r1 = await c.get("/products/1")
        r2 = await c.get("/products/1", headers={"If-None-Match": r1.headers["etag"]})
        PRODUCT["price"] = 25
        r3 = await c.get("/products/1", headers={"If-None-Match": r1.headers["etag"]})
        print(r1.status_code, r2.status_code, repr(r2.text), r3.status_code, r3.json()["price"])

asyncio.run(main())
```

**Cache stampede:** when a hot key expires, 1,000 requests recompute it at once. Mitigations: a
single-flight lock per key (request coalescing), early probabilistic refresh, TTL jitter, and serving
stale while revalidating.

The next lesson builds Redis cache-aside properly: key design, invalidation races, negative caching and
what to do when Redis is down.

## Kubernetes / OpenShift deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: orders-api }
spec:
  replicas: 3
  strategy: { rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } }
  template:
    spec:
      terminationGracePeriodSeconds: 40
      containers:
        - name: api
          image: registry.example.com/orders-api:1.8.2
          args: ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000",
                 "--proxy-headers", "--timeout-graceful-shutdown", "25"]
          ports: [{ containerPort: 8000 }]
          envFrom: [{ configMapRef: { name: orders-config } }, { secretRef: { name: orders-secrets } }]
          resources:
            requests: { cpu: "500m", memory: "256Mi" }
            limits:   { memory: "512Mi" }            # CPU limit often omitted to avoid CFS throttling
          startupProbe:   { httpGet: { path: /livez, port: 8000 }, failureThreshold: 30, periodSeconds: 2 }
          livenessProbe:  { httpGet: { path: /livez, port: 8000 }, periodSeconds: 10, timeoutSeconds: 2 }
          readinessProbe: { httpGet: { path: /readyz, port: 8000 }, periodSeconds: 5, failureThreshold: 2 }
          lifecycle:
            preStop: { exec: { command: ["sleep", "5"] } }   # let endpoints/routers drop the pod first
          securityContext: { runAsNonRoot: true, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: orders-api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: orders-api }
  minReplicas: 3
  maxReplicas: 20                                   # remember: max pods x pool size vs DB max_connections
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 65 } }
```

* **Shutdown sequence:** the pod is marked Terminating and removed from endpoints (asynchronously!), `preStop` sleeps, SIGTERM reaches Uvicorn, it stops accepting connections, drains in-flight requests (up to `--timeout-graceful-shutdown`), runs the lifespan shutdown, and exits. Everything must fit in `terminationGracePeriodSeconds`.
* **Async apps are often I/O-bound**, so CPU is a weak autoscaling signal. Consider requests per second per pod, in-flight requests, or p95 latency through KEDA or Prometheus Adapter.
* `readOnlyRootFilesystem` needs a writable `emptyDir` for `/tmp`, because `UploadFile` spills to temporary files.
* A PodDisruptionBudget (`minAvailable: 2`) protects against node drains taking every replica at once.

## Exercise: single-flight cache

Implement `get_or_compute(key, compute)`. Concurrent callers for the same missing key must share **one**
`compute()` call (store an `asyncio.Future` or Task per key while it is in flight), and later calls hit the
cache. The output shows how often `compute` ran.

```python exercise id=singleflight
import asyncio

cache, inflight, computed = {}, {}, []

async def get_or_compute(key, compute):
    # TODO: cache hit, join an in-flight computation, or start one
    return await compute()

async def load_product():
    computed.append("load")
    await asyncio.sleep(0.01)
    return {"id": 1}

async def main():
    results = await asyncio.gather(*(get_or_compute("p1", load_product) for _ in range(50)))
    again = await get_or_compute("p1", load_product)
    print(len(results), all(r == {"id": 1} for r in results), again, computed)

asyncio.run(main())
```

```text expect id=singleflight
50 True {'id': 1} ['load']
```

```python solution id=singleflight
import asyncio

cache, inflight, computed = {}, {}, []

async def get_or_compute(key, compute):
    if key in cache:
        return cache[key]
    task = inflight.get(key)
    if task is None:
        task = asyncio.ensure_future(compute())
        inflight[key] = task
        try:
            cache[key] = await task
        finally:
            inflight.pop(key, None)
        return cache[key]
    return await task

async def load_product():
    computed.append("load")
    await asyncio.sleep(0.01)
    return {"id": 1}

async def main():
    results = await asyncio.gather(*(get_or_compute("p1", load_product) for _ in range(50)))
    again = await get_or_compute("p1", load_product)
    print(len(results), all(r == {"id": 1} for r in results), again, computed)

asyncio.run(main())
```

This is per process. Across pods, use a Redis lock (`SET key NX PX`) or accept a few duplicate
computations, and add TTL jitter.

## Interview check

**Q: A list endpoint returning 5,000 items is slow. Where do you look?**
> First the DB: N+1 queries, missing indexes, fetching unneeded columns. Then pagination (no unbounded lists). Then serialization: make sure Pydantic serializes in Rust (response model or `TypeAdapter.dump_json`) rather than `jsonable_encoder` walking every object, and check gzip at the proxy. Profile with py-spy or pyinstrument before guessing.

**Q: Is `ORJSONResponse` still worth it?**
> It was a cheap win for dict-heavy responses when FastAPI used `jsonable_encoder` plus stdlib `json`. Since 0.130, response models are serialized by Pydantic's Rust core directly, and 0.131 deprecated `ORJSONResponse`. On older versions it still helps; on new ones, declare response models. Measure either way.

**Q: How do you achieve zero-downtime deploys on Kubernetes?**
> A rolling update with `maxUnavailable: 0`, a readiness probe that fails while warming up or draining, a `preStop` sleep so endpoint removal propagates, Uvicorn graceful shutdown shorter than `terminationGracePeriodSeconds`, backwards-compatible DB migrations (expand and contract), and a PodDisruptionBudget.

**Q: Why might you not set a CPU limit?**
> CFS throttling: a container that bursts above its limit is throttled even if the node is idle, which shows up as latency spikes in Python services. Many teams set CPU requests (for scheduling and HPA) and memory limits only. Memory limits stay, because OOM is preferable to node pressure.

**Q: What signals should drive autoscaling for an async FastAPI service?**
> CPU underestimates load for I/O-bound async code, so use request rate or in-flight requests per pod, or latency (through KEDA or Prometheus Adapter), with CPU as a secondary signal. Cap `maxReplicas` by downstream limits such as DB connections, and scale workers (Celery or ARQ) on queue depth.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
