---
title: "Testing Next.js: units, Server Components, actions and handlers"
description: The test pyramid for the App Router, unit tests for sync and async Server Components, Server Actions and route handlers, and how to mock fetch, next/cache, next/headers and server-only.
minutes: 18
objectives:
  - Choose the right test layer for each kind of Next.js code
  - Unit test Server Components, Server Actions, route handlers and proxy with Vitest
  - Mock fetch, the Next cache APIs, request APIs and server-only correctly
---

## Explain it like I'm 10

Testing a Next.js app means checking small pieces on their own and the whole thing working together. Most tests should be fast unit tests. Server Actions, route handlers and simple (non-async) server components are just functions, so you can call them in tests, but you must replace Next.js features that only exist inside a running server, like reading cookies or the cache. Async server components are not supported by these test renderers, so they are covered by end-to-end tests.

Think of testing a car's parts on a workbench. You can test the engine without the whole car, but you need a fake fuel line to plug in.

Example: call a route handler's GET with a test Request and check the Response is 200 with { ok: true }. Mock next/headers so cookies() returns a fake session.

**Words to know**
- **Unit test**: tests one function or component alone.
- **Test pyramid**: many unit tests, fewer integration, fewest end-to-end.
- **Mock**: a fake replacement for a real dependency.
- **next/headers / next/cache**: Next.js modules that need mocking in tests.
- **Async Server Component**: a component that is an async function returning JSX.

## The test pyramid for the App Router

| Code | Tool | Notes |
|---|---|---|
| pure functions, DAL, validation schemas | Vitest / Jest | fast; mock the DB or use a test container (Testcontainers Postgres) |
| Client Components | Vitest/Jest + React Testing Library + jsdom | `next/jest` configures SWC, CSS/image/font mocks and env loading; Vitest needs `@vitejs/plugin-react` and `vite-tsconfig-paths` |
| **synchronous** Server Components | RTL works: they are functions returning JSX | officially supported for unit tests |
| **async** Server Components | **not supported** by the Vitest/Jest renderers (official docs: use E2E) | test their data functions; optionally the "await the component" workaround below; cover rendering with Playwright |
| Server Actions | call the function directly with a `FormData`; mock `next/cache`, `next/navigation`, `next/headers` | assert auth, validation, returned state and revalidation calls |
| route handlers | call `GET(new NextRequest(url), { params: Promise.resolve({...}) })`, assert the `Response` | |
| proxy | `next/experimental/testing/server` (15.1+): `unstable_doesProxyMatch`, `isRewrite`, `getRewrittenUrl`, `getRedirectUrl` | |
| full flows, streaming, caching, proxy in context | **Playwright** against `next build && next start` | next lesson |

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
export default defineConfig({ plugins: [tsconfigPaths(), react()], test: { environment: "jsdom", setupFiles: ["./vitest.setup.ts"] } });
```

## What is different when Next is not running

Unit tests import your modules **without the Next.js server, compiler and React server runtime**. Know what that
changes, because this is what interviewers probe:

| Thing | In `next start` | In Vitest/Jest |
|---|---|---|
| `import "server-only"` | resolves to an empty module (the `react-server` export condition) | resolves to the **throwing** module: "This module cannot be imported from a Client Component module". Mock it: `vi.mock("server-only", () => ({}))` |
| `"use cache"`, `"use server"` | compiled by Next | just a string expression: the function runs **uncached**, as a plain function |
| `fetch(url, { next: { revalidate, tags } })` | Next's patched fetch caches and tags | plain `fetch`; `next` options are ignored, so assert on the arguments, not on caching |
| `React.cache(fn)` | memoized per server request | outside a server render it does not memoize; do not test dedup in units |
| `cookies()`, `headers()`, `draftMode()` | read the current request | throw "called outside a request scope": mock `next/headers` |
| `redirect()`, `notFound()` | throw control-flow errors handled by Next | throw errors your test sees; mock them or assert the throw |

## Server Components

```tsx
// sync Server Component: plain RTL
import { render, screen } from "@testing-library/react";
it("renders the title", () => {
  render(<ProductCard product={{ id: "1", name: "Pen", price: "2.50" }} />);
  expect(screen.getByRole("heading", { name: "Pen" })).toBeInTheDocument();
});

// async Server Component: the common workaround (not officially supported)
vi.mock("@/lib/data", () => ({ getProduct: vi.fn(async () => ({ id: "1", name: "Pen" })) }));
it("renders product page", async () => {
  const ui = await ProductPage({ params: Promise.resolve({ id: "1" }) });   // call it like a function
  render(ui);
  expect(screen.getByText("Pen")).toBeInTheDocument();
});
```

The workaround breaks as soon as the tree contains **nested** async components, Suspense streaming or
`use cache`, because RTL renders with the client React build, which cannot render async components. That is why
the docs recommend E2E for async Server Components. A good split is to keep async components thin (fetch, then
render a sync presentational component), unit test the sync part and the data function, and E2E the page.

## Server Actions

```ts
// actions.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`); }) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => ({ value: "tok" }) })) }));
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { post: { create: vi.fn(async () => ({ id: 7 })) } } }));

import { createPost } from "./actions";
import { auth } from "@/lib/auth";
import { updateTag } from "next/cache";

describe("createPost", () => {
  beforeEach(() => vi.clearAllMocks());
  it("rejects anonymous users", async () => {
    vi.mocked(auth).mockResolvedValue(null);
    expect(await createPost({ error: null }, new FormData())).toEqual({ error: "Sign in" });
  });
  it("validates, revalidates and redirects", async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: "u1" } } as never);
    const fd = new FormData(); fd.set("title", "Hello"); fd.set("body", "x");
    await expect(createPost({ error: null }, fd)).rejects.toThrow("REDIRECT:/posts/7");
    expect(updateTag).toHaveBeenCalledWith("posts");
  });
});
```

Also test the **security** contract: an action called with a forged `FormData` (extra fields, wrong types, someone
else's id) must be rejected. That is the test that proves "every action is a public endpoint" is handled.

## Route handlers

```ts
import { NextRequest } from "next/server";
import { GET } from "@/app/api/products/[id]/route";
vi.mock("@/lib/db", () => ({ db: { product: { find: vi.fn(async (id: string) => (id === "1" ? { id, name: "Pen" } : null)) } } }));

it("returns 404 for unknown ids", async () => {
  const res = await GET(new NextRequest("http://test/api/products/9"), { params: Promise.resolve({ id: "9" }) });
  expect(res.status).toBe(404);
});
it("sets cache headers", async () => {
  const res = await GET(new NextRequest("http://test/api/products/1"), { params: Promise.resolve({ id: "1" }) });
  expect(res.headers.get("cache-control")).toBe("public, s-maxage=60");
  expect(await res.json()).toEqual({ id: "1", name: "Pen" });
});
```

Handlers take Web `Request`/`Response` objects, so no HTTP server is needed. Remember `params` is a Promise since 15.

## Mocking fetch and the cache

- **MSW** (`msw/node`, `setupServer(http.get(url, () => HttpResponse.json(...)))`) intercepts `fetch` at the network layer: the most realistic option for data functions, and the same handlers can be reused in Storybook and the browser.
- `vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(data)))` for one-off cases. Assert the **init** you pass: `expect(fetch).toHaveBeenCalledWith(url, expect.objectContaining({ next: { tags: ["product-1"] } }))`. That is how you unit test cache configuration, since nothing caches in the test.
- Mock `next/cache` (`revalidateTag`, `updateTag`, `revalidatePath`, `refresh`, `cacheTag`, `cacheLife`) with `vi.fn()` and assert calls with the exact tag and profile, e.g. `revalidateTag("post-hello", "max")`.
- To test real caching behaviour (hit, stale, tag invalidation across pods), use E2E against a production build, or test your custom **cache handler** class directly as a unit: it is plain code with `get`/`set`/`revalidateTag`.

## Proxy

```ts
import { unstable_doesProxyMatch, isRewrite, getRewrittenUrl, getRedirectUrl } from "next/experimental/testing/server";
import { proxy, config } from "@/proxy";
import nextConfig from "@/next.config";
expect(unstable_doesProxyMatch({ config, nextConfig, url: "/_next/static/x.js" })).toBe(false);
const res = await proxy(new NextRequest("https://site.test/dashboard"));
expect(getRedirectUrl(res)).toBe("https://site.test/login?next=%2Fdashboard");
```

## Simulation: a tiny test runner with mocks

The cell implements a minimal `vi.fn`, mocks for `next/cache` and `redirect`, and runs three tests against an
action, the way Vitest would.

```typescript run
type Fn = ((...a: any[]) => any) & { calls: any[][] };
function fn(impl: (...a: any[]) => any = () => undefined): Fn {
  const f = ((...a: any[]) => { f.calls.push(a); return impl(...a); }) as Fn;
  f.calls = [];
  return f;
}
const nextCache = { updateTag: fn() };
const navigation = { redirect: fn((url: string) => { throw new Error(`REDIRECT:${url}`); }) };
let session: { id: string } | null = { id: "u1" };

async function createPost(fd: Map<string, string>) {
  if (!session) return { error: "Sign in" };
  const title = fd.get("title") ?? "";
  if (title.length < 3) return { error: "title too short" };
  nextCache.updateTag("posts");
  navigation.redirect("/posts/7");
}
const tests: [string, () => Promise<void>][] = [
  ["rejects short title", async () => {
    const r = await createPost(new Map([["title", "hi"]]));
    if (r?.error !== "title too short") throw new Error("expected validation error");
  }],
  ["revalidates then redirects", async () => {
    try { await createPost(new Map([["title", "Hello"]])); throw new Error("expected redirect"); }
    catch (e) { if ((e as Error).message !== "REDIRECT:/posts/7") throw e; }
    if (JSON.stringify(nextCache.updateTag.calls) !== '[["posts"]]') throw new Error("updateTag not called once with posts");
  }],
  ["requires auth", async () => {
    session = null;
    const r = await createPost(new Map([["title", "Hello"]]));
    if (r?.error !== "Sign in") throw new Error("expected auth error");
  }],
];
for (const [name, t] of tests) {
  try { await t(); console.log("PASS", name); } catch (e) { console.log("FAIL", name, (e as Error).message); }
}
```

## Exercise: pick the layer

Return the best test layer: `"unit"`, `"component"` or `"e2e"`.

```typescript exercise id=test-layer
function layer(subject: string): string {
  // TODO: async-server-component, client-form, zod-schema, server-action, streaming-fallback, proxy-redirect-flow, sync-server-component, route-handler
  return "unit";
}
for (const s of ["async-server-component", "client-form", "zod-schema", "server-action", "streaming-fallback", "proxy-redirect-flow", "sync-server-component", "route-handler"]) console.log(s, layer(s));
```

```text expect id=test-layer
async-server-component e2e
client-form component
zod-schema unit
server-action unit
streaming-fallback e2e
proxy-redirect-flow e2e
sync-server-component component
route-handler unit
```

```typescript solution id=test-layer
function layer(subject: string): string {
  const m: Record<string, string> = {
    "async-server-component": "e2e", "client-form": "component", "zod-schema": "unit",
    "server-action": "unit", "streaming-fallback": "e2e", "proxy-redirect-flow": "e2e",
    "sync-server-component": "component", "route-handler": "unit",
  };
  return m[subject] ?? "unit";
}
for (const s of ["async-server-component", "client-form", "zod-schema", "server-action", "streaming-fallback", "proxy-redirect-flow", "sync-server-component", "route-handler"]) console.log(s, layer(s));
```

## Exercise: test a route handler with a mocked fetch

Real handlers take a Web `Request` and return a `Response`; to keep the cell runnable everywhere, `Res` below is a
minimal stand-in with `status` and `json()`. `makeGet(fetchImpl)` returns a handler `GET(req, ctx)` that awaits
`ctx.params`, fetches `https://api.test/products/<id>` with `{ next: { tags: ["product-<id>"] } }`, returns
`Res.json({ error: "not found" }, 404)` when the upstream status is 404, otherwise `Res.json(<upstream JSON>, 200)`.
The test code records fetch calls with a mock; complete `makeGet` so the printed results match.

```typescript exercise id=handler-mock-fetch
class Res {
  constructor(public status: number, private body: string) {}
  static json(v: unknown, status = 200) { return new Res(status, JSON.stringify(v)); }
  async json() { return JSON.parse(this.body); }
}
type Init = { next?: { tags?: string[] } };
function makeGet(fetchImpl: (url: string, init: Init) => Promise<Res>) {
  return async function GET(req: { url: string }, ctx: { params: Promise<{ id: string }> }): Promise<Res> {
    // TODO
    return new Res(500, "null");
  };
}
const calls: [string, Init][] = [];
const mockFetch = async (url: string, init: Init) => {
  calls.push([url, init]);
  return url.endsWith("/1") ? Res.json({ id: "1", name: "Pen" }) : new Res(404, "null");
};
const GET = makeGet(mockFetch);
const ok = await GET({ url: "http://t/api/products/1" }, { params: Promise.resolve({ id: "1" }) });
const missing = await GET({ url: "http://t/api/products/9" }, { params: Promise.resolve({ id: "9" }) });
console.log(ok.status, JSON.stringify(await ok.json()));
console.log(missing.status, JSON.stringify(await missing.json()));
console.log(JSON.stringify(calls));
```

```text expect id=handler-mock-fetch
200 {"id":"1","name":"Pen"}
404 {"error":"not found"}
[["https://api.test/products/1",{"next":{"tags":["product-1"]}}],["https://api.test/products/9",{"next":{"tags":["product-9"]}}]]
```

```typescript solution id=handler-mock-fetch
class Res {
  constructor(public status: number, private body: string) {}
  static json(v: unknown, status = 200) { return new Res(status, JSON.stringify(v)); }
  async json() { return JSON.parse(this.body); }
}
type Init = { next?: { tags?: string[] } };
function makeGet(fetchImpl: (url: string, init: Init) => Promise<Res>) {
  return async function GET(req: { url: string }, ctx: { params: Promise<{ id: string }> }): Promise<Res> {
    const { id } = await ctx.params;
    const r = await fetchImpl(`https://api.test/products/${id}`, { next: { tags: [`product-${id}`] } });
    if (r.status === 404) return Res.json({ error: "not found" }, 404);
    return Res.json(await r.json(), 200);
  };
}
const calls: [string, Init][] = [];
const mockFetch = async (url: string, init: Init) => {
  calls.push([url, init]);
  return url.endsWith("/1") ? Res.json({ id: "1", name: "Pen" }) : new Res(404, "null");
};
const GET = makeGet(mockFetch);
const ok = await GET({ url: "http://t/api/products/1" }, { params: Promise.resolve({ id: "1" }) });
const missing = await GET({ url: "http://t/api/products/9" }, { params: Promise.resolve({ id: "9" }) });
console.log(ok.status, JSON.stringify(await ok.json()));
console.log(missing.status, JSON.stringify(await missing.json()));
console.log(JSON.stringify(calls));
```

## Interview check

**Q: How do you test an async Server Component?**
> The official answer: Vitest and Jest renderers do not support async Server Components, so cover them with E2E (Playwright) against a production build and unit test the data functions they call. For simple leaf cases you can `await Page(props)` and render the result with RTL, but that breaks with nested async components, Suspense or `use cache`. Keep async components thin over sync presentational ones.

**Q: Your Vitest run fails with "This module cannot be imported from a Client Component module". Why?**
> A module under test imports `server-only`. Outside Next's `react-server` condition the package resolves to the throwing entry. Mock it (`vi.mock("server-only", () => ({}))`) or alias it in the Vitest config.

**Q: How do you unit test a Server Action?**
> Import and call it with a `FormData` or args, mocking `next/cache`, `next/navigation` (`redirect` throws), `next/headers` and the auth/DB layer; assert the returned state, that unauthorised and forged inputs are rejected, and the exact revalidation calls (`updateTag("posts")`).

**Q: How do you test caching configuration if nothing caches in a unit test?**
> Assert the inputs: the `fetch` init (`next.tags`, `revalidate`) and the `cacheTag`/`revalidateTag` calls with exact tags and profiles. Test the custom cache handler class directly. Verify actual cache behaviour end to end against `next start`.

**Q: How do you test a route handler?**
> Import `GET`/`POST` and call them with a `NextRequest` and a `{ params: Promise.resolve(...) }` context, mocking upstream `fetch` (MSW or a spy) and the DB; assert status, headers and JSON. No HTTP server is needed because handlers use Web Request/Response.
