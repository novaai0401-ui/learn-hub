---
title: "The Backend-for-Frontend (BFF) pattern"
description: Why front-end teams own a thin Node layer, what belongs in it (aggregation, auth token handling, shaping, caching) and what does not, with fan-out, timeouts and partial failure.
minutes: 15
objectives:
  - Explain the BFF pattern and when it beats a generic API gateway or direct calls
  - Aggregate several downstream calls in parallel with per-call timeouts and graceful degradation
  - Place a BFF relative to Next.js route handlers, micro-frontends and the API gateway
---

## Explain it like I'm 10

A Backend-for-Frontend is a thin server, often in Node, built and owned by a front-end team for their own app. It collects data from several backend services, handles login tokens safely, reshapes responses to exactly what the screen needs, and can cache results. It should not hold core business rules.

Think of a personal shopper. Instead of you visiting the baker, the butcher and the greengrocer, the shopper visits all three and hands you one tidy bag with exactly what your recipe needs.

Example: a product page needs details, price and reviews from three services. The BFF calls all three in parallel with a 300 ms timeout each. If reviews time out, it still returns details and price, with reviews marked unavailable.

**Words to know**
- **BFF (Backend-for-Frontend)**: a backend dedicated to one front end.
- **Aggregation**: combining data from several services.
- **Fan-out**: making many calls in parallel.
- **Partial failure**: some calls fail while others succeed.
- **Token handling**: keeping auth tokens on the server instead of in the browser.

## What and why

A **BFF** is a server-side layer owned by a front-end team, shaped for one experience (web, mobile, partner portal). Instead of the browser making 7 calls to 5 microservices, joining data client-side and holding OAuth tokens, it makes one call to its BFF.

```text
Browser (React SPA / Next.js client)
   │  1 request, HttpOnly session cookie
   ▼
BFF (Node: Next.js route handlers, Express/Fastify, or NestJS)
   │  holds OAuth tokens, calls APIs with short-lived JWTs, aggregates and shapes
   ├──► user-service      (GET /users/42)
   ├──► orders-service    (GET /orders?user=42&limit=5)
   ├──► reco-service      (GET /recommendations/42)      optional: degrade if slow
   └──► CMS               (GET /banners?page=home)       cacheable
```

Responsibilities that belong in a BFF:

* **Aggregation and shaping**: exactly the fields the screen needs, in one round trip (smaller payloads on mobile).
* **Security**: the token handler pattern. Browser gets a session cookie; the BFF stores access/refresh tokens and attaches them downstream. No tokens in JS.
* **Protocol translation**: gRPC/SOAP/Kafka-backed services exposed as JSON or GraphQL.
* **Edge-ish concerns for that UI**: caching of CMS/config, feature-flag evaluation, A/B bucketing, SSR data loading.

What does **not** belong: core business rules (they get duplicated per BFF), data ownership, cross-cutting gateway concerns (TLS, global rate limits, WAF: the API gateway/ingress). Keep it thin; a BFF that grows its own database is a new microservice without the discipline.

With Next.js, route handlers and server components often **are** the BFF. With micro-frontends, each vertical team may own its own BFF, or a shared one with per-team modules.

## Fan-out with timeouts and partial failure

The latency of an aggregated endpoint is the **slowest** required dependency, so: run calls in parallel, give each its own timeout, mark which are optional, and return partial data with a flag rather than failing the whole page.

```js
async function homePage(userId, signal) {
  const call = (url, ms) => fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(ms)]) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const [user, orders, recos] = await Promise.allSettled([
    call(`${USERS}/users/${userId}`, 800),
    call(`${ORDERS}/orders?user=${userId}&limit=5`, 800),
    call(`${RECO}/recommendations/${userId}`, 300),           // optional, tight budget
  ]);
  if (user.status === "rejected") throw new AppError("user unavailable", { status: 503, cause: user.reason });
  return {
    name: user.value.displayName,
    recentOrders: orders.status === "fulfilled" ? orders.value.items.map(o => ({ id: o.id, total: o.total })) : [],
    recommendations: recos.status === "fulfilled" ? recos.value.slice(0, 4) : [],
    degraded: [orders, recos].some(r => r.status === "rejected"),
  };
}
```

(`AbortSignal.any` is available from Node 20.3.)

```js run
// Model with a virtual clock: each dependency resolves after `ms` or fails; a timeout
// rejects it if it exceeds its budget. Simplified: no real timers, results computed directly.
function call(dep, budget) {
  if (dep.fail) return { status: "rejected", at: dep.ms, reason: dep.fail };
  if (dep.ms > budget) return { status: "rejected", at: budget, reason: "timeout" };
  return { status: "fulfilled", at: dep.ms, value: dep.value };
}
function homePage(deps) {
  const user = call(deps.user, 800), orders = call(deps.orders, 800), recos = call(deps.reco, 300);
  const latency = Math.max(user.at, orders.at, recos.at);         // parallel: the slowest settles last
  if (user.status === "rejected") return { status: 503, latency };
  return { status: 200, latency, body: {
    name: user.value.name,
    recentOrders: orders.status === "fulfilled" ? orders.value : [],
    recommendations: recos.status === "fulfilled" ? recos.value : [],
    degraded: [orders, recos].filter(r => r.status === "rejected").map(r => r.reason),
  } };
}
const healthy = { user: { ms: 120, value: { name: "Ada" } }, orders: { ms: 200, value: [{ id: "o1" }] }, reco: { ms: 90, value: ["r1", "r2"] } };
console.log(homePage(healthy));
console.log(homePage({ ...healthy, reco: { ms: 2500, value: [] } }));        // slow optional dep
console.log(homePage({ ...healthy, user: { ms: 50, fail: "ECONNREFUSED" } })); // required dep down
```

Without the 300 ms budget, the slow recommendation service would have made the whole page take 2.5 s.

```js exercise id=bff-sequential
// A naive BFF awaits calls one after another. Compute the latency of sequential vs
// parallel for these dependency latencies, and the parallel latency when "reco" is
// capped by a 300ms timeout. Print exactly:
// sequential=1710 parallel=900 parallel+timeout=400
const deps = { user: 120, orders: 400, reco: 900, cms: 290 };
// TODO
```

```text expect id=bff-sequential
sequential=1710 parallel=900 parallel+timeout=400
```

```js solution id=bff-sequential
const deps = { user: 120, orders: 400, reco: 900, cms: 290 };
const ms = Object.values(deps);
const sequential = ms.reduce((a, b) => a + b, 0);
const parallel = Math.max(...ms);
const capped = Math.max(...Object.entries(deps).map(([k, v]) => k === "reco" ? Math.min(v, 300) : v));
console.log(`sequential=${sequential} parallel=${parallel} parallel+timeout=${capped}`);
```


## Caching in the BFF

* Per-request memoisation (DataLoader-style, next lesson) to avoid calling the same service twice while rendering one page.
* Shared cache (Redis) for slow, non-personalised data (CMS, catalogue) with stale-while-revalidate.
* HTTP caching headers to the browser/CDN for public responses; `Cache-Control: private, no-store` for personalised ones.
* Request coalescing ("single flight") so 1,000 concurrent cache misses produce one upstream call.

## Interview check

**Q: What is a BFF and why would a front-end team want one?**
> A server layer dedicated to one client experience, owned by the front-end team. It aggregates and shapes data from many services into what the UI needs, keeps tokens off the browser, translates protocols and lets the team evolve its API with the UI.

**Q: BFF vs API gateway?**
> The gateway handles generic cross-cutting concerns for all clients (TLS, routing, auth verification, global rate limits). A BFF contains client-specific composition logic. They are usually layered: gateway → BFF → services.

**Q: How do you keep an aggregated endpoint fast when one dependency is slow?**
> Parallel calls, per-dependency timeouts sized to the latency budget, optional vs required dependencies with graceful degradation (`Promise.allSettled`), caching, and circuit breakers so a failing dependency is skipped quickly.

**Q: What should not go into a BFF?**
> Core domain logic and data ownership (duplicated across BFFs), and gateway-level concerns. If it needs its own database of record, it is a service, not a BFF.

**Q: How does a BFF help with security for SPAs?**
> Token handler pattern: OAuth happens server-side, the browser only holds an HttpOnly, SameSite session cookie, and the BFF attaches access tokens to downstream calls. XSS can no longer exfiltrate tokens.
