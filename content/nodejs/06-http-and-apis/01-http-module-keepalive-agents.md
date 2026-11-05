---
title: "The http module, keep-alive and agents"
description: A raw http server, request/response as streams, server timeouts and the load-balancer 502 trap, and client agents with connection pooling.
minutes: 16
objectives:
  - Write a raw http server and explain req/res as streams
  - Configure keepAliveTimeout, headersTimeout and requestTimeout and explain the ALB 502 bug
  - Explain how http.Agent pools sockets (maxSockets, keepAlive) and why reuse matters
---

## Explain it like I'm 10

Node's http module lets you build a web server or make web requests directly. Requests and responses are streams. Keep-alive reuses one connection for many requests, which is faster, but timeout settings must match the load balancer's or you get random errors. On the client side, an agent keeps a pool of reusable connections.

Think of phone calls. Hanging up and redialling for every sentence is slow; keeping the line open (keep-alive) is faster. But if one side hangs up after 5 seconds of silence while the other thinks it is still open, the next sentence is lost.

Example: Node's server keep-alive timeout is 5 s and the load balancer's is 60 s. The load balancer reuses a connection Node just closed and returns a 502. Fix: make Node's timeout longer than the load balancer's.

**Words to know**
- **http.createServer**: creates an HTTP server.
- **Keep-alive**: reusing a TCP connection for multiple requests.
- **keepAliveTimeout**: how long the server keeps an idle connection open.
- **502 Bad Gateway**: the proxy got an invalid response from upstream.
- **Agent**: manages outgoing connections and pooling.
- **Connection pool**: a set of reusable open connections.

## The raw server

```js
import http from "node:http";

const server = http.createServer(async (req, res) => {
  // req: IncomingMessage (Readable). res: ServerResponse (Writable).
  if (req.method === "POST" && req.url === "/echo") {
    let size = 0; const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > 1e6) { res.writeHead(413).end(); req.destroy(); return; }   // cap bodies
      chunks.push(c);
    }
    const body = Buffer.concat(chunks);
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": body.length });
    return res.end(body);
  }
  res.statusCode = 404; res.end("not found");
});
server.listen(3000);
```

Everything frameworks do sits on this: parsing `req.url` (`new URL(req.url, "http://x")`), reading the body stream, setting headers before the first `write` (after that, `ERR_HTTP_HEADERS_SENT`), and ending the response exactly once.

## Keep-alive on the server

HTTP/1.1 connections are persistent by default. After a response, the server keeps the socket open waiting for the next request for `server.keepAliveTimeout` (default **5 s**).

The famous production bug: an AWS ALB (idle timeout 60 s) or nginx upstream keeps a pooled connection to your Node pod. Node closes it after 5 s idle; at the same moment the LB sends a new request on it, and the LB returns **502** to the user. Rule: **the backend's keep-alive timeout must be longer than the proxy's idle timeout**.

```js
server.keepAliveTimeout = 65_000;   // > ALB's 60 s idle timeout
server.headersTimeout = 66_000;     // must be > keepAliveTimeout (Node checks headers on the same socket)
server.requestTimeout = 300_000;    // default since Node 18; whole-request limit, protects from slowloris
```

## Agents on the client

Every outgoing `http.request` goes through an `http.Agent` that pools sockets **per origin** (host:port):

* `maxSockets` (default `Infinity`) per origin; excess requests wait in the agent's queue.
* `keepAlive`: reuse idle sockets instead of closing them. The **global agent has `keepAlive: true` since Node 19**. Older code that creates `new http.Agent()` without the option still opens a new TCP (and TLS) connection per request.
* `maxFreeSockets` (default 256) idle sockets kept; `timeout` for idle sockets.

Why it matters: a TLS 1.3 handshake costs at least one extra round trip, plus a `dns.lookup` on the thread pool, plus CPU for key exchange. Under load, no keep-alive means thousands of sockets in `TIME_WAIT` and ephemeral port exhaustion (`EADDRNOTAVAIL`).

```js
const agent = new https.Agent({ keepAlive: true, maxSockets: 50, maxFreeSockets: 10, timeout: 60_000 });
https.get({ host: "api.internal", path: "/users/1", agent }, res => { /* must consume res! */ res.resume(); });
```

Always consume or `resume()` the response; an unread response body keeps the socket busy and never returns it to the pool, a classic "requests hang after N calls" bug where N = maxSockets.

## Modelling the pool

The model below is an agent with `maxSockets`, a FIFO wait queue and optional keep-alive. Each request costs `connect` time on a new socket plus `rtt` for the exchange. Simplifications: one origin, fixed costs, idle sockets never time out.

```js run
function simulateAgent({ requests, maxSockets, keepAlive, connect = 30, rtt = 10 }) {
  const slots = [];                           // sockets (or socket slots), each { freeAt }
  let opened = 0, lastDone = 0;
  for (const r of requests) {                 // r = submit time, served FIFO
    let s = slots.filter(x => x.freeAt <= r).sort((a, b) => a.freeAt - b.freeAt)[0];
    let start = r, cost = rtt;
    if (s) {                                  // an idle socket exists
      if (!keepAlive) { opened++; cost += connect; }   // without keep-alive it was closed: reconnect
    } else if (slots.length < maxSockets) {   // open a new socket
      s = { freeAt: r }; slots.push(s); opened++; cost += connect;
    } else {                                  // at maxSockets: wait in the agent queue
      s = slots.sort((a, b) => a.freeAt - b.freeAt)[0]; start = s.freeAt;
      if (!keepAlive) { opened++; cost += connect; }
    }
    s.freeAt = start + cost; lastDone = Math.max(lastDone, s.freeAt);
  }
  return { opened, lastDone };
}
const burst = Array.from({ length: 20 }, (_, i) => i * 5);   // 20 requests, one every 5 units
console.log("keepAlive true :", simulateAgent({ requests: burst, maxSockets: 4, keepAlive: true }));
console.log("keepAlive false:", simulateAgent({ requests: burst, maxSockets: 4, keepAlive: false }));
```

With keep-alive, only the first few requests pay the connection cost; without it every request does, and queueing compounds the delay.

```js exercise id=agent-reuse
// A simpler question: N sequential requests (each starts after the previous ends).
// Each new connection costs `connect`, each exchange costs `rtt`.
// Write totalTime(n, keepAlive) and print for n=10, connect=30, rtt=10:
// keepAlive=true total=130
// keepAlive=false total=400
function totalTime(n, keepAlive, connect = 30, rtt = 10) {
  // TODO
  return 0;
}
for (const ka of [true, false]) console.log(`keepAlive=${ka} total=${totalTime(10, ka)}`);
```

```text expect id=agent-reuse
keepAlive=true total=130
keepAlive=false total=400
```

```js solution id=agent-reuse
function totalTime(n, keepAlive, connect = 30, rtt = 10) {
  return keepAlive ? connect + n * rtt : n * (connect + rtt);
}
for (const ka of [true, false]) console.log(`keepAlive=${ka} total=${totalTime(10, ka)}`);
```

## Interview check

**Q: Users see sporadic 502s from the ALB in front of a Node service, with no errors in Node logs. Why?**
> Keep-alive race: Node's `keepAliveTimeout` (5 s default) is shorter than the ALB idle timeout (60 s), so Node closes an idle pooled connection just as the ALB reuses it. Set `keepAliveTimeout` above the LB timeout and `headersTimeout` above that.

**Q: What does an `http.Agent` do?**
> It pools sockets per origin, limits concurrency with `maxSockets`, queues the excess, and with `keepAlive` reuses idle sockets to avoid TCP/TLS handshakes and DNS lookups.

**Q: Outbound requests hang after exactly 50 calls. What do you check?**
> `maxSockets: 50` plus responses that are never consumed (no `res.resume()` / body not read), so sockets never return to the pool. Also missing timeouts on a slow upstream.

**Q: Is keep-alive on by default for outgoing requests?**
> For the global agent, yes since Node 19. Custom agents still default to `keepAlive: false`, and `fetch` (undici) pools and reuses connections by default.

**Q: What protects a Node server from slowloris?**
> `headersTimeout` and `requestTimeout` (300 s default since Node 18), body size limits, and in practice a reverse proxy/LB that buffers requests before forwarding.
