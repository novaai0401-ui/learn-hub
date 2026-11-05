---
title: Pub/Sub — fire-and-forget messaging
description: How PUBLISH, SUBSCRIBE and PSUBSCRIBE work, their at-most-once delivery, and when to reach for lists or streams instead.
minutes: 11
objectives:
  - Describe channel and pattern subscriptions and the subscriber connection state
  - Explain at-most-once delivery and what happens to slow or offline subscribers
  - Choose between Pub/Sub, a list queue and a stream
---

## Explain it like I'm 10

Pub/Sub lets one program shout a message on a channel, and every program listening on that channel hears it right away. If nobody is listening, the message is simply gone.

Think of the school loudspeaker. The office announces "Lunch is ready!" Every classroom with its speaker on hears it. A class that was outside on a trip misses it, and there is no recording to play back later.

Tiny example: two apps SUBSCRIBE to "news". One app runs PUBLISH news "hello", which returns 2, the number of listeners. A third app that subscribes a second later never sees "hello". PSUBSCRIBE news.* listens to news.sport and news.weather.

**Words to know**
- **Pub/Sub**: publish/subscribe messaging.
- **Channel**: a named topic that messages are sent to.
- **PUBLISH / SUBSCRIBE**: send a message, or listen to a channel.
- **PSUBSCRIBE**: listen to channels matching a pattern.
- **At-most-once delivery**: a message is delivered once or not at all, never repeated.
- **Durability**: messages are kept until consumed; Pub/Sub has none, so lists or streams are used when that matters.

## The commands

Pub/Sub is not implemented in the emulator, so this section is static.

```redis
# connection 1 (subscriber) — the connection is now in subscribe mode
SUBSCRIBE orders:new
1) "subscribe"
2) "orders:new"
3) (integer) 1

# connection 2 (publisher)
PUBLISH orders:new "o-1001"
(integer) 1          # number of subscribers that received it

# connection 1 receives
1) "message"
2) "orders:new"
3) "o-1001"
```

* `PSUBSCRIBE orders:*` subscribes to a glob pattern; messages arrive as `pmessage`.
* A subscribed connection can only run (P)SUBSCRIBE, (P)UNSUBSCRIBE, PING and QUIT in RESP2 — use a
  dedicated connection, not one from your command pool.
* `PUBSUB CHANNELS`, `PUBSUB NUMSUB ch` inspect live subscriptions.
* Redis 7 adds **sharded pub/sub** (`SSUBSCRIBE`, `SPUBLISH`): in Cluster, classic `PUBLISH` is
  broadcast to every node; sharded channels live on the slot owner and scale.

## Delivery semantics: at most once

* Messages are **not stored**. A subscriber that is offline, reconnecting or not yet subscribed misses
  them forever.
* No acknowledgements, no replay, no consumer groups.
* A slow subscriber's output buffer grows on the server; past `client-output-buffer-limit pubsub` (default
  32mb hard, 8mb for 60 s) Redis **disconnects** it.

Good uses: cache-invalidation broadcasts to app instances, live dashboards, chat typing indicators,
WebSocket fan-out across nodes — anything where a missed message is harmless or recoverable.

## When you need durability: a list per consumer

If every consumer must get every message even while offline, fan out into a durable structure. A
runnable stand-in for "publish to two subscribers":

```redis run
RPUSH inbox:svc-a o-1001
RPUSH inbox:svc-b o-1001
RPUSH inbox:svc-a o-1002
LPOP inbox:svc-a
LRANGE inbox:svc-b 0 -1
```

That works, but you are hand-rolling what **Streams** provide natively — next lesson.

## Exercise: durable fan-out

Deliver message `m1` to the inboxes of `email` and `sms`, then `m2` only to `email`. The `sms` worker
pops its one message; show what is still waiting for `email`.

```redis exercise id=fanout-lists
# TODO: RPUSH x3, LPOP inbox:sms, LRANGE inbox:email
```

```text expect id=fanout-lists
(integer) 1
(integer) 1
(integer) 2
"m1"
1) "m1"
2) "m2"
```

```redis solution id=fanout-lists
RPUSH inbox:email m1
RPUSH inbox:sms m1
RPUSH inbox:email m2
LPOP inbox:sms
LRANGE inbox:email 0 -1
```

## Interview check

- **What delivery guarantee does Redis Pub/Sub give?**
  > At most once. Messages go only to currently connected subscribers and are not persisted; disconnected or slow subscribers lose them.
- **What happens to a slow subscriber?**
  > Its output buffer grows until it hits `client-output-buffer-limit pubsub`, then Redis closes the connection.
- **Where is Pub/Sub the right tool?**
  > Ephemeral broadcast: cache invalidation across app nodes, presence and live UI updates, WebSocket fan-out. Not for jobs or events that must not be lost.
- **How does Pub/Sub behave in Cluster?**
  > Classic PUBLISH is broadcast across the whole cluster bus, which limits scale; Redis 7 sharded pub/sub (SPUBLISH/SSUBSCRIBE) keeps a channel on its slot's shard.
