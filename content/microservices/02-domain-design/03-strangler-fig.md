---
title: The strangler fig
description: Incremental replacement through a routing facade, with branch by abstraction and rollback.
minutes: 12
objectives:
  - Migrate traffic incrementally
  - Compare with a big-bang rewrite
  - Use shadow traffic to compare behaviour
---

## The pattern

Named by Fowler after the fig that grows around a host tree. Put a facade in front of the monolith, move one capability at a time, and route its paths to the new service until the old code is dead.

1. Pick a capability with clear edges and low risk.
2. Build it, with an ACL towards the monolith.
3. **Shadow**: send a copy of reads to the new path and compare.
4. **Canary**: route 1%, 10%, 100%.
5. Delete the old code. Skipping this leaves you running both forever.

**Branch by abstraction** does the same inside the code when the seam is not at the HTTP edge.

```python run
import zlib
def bucket(user):
    return zlib.crc32(user.encode()) % 100

def route(path, user, percent):
    if path.startswith("/orders") and bucket(user) < percent:
        return "new"
    return "monolith"

print(route("/orders/1", "u1", 0))
print(route("/orders/1", "u1", 100))
print(route("/users/1", "u1", 100))
```

Hash by user, not per request, so one user does not bounce between implementations. `crc32` is stable, unlike Python's `hash()` for strings.

```python exercise id=shadow
# Compare old and new results per request id. Print mismatching ids, then the match rate as a %.
old = {"a": 1, "b": 2, "c": 3, "d": 4}
new = {"a": 1, "b": 9, "c": 3, "d": 4}
print("TODO")
```
```text expect id=shadow
b
75.0%
```
```python solution id=shadow
old = {"a": 1, "b": 2, "c": 3, "d": 4}
new = {"a": 1, "b": 9, "c": 3, "d": 4}
bad = [k for k in old if old[k] != new[k]]
for k in bad:
    print(k)
print(f"{100 * (len(old) - len(bad)) / len(old):.1f}%")
```

## The facade in practice

**TypeScript (Node)**
```ts
import { createProxyMiddleware as proxy } from "http-proxy-middleware";
app.use("/orders", proxy({ target: "http://orders:8080", changeOrigin: true }));
app.use("/", proxy({ target: "http://monolith:8080" }));
```
**Java (Spring Cloud Gateway)**
```java
@Bean RouteLocator routes(RouteLocatorBuilder b) {
  return b.routes()
    .route("orders", r -> r.path("/orders/**").and().weight("o", 10).uri("http://orders:8080"))
    .route("legacy", r -> r.path("/orders/**").and().weight("o", 90).uri("http://monolith:8080"))
    .build();
}
```
**Python (FastAPI)**
```python
@app.api_route("/{path:path}", methods=["GET", "POST"])
async def facade(path: str, req: Request):
    target = NEW if path.startswith("orders") else OLD
    r = await http.request(req.method, f"{target}/{path}", content=await req.body())
    return Response(r.content, r.status_code)
```
**Go**
```go
mux.Handle("/orders/", httputil.NewSingleHostReverseProxy(ordersURL))
mux.Handle("/", httputil.NewSingleHostReverseProxy(monolithURL))
```

## Interview check

**Q: Why not rewrite in one go?**
> A rewrite delivers no value until the end, chases a moving target, and rediscovers undocumented behaviour. Strangling ships value and risk gradually.

**Q: What do you migrate first?**
> Something valuable but low risk with clear edges, to prove the pipeline. Not the core ledger.

**Q: How do you shadow writes?**
> Carefully: side effects must be disabled or sent to a sandbox. Usually shadow reads, and dark-write to a separate store and compare.

**Q: What about the data?**
> It moves after the code path, through dual-read or CDC sync. See the data migration lesson.

**Q: Most common way a strangler fails?**
> Stalling at 80% and running both forever. Set an end date and track the remaining paths.
