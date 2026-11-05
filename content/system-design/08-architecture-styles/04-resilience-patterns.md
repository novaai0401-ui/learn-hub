---
title: Resilience - discovery, timeouts, retries, circuit breakers and bulkheads
description: Service discovery, deadline propagation, exponential backoff with jitter, circuit breaker state machines, bulkheads and load shedding.
minutes: 17
objectives:
  - Compare client-side and server-side service discovery
  - Implement retries with exponential backoff and full jitter, and a retry budget
  - Implement a circuit breaker and explain bulkheads and load shedding
---

## Explain it like I'm 10

In a system of many services, something is always slow or broken. Resilience patterns are habits that stop one sick part from taking down everything: finding healthy services, giving up after a while, retrying gently, and cutting off parts that keep failing.

Think of calling a friend. You do not hold the phone forever (timeout). If the line is busy, you wait a bit longer each time, and a slightly random amount so everyone is not redialling at the same second (backoff with jitter). If your friend has not answered the last three times, you stop trying for ten minutes (circuit breaker). And you keep separate piggy banks so one expensive hobby cannot spend the lunch money (bulkheads).

Tiny example: waits of 100, 200, then 400 milliseconds between three retries, then give up.

Words to know:
- **Service discovery**: finding the address of a healthy instance of a service.
- **Timeout**: the longest you will wait for a reply.
- **Deadline propagation**: passing "I give up at time T" down to the services you call.
- **Exponential backoff**: doubling the wait between retries.
- **Jitter**: a bit of randomness added to waits.
- **Circuit breaker**: stops calling a failing service for a while (closed, open, half-open).
- **Bulkhead**: separate resource pools so one problem cannot drain everything.
- **Load shedding**: rejecting low-priority work early when overloaded.

## Service discovery

| | Client-side | Server-side |
|---|---|---|
| How | client queries a registry (Eureka, Consul) and load-balances itself | client calls a stable name/VIP; LB/proxy picks an instance |
| Examples | Netflix Eureka + Ribbon (legacy), gRPC xDS | Kubernetes Service (DNS `orders.ns.svc.cluster.local` → ClusterIP → kube-proxy), service mesh |
| Trade-off | smart clients per language | simpler clients, extra hop |

Registries need health checks and TTL heartbeats so dead instances disappear.

## Timeouts and deadlines

Every remote call needs a timeout. Better: propagate a **deadline** (gRPC does this) so downstream services stop work once the caller has given up. Set timeouts from downstream p99.9, not arbitrary round numbers.

## Retries with jitter

Retry only **transient** errors on **idempotent** operations. Use exponential backoff with **jitter** so clients do not retry in lockstep (AWS Architecture Blog, "Exponential Backoff and Jitter"):

- Full jitter: `sleep = random(0, min(cap, base × 2^attempt))`.
- Limit attempts (3) and add a **retry budget** (e.g. retries ≤ 10% of requests) to avoid retry storms.

```js run
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const r = rng(11);
const base = 100, cap = 5000;
for (let attempt = 0; attempt < 6; attempt++) {
  const expo = Math.min(cap, base * 2 ** attempt);
  const full = Math.floor(r() * expo);
  console.log(`attempt ${attempt}: no jitter ${expo}ms, full jitter ${full}ms`);
}
// Why jitter: 1000 clients failing at t=0 retry at exactly the same instants without it.
const buckets = arr => { const b = {}; for (const t of arr) { const k = Math.floor(t / 100) * 100; b[k] = (b[k] || 0) + 1; } return Math.max(...Object.values(b)); };
console.log("peak retries per 100ms, no jitter:", buckets(Array(1000).fill(400)));
console.log("peak retries per 100ms, full jitter:", buckets(Array.from({ length: 1000 }, () => r() * 400)));
```

## Circuit breaker

States: **CLOSED** (calls flow; count failures) → **OPEN** after a threshold (fail fast for a cool-down) → **HALF_OPEN** (allow a trial call; success closes, failure re-opens). Resilience4j (Java), Polly (.NET), opossum (Node) and Envoy outlier detection implement variants.

## Bulkheads and load shedding

- **Bulkhead:** isolate resources per dependency or tenant (separate thread pools, connection pools, concurrency limits) so one slow dependency cannot exhaust everything.
- **Load shedding:** when saturated, reject low-priority work early (503) rather than queueing until everything times out. Adaptive concurrency limits (Netflix concurrency-limits, Envoy adaptive concurrency) adjust limits from latency.
- **Fallbacks:** cached or default responses, degraded features (hide recommendations, keep checkout).

## Exercise: a circuit breaker

Implement `call(now, ok)`: in CLOSED, count consecutive failures and open after 3; while OPEN, return `"fast-fail"` until `now >= openedAt + 10`, then go HALF_OPEN and let one trial through (success → CLOSED, failure → OPEN again with a new `openedAt`). Return the state after each call, or `"fast-fail"`.

```js exercise id=sd-breaker
const cb = { state: "CLOSED", failures: 0, openedAt: 0 };
function call(now, ok) {
  // TODO
  return cb.state;
}
const script = [[0, false], [1, false], [2, false], [3, true], [12, false], [14, true], [23, true], [24, true]];
console.log(script.map(([t, ok]) => `${t}:${call(t, ok)}`).join(" "));
```

```text expect id=sd-breaker
0:CLOSED 1:CLOSED 2:OPEN 3:fast-fail 12:OPEN 14:fast-fail 23:CLOSED 24:CLOSED
```

```js solution id=sd-breaker
const cb = { state: "CLOSED", failures: 0, openedAt: 0 };
function call(now, ok) {
  if (cb.state === "OPEN") {
    if (now < cb.openedAt + 10) return "fast-fail";
    cb.state = "HALF_OPEN";
  }
  if (cb.state === "HALF_OPEN") {
    if (ok) { cb.state = "CLOSED"; cb.failures = 0; }
    else { cb.state = "OPEN"; cb.openedAt = now; }
    return cb.state;
  }
  if (ok) cb.failures = 0;
  else if (++cb.failures >= 3) { cb.state = "OPEN"; cb.openedAt = now; }
  return cb.state;
}
const script = [[0, false], [1, false], [2, false], [3, true], [12, false], [14, true], [23, true], [24, true]];
console.log(script.map(([t, ok]) => `${t}:${call(t, ok)}`).join(" "));
```

## Exercise: retry with backoff

Implement `retry(fn, attempts, baseMs)` that calls `fn(attempt)` and on failure waits `baseMs × 2^attempt` (record the waits instead of sleeping), up to `attempts` total tries; it rethrows the last error. Print the result and the recorded waits.

```js exercise id=sd-retry
const waits = [];
async function retry(fn, attempts, baseMs) {
  // TODO
  return fn(0);
}
let n = 0;
const flaky = async () => { if (++n < 3) throw new Error("503"); return "ok after " + n; };
console.log(await retry(flaky, 5, 100), waits);
n = -10;
try { await retry(flaky, 3, 100); } catch (e) { console.log("gave up:", e.message, waits); }
```

```text expect id=sd-retry
ok after 3 [
  100,
  200
]
gave up: 503 [
  100,
  200,
  100,
  200
]
```

```js solution id=sd-retry
const waits = [];
async function retry(fn, attempts, baseMs) {
  let last;
  for (let a = 0; a < attempts; a++) {
    try { return await fn(a); }
    catch (e) { last = e; if (a < attempts - 1) waits.push(baseMs * 2 ** a); }
  }
  throw last;
}
let n = 0;
const flaky = async () => { if (++n < 3) throw new Error("503"); return "ok after " + n; };
console.log(await retry(flaky, 5, 100), waits);
n = -10;
try { await retry(flaky, 3, 100); } catch (e) { console.log("gave up:", e.message, waits); }
```

## Interview check

**Q: Why add jitter to retries?**
> Without it, clients that failed together retry together, producing synchronized load spikes that re-trigger the failure. Jitter spreads retries over time.

**Q: What does a circuit breaker protect?**
> Both the caller (fail fast instead of tying up threads on timeouts) and the callee (gives it room to recover). Half-open trial calls detect recovery.

**Q: What is a bulkhead?**
> Isolating resources (thread/connection pools, concurrency limits) per dependency or tenant so a failure in one does not exhaust capacity for all, like compartments in a ship hull.

**Q: How can retries make an outage worse?**
> Retry amplification across layers (3 retries at 3 layers = 27x), retrying non-idempotent or non-transient errors, and no backoff. Use one retry layer, budgets, backoff with jitter and deadlines.

**Q: Client-side or server-side discovery on Kubernetes?**
> Usually server-side: Services give a stable DNS name and virtual IP, kube-proxy (or a mesh) balances across ready endpoints. Client-side (gRPC xDS) is used when you need per-request L7 balancing without a sidecar.
