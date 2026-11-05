---
title: End-to-end testing the App Router with Playwright
description: Running Playwright against a production build, testing streaming, Server Actions, caching and proxy, and mocking server-side fetch with Next's test mode.
minutes: 16
objectives:
  - Configure Playwright to build and start Next.js and run in CI
  - Write E2E tests for streaming, Server Actions, revalidation and auth redirects
  - Explain why page.route cannot mock Server Component fetches and what to use instead
---

## Explain it like I'm 10

End-to-end tests run a real browser against your app and click through it like a user. Playwright is a popular tool for this. With Next.js you test against a production build, and check things like streaming, form actions, caching and redirects. You can also fake responses that the server fetches from other services.

Think of a mystery shopper who walks into the shop, picks items, pays, and reports whether everything worked, rather than testing each till on its own.

Example: a test opens /p/42, checks the product heading "Pen" and the "Loading reviews" placeholder are visible, then waits until the reviews list streams in, instead of sleeping for a fixed 2 seconds. Another test visits /dashboard logged out and expects to land on /login.

**Words to know**
- **End-to-end (E2E) test**: a test of the whole app through a real browser.
- **Playwright**: a browser automation and testing tool.
- **Production build**: the optimised build, which behaves differently from dev.
- **Auto-waiting / polling**: retrying a check until it passes or times out.
- **Server-side fetch mocking**: faking requests made by the Next.js server, via test mode.

## Configuration

```ts
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  webServer: {
    command: "npm run build && npm run start",    // production build: caching, prerendering, prefetch, streaming as in prod
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }, { name: "mobile", use: { ...devices["Pixel 7"] } }],
});
```

Why `next start` and not `next dev`: dev renders on demand with no prerendering, different caching and **no
prefetching**, and compiles routes lazily (slow first hits, timeouts). Bugs about stale caches, static/dynamic
classification, prefetch and streaming only reproduce in a production build. In CI (Tekton/Harness) build once,
then run Playwright against that build, or against a deployed preview/staging URL with `baseURL` from an env var.

## What to test end to end

```ts
// e2e/product.spec.ts
import { test, expect } from "@playwright/test";

test("streams reviews after the shell", async ({ page }) => {
  await page.goto("/p/42");
  await expect(page.getByRole("heading", { name: "Pen" })).toBeVisible();       // in the shell
  await expect(page.getByText("Loading reviews")).toBeVisible();                   // Suspense fallback
  await expect(page.getByRole("list", { name: "Reviews" })).toBeVisible();        // streamed in later
  await expect(page.getByText("Loading reviews")).toBeHidden();
});

test("unauthenticated users are redirected by proxy", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
});

test("Server Action creates a post and the list shows it (read-your-writes)", async ({ page }) => {
  await page.goto("/posts/new");
  await page.getByLabel("Title").fill("Hello e2e");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/posts\/\d+/);
  await page.goto("/posts");
  await expect(page.getByRole("link", { name: "Hello e2e" })).toBeVisible();      // proves updateTag ran
});

test("form works before hydration (progressive enhancement)", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/search");
  await page.getByRole("searchbox").fill("pen");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/results for pen/i)).toBeVisible();
});
```

Other high-value E2E checks: a hydration-error guard (collect `console` errors and fail on "Hydration failed"),
`notFound()` returns a real 404 (`const res = await page.goto("/p/unknown"); expect(res?.status()).toBe(404)`),
security headers and CSP present on responses, and cache headers on static routes (`x-nextjs-cache`).

Authentication: log in once in a `setup` project and save `storageState` to a file that other projects reuse,
instead of logging in in every test. Use test users from fixtures, never real credentials.

## Mocking: browser vs server requests

`page.route("**/api/**", ...)` intercepts requests **the browser** makes. A Server Component's `fetch` runs in the
Next.js server process, so `page.route` never sees it. Options:

| Need | Approach |
|---|---|
| deterministic upstream data for server fetches | point the server at a mock upstream (env var `CATALOG_URL` -> a WireMock/MSW server, or a seeded test DB) |
| per-test control of server fetches | Next's experimental test mode: `experimental.testProxy: true` in `next.config`, then `import { test, expect } from "next/experimental/testmode/playwright"` and `next.onFetch((request) => ...)` to answer or abort server-side fetches per test |
| client-side fetches (SWR, TanStack Query) | `page.route` |

```ts
// with experimental.testProxy: true
import { test, expect } from "next/experimental/testmode/playwright";
test("shows out-of-stock badge", async ({ page, next }) => {
  next.onFetch((request) => {
    if (request.url === "https://inventory.test/42") return new Response(JSON.stringify({ stock: 0 }));
    return "abort";
  });
  await page.goto("/p/42");
  await expect(page.getByText("Out of stock")).toBeVisible();
});
```

## Testing caching and revalidation

Cache bugs are the most common production Next.js incidents, so test them on purpose:

1. Load a static or ISR page and record a version marker (e.g. a `data-version` attribute rendered from the CMS).
2. Trigger the change through the real entry point: the CMS webhook route (`request.post("/api/revalidate", { headers: { "x-secret": ... } })`) or a Server Action.
3. Assert: with `revalidateTag(tag, "max")` the **first** reload may still show the old version (stale-while-revalidate) and a later one shows the new version. Use `expect.poll` or `toPass` with a timeout instead of fixed sleeps.
4. On a multi-replica staging environment, repeat the reload several times so different pods answer; all must converge (shared cache handler working).

## Simulation: why polling, not sleeping

The cell models stale-while-revalidate after a webhook: the first request after `revalidateTag(..., "max")` returns
stale content and triggers regeneration that completes after a few ticks. A test that asserts once right after the
webhook is flaky; polling until the expected state appears is deterministic.

```typescript run
function makeSite(regenTicks: number) {
  let version = 1, staleMarked = false, regenDoneAt: number | null = null, tick = 0;
  return {
    webhook() { staleMarked = true; },
    get() {
      tick++;
      if (regenDoneAt !== null && tick >= regenDoneAt) { version = 2; regenDoneAt = null; }
      if (staleMarked && regenDoneAt === null) { staleMarked = false; regenDoneAt = tick + regenTicks; }
      return `v${version}`;
    },
  };
}
async function poll(fn: () => string, want: string, max: number) {
  const seen: string[] = [];
  for (let i = 0; i < max; i++) { const v = fn(); seen.push(v); if (v === want) return `passed after ${i + 1} tries: ${seen.join(" ")}`; }
  return `timed out: ${seen.join(" ")}`;
}
const a = makeSite(2); a.webhook();
console.log("assert once:", a.get() === "v2" ? "pass" : "FAIL (stale-while-revalidate served v1)");
const b = makeSite(2); b.webhook();
console.log("poll:", await poll(() => b.get(), "v2", 10));
```

## Exercise: where can this request be mocked?

`mockWith(req)` receives `{ from: "browser" | "server", testProxy: boolean }` and returns `"page.route"` for browser
requests, `"next.onFetch"` for server requests when `testProxy` is on, and `"mock upstream"` otherwise.
`targetFor(ci)` returns the webServer command: `"next build && next start"` in all cases (CI or local).

```typescript exercise id=e2e-mocking
function mockWith(r: { from: "browser" | "server"; testProxy: boolean }): string {
  // TODO
  return "";
}
function targetFor(ci: boolean): string {
  // TODO
  return "next dev";
}
console.log(mockWith({ from: "browser", testProxy: false }));
console.log(mockWith({ from: "server", testProxy: true }));
console.log(mockWith({ from: "server", testProxy: false }));
console.log(mockWith({ from: "browser", testProxy: true }));
console.log(targetFor(true), "|", targetFor(false));
```

```text expect id=e2e-mocking
page.route
next.onFetch
mock upstream
page.route
next build && next start | next build && next start
```

```typescript solution id=e2e-mocking
function mockWith(r: { from: "browser" | "server"; testProxy: boolean }): string {
  if (r.from === "browser") return "page.route";
  return r.testProxy ? "next.onFetch" : "mock upstream";
}
function targetFor(ci: boolean): string {
  return "next build && next start";
}
console.log(mockWith({ from: "browser", testProxy: false }));
console.log(mockWith({ from: "server", testProxy: true }));
console.log(mockWith({ from: "server", testProxy: false }));
console.log(mockWith({ from: "browser", testProxy: true }));
console.log(targetFor(true), "|", targetFor(false));
```

## Exercise: assert a streaming order

`checkStream(events)` receives the order in which a test observed UI states, like `["shell", "fallback:reviews",
"content:reviews"]`. Return `"ok"` when the shell came first and every `content:X` was preceded by its
`fallback:X`; otherwise return the first problem: `"shell not first"` or `"content:X without fallback"`.

```typescript exercise id=stream-order
function checkStream(events: string[]): string {
  // TODO
  return "ok";
}
console.log(checkStream(["shell", "fallback:reviews", "fallback:recs", "content:recs", "content:reviews"]));
console.log(checkStream(["fallback:reviews", "shell", "content:reviews"]));
console.log(checkStream(["shell", "content:price"]));
```

```text expect id=stream-order
ok
shell not first
content:price without fallback
```

```typescript solution id=stream-order
function checkStream(events: string[]): string {
  if (events[0] !== "shell") return "shell not first";
  const seen = new Set<string>();
  for (const e of events.slice(1)) {
    const [kind, name] = e.split(":");
    if (kind === "fallback") seen.add(name);
    if (kind === "content" && !seen.has(name)) return `${e} without fallback`;
  }
  return "ok";
}
console.log(checkStream(["shell", "fallback:reviews", "fallback:recs", "content:recs", "content:reviews"]));
console.log(checkStream(["fallback:reviews", "shell", "content:reviews"]));
console.log(checkStream(["shell", "content:price"]));
```

## Interview check

**Q: Why run Playwright against `next build && next start`?**
> Dev mode renders on demand, skips prerendering, prefetching and most caching, and compiles lazily. Caching, static/dynamic behaviour, prefetch and streaming only match production in a production build.

**Q: Your E2E test mocks `/api/products` with `page.route` but the page still shows real data. Why?**
> The data is fetched by a Server Component on the server, not by the browser. Mock the upstream the server calls (env-configured mock server or seeded DB) or use Next's experimental test mode (`testProxy` + `next.onFetch`).

**Q: How do you test that revalidation works?**
> Trigger the real webhook or Server Action, then poll the page (`expect.poll` / `toPass`) until the new version appears, accepting one stale response with `revalidateTag(tag, "max")`; on staging with several pods, repeat requests to confirm all pods converge.

**Q: How do you test streaming?**
> Assert the shell content and the Suspense fallback are visible, then that the streamed content replaces the fallback, with auto-waiting assertions. Add a server delay in the mock upstream to make the order observable.

**Q: How do you keep an App Router E2E suite fast and stable?**
> Build once per pipeline, authenticate once with `storageState`, parallelise tests over isolated data, mock or seed upstreams, use role-based locators and auto-waiting assertions instead of sleeps, and keep the E2E layer for flows that units cannot cover.
