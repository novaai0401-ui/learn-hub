---
title: headers, redirects, rewrites and a nonce-based CSP
description: The next.config routing hooks, their order and matching rules, the security headers to send, and the proxy-generated CSP nonce with its cost.
minutes: 17
objectives:
  - Write headers, redirects and rewrites in next.config with has/missing conditions
  - State the order in which Next applies them relative to proxy and the filesystem
  - Set up a strict CSP with a per-request nonce and explain why it forces dynamic rendering
---

## Explain it like I'm 10

The next.config file can add headers to responses, redirect old addresses to new ones, and rewrite addresses to serve different content. They run in a fixed order. The lesson also covers security headers and a Content-Security-Policy that uses a fresh random value on each request, so only your own scripts run.

Think of a post office's rules. Redirect: "this address moved, go there". Rewrite: quietly delivering to a different box without telling you. Headers: stamps added to every parcel. A nonce is a secret password printed fresh on every single delivery, so only letters carrying today's exact password are accepted.

Example: a permanent redirect from /blog/:slug to /news/:slug answers with a 308. A CSP with nonce "abc123" means only script tags carrying nonce="abc123" may run on that response.

**Words to know**
- **Headers**: extra information sent with a response.
- **Redirect**: tells the browser to go to another URL.
- **Rewrite**: serves a different path while keeping the URL shown.
- **Security headers**: headers like HSTS and X-Content-Type-Options that harden a site.
- **CSP (Content-Security-Policy)**: a header limiting which scripts and resources may load.
- **Nonce**: a random one-time value allowing specific scripts; it makes pages dynamic.

## The three config hooks

All three are async functions in `next.config.ts` that return arrays of rules with `source` (path-to-regexp style:
`:slug`, `:path*`, `:path+`, regex groups), optional `has` / `missing` conditions on `header`, `cookie`, `host` or
`query`, and `basePath: false` / `locale: false` opt-outs. They are evaluated **at the routing layer**, before your
code, and work for static pages too (unlike proxy-only logic, they need no JS execution).

```ts
// next.config.ts
import type { NextConfig } from "next";
const config: NextConfig = {
  async redirects() {
    return [
      { source: "/blog/:slug", destination: "/news/:slug", permanent: true },           // 308
      { source: "/beta/:path*", destination: "/", permanent: false,                     // 307
        missing: [{ type: "cookie", key: "beta" }] },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", destination: "/landing-b", has: [{ type: "cookie", key: "ab", value: "b" }] }],
      afterFiles: [{ source: "/docs/:path*", destination: "https://docs.example.com/:path*" }],   // external proxy
      fallback: [{ source: "/:path*", destination: "https://legacy.example.com/:path*" }],       // strangler pattern
    };
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};
export default config;
```

| | Redirect | Rewrite |
|---|---|---|
| URL in the browser | changes | stays the same |
| Round trips | 2 (3xx then the new URL) | 1 (Next proxies or maps internally) |
| Status | `permanent: true` -> **308**, `false` -> **307**, or a custom `statusCode` | the destination's status |
| Use | moved content, canonical hosts, legacy URLs | A/B tests, multi-zones, proxying a legacy app, pretty URLs |

Why 307/308 instead of 302/301: browsers historically turned a redirected `POST` into a `GET`; 307 and 308
preserve the method.

When two `headers` entries match the same path and set the same key, the **last one wins**. You cannot override
`Cache-Control` for content-hashed immutable assets (`/_next/static`); Next sets
`public, max-age=31536000, immutable`.

## Order of evaluation

```text
1. headers            (next.config)
2. redirects          (next.config)
3. proxy.ts           (middleware.ts before 16)
4. beforeFiles rewrites
5. filesystem: public/, _next/static, pages and app routes
6. afterFiles rewrites            (first one that resolves to a page or file wins)
7. dynamic routes (/blog/[slug])
8. fallback rewrites              (before rendering 404)
```

Rule of thumb: **static rules in config, dynamic decisions in proxy**. Config rules are declarative, cacheable and
cheap; proxy is code that runs per request. Large redirect maps (thousands of legacy URLs) belong in proxy with a
lookup table (or an edge/CDN rule), not in `redirects()`.

## Security headers interviewers expect

```ts
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },  // HTTPS only, 2 years
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },            // legacy; CSP frame-ancestors supersedes it
];
```

Also: `poweredByHeader: false` removes `X-Powered-By: Next.js`.

## Content Security Policy with a nonce

A strict CSP blocks inline scripts. Next itself injects inline scripts (the RSC payload pushes, bootstrap), so it
needs to know which inline scripts are allowed. With a **nonce**:

1. **Proxy** generates a fresh random nonce per request, builds the CSP (`script-src 'self' 'nonce-<n>' 'strict-dynamic'`), sets it on the **request** headers (so the renderer sees it, plus an `x-nonce` header for your code) and on the **response**.
2. During server rendering Next **parses the CSP request header**, extracts the `'nonce-...'` value and adds it automatically to framework scripts, page bundles, its own inline scripts and styles, and `<Script>` components.
3. Your code can read it with `(await headers()).get("x-nonce")` for third-party `<Script nonce={nonce}>`.

```ts
// proxy.ts
import { NextResponse, type NextRequest } from "next/server";
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""};
    style-src 'self' 'nonce-${nonce}'; img-src 'self' blob: data:; font-src 'self'; object-src 'none';
    base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests;`.replace(/\s{2,}/g, " ").trim();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}
export const config = {
  matcher: [{
    source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
    missing: [{ type: "header", key: "next-router-prefetch" }, { type: "header", key: "purpose", value: "prefetch" }],
  }],
};
```

The trade-off that makes this a senior question: **a nonce must be unique per request, so every page that uses it
must be dynamically rendered** (a static HTML file cannot contain tomorrow's nonce). You lose static/ISR caching for
those pages; force it with `await connection()` where needed. Alternatives:

- **No nonce**: a CSP in `headers()` with `'unsafe-inline'` for scripts keeps pages static but is much weaker against XSS.
- **Hash-based CSP via Subresource Integrity** (`experimental.sri`): hashes of the JS files are computed at build and emitted as `integrity` attributes, so pages can stay static under a strict policy (experimental, App Router only, cannot cover scripts generated at runtime).
- `'unsafe-eval'` is needed **only in development** (React uses `eval` for debugging info), never in production.

Exclude prefetch requests and static assets from the CSP matcher, as above: they do not need a nonce, and
generating one there costs CPU on every prefetch.

## Simulation: the routing pipeline

```typescript run
type Rule = { source: RegExp; to: string; has?: (r: Req) => boolean };
type Req = { path: string; cookies: Record<string, string> };
const redirects: (Rule & { permanent: boolean })[] = [{ source: /^\/blog\/(.+)$/, to: "/news/$1", permanent: true }];
const beforeFiles: Rule[] = [{ source: /^\/$/, to: "/landing-b", has: (r) => r.cookies.ab === "b" }];
const files = new Set(["/", "/landing-b", "/news/hello", "/about"]);
const afterFiles: Rule[] = [{ source: /^\/docs\/(.*)$/, to: "https://docs.example.com/$1" }];
const fallback: Rule[] = [{ source: /^\/(.*)$/, to: "https://legacy.example.com/$1" }];

function apply(rules: Rule[], r: Req) {
  for (const x of rules) if (x.source.test(r.path) && (!x.has || x.has(r))) return r.path.replace(x.source, x.to);
  return null;
}
function route(r: Req): string {
  for (const x of redirects) if (x.source.test(r.path)) return `${x.permanent ? 308 : 307} -> ${r.path.replace(x.source, x.to)}`;
  const p = apply(beforeFiles, r) ?? r.path;
  if (files.has(p)) return `serve ${p}${p !== r.path ? " (rewritten, URL unchanged)" : ""}`;
  const a = apply(afterFiles, { ...r, path: p });
  if (a) return `proxy ${a}`;
  const f = apply(fallback, { ...r, path: p });
  return f ? `fallback proxy ${f}` : "404";
}
for (const r of [
  { path: "/blog/hello", cookies: {} }, { path: "/", cookies: { ab: "b" } }, { path: "/", cookies: {} },
  { path: "/docs/intro", cookies: {} }, { path: "/old-page", cookies: {} },
]) console.log(`${r.path} ${JSON.stringify(r.cookies)}`.padEnd(22), route(r));
```

Simplification: proxy and dynamic routes are left out, and `source` uses regexes instead of path-to-regexp.

## Exercise: build the CSP header

`csp(nonce, isDev)` returns the policy string: `default-src 'self'; script-src 'self' 'nonce-<n>' 'strict-dynamic'`
plus ` 'unsafe-eval'` only in dev, then `; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`.
`needsDynamic(usesNonce)` returns `"dynamic"` when the page uses a nonce, else `"can be static"`.

```typescript exercise id=csp-nonce
function csp(nonce: string, isDev: boolean): string {
  // TODO
  return "";
}
function needsDynamic(usesNonce: boolean): string {
  // TODO
  return "";
}
console.log(csp("abc123", false));
console.log(csp("xyz", true));
console.log(needsDynamic(true), "|", needsDynamic(false));
```

```text expect id=csp-nonce
default-src 'self'; script-src 'self' 'nonce-abc123' 'strict-dynamic'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
default-src 'self'; script-src 'self' 'nonce-xyz' 'strict-dynamic' 'unsafe-eval'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
dynamic | can be static
```

```typescript solution id=csp-nonce
function csp(nonce: string, isDev: boolean): string {
  return `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`;
}
function needsDynamic(usesNonce: boolean): string {
  return usesNonce ? "dynamic" : "can be static";
}
console.log(csp("abc123", false));
console.log(csp("xyz", true));
console.log(needsDynamic(true), "|", needsDynamic(false));
```

## Exercise: redirect or rewrite?

Return `"redirect 308"`, `"redirect 307"` or `"rewrite"` for each requirement.

```typescript exercise id=redirect-or-rewrite
function pick(req: string): string {
  // TODO: moved-permanently, ab-test, maintenance-window, proxy-legacy-app, canonical-host
  return "rewrite";
}
for (const r of ["moved-permanently", "ab-test", "maintenance-window", "proxy-legacy-app", "canonical-host"]) console.log(r, "->", pick(r));
```

```text expect id=redirect-or-rewrite
moved-permanently -> redirect 308
ab-test -> rewrite
maintenance-window -> redirect 307
proxy-legacy-app -> rewrite
canonical-host -> redirect 308
```

```typescript solution id=redirect-or-rewrite
function pick(req: string): string {
  const m: Record<string, string> = {
    "moved-permanently": "redirect 308", "ab-test": "rewrite", "maintenance-window": "redirect 307",
    "proxy-legacy-app": "rewrite", "canonical-host": "redirect 308",
  };
  return m[req] ?? "rewrite";
}
for (const r of ["moved-permanently", "ab-test", "maintenance-window", "proxy-legacy-app", "canonical-host"]) console.log(r, "->", pick(r));
```

## Interview check

**Q: In what order are headers, redirects, proxy and rewrites applied?**
> `headers`, then `redirects`, then proxy, then `beforeFiles` rewrites, then the filesystem (public, static, pages/app routes), `afterFiles` rewrites, dynamic routes, and finally `fallback` rewrites before a 404.

**Q: Why does Next use 307/308 rather than 302/301?**
> 307 and 308 guarantee the method and body are preserved; many clients turned a redirected POST into a GET with 301/302. `permanent: true` gives 308, which browsers and search engines cache.

**Q: How do you add a strict CSP to a Next.js app?**
> Generate a per-request nonce in proxy, put it in a `Content-Security-Policy` header on both the request (so Next's renderer picks it up and applies it to its scripts automatically) and the response, plus `x-nonce` for your own `<Script>` tags; use `'strict-dynamic'`, and exclude prefetches and static assets from the matcher.

**Q: What does the nonce cost you?**
> Every page using it must be dynamically rendered, because a nonce must be unique per request; you lose static, ISR and CDN caching of that HTML. If that is unacceptable, use a weaker static CSP or the experimental SRI hash-based approach.

**Q: Where do you put 5,000 legacy redirects?**
> Not in `redirects()`: the docs point to proxy for 1,000+ redirects (and platforms cap the list, e.g. 1,024 on Vercel). Use proxy with a map lookup (or a key-value store), or the CDN/ingress redirect feature, and keep the config for a handful of pattern rules.
