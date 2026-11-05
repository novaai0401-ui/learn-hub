---
title: API gateways and the BFF pattern
description: What a gateway does (routing, auth, rate limits, TLS, transformation, observability) and must not do, products compared, the backend-for-frontend pattern for aggregation and token handling, and both built small in Python.
minutes: 16
objectives:
  - Separate gateway concerns from service concerns
  - Implement prefix routing and a policy pipeline
  - Build a BFF that aggregates services concurrently
---

## Explain it like I'm 10

An API gateway is a front door that sits before your services. It handles shared jobs like routing, checking tokens, rate limits and encryption, so each service does not have to. A backend-for-frontend (BFF) is a small server built just for one app, such as the mobile app.

Think of a big school's reception desk. Everyone signs in there, gets checked, and is pointed to the right room. Reception does not teach lessons, though: putting teaching in reception would make it slow and messy. A BFF is like a helper who collects everything one particular class needs from several rooms and brings it in one tray.

Tiny example: GET /api/orders/7 arrives at the gateway, which checks the token, counts it against the rate limit and forwards it to the orders service. The mobile BFF calls orders, users and shipping and returns one small combined answer.

Words to know:
- **API gateway**: a shared entry point in front of services.
- **Routing**: sending each request to the right service.
- **TLS termination**: decrypting HTTPS at the gateway.
- **Transformation**: changing requests or responses on the way through.
- **Policy pipeline**: a series of checks each request passes through.
- **BFF**: backend-for-frontend, a server tailored to one client app.
- **Aggregation**: combining several calls into one response.

## Gateway responsibilities

An API gateway is the single entry point in front of services:
* TLS termination, HTTP/2 and HTTP/3, request size limits, WAF rules
* **Routing** by host/path/header (and canary or blue/green weights)
* **Authentication**: validate JWTs or API keys, mTLS; pass a verified identity downstream
* **Rate limiting and quotas** per key/plan; usage metering for billing
* Request/response transformation, CORS preflights, caching
* Observability: access logs, metrics, trace propagation, correlation ids
* API catalogue / developer portal (OWASP API9 inventory)

What it should **not** do: business logic and object-level authorization. The gateway does not know that
order 1002 belongs to someone else; services must still check (BOLA). Avoid "smart gateway, dumb
services": a gateway full of per-endpoint scripts becomes a deployment bottleneck.

Products: Kong, Envoy-based gateways (Envoy Gateway, Istio ingress, Gloo), NGINX, Traefik, Apigee,
AWS API Gateway, Azure API Management; Kubernetes is standardising on the **Gateway API** (`HTTPRoute`).

```yaml
# Kubernetes Gateway API
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: orders}
spec:
  parentRefs: [{name: public-gateway}]
  rules:
    - matches: [{path: {type: PathPrefix, value: /v1/orders}}]
      backendRefs: [{name: orders-v1, port: 8080, weight: 90}, {name: orders-v2, port: 8080, weight: 10}]
```

## A policy pipeline

```python run
VALID_KEYS = {"key_a": {"account": "acct_1", "plan": "free"}}
COUNTS = {}
PLAN_LIMITS = {"free": 2}

def authenticate(req):
    ident = VALID_KEYS.get(req["headers"].get("x-api-key"))
    if not ident:
        return (401, "invalid api key")
    req["identity"] = ident                     # downstream services get a verified identity header

def rate_limit(req):
    acct = req["identity"]["account"]
    COUNTS[acct] = COUNTS.get(acct, 0) + 1
    if COUNTS[acct] > PLAN_LIMITS[req["identity"]["plan"]]:
        return (429, "quota exceeded")

def route(req):
    return (200, f"forwarded {req['path']} to orders-svc as {req['identity']['account']}")

PIPELINE = [authenticate, rate_limit, route]

def gateway(req):
    for step in PIPELINE:
        result = step(req)
        if result:
            return result

for key in ["bad", "key_a", "key_a", "key_a"]:
    print(gateway({"path": "/v1/orders", "headers": {"x-api-key": key}}))
```

## Backend for frontend

A **BFF** is a backend owned by one frontend team (web BFF, mobile BFF). It:
* aggregates several service calls into one screen-shaped response (fewer round trips on mobile)
* shapes payloads for the client (smaller, renamed, precomputed)
* holds OAuth tokens server-side and gives the browser an HttpOnly session cookie (the IETF "OAuth 2.0 for
  Browser-Based Applications" recommendation)
* isolates frontend-specific change from shared domain services

Risks: duplicated logic across BFFs, a BFF growing into a monolith, extra hop latency. GraphQL federation
is an alternative for aggregation.

```python run
from fastapi import FastAPI

orders_svc, users_svc, bff = FastAPI(), FastAPI(), FastAPI()

@orders_svc.get("/orders")
async def orders(user_id: str):
    return [{"id": "o1", "total": 1999, "status": "paid", "internal_flags": ["x"]}]

@users_svc.get("/users/{uid}")
async def user(uid: str):
    return {"id": uid, "name": "Ada", "email": "ada@example.com", "risk_score": 0.1}

def svc(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://svc")

@bff.get("/screens/home")
async def home():
    uid = "u1"                                   # from the session cookie in real life
    async with svc(users_svc) as u, svc(orders_svc) as o:
        user_r, orders_r = await asyncio.gather(u.get(f"/users/{uid}"), o.get("/orders", params={"user_id": uid}))
    user, orders = user_r.json(), orders_r.json()
    return {"greeting": f"Hi {user['name']}",                      # shaped for the screen
            "recent_orders": [{"id": x["id"], "total": f"EUR {x['total'] / 100:.2f}"} for x in orders]}

async def main():
    async with client(bff) as c:
        print((await c.get("/screens/home")).json())

asyncio.run(main())
```

Note what the BFF dropped: `email`, `risk_score`, `internal_flags`. Shaping output is also a data-exposure
control (OWASP API3).

## Exercise: gateway routing

Implement `route(path, routes)`: pick the route with the **longest matching prefix** (match on segment
boundaries: `/v1/orders` matches `/v1/orders` and `/v1/orders/7` but not `/v1/ordersX`); return
`(service, upstream_path)` where `upstream_path` strips the prefix if the route says `strip`, keeping a
leading `/`. No match returns `(None, 404)`.

```python exercise id=route
ROUTES = [{"prefix": "/v1", "service": "legacy", "strip": False},
          {"prefix": "/v1/orders", "service": "orders", "strip": True},
          {"prefix": "/v1/orders/exports", "service": "exports", "strip": True}]

def route(path, routes):
    # TODO
    return (None, 404)

for p in ["/v1/orders", "/v1/orders/7", "/v1/ordersX", "/v1/orders/exports/9", "/v2/orders", "/v1/users"]:
    print(p, route(p, ROUTES))
```

```text expect id=route
/v1/orders ('orders', '/')
/v1/orders/7 ('orders', '/7')
/v1/ordersX ('legacy', '/v1/ordersX')
/v1/orders/exports/9 ('exports', '/9')
/v2/orders (None, 404)
/v1/users ('legacy', '/v1/users')
```

```python solution id=route
ROUTES = [{"prefix": "/v1", "service": "legacy", "strip": False},
          {"prefix": "/v1/orders", "service": "orders", "strip": True},
          {"prefix": "/v1/orders/exports", "service": "exports", "strip": True}]

def matches(path, prefix):
    return path == prefix or path.startswith(prefix + "/")

def route(path, routes):
    candidates = [r for r in routes if matches(path, r["prefix"])]
    if not candidates:
        return (None, 404)
    best = max(candidates, key=lambda r: len(r["prefix"]))
    upstream = path[len(best["prefix"]):] if best["strip"] else path
    return (best["service"], upstream or "/")

for p in ["/v1/orders", "/v1/orders/7", "/v1/ordersX", "/v1/orders/exports/9", "/v2/orders", "/v1/users"]:
    print(p, route(p, ROUTES))
```

## Interview check

**Q: What belongs in an API gateway and what does not?**
> Cross-cutting edge concerns: TLS, routing, authentication, rate limits and quotas, CORS, size limits, caching, logging/metrics/tracing, canary routing. Not business logic or object-level authorization, which need domain knowledge and belong in services.

**Q: Gateway vs service mesh?**
> The gateway handles north-south traffic (clients to the platform) with API-product features (keys, quotas, portal). A mesh (Istio, Linkerd) handles east-west service-to-service traffic: mTLS, retries, traffic splitting, telemetry. Many platforms use both, often on Envoy.

**Q: What is a BFF and when would you use one?**
> A backend dedicated to one frontend that aggregates and shapes service data for its screens and handles sessions/tokens. Use it when clients have different needs (mobile vs web), to cut round trips, and to keep OAuth tokens out of the browser.

**Q: Risks of a BFF?**
> Duplicated business logic across BFFs, becoming a bottleneck or mini-monolith, extra latency and another thing to operate. Keep it thin: composition and shaping only.

**Q: The gateway validates JWTs. Do services still need to?**
> Services should at least trust only the gateway (mTLS / network policy) and use the forwarded verified identity; zero-trust setups re-validate tokens (cheap with cached JWKS). In all cases services do object-level authorization.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
