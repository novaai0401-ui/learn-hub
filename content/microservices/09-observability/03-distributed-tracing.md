---
title: Distributed tracing
description: Traces, spans, traceparent, sampling and OpenTelemetry.
minutes: 12
objectives:
  - Parse a traceparent header
  - Find the critical path from spans
  - Compare head and tail sampling
---

## Explain it like I'm 10

A distributed trace shows the full journey of one request through many services, as a tree of timed steps. It reveals where time is spent and where errors start.

Think of a relay race recorded with a stopwatch for every runner. The whole race is the trace; each runner's leg is a span. You can see that runner three took twice as long as the others, and that the baton was dropped in leg four.

Tiny example: a checkout trace of 420 ms has spans: gateway 420 ms, orders 400 ms, inventory 40 ms, payments 330 ms, and inside payments, bank call 300 ms. The slow part is clearly the bank. The traceparent header carries the trace ID and parent span ID between services. Sampling keeps, say, 10 percent of traces, plus all slow or failed ones.

Words to know:
- **Trace**: the record of one request across services.
- **Span**: one timed operation within a trace.
- **Parent / child span**: a step and the steps it called.
- **traceparent**: the W3C header that carries trace context.
- **Sampling**: keeping only some traces to control cost.
- **OpenTelemetry**: the standard for producing traces, metrics and logs.
- **Collector**: a service that receives, processes and forwards telemetry.

## Model

A **trace** is a tree of **spans**. W3C header:

```text
traceparent: 00-<32 hex trace-id>-<16 hex parent-span-id>-01
```

The final flags field's low bit means sampled. **OpenTelemetry** is the vendor-neutral standard: SDK, OTLP, Collector, backends such as Jaeger or Tempo. **Head sampling** decides at the start, cheap but misses rare errors. **Tail sampling** decides in the Collector after seeing the trace, keeping errors and slow ones, at a buffering cost.

```python run
tp = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"
ver, trace, parent, flags = tp.split("-")
print(len(trace), len(parent), int(flags, 16) & 1 == 1)
```

```python exercise id=crit
# Spans: name -> (duration ms, parent). Print the slowest leaf name and its duration.
spans = {"gw": (120, None), "order": (100, "gw"), "db": (80, "order"), "cache": (2, "order")}
print("TODO")
```
```text expect id=crit
db 80
```
```python solution id=crit
spans = {"gw": (120, None), "order": (100, "gw"), "db": (80, "order"), "cache": (2, "order")}
parents = {p for _, p in spans.values()}
leaves = [(d, n) for n, (d, _) in spans.items() if n not in parents]
d, n = max(leaves)
print(n, d)
```

**TypeScript (OpenTelemetry)**
```ts
await tracer.startActiveSpan("charge", async (s) => { try { await charge(); } finally { s.end(); } });
```
**Java (Spring Boot)**
```java
@Observed(name = "charge") public void charge() { ... } // Micrometer Observation exporting via OTLP
```
**Python (FastAPI)**
```python
FastAPIInstrumentor.instrument_app(app)
with trace.get_tracer(__name__).start_as_current_span("charge"): await charge()
```
**Go**
```go
ctx, span := otel.Tracer("pay").Start(ctx, "charge")
defer span.End()
```

## Reading a trace properly

The slowest leaf is a start, but with parallel children the useful number is **self time**: a span's duration minus the union of its children's intervals. Summing children double-counts overlap. The **critical path** is the chain of work that actually decides end-to-end latency, so speeding up anything off it changes nothing.

```python exercise id=selftime
# Parent span runs 0-100. Children overlap. Print its self time using the union of child intervals.
kids = [(10, 60), (20, 90)]
print("TODO")
```
```text expect id=selftime
20
```
```python solution id=selftime
kids = [(10, 60), (20, 90)]
covered = 0
end = 0
for a, b in sorted(kids):
    a = max(a, end)
    if b > a:
        covered += b - a
        end = b
print(100 - covered)
```

Hand check: the union is 10 to 90, 80 ms, so self time is 20. Summing the children gives 120, which would make self time negative.

## Propagation and the Collector

A service keeps the trace ID, makes its own span ID the new parent, and keeps the sampled flag so all hops agree. A parent-based sampler honours the incoming flag.

The Collector is receivers, processors, exporters. Run it as a per-node agent and a gateway tier; tail sampling needs all spans of a trace on one instance, so a first tier routes by trace ID.

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 500 } }
      - { name: rest, type: probabilistic, probabilistic: { sampling_percentage: 5 } }
```

```bash
OTEL_SERVICE_NAME=orders OTEL_EXPORTER_OTLP_ENDPOINT=http://collector:4317 OTEL_TRACES_SAMPLER=parentbased_traceidratio OTEL_TRACES_SAMPLER_ARG=0.1
```

## Interview check

**Q: How do you find a slow request's cause?**
> Exemplars from a latency metric to a trace, then the longest span.

**Q: Why tail sampling?**
> To keep the interesting traces.

**Q: Span events vs logs?**
> Events are attached to a span. Logs can link via trace ID.

**Q: Tracing async work?**
> Inject context into message headers; consumers use span links for batches.

**Q: Trace overhead?**
> Low per span, but export volume costs. Sample.
