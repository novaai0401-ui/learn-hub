---
title: Debugging with telemetry
description: Going from an alert to the cause through exemplars, dependency maps and profiles, plus observability cost.
minutes: 12
objectives:
  - Walk from an alert to a root cause
  - Compare error rates to locate a fault
  - Control telemetry cost
---

## Explain it like I'm 10

When an alert fires, you need a path from "something is wrong" to "this is the cause". Metrics show what is wrong, exemplars link a metric spike to a real trace, dependency maps show who calls whom, and profiles show which code is slow. Telemetry also costs money, which must be managed.

Think of a doctor. A thermometer says "you have a fever" (metric). The doctor picks one example patient with that fever and runs a detailed scan (exemplar to trace). A body map shows which organs connect (dependency map). A close-up test finds the exact problem (profile).

Tiny example: p99 latency jumps to 2 seconds. Clicking an exemplar on the graph opens trace xyz. The trace shows the inventory span took 1.8 seconds, and most of that is its own self time, not its children. A CPU profile of inventory then shows which function is burning that time. Logs filtered by the trace ID add the detail.

Words to know:
- **Telemetry**: data a system emits about itself.
- **Exemplar**: a sample trace ID attached to a metric data point.
- **Span status**: whether a span succeeded or errored.
- **Dependency map**: a graph of services and their calls.
- **Profile**: a measure of where code spends CPU or memory.
- **Cardinality**: the number of distinct label values, a big driver of cost.

## The path of a diagnosis

1. **Alert:** SLO burn on checkout.
2. **Scope:** which route, region, version, tenant? Compare dimensions. A failure limited to one version points to the deploy.
3. **Exemplar:** jump from a latency bucket to a real trace.
4. **Trace:** find the span with the largest self time or the first error.
5. **Logs:** filter by trace ID for detail.
6. **Profile:** continuous profiling (the fourth signal) explains CPU within a span.

A key move: separate a fault's origin from its propagation. The deepest failing service, or the first in time, is usually closer to the cause than the loudest.

Cost: telemetry can rival compute. Keep metrics cheap by limiting cardinality, sample traces at the tail, tier log retention, and drop health-check noise in the Collector.

```python run
calls = {"gw": 0.40, "order": 0.40, "stock": 0.39, "pay": 0.0}
deps = {"gw": ["order"], "order": ["stock", "pay"], "stock": [], "pay": []}
def origin(s):
    bad = [d for d in deps[s] if calls[d] > 0.05]
    return origin(bad[0]) if bad else s
print(origin("gw"))
```

All of them alert, yet walking down failing dependencies finds `stock`.

```python exercise id=dim
# Find the dimension value with the highest error rate. Print "version v2 0.20".
rows = [("v1", 1000, 5), ("v2", 100, 20), ("v3", 500, 5)]
print("TODO")
```
```text expect id=dim
version v2 0.20
```
```python solution id=dim
rows = [("v1", 1000, 5), ("v2", 100, 20), ("v3", 500, 5)]
v, t, e = max(rows, key=lambda r: r[2] / r[1])
print("version", v, f"{e / t:.2f}")
```

Log counts mislead: v1 has 5 errors and v3 5, but rate shows only v2 is bad.

## An exemplar and a span status

**TypeScript (OpenTelemetry)**
```ts
span.recordException(err);
span.setStatus({ code: SpanStatusCode.ERROR });
```
**Java (Spring Boot)**
```yaml
management.prometheus.metrics.export.enabled: true
management.tracing.sampling.probability: 0.1   # sampled traces attach as exemplars on histograms
```
**Python (FastAPI)**
```python
span = trace.get_current_span()
span.record_exception(err)
span.set_status(Status(StatusCode.ERROR))
```
**Go**
```go
span.RecordError(err)
span.SetStatus(codes.Error, err.Error())
```

## Interview check

**Q: All services are red. Where do you start?**
> Walk the dependency graph to the deepest failing one, and check recent changes there. Also check shared layers such as DNS and the mesh.

**Q: What is an exemplar?**
> A trace ID attached to a metric sample, linking an aggregate to one concrete request.

**Q: p99 rose but no span is slow?**
> Look at gaps in the trace: queueing before a span, GC pauses, or connection pool waits that were not instrumented.

**Q: Why do retries hide in traces?**
> A mesh retry can appear as one client span. Record attempts, and check proxy metrics.

**Q: How do you cut observability cost?**
> Remove high-cardinality labels, tail-sample, shorten debug log retention, and turn repeated logs into metrics.
