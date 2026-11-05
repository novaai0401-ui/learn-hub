---
title: Load balancing - L4 vs L7 and algorithms
description: Layer 4 and layer 7 balancers, health checks, and a simulation comparing round robin, least connections, power of two choices and hashing.
minutes: 15
objectives:
  - Contrast L4 and L7 load balancers and when to use each
  - Compare balancing algorithms and their behaviour with uneven requests
  - Configure health checks, connection draining and slow start
---

## Explain it like I'm 10

A load balancer is the traffic director that sits in front of many servers and decides which one gets each request. It also notices sick servers and stops sending them work.

Think of a supermarket greeter pointing shoppers to checkout lanes. A simple greeter just takes turns: lane 1, lane 2, lane 3. A smarter one looks for the shortest queue. A clever shortcut is to glance at just two random lanes and pick the shorter one, which works almost as well as checking every lane. If a cashier goes on break, the greeter stops sending people there.

Tiny example: three servers with weights 5, 1 and 1. Out of every 7 requests, server A gets 5 and B and C get 1 each, spread out so A is not hit 5 times in a row.

Words to know:
- **Load balancer**: a component that spreads requests across servers.
- **L4 balancer**: one that only looks at addresses and ports, not the request content.
- **L7 balancer**: one that reads the HTTP request (path, headers) to decide.
- **Round robin**: giving requests to servers in turn.
- **Least connections**: picking the server with the fewest active requests.
- **Health check**: a regular "are you OK?" test of each server.
- **Draining**: letting a server finish current work before removing it.

## L4 vs L7

| | L4 (transport) | L7 (application) |
|---|---|---|
| Sees | IP, port, TCP/UDP | HTTP method, path, headers, cookies |
| Can do | forward connections, very fast, TLS passthrough | path/host routing, header rewrite, retries, TLS termination, auth, gRPC per-call balancing |
| Examples | AWS NLB, IPVS, MetalLB | AWS ALB, Envoy, NGINX, HAProxy (http mode), OpenShift router |
| Cost | cheap, millions of conns | more CPU per request |

**gRPC gotcha:** gRPC multiplexes many calls on one long-lived HTTP/2 connection. An L4 balancer balances **connections**, so one client pins all its calls to one backend. Use an L7 proxy (Envoy, service mesh) or client-side balancing.

## Algorithms

- **Round robin / weighted RR:** simple; ignores request cost.
- **Least connections / least outstanding requests:** adapts to slow backends.
- **Power of two choices (P2C):** pick two random backends, choose the less loaded. Near-optimal without global state (used by Envoy, NGINX `random two`).
- **Hash (source IP, header, consistent hash):** affinity for caches; uneven if keys are skewed.

```js run
// Simulate 5 backends; request costs vary (some are 10x slow). Each tick every backend
// completes 1 unit of work. Compare max queue depth by algorithm. Seeded PRNG.
function rng(seed) { return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; }
function sim(pick) {
  const r = rng(7), q = [0, 0, 0, 0, 0]; let maxQ = 0, rr = 0;
  for (let t = 0; t < 2000; t++) {
    for (let k = 0; k < 4; k++) {                       // 4 requests per tick
      const cost = r() < 0.05 ? 10 : 1;
      const i = pick(q, r, rr++);
      q[i] += cost;
    }
    for (let i = 0; i < 5; i++) q[i] = Math.max(0, q[i] - 1.2); // capacity 1.2 units/tick each (6 total)
    maxQ = Math.max(maxQ, ...q);
  }
  return maxQ.toFixed(1);
}
const roundRobin = (q, r, n) => n % q.length;
const random = (q, r) => Math.floor(r() * q.length);
const leastLoaded = q => q.indexOf(Math.min(...q));
const p2c = (q, r) => { const a = Math.floor(r() * q.length), b = Math.floor(r() * q.length); return q[a] <= q[b] ? a : b; };
console.log("round robin  max queue", sim(roundRobin));
console.log("random       max queue", sim(random));
console.log("p2c          max queue", sim(p2c));
console.log("least loaded max queue", sim(leastLoaded));
```

> Simplified: perfect knowledge of queue lengths, no network delay. In reality "least loaded" with stale global state causes herding onto the newly-empty node, which is why P2C is popular.

## Health checks and draining

```text
active health check   GET /healthz every 5s, 2 failures -> out, 3 passes -> in
passive (outlier)     eject backend after 5 consecutive 5xx for 30s
connection draining   on deregister, stop new requests, let in-flight finish (e.g. 30s)
slow start            ramp weight of a new backend over 60s (cold caches, JIT)
```

In Kubernetes, readiness probes control Service endpoints; a `preStop` sleep plus `terminationGracePeriodSeconds` gives the balancer time to stop sending traffic before the pod exits.

## Exercise: weighted round robin

Implement smooth weighted round robin (the NGINX algorithm): each pick, add each server's weight to its `current`; choose the max `current`; subtract the total weight from the chosen one. Print the first 7 picks for weights A=5, B=1, C=1.

```js exercise id=sd-swrr
const servers = [{ name: "A", w: 5, cur: 0 }, { name: "B", w: 1, cur: 0 }, { name: "C", w: 1, cur: 0 }];
function pick() {
  // TODO
  return servers[0].name;
}
const out = [];
for (let i = 0; i < 7; i++) out.push(pick());
console.log(out.join(" "));
```

```text expect id=sd-swrr
A A B A C A A
```

```js solution id=sd-swrr
const servers = [{ name: "A", w: 5, cur: 0 }, { name: "B", w: 1, cur: 0 }, { name: "C", w: 1, cur: 0 }];
function pick() {
  const total = servers.reduce((s, x) => s + x.w, 0);
  let best = servers[0];
  for (const s of servers) { s.cur += s.w; if (s.cur > best.cur) best = s; }
  best.cur -= total;
  return best.name;
}
const out = [];
for (let i = 0; i < 7; i++) out.push(pick());
console.log(out.join(" "));
```

## Interview check

**Q: L4 or L7 in front of a gRPC service?**
> L7 (or client-side balancing). An L4 balancer distributes TCP connections; gRPC keeps one HTTP/2 connection per client, so all calls from a client land on one backend.

**Q: Why does power of two choices work so well?**
> Comparing just two random candidates exponentially reduces the maximum load compared with pure random, while needing no global coordination and avoiding herding onto one "least loaded" node.

**Q: What happens if a health check endpoint checks the database?**
> A DB blip marks every backend unhealthy at once and the LB has nowhere to send traffic. Liveness should check the process; readiness can check critical dependencies carefully, often with a fail-open policy.

**Q: How do you avoid dropping requests during a deploy?**
> Readiness gating, connection draining, a preStop delay so endpoint removal propagates, graceful shutdown handling SIGTERM, and slow start for new instances.

**Q: When is hash-based balancing useful?**
> When backend-local state helps, such as per-user caches or sharded in-memory data. Use consistent hashing so adding a node moves only a fraction of keys, and watch for hot keys.
