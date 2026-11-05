---
title: Structured logs and correlation IDs
description: JSON logs, propagating IDs across calls and queues.
minutes: 11
objectives:
  - Write structured logs
  - Propagate a correlation ID
  - Know what must never be logged
---

## Explain it like I'm 10

Logs are records of what happened in each service. When one user request passes through many services, a shared correlation ID lets you find every log line for that request, even across message queues.

Think of a parcel's tracking number. Every depot that handles it writes a line in its book with the same number. Later, you search all the books for that number and see the whole journey.

Tiny example: a log line in JSON: {"time":"09:30:01","level":"error","service":"payments","trace_id":"abc123","msg":"card declined"}. The trace_id came in from the Orders service in a header and goes out in the next call and in the message's headers. Searching abc123 shows all five services' lines in order.

A senior log policy says what to log, at which level, and what never to log, such as passwords.

Words to know:
- **Log**: a timestamped record of an event.
- **Structured log**: a log line in a fixed format like JSON.
- **Correlation ID / trace ID**: an ID shared across all records of one request.
- **Propagation**: passing the ID along in headers and messages.
- **Log level**: severity such as debug, info, warn or error.
- **Three signals**: logs, metrics and traces.

## Three signals

Logs say what happened, metrics say how much, traces say where. Unified by IDs.

Log JSON to stdout with `service`, `level`, `trace_id`, `msg`. Generate the ID at the edge, forward it on each call and in message headers. W3C `traceparent` is the standard. Never log secrets or PII.

```python run
import json
def log(ctx, msg):
    print(json.dumps({"trace": ctx["trace"], "svc": ctx["svc"], "msg": msg}, sort_keys=True))
def pay(trace):
    log({"trace": trace, "svc": "pay"}, "charged")
def order(trace):
    log({"trace": trace, "svc": "order"}, "placing")
    pay(trace)
order("t-1")
```

```python exercise id=grep
# Reconstruct one request: print the svc of lines with trace t-1, in order.
lines = [{"t": "t-1", "s": "gw"}, {"t": "t-2", "s": "gw"}, {"t": "t-1", "s": "pay"}]
print("TODO")
```
```text expect id=grep
gw
pay
```
```python solution id=grep
lines = [{"t": "t-1", "s": "gw"}, {"t": "t-2", "s": "gw"}, {"t": "t-1", "s": "pay"}]
for l in lines:
    if l["t"] == "t-1":
        print(l["s"])
```

**TypeScript (Node)**
```ts
const als = new AsyncLocalStorage<{ id: string }>();
app.use((req, _res, next) => als.run({ id: req.get("x-request-id") ?? randomUUID() }, next));
```
**Java (Spring Boot)**
```java
MDC.put("requestId", id); // pattern %X{requestId}; Micrometer Tracing puts traceId in MDC automatically
```
**Python (FastAPI)**
```python
request_id: ContextVar[str] = ContextVar("request_id", default="-")
@app.middleware("http")
async def mw(req, call_next):
    request_id.set(req.headers.get("x-request-id") or str(uuid4()))
    return await call_next(req)
```
**Go**
```go
log := slog.With("request_id", id) // pass via context.Context
log.InfoContext(ctx, "charged", "order", orderID)
```

## What a senior log policy says

* **Schema:** agree on field names across services (OpenTelemetry semantic conventions help), or queries break between teams.
* **Levels:** ERROR means a human should care; expected failures such as a validation 400 are INFO. Noisy ERROR logs train people to ignore them.
* **Context, not strings:** `order_id=42` as a field, never spliced into `msg`.
* **`traceparent` and `tracestate`** carry trace context. **`baggage`** (W3C) carries app key-values to every downstream service, so keep it small and free of secrets, as it can leave your boundary.
* **Across a queue:** a producer writes context into message headers; the consumer extracts it. One message per trace is simple, whereas a batch uses span links.
* **Redaction at source:** a Collector filter is a second line, as the data has already left. Use allow-lists of fields.
* **Audit logs are different:** they are a compliance record with their own retention and tamper protection, not debug output. microservices.io lists Audit logging apart from Log aggregation.

```python exercise id=redact
# Keep only allow-listed fields. Mask "email" as first letter + ***. Print the sorted dict.
allow = {"order", "email", "level"}
rec = {"order": 42, "email": "asha@x.io", "card": "4111", "level": "info"}
print("TODO")
```
```text expect id=redact
{'email': 'a***', 'level': 'info', 'order': 42}
```
```python solution id=redact
allow = {"order", "email", "level"}
rec = {"order": 42, "email": "asha@x.io", "card": "4111", "level": "info"}
out = {k: v for k, v in sorted(rec.items()) if k in allow}
out["email"] = out["email"][0] + "***"
print(out)
```

## Interview check

**Q: Correlation ID vs trace ID?**
> Correlation may span a business flow, trace covers one causal tree. Often the trace ID serves both.

**Q: How does it cross Kafka?**
> In message headers; the consumer starts a span linked to it.

**Q: Node or Python context across async?**
> AsyncLocalStorage, or contextvars.

**Q: Log volume costing too much?**
> Sample debug, keep errors, shorter retention, and use metrics for counts.

**Q: Why stdout?**
> The platform collects it; the app stays free of log routing.
