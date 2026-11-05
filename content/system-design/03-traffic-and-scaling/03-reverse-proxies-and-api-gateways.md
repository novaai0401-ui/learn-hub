---
title: Reverse proxies and API gateways
description: What a reverse proxy, an API gateway, an ingress and a service mesh each do, and how a gateway request pipeline is built.
minutes: 12
objectives:
  - Distinguish reverse proxy, load balancer, API gateway, ingress and service mesh
  - List cross-cutting concerns a gateway centralises
  - Avoid the gateway becoming a bottleneck or a business-logic monolith
---

## Explain it like I'm 10

A reverse proxy is a server that stands in front of your real servers and handles the common chores for them. An API gateway is a reverse proxy with extra API chores, like checking who you are and how often you may call.

Picture the front desk of a big office building. Visitors never walk straight to a desk. The receptionist checks your badge, makes sure you are not visiting too often, and then sends you to the right floor based on who you came to see. The receptionist should not start doing the accountants' work, or the desk becomes a bottleneck.

Tiny example: a request for /api/orders/export matches both the /api/orders rule and the /api/orders/export rule. The gateway picks the longest matching rule, so it goes to the export service.

Words to know:
- **Reverse proxy**: a server in front of others that forwards requests to them.
- **API gateway**: a reverse proxy that also handles login checks, rate limits and routing for APIs.
- **Ingress**: the Kubernetes way to route outside traffic into the cluster.
- **Service mesh**: small proxies beside every service that handle traffic between services.
- **North-south vs east-west**: traffic coming into the system versus traffic between internal services.
- **Retry storm**: many layers each retrying, multiplying the load.

## Who does what

| Component | Role |
|---|---|
| Reverse proxy | sits in front of servers: TLS termination, compression, caching, buffering slow clients (NGINX, Envoy) |
| Load balancer | a reverse proxy whose main job is distributing load (often the same software) |
| API gateway | reverse proxy + API concerns: authn, rate limits, quotas, API keys, request transformation, routing to many services, analytics (Kong, Apigee, AWS API Gateway) |
| Kubernetes Ingress / Gateway API / OpenShift Route | declarative north-south routing into the cluster |
| Service mesh (Istio, Linkerd) | east-west: sidecar or ambient proxies doing mTLS, retries, timeouts, traffic splitting, telemetry |

```yaml
# Kubernetes Gateway API (GA since v1.0, Oct 2023): split traffic for a canary
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: orders }
spec:
  parentRefs: [{ name: public-gw }]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /orders } }]
      backendRefs:
        - { name: orders-v1, port: 8080, weight: 95 }
        - { name: orders-v2, port: 8080, weight: 5 }
```

## The gateway pipeline

Gateways are a chain of filters: each can short-circuit (401, 429) or pass on.

```js run
// A gateway as a middleware chain. Each filter returns a response to short-circuit, or calls next().
const filters = [
  function auth(req, next) { return req.headers.authorization ? next() : { status: 401 }; },
  (() => { const used = {}; return function quota(req, next) {
    used[req.key] = (used[req.key] || 0) + 1;
    return used[req.key] > 2 ? { status: 429 } : next();
  }; })(),
  function route(req) {
    const table = { "/orders": "orders-svc", "/users": "users-svc" };
    const svc = Object.keys(table).find(p => req.path.startsWith(p));
    return svc ? { status: 200, upstream: table[svc] } : { status: 404 };
  },
];
function handle(req) {
  const run = i => filters[i](req, () => run(i + 1));
  return run(0);
}
const auth = { authorization: "Bearer t" };
console.log(handle({ path: "/orders/1", headers: auth, key: "k1" }));
console.log(handle({ path: "/users/9", headers: {}, key: "k1" }));
console.log(handle({ path: "/users/9", headers: auth, key: "k1" }));
console.log(handle({ path: "/orders/2", headers: auth, key: "k1" }));
```

## Pitfalls

- **Business logic creep:** orchestration and data shaping in the gateway create a distributed monolith owned by nobody. Keep it to cross-cutting concerns; put aggregation in a BFF.
- **Single point of failure / bottleneck:** run it replicated, stateless; keep rate-limit state in a fast shared store or use local approximations.
- **Double retries:** gateway retries + mesh retries + client retries multiply load (3×3×3 = 27 attempts). Retry at one layer.

## Exercise: longest-prefix routing

Gateways route by the **longest** matching prefix. Implement `route(path)` so `/api/orders/export` goes to `export-svc` even though `/api/orders` also matches. Unknown paths return `404`.

```js exercise id=sd-prefix-route
const routes = { "/api": "legacy-svc", "/api/orders": "orders-svc", "/api/orders/export": "export-svc" };
function route(path) {
  // TODO
  return "404";
}
for (const p of ["/api/orders/export/csv", "/api/orders/7", "/api/users", "/health"]) console.log(p, "->", route(p));
```

```text expect id=sd-prefix-route
/api/orders/export/csv -> export-svc
/api/orders/7 -> orders-svc
/api/users -> legacy-svc
/health -> 404
```

```js solution id=sd-prefix-route
const routes = { "/api": "legacy-svc", "/api/orders": "orders-svc", "/api/orders/export": "export-svc" };
function route(path) {
  const match = Object.keys(routes)
    .filter(p => path === p || path.startsWith(p + "/"))
    .sort((a, b) => b.length - a.length)[0];
  return match ? routes[match] : "404";
}
for (const p of ["/api/orders/export/csv", "/api/orders/7", "/api/users", "/health"]) console.log(p, "->", route(p));
```

## Interview check

**Q: API gateway vs service mesh?**
> Gateway handles north-south traffic at the edge: external auth, API keys, quotas, public routing. Mesh handles east-west traffic between services: mTLS, retries, timeouts, telemetry, traffic shifting. Many platforms use both.

**Q: What should not go in a gateway?**
> Business logic, multi-service orchestration and response composition beyond trivial cases. That belongs in services or a BFF owned by the consuming team.

**Q: Why does a reverse proxy help slow clients?**
> It buffers the request/response so the application worker is freed quickly instead of being held by a slow mobile upload or download.

**Q: How do you avoid retry storms with layered proxies?**
> Retry in exactly one layer, use retry budgets (e.g. at most 10% extra load), only retry idempotent requests, and propagate deadlines so downstream stops work when the caller gave up.

**Q: Ingress vs Gateway API?**
> Ingress is a minimal HTTP routing API with annotations for everything else. Gateway API (GA v1.0, 2023) is role-oriented (GatewayClass, Gateway, HTTPRoute), supports traffic splitting, header matching and more protocols portably.
