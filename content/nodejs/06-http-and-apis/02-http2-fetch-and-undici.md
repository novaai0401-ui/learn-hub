---
title: "HTTP/2, fetch and undici"
description: What HTTP/2 multiplexing changes, when to use node:http2, global fetch built on undici, connection pools, timeouts and safe retries.
minutes: 15
objectives:
  - Explain HTTP/2 multiplexing, HPACK and where TCP head-of-line blocking remains
  - Use global fetch and undici's Agent/Pool with explicit timeouts
  - Implement retries with backoff that are safe (idempotent methods, jitter, a deadline)
---

## Explain it like I'm 10

HTTP/2 lets many requests share one connection at the same time, instead of waiting in line. Node has an http2 module for it. Node also has fetch built in, powered by a library called undici, which manages pools of connections. Real services need timeouts and careful retries, only retrying requests that are safe to repeat.

Think of a single motorway with many lanes (HTTP/2) versus a few one-lane roads where cars queue (HTTP/1.1 browsers open about 6 connections per site). Where the picture stops working: HTTP/2 still runs on one TCP connection, so one lost packet stalls every lane at once. HTTP/3 fixes that.

Example: fetch has no time limit by default, so fetch(url, { signal: AbortSignal.timeout(2000) }) gives up after 2 seconds. fetch also does not fail on a 500 status; you must check res.ok. Retrying a GET is safe; retrying a payment POST without an idempotency key could charge twice. Wait longer between each retry (100 ms, then 200 ms) so you do not flood a sick server.

**Words to know**
- **HTTP/2 multiplexing**: many concurrent requests on one connection.
- **node:http2**: Node's HTTP/2 module.
- **fetch**: the standard API for HTTP requests, global in Node.
- **undici**: the HTTP client that powers Node's fetch.
- **Timeout**: a limit on how long to wait.
- **Idempotent**: safe to repeat with the same effect.

## HTTP/2 in one screen

* **One TCP connection, many concurrent streams** (multiplexing). HTTP/1.1 browsers open ~6 connections per origin and requests queue behind each other on each one.
* **Binary framing**, **HPACK** header compression (big win for repetitive cookies/auth headers), stream priorities, server push (deprecated by browsers; do not use).
* Still TCP: one lost packet stalls **all** streams (transport head-of-line blocking). HTTP/3 over QUIC fixes that; Node has no stable HTTP/3 server yet, so terminate it at the CDN/LB.

In practice Node services usually speak HTTP/1.1 behind a load balancer that terminates HTTP/2 from browsers. `node:http2` matters for gRPC (`@grpc/grpc-js` is built on it) and for direct service-to-service HTTP/2.

```js
import http2 from "node:http2";
const server = http2.createSecureServer({ key, cert, allowHTTP1: true }); // browsers need TLS for h2
server.on("stream", (stream, headers) => {
  stream.respond({ ":status": 200, "content-type": "application/json" });
  stream.end(JSON.stringify({ path: headers[":path"] }));
});
```

```js run
// Model: 12 equal requests of 10 units, HTTP/1.1 with 6 connections vs HTTP/2 with 1
// multiplexed connection sharing bandwidth. Simplification: bandwidth is the only limit
// and HTTP/2 interleaves frames fairly; latency effects are ignored.
function http11(n, conns, cost) { const free = Array(conns).fill(0); const done = [];
  for (let i = 0; i < n; i++) { free.sort((a, b) => a - b); free[0] += cost; done.push(free[0]); } return done; }
function http2(n, cost, conns) { // same total bandwidth as `conns` HTTP/1 connections, shared by all streams
  const rate = conns / n; return Array(n).fill(cost / rate); }
const h1 = http11(12, 6, 10), h2 = http2(12, 10, 6);
console.log(`HTTP/1.1 x6: first done ${Math.min(...h1)}, all done ${Math.max(...h1)}`);
console.log(`HTTP/2 x1  : first done ${Math.min(...h2)}, all done ${Math.max(...h2)}`);
```

Same total time, but HTTP/2 needs one connection (one TLS handshake, one congestion window to warm), and with many small requests it avoids 6-connection queueing entirely. Where it loses: packet loss on a bad network, because every stream shares one TCP connection.

## fetch and undici

Global `fetch` (experimental 18, stable **21**) is implemented by **undici**, a from-scratch HTTP/1.1 client (with HTTP/2 support opt-in) that does not use `http.Agent`. It pools connections per origin and reuses them by default.

```js
const res = await fetch("https://api.internal/users/1", {
  headers: { accept: "application/json" },
  signal: AbortSignal.timeout(2_000),          // fetch has NO default overall timeout
});
if (!res.ok) throw new Error(`upstream ${res.status}`);  // fetch does not reject on 4xx/5xx
const user = await res.json();
```

Always consume or cancel the body (`await res.text()`, `res.body?.cancel()`): unconsumed bodies hold the connection.

For tuning, use undici directly:

```js
import { Agent, setGlobalDispatcher, request } from "undici";
setGlobalDispatcher(new Agent({ connections: 50, keepAliveTimeout: 10_000, headersTimeout: 5_000, bodyTimeout: 10_000 }));
const { statusCode, body } = await request("http://catalog:8080/items?limit=20");   // faster than fetch, Node-specific
```

## Retries done right

Retry only when it is **safe and useful**:

* methods that are idempotent (`GET`, `PUT`, `DELETE`, `HEAD`) or requests carrying an `Idempotency-Key` the server honours;
* transient failures: connection reset, timeouts, `502/503/504`, `429` (respect `Retry-After`). Never `400`/`401`/`404`;
* **exponential backoff with jitter** so a fleet of clients does not retry in lockstep;
* an overall **deadline** and a small attempt cap; retries multiply load on an already sick service (retry storms). Pair with a circuit breaker.

```js exercise id=fetch-retry
// Implement retrying(fetchFn, { attempts, base }) that retries on 502/503/504 and on
// thrown errors, with delay base * 2^(attempt-1) (no jitter, to stay deterministic),
// returns the first non-retryable response, and gives up after `attempts` tries.
// Record delays instead of sleeping. Expected:
// attempt 1 -> 503
// attempt 2 -> ECONNRESET
// attempt 3 -> 200
// result 200 after delays 100,200
const script = [{ status: 503 }, new Error("ECONNRESET"), { status: 200 }];
let call = 0;
const fakeFetch = async () => { const r = script[call++]; if (r instanceof Error) throw r; return r; };
const delays = [];
async function retrying(fetchFn, { attempts, base }) {
  // TODO
  const res = await fetchFn();
  console.log(`attempt 1 -> ${res.status}`);
  return res;
}
const res = await retrying(fakeFetch, { attempts: 4, base: 100 });
console.log(`result ${res.status} after delays ${delays.join(",")}`);
```

```text expect id=fetch-retry
attempt 1 -> 503
attempt 2 -> ECONNRESET
attempt 3 -> 200
result 200 after delays 100,200
```

```js solution id=fetch-retry
const script = [{ status: 503 }, new Error("ECONNRESET"), { status: 200 }];
let call = 0;
const fakeFetch = async () => { const r = script[call++]; if (r instanceof Error) throw r; return r; };
const delays = [];
async function retrying(fetchFn, { attempts, base }) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchFn();
      console.log(`attempt ${i} -> ${res.status}`);
      if (![502, 503, 504].includes(res.status)) return res;
      lastErr = new Error(`status ${res.status}`);
    } catch (e) {
      console.log(`attempt ${i} -> ${e.message}`);
      lastErr = e;
    }
    if (i < attempts) delays.push(base * 2 ** (i - 1));   // real code: await sleep(delay * (0.5 + Math.random()))
  }
  throw lastErr;
}
const res = await retrying(fakeFetch, { attempts: 4, base: 100 });
console.log(`result ${res.status} after delays ${delays.join(",")}`);
```

## Interview check

**Q: What does HTTP/2 give you over HTTP/1.1, and what does it not fix?**
> Multiplexed streams over one connection, binary framing and HPACK header compression, so no per-connection request queueing and fewer handshakes. It does not fix TCP head-of-line blocking under packet loss; HTTP/3/QUIC does.

**Q: What is undici and how does it relate to fetch?**
> A modern HTTP client for Node, maintained by the Node project, that implements global `fetch`. It has its own connection pooling (Agent/Pool/Client), not `http.Agent`, and a faster non-standard `request` API.

**Q: Two fetch gotchas?**
> It does not reject on HTTP error statuses (check `res.ok`), and it has no overall timeout by default (pass `AbortSignal.timeout(ms)`). Also unconsumed bodies hold connections.

**Q: How do you design client retries?**
> Only idempotent or idempotency-keyed requests, only on transient errors, exponential backoff with jitter, honour `Retry-After`, cap attempts and enforce a total deadline, and add a circuit breaker to avoid retry storms.

**Q: When would you use `node:http2` directly?**
> gRPC services, service-to-service calls where multiplexing many small requests over one connection helps, or terminating h2 in Node when there is no proxy in front. For browsers, usually the CDN or ingress terminates HTTP/2 or HTTP/3.
