---
title: Route handlers
description: route.ts with Web Request and Response, caching rules per version, and when to use a handler instead of a Server Action.
minutes: 13
objectives:
  - Write route handlers for each HTTP method with typed params
  - Know when GET handlers are static or dynamic in 14, 15 and 16
  - Choose between route handlers, Server Actions and a separate backend
---

## Explain it like I'm 10

A route handler is a file named route.ts that answers web requests directly, like a small API. You write functions named after the request method, such as GET or POST, using the standard web Request and Response objects. You use them for things like webhooks or public APIs, where a Server Action is not the right fit.

Think of a shop's back door for deliveries. Customers come through the front (pages), but suppliers knock at the back door with a specific delivery note (request method).

Example: app/api/hello/route.ts exports GET that returns Response.json({ msg: "hi" }). Visiting /api/hello returns that JSON. A POST to it gets "method not allowed" unless you add POST.

**Words to know**
- **Route handler**: route.ts exporting HTTP method functions.
- **HTTP method**: GET, POST, PUT, DELETE and so on.
- **Request / Response**: the standard web objects for incoming and outgoing data.
- **Webhook**: a request another service sends you when something happens.
- **Caching per version**: GET handlers were cached by default in 14 but not in 15 and later.

## Basics

```ts
// app/api/products/[id]/route.ts
import { NextRequest } from "next/server";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/products/[id]">) {
  const { id } = await ctx.params;                 // a Promise since 15
  const q = req.nextUrl.searchParams.get("fields");
  const p = await db.product.find(id);
  if (!p) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(p, { headers: { "Cache-Control": "public, s-maxage=60" } });
}
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/products/[id]">) { /* ... */ }
```

- Supported: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` (auto-implemented if missing, returning `Allow`). Unsupported methods get **405**.
- Uses Web `Request`/`Response`; `NextRequest` adds `nextUrl` and `cookies`.
- Cannot coexist with `page.tsx` in the same segment.
- Streaming responses (`ReadableStream`, SSE, AI token streams) work.

## Caching per version

| Version | GET handler default |
|---|---|
| 14 | static (prerendered at build) unless it reads the request or uses dynamic APIs |
| **15** | **dynamic** by default; opt in with `export const dynamic = "force-static"` |
| 16 + Cache Components | GET handlers follow the page prerendering model: use `use cache` in helpers; request access makes them run per request |

Non-GET methods are never cached.

## When to use what

| Use case | Choice |
|---|---|
| Form or button mutation from your own UI | Server Action |
| Public API, mobile app, third-party webhook, OAuth callback | Route handler |
| Read data for your own pages | Server Component directly (no HTTP hop) |
| File download, RSS, sitemap-like dynamic files | Route handler (or metadata file conventions) |
| Heavy domain logic shared with other services | Separate backend (e.g. Spring Boot); Next acts as BFF |

Anti-pattern: Server Component calling `fetch("http://localhost:3000/api/x")` for its own route handler. It
adds an HTTP hop, fails at build time (no server running), and loses types. Call the function directly.

## Simulation: a tiny method dispatcher

```typescript run
type Handler = (req: { method: string; url: string }) => { status: number; body?: unknown; headers?: Record<string, string> };
const module_: Record<string, Handler> = {
  GET: () => ({ status: 200, body: { id: 1 } }),
  POST: () => ({ status: 201, body: { created: true } }),
};
function dispatch(mod: Record<string, Handler>, req: { method: string; url: string }) {
  const h = mod[req.method];
  if (h) return h(req);
  const allow = Object.keys(mod).concat(mod.HEAD ? [] : ["HEAD"], "OPTIONS").sort().join(", ");
  if (req.method === "HEAD" && mod.GET) return { status: mod.GET(req).status };
  if (req.method === "OPTIONS") return { status: 204, headers: { Allow: allow } };
  return { status: 405, headers: { Allow: allow } };
}
for (const m of ["GET", "POST", "HEAD", "OPTIONS", "PUT"]) console.log(m, JSON.stringify(dispatch(module_, { method: m, url: "/api/x" })));
```

Simplification: HEAD/OPTIONS handling is modelled from the documented behaviour, not Next's source.

## Exercise: verify a webhook signature

A CMS sends `body` and header `sig = hash(secret + body)`. Implement `handle(body, sig)` returning
`401` when the signature mismatches, `400` when the body is not JSON with a string `slug`, else `200` and
push `post-<slug>` into `revalidated`. Use the provided toy `hash`.

```typescript exercise id=webhook
const SECRET = "s3cr3t";
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16);
const revalidated: string[] = [];
function handle(body: string, sig: string): number {
  // TODO
  return 200;
}
const good = JSON.stringify({ slug: "hello" });
console.log(handle(good, "bad"));
console.log(handle("not json", hash(SECRET + "not json")));
console.log(handle(good, hash(SECRET + good)));
console.log(revalidated.join(","));
```

```text expect id=webhook
401
400
200
post-hello
```

```typescript solution id=webhook
const SECRET = "s3cr3t";
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16);
const revalidated: string[] = [];
function handle(body: string, sig: string): number {
  if (hash(SECRET + body) !== sig) return 401;
  let slug: unknown;
  try { slug = JSON.parse(body).slug; } catch { return 400; }
  if (typeof slug !== "string") return 400;
  revalidated.push(`post-${slug}`);
  return 200;
}
const good = JSON.stringify({ slug: "hello" });
console.log(handle(good, "bad"));
console.log(handle("not json", hash(SECRET + "not json")));
console.log(handle(good, hash(SECRET + good)));
console.log(revalidated.join(","));
```

## Interview check

**Q: Are GET route handlers cached?**
> 14: yes, static by default. 15 and 16 (previous model): dynamic by default, opt in with `dynamic = "force-static"` or revalidate. With Cache Components, GET handlers follow the prerendering model; cache helpers with `use cache`.

**Q: Route handler vs Server Action?**
> Server Actions for mutations from your own React UI (typed, progressive enhancement, automatic revalidation of the page). Route handlers for HTTP APIs consumed by others: webhooks, mobile, OAuth callbacks, files.

**Q: Why not fetch your own route handler from a Server Component?**
> Unnecessary network hop, no server at build time, and lost types. Import and call the underlying function.

**Q: What does a missing method return?**
> 405 Method Not Allowed; OPTIONS is auto-implemented with an `Allow` header.

**Q: How do you stream from a route handler?**
> Return a `Response` with a `ReadableStream` body (e.g. SSE with `text/event-stream`); ensure proxies do not buffer.
