---
title: HTTP/1.1, HTTP/2, HTTP/3 and TLS
description: What changed in each HTTP version, how TLS 1.3 handshakes work, and the latency consequences for system design.
minutes: 14
objectives:
  - Compare HTTP/1.1, HTTP/2 and HTTP/3 on multiplexing and head-of-line blocking
  - Count round trips for TCP+TLS 1.2, TLS 1.3, QUIC and 0-RTT
  - Explain where TLS terminates in a typical architecture
---

## Explain it like I'm 10

HTTP is the language browsers and servers use to ask for and send web pages. It has had three big versions, each making it faster to fetch many files. TLS is the lock that keeps those messages secret and proves you are talking to the real site.

Imagine a checkout lane where the cashier serves one customer fully before the next (HTTP/1.1, so browsers open about six lanes). HTTP/2 lets one cashier juggle many baskets at once, but if one item falls off the conveyor belt, the whole belt stops. HTTP/3 gives every basket its own little belt, so one dropped item only delays that basket.

Tiny example: a page needs 30 small files. Six lanes taking one file at a time need 5 rounds. One lane juggling all 30 at once needs about 1 round.

Words to know:
- **HTTP**: the request and response rules of the web.
- **Multiplexing**: sending many requests over one connection at the same time.
- **TLS**: encryption plus identity checking for internet connections (the padlock).
- **Round trip (RTT)**: the time for a message to go to the server and back.
- **QUIC**: a newer transport built on UDP that HTTP/3 uses.
- **0-RTT**: sending data in the very first message to a server you have visited before.
- **mTLS**: both sides show certificates, not just the server.
- **TLS termination**: the place where encrypted traffic is unlocked.

## The versions

| | HTTP/1.1 (RFC 9112) | HTTP/2 (RFC 9113) | HTTP/3 (RFC 9114) |
|---|---|---|---|
| Framing | text | binary frames, streams | binary frames over QUIC streams |
| Concurrency | one request at a time per connection (pipelining unused); browsers open ~6 connections per origin | many streams on one connection | many independent streams |
| Header compression | none | HPACK | QPACK |
| Transport | TCP | TCP | QUIC over UDP |
| HOL blocking | at HTTP level | removed at HTTP level, **still at TCP level** | removed (per-stream loss recovery) |
| Connection migration | no | no | yes (connection IDs survive IP change, e.g. Wi-Fi to 4G) |

HTTP/2 server push was removed from Chrome (106, 2022); use `103 Early Hints` and preload instead.

Front-end consequence: with HTTP/2+ domain sharding and sprite-sheet bundling hacks for HTTP/1.1 become counter-productive; many small cacheable files are fine, though too many still costs per-request overhead.

## TLS 1.3

```text
TCP + TLS 1.2:  SYN/SYN-ACK (1 RTT) + 2 RTT TLS  = 3 RTT before first request byte
TCP + TLS 1.3:  1 RTT TCP + 1 RTT TLS            = 2 RTT
QUIC (TLS 1.3 built in):                          = 1 RTT
TLS 1.3 / QUIC resumption with 0-RTT:            = 0 RTT (early data; replayable!)
```

0-RTT early data can be **replayed** by an attacker, so servers should only accept it for idempotent requests (GET) — a nice link to idempotency later.

**Where TLS terminates:** usually at the edge (CDN) and again at the load balancer or ingress. Inside the cluster you either trust the network (old model) or use **mTLS** between services, often via a service mesh (zero trust, module 09). On OpenShift, Routes offer `edge`, `passthrough` and `reencrypt` termination.

```js run
// Time to first byte (TTFB lower bound) = handshake RTTs + 1 RTT for request/response.
const setups = { "TCP+TLS1.2": 3, "TCP+TLS1.3": 2, "QUIC": 1, "QUIC 0-RTT": 0 };
for (const rtt of [20, 100, 250]) {
  const row = Object.entries(setups).map(([k, n]) => `${k}=${(n + 1) * rtt}ms`).join("  ");
  console.log(`RTT ${rtt}ms: ${row}`);
}
```

> Simplified: ignores server think time, DNS, TCP Fast Open and certificate size. At high RTT (mobile, far regions) handshake savings dominate, which is why HTTP/3 helps mobile users most.

## Exercise: HTTP/1.1 vs HTTP/2 page load

A page needs 30 resources of 1 RTT each (small files, bandwidth ignored). HTTP/1.1 uses 6 parallel connections, each one request at a time; HTTP/2 sends all on one connection concurrently. Both pay 2 RTT setup (TCP+TLS 1.3) per connection, done in parallel. Print total RTTs for each.

```js exercise id=sd-h1-h2
const resources = 30, conns = 6, setup = 2;
// TODO
const h1 = 0, h2 = 0;
console.log("http/1.1", h1, "RTT");
console.log("http/2", h2, "RTT");
```

```text expect id=sd-h1-h2
http/1.1 7 RTT
http/2 3 RTT
```

```js solution id=sd-h1-h2
const resources = 30, conns = 6, setup = 2;
const h1 = setup + Math.ceil(resources / conns);
const h2 = setup + 1;
console.log("http/1.1", h1, "RTT");
console.log("http/2", h2, "RTT");
```

## Interview check

**Q: HTTP/2 multiplexes streams. Why was HTTP/3 still needed?**
> HTTP/2 runs over one TCP connection, so a single lost packet blocks all streams until retransmitted (transport HOL). QUIC does loss recovery per stream, merges TLS into the transport handshake (1 RTT) and supports connection migration.

**Q: What is the risk of TLS 0-RTT?**
> Early data has no replay protection across connections, so a captured request could be replayed. Only allow it for idempotent, safe requests.

**Q: Where would you terminate TLS?**
> At the CDN/edge for latency and caching, re-encrypt to the origin load balancer, and use mTLS service to service if the threat model requires it. Passthrough only when the backend must see the client certificate or end-to-end encryption is mandated.

**Q: Why are HTTP/1.1 optimisations like domain sharding harmful on HTTP/2?**
> They split traffic over more connections, each with its own handshake and slow start, and defeat HPACK and stream prioritisation on a single connection.

**Q: What replaced HTTP/2 server push?**
> `103 Early Hints` plus `<link rel=preload>`: the browser stays in control of its cache, avoiding pushing resources it already has.
