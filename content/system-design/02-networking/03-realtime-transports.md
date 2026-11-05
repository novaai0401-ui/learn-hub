---
title: Real-time transports - polling, long polling, SSE and WebSockets
description: How each push technique works, what it costs at scale and how to pick one for chat, feeds and notifications.
minutes: 13
objectives:
  - Explain short polling, long polling, Server-Sent Events and WebSockets
  - Estimate connection and request load for each at scale
  - Handle reconnection, ordering and fan-out across many servers
---

## Explain it like I'm 10

Normally a browser asks and the server answers. But chat messages, notifications and live scores need the server to tell you things the moment they happen. This lesson compares four ways to get that "push" feeling.

Think of waiting for a letter. Short polling is walking to the mailbox every 5 minutes. Long polling is standing at the mailbox until the postman comes, then walking back and standing again. Server-Sent Events is a chute from the post office that drops letters straight into your house, one way only. A WebSocket is a walkie-talkie: both sides can talk any time.

Tiny example: 1,000 people polling every 10 seconds make 100 requests per second, even when nothing is new. With a WebSocket each person keeps one open line, and messages flow only when there is news.

Words to know:
- **Polling**: the client repeatedly asking "anything new?"
- **Long polling**: the server holding a request open until it has news or times out.
- **SSE (Server-Sent Events)**: one long response where the server keeps sending events.
- **WebSocket**: a two-way connection that stays open.
- **Gateway**: a server that holds many open connections for users.
- **Fan-out**: delivering one message to many receivers.
- **Backoff with jitter**: waiting longer, by a slightly random amount, before each retry so everyone does not reconnect at once.

## The four options

| | Direction | Transport | Reconnect | Good for |
|---|---|---|---|---|
| Short polling | client pulls every N s | plain HTTP | trivial | low-freshness dashboards |
| Long polling | server holds request until data or timeout | plain HTTP | client re-issues | legacy proxies, fallback |
| SSE (`EventSource`) | server to client | one long HTTP response, `text/event-stream` | built in, with `Last-Event-ID` | feeds, notifications, LLM token streaming |
| WebSocket | full duplex | HTTP Upgrade then frames (RFC 6455) | you build it | chat, collaboration, games |

```text
SSE wire format (Sample output of curl -N /events)
id: 42
event: notification
data: {"text":"Ada liked your post"}

id: 43
data: {"text":"..."}
```

With HTTP/1.1 browsers limit ~6 connections per origin, which used to make several SSE tabs painful; over HTTP/2 SSE streams are multiplexed on one connection.

## Scaling long-lived connections

- Each connection holds memory (and a file descriptor) on a **connection gateway**. Size by concurrent connections, not QPS: e.g. 10M online users / 100k connections per node ≈ 100 gateways.
- L7 load balancers need long idle timeouts and WebSocket support; sticky routing is implicit because the connection stays on one node.
- Fan-out: a message for user U must reach the gateway holding U. Keep a **presence/session registry** (user → gateway) in Redis, or publish on a pub/sub channel per user/room that gateways subscribe to.
- Deploys drain connections; clients must reconnect with **jittered backoff** (otherwise a thundering herd), then resume from the last seen ID.

```js run
// Compare request load: short polling vs long polling vs SSE for 1M clients,
// with an event every 60 s per client on average. Simplified: no failures.
const clients = 1e6, eventEvery = 60;
const shortPoll = (interval) => clients / interval; // requests/sec, most return nothing
const longPoll = (timeout) => clients / Math.min(timeout, eventEvery); // re-issued per event or timeout
console.log("short poll every 5s:", shortPoll(5), "req/s, useful", (clients / eventEvery).toFixed(0));
console.log("long poll 30s timeout:", longPoll(30).toFixed(0), "req/s");
console.log("SSE/WebSocket:", 0, "req/s after connect, events pushed", (clients / eventEvery).toFixed(0), "/s");
```

## Exercise: resume after reconnect

A server keeps a buffer of events with increasing ids. Implement `resume(lastEventId)` returning events after that id, as SSE does with `Last-Event-ID`. If the id is older than the buffer start, return `{ resync: true }` (the client must refetch state).

```js exercise id=sd-sse-resume
const buffer = [{ id: 40, d: "a" }, { id: 41, d: "b" }, { id: 42, d: "c" }, { id: 43, d: "d" }];
function resume(lastEventId) {
  // TODO
  return [];
}
console.log(resume(41));
console.log(resume(43));
console.log(resume(10));
```

```text expect id=sd-sse-resume
[
  {
    "id": 42,
    "d": "c"
  },
  {
    "id": 43,
    "d": "d"
  }
]
[]
{
  "resync": true
}
```

```js solution id=sd-sse-resume
const buffer = [{ id: 40, d: "a" }, { id: 41, d: "b" }, { id: 42, d: "c" }, { id: 43, d: "d" }];
function resume(lastEventId) {
  if (lastEventId < buffer[0].id - 1) return { resync: true };
  return buffer.filter(e => e.id > lastEventId);
}
console.log(resume(41));
console.log(resume(43));
console.log(resume(10));
```

## Interview check

**Q: SSE or WebSocket for a notifications bell?**
> SSE: server to client only, plain HTTP (works with proxies, auth headers via cookies), automatic reconnect with Last-Event-ID. Use WebSocket when the client also sends frequent messages, such as chat typing indicators or collaborative edits.

**Q: How do you route a message to a user connected to one of 200 gateways?**
> Maintain a session registry (user → gateway id) with TTL heartbeats, or use pub/sub where each gateway subscribes to channels for its connected users. The sender publishes; the owning gateway pushes down the socket.

**Q: What happens when you deploy the gateway fleet?**
> Connections drop. Drain gradually, send a reconnect hint, and have clients reconnect with exponential backoff plus jitter and resume from their last acknowledged message id.

**Q: Why is long polling still used?**
> It works through any HTTP infrastructure and corporate proxies; libraries such as Socket.IO use it as a fallback before upgrading.

**Q: What do you size a WebSocket tier by?**
> Concurrent connections and memory per connection (buffers, TLS state), plus message fan-out rate, not request QPS.
