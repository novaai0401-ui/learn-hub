---
title: Observability for APIs
description: Correlation ids, W3C Trace Context (traceparent, tracestate) propagation, structured access logs, RED metrics per route template, OpenTelemetry, and what to log (and never log), implemented as FastAPI middleware.
minutes: 16
objectives:
  - Propagate a correlation id and W3C traceparent through a service
  - Emit structured logs and RED metrics keyed by route template
  - Know what must never appear in logs
---

## Explain it like I'm 10

Observability means being able to understand what your API is doing from the outside, using logs, metrics and traces. A shared ID that follows each request through every service ties them together.

Think of tracking a parcel. Each depot stamps it with time and place (logs), the company counts how many parcels pass and how many are late (metrics), and the tracking number lets you see its whole journey across depots (a trace). The tracking number is the correlation ID.

Tiny example: a request arrives with traceparent: 00-abc...-01. Each service logs a line with that trace ID, the route /orders/{id}, status 200 and 35 ms. A dashboard shows rate, errors and duration per route. You never log passwords, tokens or full card numbers.

Health endpoints let platforms ask "are you alive?" and "are you ready for traffic?".

Words to know:
- **Observability**: understanding a system from its outputs.
- **Logs / metrics / traces**: event records, counted numbers, and request journeys.
- **Correlation ID**: an ID shared by all records of one request.
- **W3C Trace Context**: a standard for passing trace IDs in traceparent and tracestate headers.
- **RED metrics**: Rate, Errors and Duration.
- **Route template**: a path pattern like /orders/{id}, not each real ID.
- **OpenTelemetry**: an open standard and toolkit for collecting telemetry.

## Three signals and one id

* **Logs**: one structured (JSON) access log line per request: method, route template, status, duration,
  client id, request id, trace id, API version, bytes.
* **Metrics**: **RED** per endpoint: Rate, Errors (by status class), Duration (histograms, p50/p95/p99).
  Label with the **route template** (`/orders/{id}`), never the raw path (unbounded cardinality).
* **Traces**: spans across services, stitched by a propagated trace context.

A **correlation id** (`X-Request-Id`, or simply the trace id) ties all three together and is returned to
clients (and put in Problem Details) so support can find the request.

## W3C Trace Context

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             |  |                                |                |
          version  trace-id (16 bytes hex)     parent-id (8 bytes)  flags (01 = sampled)
tracestate:  vendor1=opaque,vendor2=opaque
```

Each service keeps the trace-id, creates a new span id for its own work, and sends
`traceparent: 00-<same trace>-<its span id>-<flags>` downstream. Invalid headers (wrong length, uppercase,
all-zero ids, version `ff`) are ignored and a new trace starts. OpenTelemetry SDKs implement all of this;
you configure exporters (OTLP to a collector) and auto-instrumentation.

```python
# Production: OpenTelemetry auto-instrumentation for FastAPI and httpx
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
FastAPIInstrumentor.instrument_app(app)          # server spans, traceparent extraction
HTTPXClientInstrumentor().instrument()           # client spans, traceparent injection
# run with: OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317 opentelemetry-instrument uvicorn app:app
```

## Middleware from scratch

Deterministic ids here (a counter) so the output is stable; real code uses `secrets.token_hex`.

```python run
import itertools, json, re
from fastapi import FastAPI, Request

app = FastAPI()
_ids = itertools.count(1)
LOG, METRICS = [], {}
TP = re.compile(r"^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$")

def new_hex(n):
    return f"{next(_ids):0{n}x}"

@app.middleware("http")
async def observe(request: Request, call_next):
    rid = request.headers.get("x-request-id") or f"req_{new_hex(8)}"
    m = TP.match(request.headers.get("traceparent", ""))
    trace_id = m.group(1) if m and m.group(1) != "0" * 32 else new_hex(32)
    span_id = new_hex(16)
    request.state.traceparent = f"00-{trace_id}-{span_id}-01"   # use this for outgoing calls
    response = await call_next(request)
    route = request.scope.get("route")
    template = route.path if route else "unmatched"
    LOG.append({"rid": rid, "trace": trace_id, "method": request.method, "route": template,
                "status": response.status_code})
    key = (request.method, template, f"{response.status_code // 100}xx")
    METRICS[key] = METRICS.get(key, 0) + 1
    response.headers["X-Request-Id"] = rid
    return response

@app.get("/orders/{oid}")
async def get_order(oid: str, request: Request):
    return {"id": oid, "downstream_traceparent": request.state.traceparent}

async def main():
    async with client(app) as c:
        r = await c.get("/orders/1", headers={"traceparent": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"})
        print(r.headers["x-request-id"], r.json())
        await c.get("/orders/2", headers={"x-request-id": "client-chosen-42"})
        await c.get("/nope")
    for line in LOG:
        print(json.dumps(line))
    print(METRICS)

asyncio.run(main())
```

Note the metric key uses `/orders/{oid}` for both orders: two raw paths, one time series. The template
comes from `request.scope["route"]`, which Starlette's router writes into the (shared) ASGI scope when it
matches; it is read *after* `call_next`, and it is absent for unmatched paths, hence the `"unmatched"`
fallback. (This cell prints the same output on FastAPI 0.115 / Starlette 0.41 and FastAPI 0.135 /
Starlette 1.0; OpenTelemetry's FastAPI instrumentation uses the same route information for `http.route`.)

## What not to log

Authorization headers, cookies, API keys, passwords, full card numbers, tokens in query strings, and
bodies containing personal data (or mask them). Logging is also a compliance surface (GDPR retention).
Do log: security events (auth failures, 403s, rate-limit hits) for detection (OWASP API2 and API8).

## Health endpoints

Orchestrators and load balancers ask the API whether to send it traffic. Keep the two questions apart:

| Endpoint | Question | Checks | On failure |
|---|---|---|---|
| `/livez` (liveness) | is the process wedged? | the event loop answers; **no** dependency checks | Kubernetes restarts the container |
| `/readyz` (readiness) | should I get traffic *now*? | DB pool, required caches, warm-up done, not draining | removed from the Service endpoints, not restarted |
| `/healthz` (legacy) | one of the above | be explicit which | |

The classic outage: a liveness probe that checks the database. The DB blips, every pod fails liveness at
once, Kubernetes restarts them all, and the restart storm turns a blip into an outage. Other rules: answer
`503` (not `200 {"status": "down"}`) when not ready; mark *optional* dependencies (recommendations,
analytics) as `degraded` without failing readiness; fail readiness first on SIGTERM so the load balancer
drains the pod before it exits; keep health endpoints unauthenticated but internal-only and cheap (no
expensive queries every 5 s per pod). The individual (now expired, never standardised) Internet-Draft `draft-inadarei-api-health-check` describes an
`application/health+json` body (`status: pass | warn | fail`) some teams adopt.

## Exercise: readiness from dependency checks

Write `readiness(checks, draining)` where `checks` maps a dependency name to `(required, ok)`. Return
`(status_code, body)`: `503` with `{"status": "fail", "reason": "draining"}` when draining; else `503` with
`status` `"fail"` and the sorted list of failed **required** dependencies; else `200` with `"warn"` and the
sorted failed optional ones if any; else `200` with `{"status": "pass"}`. Also write `liveness()` that
ignores dependencies completely.

```python exercise id=ready
def readiness(checks, draining=False):
    # TODO
    return (200, {"status": "pass"})

def liveness():
    # TODO
    return (500, {})

all_ok = {"db": (True, True), "redis": (True, True), "recs": (False, True)}
print(readiness(all_ok))
print(readiness({**all_ok, "recs": (False, False)}))
print(readiness({**all_ok, "db": (True, False), "recs": (False, False)}))
print(readiness(all_ok, draining=True))
print(liveness())
```

```text expect id=ready
(200, {'status': 'pass'})
(200, {'status': 'warn', 'degraded': ['recs']})
(503, {'status': 'fail', 'failed': ['db']})
(503, {'status': 'fail', 'reason': 'draining'})
(200, {'status': 'pass'})
```

```python solution id=ready
def readiness(checks, draining=False):
    if draining:
        return (503, {"status": "fail", "reason": "draining"})
    failed_required = sorted(n for n, (req, ok) in checks.items() if req and not ok)
    if failed_required:
        return (503, {"status": "fail", "failed": failed_required})
    degraded = sorted(n for n, (req, ok) in checks.items() if not req and not ok)
    if degraded:
        return (200, {"status": "warn", "degraded": degraded})
    return (200, {"status": "pass"})

def liveness():
    return (200, {"status": "pass"})            # the process answered; that is all liveness asks

all_ok = {"db": (True, True), "redis": (True, True), "recs": (False, True)}
print(readiness(all_ok))
print(readiness({**all_ok, "recs": (False, False)}))
print(readiness({**all_ok, "db": (True, False), "recs": (False, False)}))
print(readiness(all_ok, draining=True))
print(liveness())
```

## Exercise: propagate traceparent

Implement `child_traceparent(header, span_id, fresh_trace_id)`: if `header` is a valid version-`00`
traceparent (lowercase hex, correct lengths, trace-id and parent-id not all zeros), return it with the
parent-id replaced by `span_id`, **keeping the flags**; otherwise start a new trace
`00-<fresh_trace_id>-<span_id>-01`.

```python exercise id=traceparent
import re

def child_traceparent(header, span_id, fresh_trace_id):
    # TODO
    return ""

S, T = "b7ad6b7169203331", "0af7651916cd43dd8448eb211c80319c"
for h in ["00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00",
          "00-00000000000000000000000000000000-00f067aa0ba902b7-01",
          "00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01",
          "00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01",
          "ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          "garbage", ""]:
    print(child_traceparent(h, S, T))
```

```text expect id=traceparent
00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-01
00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-00
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01
```

```python solution id=traceparent
import re

TP = re.compile(r"^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$")

def child_traceparent(header, span_id, fresh_trace_id):
    m = TP.match(header or "")
    if m and m.group(1) != "0" * 32 and m.group(2) != "0" * 16:
        return f"00-{m.group(1)}-{span_id}-{m.group(3)}"
    return f"00-{fresh_trace_id}-{span_id}-01"

S, T = "b7ad6b7169203331", "0af7651916cd43dd8448eb211c80319c"
for h in ["00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00",
          "00-00000000000000000000000000000000-00f067aa0ba902b7-01",
          "00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01",
          "00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01",
          "ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          "garbage", ""]:
    print(child_traceparent(h, S, T))
```

(Simplified: the spec lets parsers accept future versions with extra fields; we accept only `00`.)

## Interview check

**Q: How do you trace a request across microservices?**
> Propagate W3C `traceparent` (and `tracestate`) on every outgoing call; each service continues the trace with its own span id; spans are exported via OpenTelemetry to a backend (Jaeger, Tempo, Datadog). Return the trace or request id to clients and include it in logs and error bodies.

**Q: What metrics do you put on an API?**
> RED per route template and method: request rate, error rate by status class, latency histograms (p50/p95/p99), plus saturation (in-flight requests, pool usage), 429 counts per client, and SLO burn rates.

**Q: Why label by route template rather than path?**
> Raw paths contain IDs, creating unbounded label cardinality that overwhelms Prometheus and makes aggregation useless. `/orders/{id}` is one series.

**Q: What must never be logged?**
> Credentials and secrets (Authorization, cookies, API keys, tokens, passwords), full payment data, and unmasked personal data. Also avoid logging full request bodies by default.

**Q: Client sends its own `X-Request-Id`. Trust it?**
> Accept it for correlation (it helps partners debug) but validate length and charset, and generate your own internal id/trace id as well, since a client-chosen id is not unique or trustworthy.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
