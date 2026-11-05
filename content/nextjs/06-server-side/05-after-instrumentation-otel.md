---
title: after(), instrumentation.ts and OpenTelemetry
description: Running work after the response, server startup hooks, onRequestError for error reporting, and tracing Next.js with OpenTelemetry on your own cluster.
minutes: 16
objectives:
  - Use after() for non-blocking side effects and know its request-API rules
  - Write instrumentation.ts with register and onRequestError
  - Set up OpenTelemetry tracing and read the spans Next.js emits
---

## Explain it like I'm 10

Some work should not slow down the response, like logging or analytics. after() lets you run it after the response is sent. instrumentation.ts runs when the server starts and can report errors that happen during requests. OpenTelemetry is a standard way to record traces, showing how long each step of a request took, so you can find slow parts.

Think of a waiter who serves your food first and then writes up the order notes. The kitchen also keeps a timeline of each dish: when it was ordered, cooked and served.

Example: an orders route handler saves the order and returns 201 straight away; an after() callback writes the audit log once the response has gone, so the customer never waits for it. On a slow product page, a trace of 900 ms shows that one fetch to the pricing service took 610 ms of it.

**Words to know**
- **after()**: schedules work to run after the response finishes.
- **instrumentation.ts**: a file with register() run at server start.
- **onRequestError**: a hook called when a server error occurs.
- **OpenTelemetry (OTel)**: an open standard for traces, metrics and logs.
- **Trace / span**: the record of one request / one timed step inside it.

## `after()` (stable in 15.1)

`after(callback)` from `next/server` schedules work to run **after the response (or prerender) is finished**:
analytics, audit logs, cache warming, notifications. The user does not wait for it.

```ts
// app/api/orders/route.ts
import { after } from "next/server";
import { cookies, headers } from "next/headers";

export async function POST(req: Request) {
  const order = await createOrder(await req.json());
  after(async () => {
    const ua = (await headers()).get("user-agent") ?? "unknown";        // allowed in route handlers / Server Functions
    await audit.log({ orderId: order.id, ua });
  });
  return Response.json(order, { status: 201 });                          // sent before audit.log runs
}
```

Rules:

| Where | Can read `cookies()` / `headers()` inside the callback? |
|---|---|
| Route handlers, Server Functions (actions) | **yes** |
| Proxy | `after` works; read request data from the `request` argument (as everywhere in proxy) |
| Server Components (pages, layouts, `generateMetadata`) | **no**: read them during render and close over the values. Next must know which parts of the tree touch request data (PPR / Cache Components), and `after` runs outside React's render |

- `after` is **not** a request-time API: calling it does not make a route dynamic. In a static page the callback runs at build time (or on revalidation).
- It runs even if the response failed, including when `notFound()` or `redirect()` was thrown.
- It runs for the route's configured `maxDuration` at most.
- Self-hosting with `next start`: supported out of the box (the Node server keeps the process alive). Serverless platforms need a `waitUntil` primitive; Next looks it up from a context the platform provides. On SIGTERM/SIGINT the Next server finishes in-flight requests and pending `after()` callbacks before exiting; the docs recommend a 10-30 s drain period, so set `terminationGracePeriodSeconds` accordingly on Kubernetes.
- Older alternative: fire-and-forget promises, which a serverless platform may freeze or kill, and which delay nothing in Node but lose errors silently.

## `instrumentation.ts`

A file in the project root (or `src/`, next to `app`), **not** inside `app/`. Stable since 15.

```ts
// instrumentation.ts
import type { Instrumentation } from "next";

export async function register() {                       // called ONCE per server instance, before it handles requests
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation.node");              // Node-only SDKs (NodeSDK, DB pools, APM agents)
  }
}

export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  await fetch(process.env.ERROR_SINK!, {
    method: "POST",
    body: JSON.stringify({
      message: (err as Error).message, digest: (err as { digest?: string }).digest,
      path: request.path, method: request.method,
      routerKind: context.routerKind,      // "App Router" | "Pages Router"
      routePath: context.routePath,        // e.g. /app/blog/[slug]
      routeType: context.routeType,        // "render" | "route" | "action" | "proxy"
      renderSource: context.renderSource,  // react-server-components | ...-payload | server-rendering
      revalidateReason: context.revalidateReason,   // "on-demand" | "stale" | undefined
    }),
  });
};
```

- `register` must finish before the server is ready, so a slow `register` delays readiness probes.
- `onRequestError` receives **server** errors from Server Components, route handlers, Server Actions and proxy, with the digest that matches what the user sees in production. Await any async work inside it.
- `instrumentation-client.ts` is the browser counterpart: runs before the app becomes interactive (client error monitoring, analytics, performance marks).

## OpenTelemetry

Next.js is instrumented with OpenTelemetry internally. You only register a provider:

```ts
// instrumentation.ts (simplest)
import { registerOTel } from "@vercel/otel";
export function register() { registerOTel({ serviceName: "storefront" }); }
```

`@vercel/otel` works on Node and Edge and is not tied to Vercel. For full control use `@opentelemetry/sdk-node`
(`NodeSDK` with an OTLP exporter) imported only when `NEXT_RUNTIME === "nodejs"`. On OpenShift you typically export
OTLP to an OpenTelemetry Collector sidecar or DaemonSet, then to Jaeger/Tempo/Datadog.

Spans Next emits (default set):

| Span | `next.span_type` | Tells you |
|---|---|---|
| `[http.method] [next.route]` | `BaseServer.handleRequest` | root span per request; total server time |
| `render route (app) [next.route]` | `AppRender.getBodyResult` | time rendering an App Router route |
| `fetch [http.method] [http.url]` | `AppRender.fetch` | each `fetch` in your render (turn off with `NEXT_OTEL_FETCH_DISABLED=1` when you use your own fetch instrumentation) |
| `executing api route (app) [next.route]` | `AppRouteRouteHandlers.runHandler` | route handler time |
| `generateMetadata [next.page]` | `ResolveMetadata.generateMetadata` | metadata cost |
| `getServerSideProps` / `getStaticProps` / `render route (pages)` | `Render.*` | Pages Router equivalents |

Set `NEXT_OTEL_VERBOSE=1` for more spans. Propagate trace context to backend services (Spring Boot via W3C
`traceparent`) so one trace spans browser request, Next render, and Java service.

## Simulation: response first, after() later

```typescript run
const timeline: string[] = [];
const pending: (() => Promise<void>)[] = [];
function after(fn: () => Promise<void>) { pending.push(fn); }

async function handler(): Promise<string> {
  timeline.push("handler: write order");
  after(async () => { timeline.push("after: audit log written"); });
  timeline.push("handler: return 201");
  return "201";
}
async function server() {
  const status = await handler();
  timeline.push(`response sent (${status})`);
  for (const fn of pending) await fn();          // the server keeps running the callbacks after flushing
  timeline.push("request fully finished");
}
await server();
console.log(timeline.join("\n"));
```

## Exercise: can this after() callback read cookies?

`allowed(where)` returns `"yes"` for `"route-handler"`, `"server-action"`, `"no"` for `"page"`,
`"layout"` and `"generateMetadata"`, else `"unknown"`. `makesDynamic()` returns whether calling `after` alone makes a
route dynamic.

```typescript exercise id=after-rules
function allowed(where: string): string {
  // TODO
  return "unknown";
}
function makesDynamic(): boolean {
  // TODO
  return true;
}
for (const w of ["route-handler", "page", "server-action", "generateMetadata", "layout", "client"]) console.log(w, allowed(w));
console.log("after makes route dynamic:", makesDynamic());
```

```text expect id=after-rules
route-handler yes
page no
server-action yes
generateMetadata no
layout no
client unknown
after makes route dynamic: false
```

```typescript solution id=after-rules
function allowed(where: string): string {
  if (["route-handler", "server-action"].includes(where)) return "yes";
  if (["page", "layout", "generateMetadata"].includes(where)) return "no";
  return "unknown";
}
function makesDynamic(): boolean {
  return false;
}
for (const w of ["route-handler", "page", "server-action", "generateMetadata", "layout", "client"]) console.log(w, allowed(w));
console.log("after makes route dynamic:", makesDynamic());
```

## Exercise: find the slow part of a trace

`slowest(spans)` receives spans `{ name, parentId, id, ms }`. Return the child span (any span with a parent) with
the largest **self time** (its `ms` minus the sum of its direct children's `ms`), formatted `"<name> <self>ms"`.

```typescript exercise id=otel-self-time
type Span = { id: string; parentId?: string; name: string; ms: number };
function slowest(spans: Span[]): string {
  // TODO
  return "";
}
const trace: Span[] = [
  { id: "1", name: "GET /p/[id]", ms: 900 },
  { id: "2", parentId: "1", name: "render route (app) /p/[id]", ms: 850 },
  { id: "3", parentId: "2", name: "fetch GET catalog/product/42", ms: 120 },
  { id: "4", parentId: "2", name: "fetch GET pricing/42", ms: 610 },
  { id: "5", parentId: "2", name: "generateMetadata /p/[id]", ms: 40 },
];
console.log(slowest(trace));
```

```text expect id=otel-self-time
fetch GET pricing/42 610ms
```

```typescript solution id=otel-self-time
type Span = { id: string; parentId?: string; name: string; ms: number };
function slowest(spans: Span[]): string {
  let best: { name: string; self: number } | null = null;
  for (const s of spans) {
    if (!s.parentId) continue;
    const kids = spans.filter((c) => c.parentId === s.id).reduce((t, c) => t + c.ms, 0);
    const self = s.ms - kids;
    if (!best || self > best.self) best = { name: s.name, self };
  }
  return best ? `${best.name} ${best.self}ms` : "";
}
const trace: Span[] = [
  { id: "1", name: "GET /p/[id]", ms: 900 },
  { id: "2", parentId: "1", name: "render route (app) /p/[id]", ms: 850 },
  { id: "3", parentId: "2", name: "fetch GET catalog/product/42", ms: 120 },
  { id: "4", parentId: "2", name: "fetch GET pricing/42", ms: 610 },
  { id: "5", parentId: "2", name: "generateMetadata /p/[id]", ms: 40 },
];
console.log(slowest(trace));
```

## Interview check

**Q: What is `after()` and when would you use it?**
> A `next/server` API (stable in 15.1) that runs a callback after the response or prerender finishes: logging, analytics, cache warming. It does not make the route dynamic, runs even if the render threw, and is limited by the route's `maxDuration`.

**Q: Can you read cookies inside `after` in a page?**
> No. In Server Components (pages, layouts, `generateMetadata`) request APIs are not allowed inside the callback; read them during render and close over the values. In route handlers and Server Actions you can call them inside.

**Q: What goes in `instrumentation.ts`?**
> `register()`, called once per server instance before it serves traffic (OpenTelemetry SDK, APM agent, connection pools, guarded by `NEXT_RUNTIME`), and optionally `onRequestError(err, request, context)` to report server errors with route path, route type and render source to your error tracker.

**Q: How do you trace a Next.js app on OpenShift?**
> Register OpenTelemetry in `instrumentation.ts` (`@vercel/otel` or `NodeSDK` with OTLP), export to an OTel Collector and a backend such as Jaeger/Tempo, propagate `traceparent` to downstream services, and use the built-in spans (handleRequest, render route, fetch, route handler, generateMetadata) to split TTFB.

**Q: A product page has a 900 ms TTFB. How does tracing help?**
> The trace shows the render span and its child fetch spans; self time per span shows whether the time goes to a slow upstream (e.g. pricing), sequential fetches (a waterfall: spans one after another), metadata, or rendering itself. Then you parallelize, cache with tags, or move the slow part into a Suspense hole.
