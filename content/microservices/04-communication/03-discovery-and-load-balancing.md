---
title: Service discovery and load balancing
description: Client-side vs server-side discovery, health checks, and load-balancing algorithms in code.
minutes: 13
objectives:
  - Compare client-side and server-side discovery
  - Implement round robin and least connections
  - Explain consistent hashing
---

## Explain it like I'm 10

Services move around: new copies start, old ones stop, addresses change. Service discovery is how a caller finds the current addresses. Load balancing then spreads calls across those copies.

Think of a phone book that updates itself every few seconds. You look up "Pizza Shop" and get the numbers of all open branches. Then you pick one, perhaps taking turns or choosing the least busy. Branches that fail a "still open?" check are removed.

Tiny example: the Orders service asks the registry for "payments" and gets three addresses. Round robin sends calls to A, B, C, A. If B fails its health check, the registry drops it. In client-side discovery the caller picks; in server-side discovery a load balancer picks for it.

Words to know:
- **Service discovery**: finding the live addresses of a service.
- **Service registry**: the store of service names and addresses.
- **Client-side discovery**: the caller looks up and chooses an instance.
- **Server-side discovery**: a load balancer or platform chooses.
- **Health check**: a regular test that an instance is working.
- **Load balancing algorithm**: a rule like round robin or least connections.

## Discovery

Instances move, so a name must resolve to live addresses.

* **Server-side:** client calls a stable address; a proxy picks. Kubernetes `Service` is this: DNS name to ClusterIP, with kube-proxy or eBPF forwarding to ready pods.
* **Client-side:** client queries a registry (Eureka, Consul) and chooses. Smarter, but logic in each language.
* **Mesh:** a proxy gets endpoints from a control plane.

gRPC catch: HTTP/2 connections are long-lived, so a ClusterIP balances per connection, not per request. Use a headless Service with client-side balancing, or a mesh.

Health: **liveness** restarts a stuck process, **readiness** removes from endpoints. Do not check dependencies in liveness, or a database blip restarts your whole fleet. **Startup** probes hold off the other two while a slow boot finishes.

```python run
class RoundRobin:
    def __init__(self, nodes):
        self.nodes, self.i = nodes, 0
    def pick(self):
        n = self.nodes[self.i % len(self.nodes)]
        self.i += 1
        return n

class LeastConn:
    def __init__(self, nodes):
        self.c = {n: 0 for n in nodes}
    def pick(self):
        n = min(self.c, key=self.c.get)
        self.c[n] += 1
        return n

rr = RoundRobin(["a", "b"])
print([rr.pick() for _ in range(3)])
lc = LeastConn(["a", "b"])
lc.c["a"] = 5
print([lc.pick() for _ in range(3)])
```

**Power of two choices:** pick two at random and take the less loaded; close to least-connections with no global state.

**Consistent hashing** keeps most keys in place when nodes change, useful for caches and sticky routing.

```python exercise id=ring
# Hash ring: positions a=10, b=20, c=30. A key goes to the first node at or after its
# position, wrapping to the lowest. Print owners for 5, 15, 25, 35. Then remove b and print again.
print("TODO")
```
```text expect id=ring
a b c a
a c c a
```
```python solution id=ring
def owners(ring):
    names = sorted(ring, key=ring.get)
    out = []
    for k in (5, 15, 25, 35):
        out.append(next((n for n in names if ring[n] >= k), names[0]))
    return " ".join(out)
ring = {"a": 10, "b": 20, "c": 30}
print(owners(ring))
del ring["b"]
print(owners(ring))
```

Only the key in b's range moved.

## Calling by name

**TypeScript (Node)**
```ts
await fetch("http://orders.shop.svc.cluster.local:8080/orders"); // Kubernetes DNS
```
**Java (Spring Cloud LoadBalancer)**
```java
@Bean @LoadBalanced RestClient.Builder lb() { return RestClient.builder(); }
client.baseUrl("http://orders").build().get().uri("/orders").retrieve().body(String.class);
```
**Python (FastAPI)**
```python
async with httpx.AsyncClient(base_url="http://orders:8080", timeout=2.0) as c:
    r = await c.get("/orders")
```
**Go (grpc-go)**
```go
conn, _ := grpc.NewClient("dns:///orders-headless:9090",
  grpc.WithDefaultServiceConfig(`{"loadBalancingConfig":[{"round_robin":{}}]}`),
  grpc.WithTransportCredentials(creds))
```

## Interview check

**Q: Readiness vs liveness?**
> Liveness failure restarts. Readiness failure removes from traffic. Dependency trouble belongs at most in readiness, and carefully.

**Q: Why does gRPC stay on one pod?**
> One long-lived HTTP/2 connection, balanced at L4 once. Use L7 or client-side balancing.

**Q: Round robin downside?**
> Ignores load; slow nodes pile up. Least-request or P2C adapt.

**Q: Client-side vs server-side?**
> Client-side avoids a hop and enables smart picks but needs libraries per language. Server-side keeps clients simple.

**Q: DNS caching issue?**
> Stale IPs when TTLs are ignored, as old JVM defaults could do. Keep TTLs low and honour them.
