---
title: "HTTP/2 internals: streams, flow-control windows, HPACK, and tuning undici pools"
description: How HTTP/2 multiplexes frames over one connection, how per-stream and connection windows throttle senders, how HPACK's static and dynamic tables shrink headers, and the undici options that matter for outbound traffic.
minutes: 17
objectives:
  - Trace DATA frames from several streams through stream and connection flow-control windows
  - Explain HPACK indexing (static table, dynamic table, eviction) and its security implication
  - Read node:http2 default settings and know which to change
  - Tune undici Agent/Pool options (connections, pipelining, timeouts, allowH2) for a service
---

## Explain it like I'm 10

Inside HTTP/2, data travels as small frames, each tagged with which request (stream) it belongs to. Flow control windows limit how much a sender may send before the receiver says "more please", per stream and per connection. HPACK shrinks repeated headers using shared tables. The lesson ends with the undici settings that matter for outgoing traffic.

Think of a conveyor belt carrying parcels for many customers, each with a customer label. Each customer can only accept a few parcels at a time and waves for more. Repeated address labels are replaced by short codes both sides already know.

Example: the default window is 65,535 bytes (about 64 KB), so the sender pauses after that much until the receiver sends a WINDOW_UPDATE. A header sent before, like a long authorization token, can be sent again as a one-byte index number. For undici, the big fix is timeouts: it waits up to 300 seconds for headers by default, so you lower that and cap connections per server.

**Words to know**
- **Frame**: the basic unit of HTTP/2 data.
- **Stream**: one request and response inside a connection.
- **Flow-control window**: how many bytes may be sent before acknowledgement.
- **WINDOW_UPDATE**: a frame that grants more window.
- **HPACK**: HTTP/2 header compression with static and dynamic tables.
- **undici pool options**: settings like connections, pipelining and timeouts.

Lesson 02 gave the one-screen view of HTTP/2. Interviewers who probe further ask "how does flow control work?" or "why does HPACK help with cookies?". This lesson models both.

## Frames, streams and the connection

An HTTP/2 connection carries **frames**. Each frame has a type (`HEADERS`, `DATA`, `SETTINGS`, `WINDOW_UPDATE`, `RST_STREAM`, `PING`, `GOAWAY`...), a length and a **stream id**. Client-initiated streams use odd ids (1, 3, 5...), stream 0 is the connection itself. A request is a `HEADERS` frame (plus `CONTINUATION`s) and optional `DATA` frames; `END_STREAM` closes that side. Frames from different streams **interleave** on the wire, which is multiplexing.

Real defaults in Node 24 (`http2.getDefaultSettings()`, nghttp2 1.67):

| Setting | Default | Meaning |
|---|---|---|
| `headerTableSize` | 4096 | HPACK dynamic table size in bytes |
| `initialWindowSize` | 65535 | per-stream flow-control window in bytes |
| `maxFrameSize` | 16384 | largest DATA payload per frame |
| `maxConcurrentStreams` | 4294967295 (unlimited) | streams a peer may open; **set a limit** on servers (e.g. 100-250) |
| `enablePush` | true | server push; browsers ignore it, leave it unused |

The connection window also starts at 65535 and is only raised with `WINDOW_UPDATE` on stream 0 (`session.setLocalWindowSize()` in Node).

## Flow control

Each receiver advertises how many bytes it is willing to buffer: one window **per stream** and one for **the whole connection**. A sender may put `n` bytes of DATA on the wire only if `n <= min(stream window, connection window)`, and every byte sent decrements both. The receiver sends `WINDOW_UPDATE` (stream id, increment) as the application consumes data. Only DATA frames are flow-controlled; HEADERS are not.

Why two levels: the stream window stops one slow consumer (a stalled download) from hogging memory, and the connection window bounds the total. This is HTTP/2's backpressure, the same idea as `highWaterMark` in Node streams, and Node's `Http2Stream` maps one onto the other: if your stream handler stops reading, Node stops sending `WINDOW_UPDATE`s and the peer stalls.

The model sends frames round-robin across streams, as nghttp2 does by default, respecting both windows. Simplified: tiny byte counts, no HEADERS frames, no priorities, and the updates arrive at fixed rounds.

```js run
function sendFrames({ streams, connWindow, streamWindow, maxFrame, updates = {} }) {
  const conn = { window: connWindow };
  const st = streams.map(s => ({ ...s, left: s.bytes, window: streamWindow }));
  const frames = [];
  for (let round = 1; st.some(s => s.left > 0) && round < 100; round++) {
    let progressed = false;
    for (const s of st) {
      if (s.left === 0) continue;
      const n = Math.min(maxFrame, s.left, s.window, conn.window);
      if (n <= 0) continue;
      s.left -= n; s.window -= n; conn.window -= n; progressed = true;
      frames.push(`DATA ${s.id} ${n}${s.left === 0 ? " END_STREAM" : ""}`);
    }
    const u = updates[round];
    if (u) for (const [id, inc] of Object.entries(u)) {
      if (id === "0") conn.window += inc; else st.find(s => s.id === +id).window += inc;
      frames.push(`WINDOW_UPDATE ${id} +${inc}`);
    }
    if (!progressed && !u) { frames.push(`BLOCKED conn=${conn.window} ${st.filter(s => s.left).map(s => `s${s.id}=${s.window}`).join(" ")}`); break; }
  }
  return frames.join("\n");
}
console.log("-- stream window 30: stream 1 stalls on its own window --");
console.log(sendFrames({ streams: [{ id: 1, bytes: 40 }, { id: 3, bytes: 10 }, { id: 5, bytes: 25 }], connWindow: 100, streamWindow: 30, maxFrame: 16 }));
console.log("-- connection window 50: everyone stalls --");
console.log(sendFrames({ streams: [{ id: 1, bytes: 40 }, { id: 3, bytes: 30 }], connWindow: 50, streamWindow: 64, maxFrame: 16 }));
```

In the first case streams 3 and 5 finish while stream 1 waits for a `WINDOW_UPDATE` on stream 1: one slow stream does not block the others (no **application-level** head-of-line blocking). In the second, the connection window is exhausted and nothing moves. The classic production symptom is a gRPC or HTTP/2 client with a default 64 KiB window on a high-latency link: throughput is capped at window / RTT (64 KiB / 100 ms is about 650 KB/s) however big the pipe. Raising `initialWindowSize` and the connection window fixes it.

```js exercise id=h2-flow-control
// Same scenario as the second case, but the receiver sends WINDOW_UPDATE 0 +40 after
// round 2. Complete the TODO lines so the sender respects BOTH windows and applies the
// update. Expected:
// DATA 1 16
// DATA 3 16
// DATA 1 16
// DATA 3 2
// WINDOW_UPDATE 0 +40
// DATA 1 8 END_STREAM
// DATA 3 12 END_STREAM
function sendFrames({ streams, connWindow, streamWindow, maxFrame, updates = {} }) {
  const conn = { window: connWindow };
  const st = streams.map(s => ({ ...s, left: s.bytes, window: streamWindow }));
  const frames = [];
  for (let round = 1; st.some(s => s.left > 0) && round < 100; round++) {
    let progressed = false;
    for (const s of st) {
      if (s.left === 0) continue;
      const n = Math.min(maxFrame, s.left);           // TODO: also limit by both windows
      if (n <= 0) continue;
      s.left -= n; progressed = true;                 // TODO: decrement both windows
      frames.push(`DATA ${s.id} ${n}${s.left === 0 ? " END_STREAM" : ""}`);
    }
    // TODO: apply updates[round] (id "0" = connection) and log "WINDOW_UPDATE <id> +<inc>"
    if (!progressed) { frames.push("BLOCKED"); break; }
  }
  return frames.join("\n");
}
console.log(sendFrames({ streams: [{ id: 1, bytes: 40 }, { id: 3, bytes: 30 }], connWindow: 50, streamWindow: 64, maxFrame: 16, updates: { 2: { 0: 40 } } }));
```

```text expect id=h2-flow-control
DATA 1 16
DATA 3 16
DATA 1 16
DATA 3 2
WINDOW_UPDATE 0 +40
DATA 1 8 END_STREAM
DATA 3 12 END_STREAM
```

```js solution id=h2-flow-control
function sendFrames({ streams, connWindow, streamWindow, maxFrame, updates = {} }) {
  const conn = { window: connWindow };
  const st = streams.map(s => ({ ...s, left: s.bytes, window: streamWindow }));
  const frames = [];
  for (let round = 1; st.some(s => s.left > 0) && round < 100; round++) {
    let progressed = false;
    for (const s of st) {
      if (s.left === 0) continue;
      const n = Math.min(maxFrame, s.left, s.window, conn.window);
      if (n <= 0) continue;
      s.left -= n; s.window -= n; conn.window -= n; progressed = true;
      frames.push(`DATA ${s.id} ${n}${s.left === 0 ? " END_STREAM" : ""}`);
    }
    const u = updates[round];
    if (u) for (const [id, inc] of Object.entries(u)) {
      if (id === "0") conn.window += inc; else st.find(s => s.id === +id).window += inc;
      frames.push(`WINDOW_UPDATE ${id} +${inc}`);
    }
    if (!progressed && !u) { frames.push("BLOCKED"); break; }
  }
  return frames.join("\n");
}
console.log(sendFrames({ streams: [{ id: 1, bytes: 40 }, { id: 3, bytes: 30 }], connWindow: 50, streamWindow: 64, maxFrame: 16, updates: { 2: { 0: 40 } } }));
```

(Round 1 sends 32 bytes, round 2 another 18 and the connection window hits 0; the update arrives at the end of round 2; round 3 finishes both streams with 20 of the 40 new bytes.)

## HPACK

HTTP/1.1 resends every header as text on every request: a 2 KB cookie plus a 1 KB bearer token, 50 times per page. HPACK (RFC 7541) compresses headers with three tools:

1. A **static table** of 61 common entries, e.g. 2 = `:method: GET`, 4 = `:path: /`, 7 = `:scheme: https`, 8 = `:status: 200`, 23 = `authorization` (name only), 58 = `user-agent` (name only).
2. A **dynamic table**, per connection and per direction, starting at index 62, newest entry first. "Literal with incremental indexing" sends a header once and adds it; next time it costs one byte.
3. **Huffman coding** of literal strings (ignored in the model).

Entry size is `name.length + value.length + 32` bytes; when the table exceeds `headerTableSize` (4096 by default) the **oldest** entries are evicted.

The model encodes the same request twice on one connection. Simplified: byte counts assume one-byte length prefixes and no Huffman, and only part of the static table is listed.

```js setup
const STATIC = [];
Object.assign(STATIC, { 1: [":authority", ""], 2: [":method", "GET"], 3: [":method", "POST"], 4: [":path", "/"], 5: [":path", "/index.html"],
  6: [":scheme", "http"], 7: [":scheme", "https"], 8: [":status", "200"], 16: ["accept-encoding", "gzip, deflate"], 19: ["accept", ""],
  23: ["authorization", ""], 32: ["cookie", ""], 58: ["user-agent", ""] });
function createEncoder(maxSize = 4096) {
  const dyn = []; let size = 0;
  const entrySize = ([n, v]) => n.length + v.length + 32;
  const find = (n, v) => {
    for (let i = 1; i < STATIC.length; i++) if (STATIC[i] && STATIC[i][0] === n && STATIC[i][1] === v) return { full: i };
    for (let i = 0; i < dyn.length; i++) if (dyn[i][0] === n && dyn[i][1] === v) return { full: 62 + i };
    for (let i = 1; i < STATIC.length; i++) if (STATIC[i] && STATIC[i][0] === n) return { name: i };
    for (let i = 0; i < dyn.length; i++) if (dyn[i][0] === n) return { name: 62 + i };
    return {};
  };
  return {
    encode(headers) {
      let bytes = 0; const ops = [];
      for (const [n, v] of headers) {
        const f = find(n, v);
        if (f.full) { ops.push(`idx ${f.full}`); bytes += 1; continue; }
        ops.push(f.name ? `lit+idx name=${f.name}` : "lit+idx new-name");
        bytes += 1 + (f.name ? 0 : n.length + 1) + v.length + 1;
        const e = [n, v]; dyn.unshift(e); size += entrySize(e);
        while (size > maxSize) size -= entrySize(dyn.pop());
      }
      return { ops: ops.join(", "), bytes, dynEntries: dyn.length, dynSize: size };
    },
  };
}
const REQUEST = [[":method", "GET"], [":scheme", "https"], [":path", "/api/orders"], [":authority", "api.acme.dev"],
  ["authorization", "Bearer eyJhbGciOi.payload.sig"], ["user-agent", "web/1.0"]];
```

```js run
const enc = createEncoder();
const first = enc.encode(REQUEST), second = enc.encode(REQUEST);
console.log(`request 1: ${first.bytes} bytes  ${first.ops}`);
console.log(`request 2: ${second.bytes} bytes  ${second.ops}`);
console.log(`dynamic table: ${second.dynEntries} entries, ${second.dynSize} of 4096 bytes`);
```

Request 2 costs 6 bytes: every header is now a one-byte index (62 is the newest entry, `user-agent`). The 225-byte dynamic table is 48 (`:path`) + 54 (`:authority`) + 74 (`authorization`) + 49 (`user-agent`).

```js exercise id=hpack-eviction
// With a tiny 100-byte dynamic table, each new entry evicts the previous ones, so the
// second request gains nothing. Using createEncoder from the hidden setup, print for
// table sizes 4096 and 100: "<size>: second request <bytes> bytes, <n> entries, <s> bytes used".
// Expected:
// 4096: second request 6 bytes, 4 entries, 225 bytes used
// 100: second request 69 bytes, 1 entries, 49 bytes used
// TODO
```

```text expect id=hpack-eviction
4096: second request 6 bytes, 4 entries, 225 bytes used
100: second request 69 bytes, 1 entries, 49 bytes used
```

```js solution id=hpack-eviction
for (const size of [4096, 100]) {
  const enc = createEncoder(size);
  enc.encode(REQUEST);
  const r = enc.encode(REQUEST);
  console.log(`${size}: second request ${r.bytes} bytes, ${r.dynEntries} entries, ${r.dynSize} bytes used`);
}
```

Security notes interviewers like: compression plus attacker-controlled data leaks secrets through sizes (CRIME/BREACH; HPACK resists it by not compressing across header boundaries and allowing "never indexed" literals for values such as `authorization` and cookies). The dynamic table and `maxHeaderListSize` also bound memory per connection, and HTTP/2-specific DoS attacks target the framing: **Rapid Reset** (CVE-2023-44487: open and immediately `RST_STREAM` thousands of streams; Node patched it in October 2023), and CONTINUATION floods (2024). Limit `maxConcurrentStreams` and keep Node patched.

## Tuning undici (and therefore `fetch`)

Node 24 bundles undici 7 (`process.versions.undici`). Global `fetch` uses a global `Agent`, which keeps one `Pool` per origin, which holds `Client`s, one per TCP connection.

```js
import { Agent, Pool, setGlobalDispatcher, interceptors } from "undici";

setGlobalDispatcher(new Agent({
  connections: 64,            // max sockets PER ORIGIN (default: unlimited). Cap it: it is your bulkhead.
  pipelining: 1,              // requests in flight per socket (HTTP/1.1 pipelining). Keep 1 unless the server is known-good.
  keepAliveTimeout: 4_000,    // idle socket lifetime when the server sends no Keep-Alive hint (default 4 s)
  keepAliveMaxTimeout: 600_000,
  connect: { timeout: 2_000 },// TCP+TLS connect timeout (default 10 s)
  headersTimeout: 5_000,      // time to receive response headers (default 300 s!)
  bodyTimeout: 10_000,        // max gap between body chunks (default 300 s!)
  allowH2: true,              // negotiate HTTP/2 via ALPN when the server offers it
}).compose(interceptors.retry({ maxRetries: 2, minTimeout: 100, timeoutFactor: 2 })));

const catalog = new Pool("http://catalog:8080", { connections: 16 });   // a dedicated pool for one hot upstream
const { statusCode, body } = await catalog.request({ method: "GET", path: "/items?limit=20" });
const items = await body.json();
```

Rules of thumb:

* **Set timeouts.** undici's 300-second header and body defaults mean a hung upstream holds a socket and a request for five minutes. Use `AbortSignal.timeout()` per request for an overall deadline, and lower `headersTimeout`/`bodyTimeout` as a safety net.
* **Cap `connections` per origin** so one slow upstream cannot open thousands of sockets (bulkhead); queueing inside the pool then becomes visible as latency. Size it from Little's law: connections ≈ requests per second × average latency in seconds (200 rps × 0.05 s ≈ 10, add headroom).
* `keepAliveTimeout` on the client must be **shorter** than the server's idle timeout, or you will reuse sockets the server just closed (`ECONNRESET`/`UND_ERR_SOCKET`). It is the mirror image of the server-side ALB rule in lesson 01.
* Retry only idempotent requests (the retry interceptor does this by default for its listed methods and status codes).
* Always consume or cancel bodies, or the socket never returns to the pool.
* Metrics: `pool.stats` (connected, free, pending, running, queued, size) tell you whether you are pool-bound.

## Interview check

**Q: How does HTTP/2 flow control work?**
> Receivers advertise a window per stream and one per connection (65,535 bytes by default). Senders may only send DATA up to the minimum of both and must wait for `WINDOW_UPDATE` frames as the receiver consumes data. Only DATA is flow-controlled. It gives per-stream backpressure so one slow stream does not starve the rest.

**Q: A gRPC stream between regions tops out at a few hundred KB/s on a fast link. Why?**
> The default 64 KiB windows cap throughput at window/RTT. Raise the stream and connection windows (`initialWindowSize`, `setLocalWindowSize`) or use a client with BDP-based window tuning.

**Q: How does HPACK compress headers?**
> A 61-entry static table of common headers, a per-connection dynamic table (default 4,096 bytes, FIFO eviction, entry size name + value + 32) that turns repeated headers into one-byte indexes, and Huffman coding for literals. Sensitive values can be sent as never-indexed literals.

**Q: What HTTP/2-specific attacks should a Node server operator know?**
> Rapid Reset (CVE-2023-44487), where clients open and cancel streams in a tight loop, and CONTINUATION floods. Mitigate with patched Node, a sane `maxConcurrentStreams`, header size limits and usually by terminating HTTP/2 at a hardened proxy.

**Q: Which undici settings do you change for production?**
> Lower `headersTimeout`/`bodyTimeout` from 300 s and add per-request `AbortSignal.timeout`, cap `connections` per origin as a bulkhead, keep `keepAliveTimeout` below the upstream's idle timeout, a dedicated `Pool` for hot upstreams, retries only for idempotent calls, and watch pool stats for queueing.
