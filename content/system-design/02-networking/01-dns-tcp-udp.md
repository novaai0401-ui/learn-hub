---
title: DNS, TCP and UDP
description: How a name becomes an IP, how DNS is used for traffic steering, and what TCP gives you that UDP does not.
minutes: 13
objectives:
  - Trace recursive DNS resolution and explain TTL trade-offs
  - Explain GeoDNS and DNS-based failover and their limits
  - Compare TCP and UDP and know which protocols ride on each
---

## Explain it like I'm 10

Computers find each other by number addresses, but people use names like shop.com. DNS is the system that turns a name into a number. Once a computer knows the address, TCP or UDP carries the actual messages.

DNS is like a phone book. You look up "Grandma" and get her number, and you jot it on a sticky note so you do not have to look again for a while. That sticky note is a cache, and how long you keep it is the TTL. TCP is like a phone call: you say hello, the other side says hello back, and if a word gets lost you ask again. UDP is like throwing postcards: fast, no hello, but some may never arrive.

Tiny example: you look up shop.com and get 10.0.0.7 with a TTL of 60 seconds. For the next minute you reuse that answer; after that you ask again.

Words to know:
- **IP address**: the number address of a computer on a network.
- **DNS**: the internet's phone book that turns names into IP addresses.
- **TTL**: how long an answer may be reused before asking again.
- **Resolver**: the helper that does the looking-up for you and caches answers.
- **TCP**: a protocol that makes sure every byte arrives, in order.
- **UDP**: a protocol that sends small packets with no guarantee they arrive.
- **Handshake**: the hello messages exchanged before a TCP connection can send data.
- **Head-of-line blocking**: one lost piece holding up everything behind it.

## DNS resolution

```text
browser cache -> OS cache -> recursive resolver (ISP / 8.8.8.8)
                                 |  cache miss
                                 v
                         root server  -> "ask .com TLD"
                         .com TLD     -> "ask ns1.example.com"
                         authoritative -> A 203.0.113.10  TTL 60
```

Record types you should know: `A`/`AAAA` (IPv4/IPv6), `CNAME` (alias, not allowed at the zone apex; providers offer ALIAS/ANAME flattening), `NS`, `MX`, `TXT` (verification, SPF), `SRV` (service+port, used by some discovery systems).

```bash
dig +noall +answer www.example.com
```

```text
Sample output
www.example.com.   300   IN   CNAME   example.cdn-provider.net.
example.cdn-provider.net. 60 IN A 203.0.113.10
```

**TTL trade-off:** short TTLs (30-60 s) let you fail over or shift traffic quickly, but increase resolver load and lookup latency; long TTLs are cheap but make changes slow. Some resolvers and clients (notably long-running JVMs with old defaults) ignore or extend TTLs, so DNS failover is never instant.

**DNS for traffic steering:** GeoDNS (answer by resolver location), weighted records (canary 5%), latency-based routing, health-checked failover records. Limits: the answer is cached, it is per resolver not per user, and it cannot react within a TTL.

## TCP vs UDP

| | TCP | UDP |
|---|---|---|
| Connection | 3-way handshake (SYN, SYN-ACK, ACK) | none |
| Delivery | reliable, ordered byte stream, retransmits | best-effort datagrams |
| Flow / congestion control | yes (receive window, cwnd, slow start) | no (app must do it) |
| Head-of-line blocking | yes: one lost segment stalls the stream | no |
| Used by | HTTP/1.1, HTTP/2, gRPC, databases | DNS (mostly), QUIC/HTTP/3, video calls, games |

TCP slow start means a new connection cannot use full bandwidth immediately, which is one reason connection reuse (keep-alive, pooling) matters so much.

```js run
// Model: time to deliver N segments over TCP with slow start (cwnd doubles each RTT until ssthresh).
// Simplified: no loss, no receive-window limit, initial cwnd 10 segments (RFC 6928).
function rttsToSend(segments, initCwnd = 10, ssthresh = 640) {
  let cwnd = initCwnd, sent = 0, rtts = 0;
  while (sent < segments) {
    sent += cwnd; rtts++;
    cwnd = cwnd < ssthresh ? cwnd * 2 : cwnd + 1;
  }
  return rtts;
}
const mss = 1460;
for (const kb of [14, 100, 1000]) {
  const segs = Math.ceil(kb * 1000 / mss);
  console.log(`${kb} KB = ${segs} segments -> ${rttsToSend(segs)} RTTs after handshake`);
}
```

That is why a 14 KB critical HTML payload is a front-end performance rule of thumb: it fits in the first congestion window.

## Exercise: resolve with a cache

Implement `resolve(name, now)` against a fake authoritative table, caching answers until `now >= expiresAt`. Print `hit` or `miss` and the IP for the given query sequence.

```js exercise id=sd-dns-cache
const authoritative = { "api.example.com": { ip: "10.0.0.1", ttl: 60 } };
const cache = new Map();
function resolve(name, now) {
  // TODO return { source: "hit" | "miss", ip }
  return { source: "miss", ip: authoritative[name].ip };
}
for (const t of [0, 30, 59, 60, 100]) {
  const r = resolve("api.example.com", t);
  console.log(t, r.source, r.ip);
}
```

```text expect id=sd-dns-cache
0 miss 10.0.0.1
30 hit 10.0.0.1
59 hit 10.0.0.1
60 miss 10.0.0.1
100 hit 10.0.0.1
```

```js solution id=sd-dns-cache
const authoritative = { "api.example.com": { ip: "10.0.0.1", ttl: 60 } };
const cache = new Map();
function resolve(name, now) {
  const c = cache.get(name);
  if (c && now < c.expiresAt) return { source: "hit", ip: c.ip };
  const a = authoritative[name];
  cache.set(name, { ip: a.ip, expiresAt: now + a.ttl });
  return { source: "miss", ip: a.ip };
}
for (const t of [0, 30, 59, 60, 100]) {
  const r = resolve("api.example.com", t);
  console.log(t, r.source, r.ip);
}
```

## Interview check

**Q: Why is DNS failover slow, and how do you make it faster?**
> Answers are cached for the TTL at resolvers and clients, and some clients ignore TTLs. Use low TTLs on failover records, health-checked records, and prefer failover behind a stable anycast IP or load balancer so DNS does not need to change.

**Q: Why can't a CNAME live at the zone apex?**
> A CNAME cannot coexist with other records, and the apex must have SOA and NS records. DNS providers offer ALIAS/ANAME or CNAME flattening that resolves server-side and returns A records.

**Q: When would you pick UDP over TCP?**
> When late data is useless (voice, video, games) or you implement your own reliability and congestion control (QUIC). Also DNS, for small request/response exchanges.

**Q: What is TCP head-of-line blocking?**
> TCP delivers bytes in order, so one lost segment stalls delivery of everything after it, even data for unrelated HTTP/2 streams on the same connection. HTTP/3 over QUIC removes this at the transport level.

**Q: Why reuse connections?**
> Each new TCP connection costs a handshake RTT, plus TLS (1 RTT with TLS 1.3), plus slow start. Keep-alive and connection pools amortise that and keep cwnd warm.
