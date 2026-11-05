---
title: "Logging with pino and observability with OpenTelemetry"
description: Structured JSON logs, levels, child loggers and why pino is fast, then traces, spans, context propagation (W3C traceparent) and metrics with OpenTelemetry.
minutes: 16
objectives:
  - Produce structured logs with pino, child loggers, redaction and request correlation
  - Explain why console.log and synchronous logging hurt in production
  - Describe OpenTelemetry traces, spans and context propagation across services
  - Choose the RED/USE metrics and Node runtime metrics worth alerting on
---

## Explain it like I'm 10

Logs are messages a program writes about what it is doing. Structured logs are written as JSON so tools can search them. pino is a fast logger for Node. OpenTelemetry goes further: traces follow one request across many services, made of timed steps, and metrics count things over time. A trace ID passed between services ties it all together.

Think of a parcel tracking system. Each scan writes a line: where, when, what. The tracking number (trace ID) links all scans of one parcel across many depots.

Example: a log line { level: "info", msg: "order placed", orderId: 7, traceId: "abc" }. Searching traceId abc shows the request passed the gateway in 5 ms, the orders service in 40 ms and the database in 30 ms.

**Words to know**
- **Structured logging**: logging fields as JSON instead of free text.
- **Log level**: severity like debug, info, warn, error.
- **Child logger**: a logger with extra fields attached to every line.
- **OpenTelemetry**: a standard for traces, metrics and logs.
- **Trace / span**: a whole request's journey / one timed step.
- **traceparent**: the W3C header that carries trace context between services.

## Structured logs

Logs are for machines first: one JSON object per line on stdout, collected by the platform (Fluent Bit, Vector, the OpenShift logging stack) into Loki/Elastic/Splunk/Datadog. The app never manages files or rotation.

```js
import pino from "pino";
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: ["req.headers.authorization", "req.headers.cookie", "*.password"],
  base: { service: "orders-api", version: process.env.APP_VERSION },
  timestamp: pino.stdTimeFunctions.isoTime,
});

// per request (pino-http does this): a child logger carries bound fields
app.use((req, res, next) => { req.log = logger.child({ requestId: req.id, traceId: currentTraceId() }); next(); });
req.log.info({ orderId, items: order.items.length }, "order created");     // object first, message second
req.log.error({ err }, "payment failed");                                  // err serialiser: type, message, stack, cause
```

```json
{"level":30,"time":"2026-10-26T10:15:02.113Z","service":"orders-api","version":"1.42.0","requestId":"7f3c","traceId":"4bf92f3577b34da6a3ce929d0e0e4736","orderId":"o_91","items":3,"msg":"order created"}
```

Why pino: it serialises with minimal allocation and writes to a destination asynchronously; formatting (`pino-pretty`) and shipping to remote sinks run in **worker-thread transports**, off the main thread. `console.log` to a pipe is synchronous on some platforms and asynchronous on others, unstructured, and has no levels; heavy logging with it shows up as event-loop delay.

Level discipline: `fatal` (about to exit), `error` (a request failed, someone should look), `warn` (degraded but handled), `info` (business events, lifecycle), `debug`/`trace` (off in prod, switchable at runtime). Do not log every successful request body at `info` in a high-traffic service; access logs belong to the ingress or a sampled `pino-http`.

```js run
// Model of a pino-like logger: levels, child bindings, JSON lines, redaction.
const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60 };
function createLogger({ level = "info", bindings = {}, redact = [], out }) {
  const min = LEVELS[level];
  const scrub = (o) => { const c = structuredClone(o); for (const k of redact) if (k in c) c[k] = "[Redacted]"; return c; };
  const log = {};
  for (const [name, num] of Object.entries(LEVELS)) {
    log[name] = (obj, msg) => {
      if (num < min) return;                        // the check is first: disabled levels cost ~nothing
      if (typeof obj === "string") { msg = obj; obj = {}; }
      out.push(JSON.stringify({ level: num, ...bindings, ...scrub(obj), msg }));
    };
  }
  log.child = (extra) => createLogger({ level, bindings: { ...bindings, ...extra }, redact, out });
  return log;
}
const lines = [];
const root = createLogger({ level: "info", bindings: { service: "orders-api" }, redact: ["password"], out: lines });
const reqLog = root.child({ requestId: "r-1", traceId: "4bf92f35" });
reqLog.debug({ sql: "select 1" }, "query");          // filtered out
reqLog.info({ orderId: "o_91" }, "order created");
reqLog.warn({ user: "ada", password: "hunter2" }, "login retry");
console.log(lines.join("\n"));
```

## OpenTelemetry

**Traces** answer "where did the 2 seconds go in this request across 6 services?". A trace is a tree of **spans** (one per unit of work: the inbound HTTP request, each DB query, each outbound call), sharing a `traceId`, each with a `spanId`, parent, timing, attributes and status.

Context crosses process boundaries in the W3C **`traceparent`** header:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver  trace-id (16 bytes hex)          parent span id   flags (01 = sampled)
```

Within a process, OTel uses `AsyncLocalStorage` (module 02) to know the current span.

```js
// instrumentation.js, loaded BEFORE the app: node --import ./instrumentation.js server.js
import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
new NodeSDK({
  serviceName: "orders-api",
  traceExporter: new OTLPTraceExporter({ url: "http://otel-collector:4318/v1/traces" }),
  instrumentations: [getNodeAutoInstrumentations()],   // http, express/fastify, pg, redis, undici...
}).start();
```

It must load first because auto-instrumentation patches modules as they are required/imported (ESM needs the `--import` loader hook). Export to an **OpenTelemetry Collector** (sidecar or DaemonSet) which batches, samples (head or tail-based) and forwards to Jaeger/Tempo/Datadog/Dynatrace. Put the `traceId` in every log line (pino instrumentation does this) so you can jump from a log to its trace.

```js exercise id=traceparent
// Parse and propagate W3C traceparent. parse(header) returns {traceId, parentId, sampled}
// or null when invalid (must be 4 dash-separated parts, version "00", 32-hex trace id
// not all zeros, 16-hex span id, 2-hex flags). child(ctx, newSpanId) returns the header to
// send downstream (same trace, new parent span). Expected:
// {"traceId":"4bf92f3577b34da6a3ce929d0e0e4736","parentId":"00f067aa0ba902b7","sampled":true}
// 00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-01
// null
// null
function parse(h) {
  // TODO
  return null;
}
function child(ctx, spanId) {
  // TODO
  return "";
}
const ctx = parse("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
console.log(JSON.stringify(ctx));
console.log(child(ctx, "b7ad6b7169203331"));
console.log(JSON.stringify(parse("00-00000000000000000000000000000000-00f067aa0ba902b7-01")));
console.log(JSON.stringify(parse("garbage")));
```

```text expect id=traceparent
{"traceId":"4bf92f3577b34da6a3ce929d0e0e4736","parentId":"00f067aa0ba902b7","sampled":true}
00-4bf92f3577b34da6a3ce929d0e0e4736-b7ad6b7169203331-01
null
null
```

```js solution id=traceparent
function parse(h) {
  const m = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/.exec(h ?? "");
  if (!m || /^0+$/.test(m[1]) || /^0+$/.test(m[2])) return null;
  return { traceId: m[1], parentId: m[2], sampled: (parseInt(m[3], 16) & 1) === 1 };
}
function child(ctx, spanId) {
  return `00-${ctx.traceId}-${spanId}-${ctx.sampled ? "01" : "00"}`;
}
const ctx = parse("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
console.log(JSON.stringify(ctx));
console.log(child(ctx, "b7ad6b7169203331"));
console.log(JSON.stringify(parse("00-00000000000000000000000000000000-00f067aa0ba902b7-01")));
console.log(JSON.stringify(parse("garbage")));
```

## Metrics worth having

* **RED** per endpoint: Rate, Errors, Duration (histograms, so you get p95/p99).
* **Node runtime**: event-loop delay p99 and utilisation, heap used vs limit, GC pause time, active handles, RSS. `prom-client`'s `collectDefaultMetrics()` or OTel runtime instrumentation.
* **Saturation** of dependencies: DB pool waiting count, thread-pool-bound latencies, outbound queue lengths.
* Alert on symptoms (error rate, latency SLO burn) rather than causes; use runtime metrics to diagnose.

## Interview check

**Q: Why pino over console.log or winston?**
> Structured JSON with levels and child bindings, very low overhead, async destination and transports in worker threads so formatting and shipping do not block the event loop. console.log is unstructured and can be synchronous.

**Q: How do you correlate logs for one request across services?**
> Propagate W3C `traceparent` (OTel does it automatically for HTTP clients/servers), keep context in AsyncLocalStorage, and include `traceId`/`requestId` in every log line via child loggers or the pino instrumentation.

**Q: Why must the OTel SDK be loaded before the application?**
> Auto-instrumentation works by patching modules when they are loaded; anything imported before the SDK starts is not instrumented. Use `--import ./instrumentation.js` (ESM) or `--require` (CJS).

**Q: What is a span and what goes on it?**
> A timed operation in a trace with trace ID, span ID, parent, name, start/end, status and attributes (http.route, db.system, error details). Keep high-cardinality data in attributes, not in span names.

**Q: Which Node-specific metrics do you alert or dashboard on?**
> Event-loop delay p99 and ELU, heap used vs limit and GC pauses, RSS vs container limit, plus per-route RED metrics and dependency pool saturation.
