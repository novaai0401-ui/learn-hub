---
title: Proxy (formerly middleware) and Edge vs Node
description: The request interceptor renamed to proxy in Next 16, matchers, what belongs there, and the Edge vs Node runtime trade-off.
minutes: 15
objectives:
  - Write a proxy.ts with matcher, redirect, rewrite and header logic
  - Explain the 16 rename and the runtime change
  - Compare the Edge and Node.js runtimes and pick one
---

## Explain it like I'm 10

Proxy, called middleware before Next 16, is code that runs before a request reaches a page. It can redirect, rewrite or add headers, for example sending logged-out users to the login page. A matcher says which paths it runs on. Next.js code can run in the lightweight Edge runtime or the full Node.js runtime, each with trade-offs; in Next 16, proxy itself always runs on Node.js.

Think of a school gate guard. Before anyone reaches a classroom, the guard can say "go to reception first" or point you to a different room. The guard should be quick; long chats belong inside.

Example: a proxy matching /dashboard/:path* checks for a session cookie; if missing, it redirects to /login.

**Words to know**
- **Proxy (formerly middleware)**: code that intercepts requests before routing.
- **Matcher**: the path patterns the proxy runs on.
- **Redirect / rewrite**: send the browser elsewhere / serve another path without changing the URL.
- **Edge runtime**: a limited, fast-starting environment with web APIs only.
- **Node.js runtime**: the full Node environment with all its modules.

## The rename (Next 16)

| | `middleware.ts` (<= 15, deprecated in 16) | `proxy.ts` (16) |
|---|---|---|
| Export | `middleware` (or default) | `proxy` (or default) |
| Runtime | Edge by default; Node stable from **15.5** | **Node.js only**, not configurable |
| Config flags | `skipMiddlewareUrlNormalize` | `skipProxyUrlNormalize` |

Codemod: `npx @next/codemod@canary upgrade latest`. The rename signals intent: this is a **network
boundary in front of the app** for lightweight routing decisions, not a place for business logic.

```ts
// proxy.ts (project root or src/)
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const session = req.cookies.get("session")?.value;
  if (req.nextUrl.pathname.startsWith("/dashboard") && !session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  if (req.nextUrl.pathname === "/old-blog") return NextResponse.rewrite(new URL("/blog", req.url));
  const res = NextResponse.next();
  res.headers.set("x-request-id", crypto.randomUUID());
  return res;
}
export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
```

## What belongs in proxy

Good: redirects, rewrites (A/B buckets, multi-tenant hostnames, locale prefix), setting headers (CSP nonce),
**optimistic** auth checks from a cookie, bot blocking.

Bad: DB queries, slow fetches, full session validation, anything per-request expensive. It runs on **every
matched request including prefetches and static assets you forgot to exclude**. Real authorisation belongs
next to the data (Data Access Layer, Server Actions). CVE-2025-29927 (March 2025) let attackers skip
middleware with a crafted `x-middleware-subrequest` header on self-hosted versions before 12.3.5 / 13.5.9 /
14.2.25 / 15.2.3: a reminder that proxy is not your only line of defence.

Execution order (simplified): `headers` and `redirects` from `next.config` -> **proxy** -> `rewrites`
(beforeFiles) -> filesystem routes -> `rewrites` (afterFiles) -> dynamic routes -> `rewrites` (fallback).

## Edge vs Node.js runtime

| | Edge runtime | Node.js runtime |
|---|---|---|
| APIs | Web APIs only (fetch, Request, crypto.subtle, streams); no `fs`, no native addons, limited npm | full Node |
| Cold start | very fast (V8 isolates) | slower |
| Location | CDN edge, close to the user (on platforms that support it) | region / your pods |
| Limits | small bundle and CPU time limits on hosts | none beyond your pod |
| Status in 16.x | `runtime = "edge"` segment config is **deprecated**; not supported by Cache Components or proxy | default and recommended |

On Kubernetes/OpenShift there is no edge: everything runs in your Node pods anyway, so "edge" buys nothing
but restrictions. Edge was mainly valuable on Vercel-like platforms for geo-latency-sensitive, light work.

## Simulation: matcher

```typescript run
// Next compiles matcher strings (path-to-regexp style) into regexes; here we use the regex form directly.
const matcher = /^\/((?!api|_next\/static|_next\/image|favicon\.ico).*)$/;
const paths = ["/", "/dashboard", "/api/users", "/_next/static/chunk.js", "/_next/image?url=x", "/favicon.ico", "/apiary"];
for (const p of paths) console.log(p.padEnd(24), matcher.test(p.split("?")[0]) ? "proxy runs" : "skipped");
```

Note `/apiary` is skipped too: the negative lookahead `(?!api)` matches any path **starting** with `api`.
Write `api/` or `api(?:/|$)` when you mean the folder.

## Exercise: proxy decision

Implement `decide(path, cookie)` returning `"redirect /login?next=<path>"` for `/dashboard...` without a
session cookie, `"rewrite /<locale><path>"` for paths with no locale prefix (supported: `en`, `de`; default `en`;
use the `lang` cookie if supported), otherwise `"next"`. Auth runs first.

```typescript exercise id=proxy-decide
const LOCALES = ["en", "de"];
function decide(path: string, cookies: Record<string, string>): string {
  // TODO
  return "next";
}
console.log(decide("/dashboard", {}));
console.log(decide("/pricing", { lang: "de" }));
console.log(decide("/pricing", { lang: "fr" }));
console.log(decide("/de/pricing", {}));
console.log(decide("/dashboard/x", { session: "1", lang: "de" }));
```

```text expect id=proxy-decide
redirect /login?next=/dashboard
rewrite /de/pricing
rewrite /en/pricing
next
rewrite /de/dashboard/x
```

```typescript solution id=proxy-decide
const LOCALES = ["en", "de"];
function decide(path: string, cookies: Record<string, string>): string {
  if (path.startsWith("/dashboard") && !cookies.session) return `redirect /login?next=${path}`;
  const first = path.split("/")[1];
  if (LOCALES.includes(first)) return "next";
  const loc = LOCALES.includes(cookies.lang) ? cookies.lang : "en";
  return `rewrite /${loc}${path}`;
}
console.log(decide("/dashboard", {}));
console.log(decide("/pricing", { lang: "de" }));
console.log(decide("/pricing", { lang: "fr" }));
console.log(decide("/de/pricing", {}));
console.log(decide("/dashboard/x", { session: "1", lang: "de" }));
```

## Interview check

**Q: What happened to middleware in Next 16?**
> Deprecated and renamed to `proxy.ts` with an exported `proxy` function. Proxy runs on the Node.js runtime only; keep `middleware.ts` temporarily if you depend on the Edge runtime.

**Q: Redirect vs rewrite?**
> A redirect sends a 307/308 to the browser, which changes the URL and makes a new request. A rewrite serves a different route internally while the URL stays the same.

**Q: Is checking a cookie in proxy sufficient auth?**
> No. It is an optimistic, cheap gate for UX. Verify the session and authorise at the data access layer and in every Server Action and route handler; proxy can be misconfigured (matchers) or bypassed (CVE-2025-29927).

**Q: Why exclude `_next/static` in the matcher?**
> Proxy runs per matched request; running it for every JS chunk and image wastes CPU and latency and can break asset caching.

**Q: Edge or Node on OpenShift?**
> Node. There is no edge network in your cluster; Edge only adds API restrictions. In 16.x the Edge segment config is deprecated anyway.
