---
title: Observability
description: Structured JSON logs with request ids via contextvars, RED metrics with Prometheus and route templates, OpenTelemetry tracing and propagation, health vs readiness endpoints, and what to alert on.
minutes: 16
objectives:
  - Emit structured logs correlated by request and trace id
  - Record RED metrics with bounded label cardinality
  - Instrument with OpenTelemetry and expose meaningful health checks
---

## Explain it like I'm 10

Observability means being able to tell what your running API is doing. Logs tell stories, metrics give numbers, and traces follow one request across services. Health endpoints let the platform check on you.

Think of a delivery company. The driver's diary is the logs. The dashboard of deliveries per hour and late deliveries is the metrics. A tracking number that shows every stop a parcel made is a trace.

Tiny example: every log line is JSON with request_id=abc, so you can find all lines for one request. Metrics count requests per route template, like /orders/{oid}, not /orders/7, /orders/8, which would create thousands of series. A trace follows one request from the browser through the orders service to the inventory service. /livez says "process alive"; /readyz says "database reachable and not shutting down".

**Words to know**
- **Structured logs**: logs as key-value data, like JSON.
- **Correlation id / request id**: one id linking all logs for a request.
- **RED metrics**: rate, errors and duration.
- **Prometheus**: a common metrics system.
- **Route template**: the path pattern, not the filled-in path.
- **OpenTelemetry**: a standard for traces, metrics and logs.
- **Propagation**: passing trace ids between services in headers.
- **Health / readiness endpoint**: checks for "alive" and "ready for traffic".

## Structured logs with correlation

```python run
import contextvars, io, json, logging
from fastapi import FastAPI, Request

request_id = contextvars.ContextVar("request_id", default="-")

class JsonFormatter(logging.Formatter):
    def format(self, record):
        return json.dumps({"level": record.levelname, "logger": record.name, "msg": record.getMessage(),
                           "request_id": request_id.get(), **getattr(record, "fields", {})})

stream = io.StringIO()                          # stdout in production; collected by Fluent Bit / Vector
handler = logging.StreamHandler(stream); handler.setFormatter(JsonFormatter())
log = logging.getLogger("shop"); log.handlers = [handler]; log.setLevel(logging.INFO); log.propagate = False

app = FastAPI()
seq = {"n": 0}

@app.middleware("http")
async def correlate(request: Request, call_next):
    seq["n"] += 1
    token = request_id.set(request.headers.get("x-request-id", f"r{seq['n']}"))
    try:
        response = await call_next(request)
        log.info("request", extra={"fields": {"method": request.method, "route": request.scope["route"].path if request.scope.get("route") else None, "status": response.status_code}})
        response.headers["x-request-id"] = request_id.get()
        return response
    finally:
        request_id.reset(token)

@app.get("/orders/{oid}")
async def order(oid: int):
    log.info("loading order", extra={"fields": {"order_id": oid}})
    return {"oid": oid}

async def main():
    async with client(app) as c:
        await c.get("/orders/7", headers={"X-Request-ID": "abc"})
        await c.get("/orders/8")
    for line in stream.getvalue().splitlines():
        print(line)

asyncio.run(main())
```

Rules: log JSON to stdout, one event per line. Use **stable keys** (`route`, `status`, `duration_ms`,
`user_id`), never secrets or tokens, and treat PII deliberately. structlog, or loguru with a JSON sink,
provides this ergonomically. Configure Uvicorn's own loggers (`--log-config`) so access logs are JSON
too, or disable them (`--no-access-log`) and log in middleware.

## RED metrics: rate, errors, duration

Label by **route template** (`/orders/{oid}`), never the raw path (`/orders/7`), or you create one time
series per id. High cardinality kills Prometheus.

```python run
from collections import Counter, defaultdict
from fastapi import FastAPI, HTTPException

BUCKETS = (0.05, 0.1, 0.25, 0.5, 1.0, float("inf"))
requests_total = Counter()
latency = defaultdict(lambda: [0] * len(BUCKETS))
fake_clock = {"t": 0.0}

class Metrics:
    def __init__(self, app): self.app = app
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        start, status = fake_clock["t"], {"code": 500}
        async def send_wrapper(m):
            if m["type"] == "http.response.start":
                status["code"] = m["status"]
            await send(m)
        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            route = scope.get("route")                    # set by the router after matching
            label = route.path if route else "unmatched"
            requests_total[(scope["method"], label, status["code"])] += 1
            dur = fake_clock["t"] - start
            for i, b in enumerate(BUCKETS):
                if dur <= b:
                    latency[label][i] += 1

app = FastAPI()
app.add_middleware(Metrics)

@app.get("/orders/{oid}")
async def order(oid: int):
    fake_clock["t"] += 0.08 if oid < 3 else 0.4          # simulated work time
    if oid == 4:
        raise HTTPException(404)
    return {}

async def main():
    async with client(app) as c:
        for oid in [1, 2, 3, 4]:
            await c.get(f"/orders/{oid}")
        await c.get("/nope/1")
    for k, v in sorted(requests_total.items(), key=str):
        print("http_requests_total", k, v)
    print("latency buckets /orders/{oid}:", dict(zip(map(str, BUCKETS), latency["/orders/{oid}"])))

asyncio.run(main())
```

Real code: `prometheus-fastapi-instrumentator` or `starlette-exporter`, exposing `/metrics` for a
ServiceMonitor. With several worker processes per pod, enable the Prometheus client's
**multiprocess mode** (`PROMETHEUS_MULTIPROC_DIR`), or each scrape sees one random worker's counters.

## Tracing with OpenTelemetry

```python
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor

FastAPIInstrumentor.instrument_app(app, excluded_urls="healthz,readyz,metrics")
HTTPXClientInstrumentor().instrument()             # propagates W3C traceparent downstream
SQLAlchemyInstrumentor().instrument(engine=engine.sync_engine)
```

```bash
opentelemetry-instrument --traces_exporter otlp --service_name orders \
  uvicorn app.main:app                              # zero-code auto-instrumentation
# OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317  OTEL_TRACES_SAMPLER=parentbased_traceidratio
```

Put the `trace_id` into log records (the OTel logging instrumentation does this) so you can jump from a
log line to the trace. The browser can start the trace too: the front-end's OTel SDK sends
`traceparent` to the API.

**Version note: native OpenTelemetry (FastAPI 0.142+).** FastAPI 0.142.0 (September 2026) added built-in
OpenTelemetry support: with `fastapi[standard]` installed, every request produces a server span
(`GET /items/{item_id}`, named by route template), request-count and duration metrics, and logs, with no
instrumentor call. Since **0.143.0** the automatic *exporter* setup is opt-in: set
`FASTAPI_OTEL_AUTO_CONFIGURE=true` plus `OTEL_SERVICE_NAME` and `OTEL_EXPORTER_OTLP_ENDPOINT`, or pass your
own providers with `FastAPI(telemetry={...})`. If you already configure exporters yourself (or use
`opentelemetry-instrument`), leave auto-configure off, or you will export every span twice. On older
versions, `FastAPIInstrumentor` above is the way, and it is what most existing codebases use.

### What the instrumentation actually does: W3C trace context

Under the libraries, propagation is just a header. `traceparent` is
`00-<32 hex trace id>-<16 hex parent span id>-<2 hex flags>`. The server keeps the **trace id**, makes a
new **span id** for its own work, records the caller's span as the parent, and sends
`traceparent` with its *own* span id on every outgoing call. This runnable version uses a counter instead
of random ids so the output is deterministic:

```python run
import contextvars
from fastapi import FastAPI, Request

current = contextvars.ContextVar("span", default=None)   # (trace_id, span_id)
spans = []                                                # what an exporter would ship
ids = iter(range(1, 100))

def new_span_id() -> str:
    return f"{next(ids):016x}"

def parse(tp: str | None):
    try:
        version, trace_id, parent, flags = tp.split("-")
        if version == "00" and len(trace_id) == 32 and len(parent) == 16:
            return trace_id, parent
    except (AttributeError, ValueError):
        pass
    return None

async def downstream(request: httpx.Request) -> httpx.Response:
    trace_id, parent = parse(request.headers.get("traceparent"))
    spans.append({"service": "inventory", "trace": trace_id[-4:], "parent": parent[-2:]})
    return httpx.Response(200, json={"stock": 3})

inventory = httpx.AsyncClient(transport=httpx.MockTransport(downstream), base_url="http://inventory")

app = FastAPI()

@app.middleware("http")
async def tracing(request: Request, call_next):
    incoming = parse(request.headers.get("traceparent"))
    trace_id, parent = incoming if incoming else (f"{next(ids):032x}", None)   # start a new trace
    span = new_span_id()
    token = current.set((trace_id, span))
    try:
        response = await call_next(request)
    finally:
        current.reset(token)
    spans.append({"service": "orders", "trace": trace_id[-4:], "span": span[-2:],
                  "parent": parent[-2:] if parent else None, "route": request.scope["route"].path})
    return response

def outgoing_headers() -> dict:
    trace_id, span = current.get()
    return {"traceparent": f"00-{trace_id}-{span}-01"}

@app.get("/orders/{oid}")
async def order(oid: int):
    r = await inventory.get(f"/stock/{oid}", headers=outgoing_headers())
    return {"oid": oid, **r.json()}

async def main():
    async with client(app) as c:
        browser = "00-" + "ab" * 16 + "-" + "cd" * 8 + "-01"      # the SPA's OTel SDK started the trace
        await c.get("/orders/7", headers={"traceparent": browser})
        await c.get("/orders/8")                                   # no header: a new root trace
    for s in spans:
        print(s)

asyncio.run(main())
```

Read the output as a tree: the first trace (`...abab`) has the browser's span `cd` as the parent of the
orders span, and the orders span is the parent of the inventory span. The second request had no
`traceparent`, so orders started a new trace with no parent. Sampling (`parentbased_traceidratio`)
honours the caller's sampled flag (`-01`), so one decision applies to the whole trace.

## Health endpoints

| Endpoint | Kubernetes probe | Checks | Failing means |
|---|---|---|---|
| `/livez` | liveness | the process and event loop respond. **No dependencies** | restart the container |
| `/readyz` | readiness | can serve: DB pool reachable, warm-up done, not shutting down | remove from Service endpoints |
| startup | startupProbe | slow initialisation (model loading) | delay the other probes |

Never put the database in **liveness**. A DB blip would restart every pod at once and turn a partial
outage into a full one.

## Exercise: readiness that respects shutdown

Implement `/readyz`. It returns 503 `{"ready": False, "reason": ...}` if `state["shutting_down"]` (reason
`"draining"`), else if `await check_db()` raises (reason `"db"`), and 200 `{"ready": True}` otherwise.
`/livez` always returns 200 `{"live": True}`.

```python exercise id=ready
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()
state = {"shutting_down": False, "db_up": True}

async def check_db():
    if not state["db_up"]:
        raise ConnectionError("db down")

# TODO: /livez and /readyz

async def main():
    async with client(app) as c:
        for db_up, draining in [(True, False), (False, False), (True, True)]:
            state.update(db_up=db_up, shutting_down=draining)
            r1, r2 = await c.get("/livez"), await c.get("/readyz")
            print(r1.status_code, r2.status_code, r2.json() if r2.status_code != 404 else None)

asyncio.run(main())
```

```text expect id=ready
200 200 {'ready': True}
200 503 {'ready': False, 'reason': 'db'}
200 503 {'ready': False, 'reason': 'draining'}
```

```python solution id=ready
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()
state = {"shutting_down": False, "db_up": True}

async def check_db():
    if not state["db_up"]:
        raise ConnectionError("db down")

@app.get("/livez")
async def livez():
    return {"live": True}

@app.get("/readyz")
async def readyz():
    if state["shutting_down"]:
        return JSONResponse({"ready": False, "reason": "draining"}, status_code=503)
    try:
        await check_db()
    except Exception:
        return JSONResponse({"ready": False, "reason": "db"}, status_code=503)
    return {"ready": True}

async def main():
    async with client(app) as c:
        for db_up, draining in [(True, False), (False, False), (True, True)]:
            state.update(db_up=db_up, shutting_down=draining)
            r1, r2 = await c.get("/livez"), await c.get("/readyz")
            print(r1.status_code, r2.status_code, r2.json() if r2.status_code != 404 else None)

asyncio.run(main())
```

## Interview check

**Q: How do you correlate logs across a request and across services?**
> Middleware sets a request id (or reads the W3C `traceparent` / `X-Request-ID`) in a `ContextVar`. A logging formatter or filter adds it, plus the OTel trace id, to every JSON log line. Outgoing httpx calls propagate the headers (OTel instrumentation does this automatically).

**Q: Which metrics do you expose for an API and how do you label them?**
> RED metrics: request rate, error rate (by status class) and a latency histogram, labelled by method, **route template** and status. Add saturation: event-loop lag, thread-pool usage, DB pool checked-out connections and in-flight requests. Avoid unbounded labels such as raw paths, user ids or query strings.

**Q: Liveness vs readiness for a FastAPI pod?**
> Liveness checks only that the process and loop respond, so a failure means "restart me". Readiness checks the ability to serve (dependencies reachable, warm-up done, not draining), so a failure means "stop sending me traffic". Putting the DB in liveness causes cascading restarts during a DB incident.

**Q: Metrics look wrong with 4 Gunicorn workers. Why?**
> Each worker has its own in-memory registry, and a scrape hits one worker at random. Use the Prometheus client's multiprocess mode (shared directory, with a collector aggregating it), or run one worker per pod.

**Q: What do you alert on?**
> SLO-based burn rates on error ratio and latency (p95/p99 per route group), not on CPU. Add saturation signals (DB pool exhaustion, loop lag, 5xx from upstreams, queue depth for workers), plus deploy markers so regressions line up with releases.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
