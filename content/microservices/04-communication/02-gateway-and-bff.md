---
title: API gateway and BFF
description: Edge concerns, a backend per client type, and a tiny gateway with auth and routing.
minutes: 12
objectives:
  - List gateway responsibilities
  - Explain the BFF pattern
  - Build a route table with a filter chain
---

## Explain it like I'm 10

An API gateway is the front door to many services, handling shared jobs like login checks and routing. A backend-for-frontend, or BFF, is a small server shaped for one type of client, such as the mobile app, which gathers data from several services in one go.

Think of a hotel reception. Everyone enters there, shows ID and is pointed to the right floor. A BFF is like a personal assistant for one guest who fetches breakfast, the newspaper and the weather, and brings them all on one tray.

Tiny example: the phone app calls GET /home on the mobile BFF. The BFF checks the token, then calls Profile, Orders and Offers at the same time, waits for all three, and returns one small JSON answer. If Offers is slow, it returns the rest with an empty offers list rather than failing.

Words to know:
- **API gateway**: a single entry point for clients.
- **Edge concerns**: shared work at the front door: auth, TLS, rate limits and routing.
- **BFF**: backend-for-frontend, a server for one client type.
- **Aggregation**: combining several calls into one response.
- **Parallel calls**: making several requests at the same time.
- **Graceful degradation**: returning partial results when one part fails.

## API gateway

Single entry point: routing, TLS termination, authentication, rate limits, CORS, request IDs, sometimes aggregation. Products: Spring Cloud Gateway, Kong, Envoy Gateway, cloud gateways. Kubernetes' **Gateway API** is the successor to Ingress.

Keep business logic out, or the gateway becomes a new monolith and a shared release bottleneck.

**BFF (backend for frontend)**, from Sam Newman: one backend per client experience (web, mobile), owned by that client's team. It aggregates and shapes data, for example mobile gets a smaller payload. Next.js server code is commonly used as a BFF. Gateway is about cross-cutting edge concerns, BFF about a client's experience; they are often layered.

```python run
routes = [("/api/orders", "orders"), ("/api", "core")]
def auth(req):
    return None if req.get("token") else (401, "no token")
def handle(req):
    for f in [auth]:
        err = f(req)
        if err:
            return err
    for prefix, svc in routes:
        if req["path"].startswith(prefix):
            return (200, svc)
    return (404, "none")
print(handle({"path": "/api/orders/1", "token": "t"}))
print(handle({"path": "/api/x", "token": "t"}))
print(handle({"path": "/api/x"}))
```

Order matters: longest prefix first.

```python exercise id=bff
# Mobile BFF: from the full product keep only id and name, and the first image.
p = {"id": 1, "name": "Pen", "desc": "long...", "images": ["a.png", "b.png"]}
print("TODO")
```
```text expect id=bff
{'id': 1, 'name': 'Pen', 'image': 'a.png'}
```
```python solution id=bff
p = {"id": 1, "name": "Pen", "desc": "long...", "images": ["a.png", "b.png"]}
print({"id": p["id"], "name": p["name"], "image": p["images"][0]})
```

## Aggregating in parallel in a BFF

**TypeScript (Next.js route handler)**
```ts
export async function GET() {
  const [user, orders] = await Promise.all([getUser(), getOrders()]);
  return Response.json({ user, orders });
}
```
**Java (Spring Boot)**
```java
var u = CompletableFuture.supplyAsync(users::me, executor);
var o = CompletableFuture.supplyAsync(orders::recent, executor);
return new Home(u.join(), o.join());
```
**Python (FastAPI)**
```python
user, orders = await asyncio.gather(get_user(), get_orders())
return {"user": user, "orders": orders}
```
**Go**
```go
g, ctx := errgroup.WithContext(ctx)
g.Go(func() (err error) { user, err = getUser(ctx); return })
g.Go(func() (err error) { orders, err = getOrders(ctx); return })
err := g.Wait()
```

## Interview check

**Q: Gateway vs load balancer vs mesh?**
> LB spreads traffic. Gateway handles north-south API concerns. Mesh handles east-west service traffic.

**Q: Why might a gateway be a risk?**
> Single point of failure and bottleneck. Run it stateless and replicated, and keep logic out.

**Q: When is a BFF overkill?**
> One client, or several with near-identical needs. GraphQL can also cover some of the need.

**Q: Who owns the BFF?**
> The frontend team, so they can change it with the UI.

**Q: Should the gateway validate JWTs?**
> Yes for coarse checks, but services must still authorise. Zero trust means no trust in network position.
