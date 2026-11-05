---
title: HTTP/1.1 vs HTTP/2 vs HTTP/3
description: Same semantics, different wire. Connections, head-of-line blocking, multiplexing, HPACK/QPACK, QUIC and what each change means for API design.
minutes: 13
objectives:
  - Separate HTTP semantics (RFC 9110) from the wire versions
  - Model head-of-line blocking at the HTTP and TCP layers
  - Know what HTTP/2 and HTTP/3 change for API designers
---

## Explain it like I'm 10

HTTP has several versions, 1.1, 2 and 3. They all mean the same things (methods, status codes, headers), but they carry messages across the network in different ways, which affects speed.

Think of sending lots of parcels between two towns. HTTP/1.1 is a single-lane road: one van at a time per road, so a slow van blocks everyone behind it. HTTP/2 is one big road where many small boxes from different orders share the trip, but if the road itself gets blocked, every box waits. HTTP/3 uses a new road type where a blockage only holds up that one order.

Tiny example: a page needs 30 small files. With HTTP/1.1, the browser opens about six connections and queues the rest. With HTTP/2, all 30 travel together over one connection. Headers are also squeezed smaller so repeating them is cheap.

Words to know:
- **Connection**: a link between client and server that carries requests.
- **Head-of-line blocking**: one slow item holding up everything behind it.
- **Multiplexing**: many requests sharing one connection at once.
- **HPACK / QPACK**: header compression for HTTP/2 and HTTP/3.
- **TCP**: the classic reliable network transport.
- **QUIC**: a newer transport used by HTTP/3.

## One semantics, three wire formats

Since 2022 HTTP is specified as **semantics** (RFC 9110: methods, status codes, headers) plus one
document per wire version: HTTP/1.1 (RFC 9112), HTTP/2 (RFC 9113), HTTP/3 (RFC 9114). Your API design is
the same on all three. What changes is performance and some operational behaviour.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP (+TLS) | TCP + TLS (h2), negotiated by ALPN | QUIC over UDP, TLS 1.3 built in |
| Framing | text, one request at a time per connection | binary frames, many **streams** per connection | binary frames on QUIC streams |
| Concurrency | ~6 connections per origin in browsers | one connection, multiplexed | one connection, multiplexed |
| Header compression | none | HPACK | QPACK |
| Head-of-line blocking | at HTTP level (pipelining unusable) | gone at HTTP level, **still at TCP** level | gone: loss on one stream does not stall others |
| Setup cost | TCP + TLS 1.3 = 2 RTT | same | 1 RTT, 0-RTT on resumption |
| Connection migration | no | no | yes (connection IDs survive a Wi-Fi to 4G switch) |

HTTP/2 server push was removed from Chrome and is effectively dead; use `103 Early Hints` instead.

## Model it

```python run
import math

def h1(n, rtt, conns):            # each connection carries one request per RTT
    return 2 * rtt + math.ceil(n / conns) * rtt

def h2(n, rtt):                   # all requests multiplexed in one round trip
    return 2 * rtt + rtt

def h2_with_loss(n, rtt, rto):    # one lost TCP segment stalls EVERY stream until retransmit
    return h2(n, rtt) + rto

def h3_with_loss(n, rtt, rto, streams_hit=1):
    # QUIC: only the stream that lost a packet waits; the page finishes when the slowest stream does
    return 1 * rtt + rtt + rto      # worst stream; the others completed at 2*rtt

n, rtt = 30, 50
print("HTTP/1.1, 1 conn :", h1(n, rtt, 1), "ms")
print("HTTP/1.1, 6 conns:", h1(n, rtt, 6), "ms")
print("HTTP/2           :", h2(n, rtt), "ms")
print("HTTP/2, 1 loss   :", h2_with_loss(n, rtt, 200), "ms (all 30 streams wait)")
print("HTTP/3, 1 loss   :", h3_with_loss(n, rtt, 200), "ms (only 1 stream waits, 29 done at", 2 * rtt, "ms)")
```

A toy model, but the shape is real: HTTP/2 wins big on latency-bound pages, and HTTP/3 wins on lossy
mobile networks.

## What it means for API design

* **Chatty APIs hurt less on HTTP/2**, but every call still costs server work and a round trip if it is
  dependent on a previous one. N+1 over HTTP (module 12) is a latency problem, not just a connection problem.
* **Domain sharding and sprite-style bundling** (HTTP/1 tricks) are counterproductive on HTTP/2.
* **gRPC requires HTTP/2** (trailers, streams). Browsers cannot use raw gRPC; they need gRPC-Web or Connect.
* Long-lived streams (SSE, gRPC streaming) share one connection on HTTP/2, removing the six-connection
  limit that hurt SSE on HTTP/1.1.
* Load balancers: with one long-lived HTTP/2 connection per client, L4 balancing is uneven. Use L7
  (per-request) balancing for HTTP/2 and gRPC.

```bash
curl -sI --http2 https://example.com | head -1      # HTTP/2 200
curl -sI --http3 https://cloudflare.com | head -1    # needs a curl built with HTTP/3
# nginx: listen 443 ssl; http2 on;   listen 443 quic reuseport; add_header Alt-Svc 'h3=":443"; ma=86400';
```

Clients discover HTTP/3 through the `Alt-Svc` response header or an HTTPS DNS record, then switch.

## Exercise: page-load model

Write `load_time(n, rtt, proto)` for `proto` in `"h1"` (6 connections), `"h1-single"`, `"h2"`, `"h3"`,
no packet loss. Setup: 2 RTT for TCP+TLS 1.3, 1 RTT for QUIC. Then h1 needs `ceil(n/conns)` rounds,
h2 and h3 need one round.

```python exercise id=load
import math

def load_time(n, rtt, proto):
    # TODO
    return 0

for proto in ["h1-single", "h1", "h2", "h3"]:
    print(proto, load_time(30, 50, proto), load_time(4, 100, proto))
```

```text expect id=load
h1-single 1600 600
h1 350 300
h2 150 300
h3 100 200
```

```python solution id=load
import math

def load_time(n, rtt, proto):
    if proto == "h3":
        return 1 * rtt + rtt
    setup = 2 * rtt
    if proto == "h2":
        return setup + rtt
    conns = 1 if proto == "h1-single" else 6
    return setup + math.ceil(n / conns) * rtt

for proto in ["h1-single", "h1", "h2", "h3"]:
    print(proto, load_time(30, 50, proto), load_time(4, 100, proto))
```

## Interview check

**Q: Did HTTP/2 change REST semantics?**
> No. Methods, status codes and headers are defined once in RFC 9110. HTTP/2 changed the wire: binary framing, multiplexed streams, HPACK. HTTP/3 moved to QUIC.

**Q: HTTP/2 removed head-of-line blocking. True?**
> Only at the HTTP layer. All streams share one TCP byte stream, so a lost packet stalls every stream until retransmission. HTTP/3 over QUIC fixes this because loss recovery is per stream.

**Q: Why does gRPC not work directly from browsers?**
> It relies on HTTP/2 features (trailers, fine control of frames) that browser fetch APIs do not expose. gRPC-Web or Connect add a translation layer (often an Envoy proxy).

**Q: What load-balancing issue does HTTP/2 introduce?**
> Clients hold one long-lived connection, so connection-level (L4) balancing pins all of a client's requests to one backend. Use L7 balancing that spreads streams, and cap connection age so clients rebalance.

**Q: What replaced HTTP/2 server push?**
> `103 Early Hints` (send `Link: rel=preload` hints before the final response) plus preload headers. Push was hard to get right and was removed from Chrome.
