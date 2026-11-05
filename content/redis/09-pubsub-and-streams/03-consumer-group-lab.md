---
title: "Lab: stream IDs, the PEL, XAUTOCLAIM and dead letters"
description: Practise consumer-group mechanics (ID generation, pending entries, acknowledgement, idle-time claiming and a dead-letter policy) by modelling what the server does in JavaScript.
minutes: 15
objectives:
  - Predict the IDs XADD generates within one millisecond
  - Trace the PEL through XREADGROUP, XACK and XAUTOCLAIM
  - Implement a delivery-count based dead-letter policy
---

## Explain it like I'm 10

This lab rebuilds how stream consumer groups work, in JavaScript, because the browser tool cannot run the real commands. You practise how IDs are made, how pending entries are tracked, how stuck entries are reclaimed, and when to give up on a bad message.

Think of practising a library loan system with index cards on a table. Each card has a number, a borrower and a time it was taken. If a card has been out too long, the librarian reassigns it. If a book keeps coming back damaged, it goes to a special shelf.

Tiny example: two entries in the same millisecond 500 get IDs 500-0 and 500-1. An entry idle for 60 seconds is claimed by another worker with XAUTOCLAIM. Once its delivery count goes above 3, the reclaimer copies it to a dead-letter stream and then acknowledges it.

**Words to know**
- **Stream ID**: milliseconds-sequence, always increasing.
- **PEL**: pending entries list, messages delivered but not acknowledged.
- **Idle time**: how long since an entry was last delivered.
- **XAUTOCLAIM**: reassigns entries idle longer than a limit.
- **Delivery count**: how many times an entry was delivered.
- **Dead letter**: a place for messages that keep failing.

## Why this lab is in JavaScript

The course emulator does **not** implement any `X*` stream command. Real Redis does. The cells here
model the server state (the stream, the group's last-delivered ID and the PEL) so you can practise the
behaviour an interviewer asks about. The matching real commands are shown with each cell.

## IDs are `<ms>-<seq>`

`XADD key * ...` uses the server clock in milliseconds. A second entry in the same millisecond gets
the next sequence number. If the clock goes backwards, Redis keeps the last ID's time and increments
the sequence, so IDs never decrease.

```js run
let last = { ms: 0, seq: -1 };
function xadd(nowMs) {
  const ms = Math.max(nowMs, last.ms);
  last = ms === last.ms ? { ms, seq: last.seq + 1 } : { ms, seq: 0 };
  return `${last.ms}-${last.seq}`;
}
console.log(xadd(1000));
console.log(xadd(1000));
console.log(xadd(1001));
console.log(xadd(999));
```

The two entries at ms 1000 become `1000-0` and `1000-1`. The clock moving back to 999 still yields
`1001-1`, after `1001-0`.

## Exercise: crash, idle, XAUTOCLAIM

Real commands for this scenario:

```redis
XGROUP CREATE orders g 0
XREADGROUP GROUP g c1 COUNT 2 STREAMS orders >   # c1 gets 1-0, 2-0
XACK orders g 1-0                                # c1 crashes before acking 2-0
XREADGROUP GROUP g c2 COUNT 10 STREAMS orders >  # c2 gets 3-0
XACK orders g 3-0
XAUTOCLAIM orders g c2 60000 0-0                 # 70 s later: c2 takes 2-0
```

The stream holds `1-0`, `2-0` and `3-0`. Implement `readNew` (deliver entries after the group's
last-delivered ID, add them to the PEL with delivery count 1), `ack`, and `autoclaim` (move entries idle at least
`minIdle` ms to the claiming consumer, add 1 to the delivery count and reset the idle time).

```js exercise id=pel-autoclaim
const stream = ["1-0", "2-0", "3-0"];
let lastDelivered = -1; // index into stream
const pel = new Map(); // id -> { consumer, deliveries, since }

// TODO
function readNew(consumer, count, now) { return []; }
function ack(id) {}
function autoclaim(consumer, minIdle, now) { return []; }

const showPel = () =>
  [...pel].map(([id, e]) => `${id}@${e.consumer} (deliveries ${e.deliveries})`).join(", ") || "empty";

console.log(`c1 got: ${readNew("c1", 2, 0).join(",")}`);
ack("1-0");
console.log(`c2 got: ${readNew("c2", 10, 1000).join(",")}`);
ack("3-0");
console.log(`pending: ${showPel()}`);
console.log(`autoclaim at 30s: ${autoclaim("c2", 60000, 30000).join(",") || "nothing"}`);
console.log(`autoclaim at 70s: ${autoclaim("c2", 60000, 70000).join(",")}`);
console.log(`pending: ${showPel()}`);
```

```text expect id=pel-autoclaim
c1 got: 1-0,2-0
c2 got: 3-0
pending: 2-0@c1 (deliveries 1)
autoclaim at 30s: nothing
autoclaim at 70s: 2-0
pending: 2-0@c2 (deliveries 2)
```

```js solution id=pel-autoclaim
const stream = ["1-0", "2-0", "3-0"];
let lastDelivered = -1;
const pel = new Map();

function readNew(consumer, count, now) {
  const out = stream.slice(lastDelivered + 1, lastDelivered + 1 + count);
  lastDelivered += out.length;
  for (const id of out) pel.set(id, { consumer, deliveries: 1, since: now });
  return out;
}
function ack(id) {
  pel.delete(id);
}
function autoclaim(consumer, minIdle, now) {
  const out = [];
  for (const [id, e] of pel) {
    if (now - e.since >= minIdle) {
      pel.set(id, { consumer, deliveries: e.deliveries + 1, since: now });
      out.push(id);
    }
  }
  return out;
}

const showPel = () =>
  [...pel].map(([id, e]) => `${id}@${e.consumer} (deliveries ${e.deliveries})`).join(", ") || "empty";

console.log(`c1 got: ${readNew("c1", 2, 0).join(",")}`);
ack("1-0");
console.log(`c2 got: ${readNew("c2", 10, 1000).join(",")}`);
ack("3-0");
console.log(`pending: ${showPel()}`);
console.log(`autoclaim at 30s: ${autoclaim("c2", 60000, 30000).join(",") || "nothing"}`);
console.log(`autoclaim at 70s: ${autoclaim("c2", 60000, 70000).join(",")}`);
console.log(`pending: ${showPel()}`);
```

`2-0` is now delivered twice, which is why stream handlers must be idempotent. The real `XAUTOCLAIM`
reply has three parts: the cursor for the next call, the claimed entries, and (since Redis 7.0) the IDs
that were in the PEL but already deleted from the stream.

## Exercise: dead-letter after too many deliveries

Redis has no built-in dead-letter queue. A common policy: whenever the reclaimer claims an entry, it reads the
delivery count (from `XPENDING orders g - + 10`, or the claim itself). If the count is above 3, it
copies the entry to `orders:dlq` with `XADD` and removes it from the PEL with `XACK`. Entry `5-0` is a poison
message: it starts with 1 delivery, and every processing attempt fails. The reclaimer runs every 60 s.
Print each claim's decision, then the PEL size and the DLQ contents.

```js exercise id=dead-letter
const pel = new Map([["5-0", { deliveries: 1 }]]);
const dlq = [];
const MAX = 3;

// TODO: claim (deliveries + 1), then retry or dead-letter (XADD to dlq + XACK)
function reclaim(id) { return "retry"; }

for (let i = 1; i <= 3; i++) {
  const decision = reclaim("5-0");
  console.log(`claim ${i}: 5-0 deliveries=${pel.get("5-0")?.deliveries ?? 4} -> ${decision}`);
}
console.log(`pending: ${pel.size}`);
console.log(`dlq: ${dlq.join(",")}`);
```

```text expect id=dead-letter
claim 1: 5-0 deliveries=2 -> retry
claim 2: 5-0 deliveries=3 -> retry
claim 3: 5-0 deliveries=4 -> dead-letter
pending: 0
dlq: 5-0
```

```js solution id=dead-letter
const pel = new Map([["5-0", { deliveries: 1 }]]);
const dlq = [];
const MAX = 3;

function reclaim(id) {
  const e = pel.get(id);
  e.deliveries += 1;
  if (e.deliveries > MAX) {
    dlq.push(id); // XADD orders:dlq * orig 5-0 ...
    pel.delete(id); // XACK orders g 5-0
    return "dead-letter";
  }
  return "retry";
}

for (let i = 1; i <= 3; i++) {
  const decision = reclaim("5-0");
  console.log(`claim ${i}: 5-0 deliveries=${pel.get("5-0")?.deliveries ?? 4} -> ${decision}`);
}
console.log(`pending: ${pel.size}`);
console.log(`dlq: ${dlq.join(",")}`);
```

Ack only **after** the DLQ write succeeds. If you ack first and crash, the message is lost.

## Interview check

- **What does `>` mean in XREADGROUP, and what does `0` mean?**
  > `>` asks for entries never delivered to this group. They advance the group's last-delivered ID and enter your PEL. An explicit ID such as `0` re-reads *your own* pending entries, which is what a consumer does after a restart.
- **How do you recover messages from a dead consumer?**
  > `XAUTOCLAIM key group me <min-idle-ms> 0-0 COUNT n` (or XPENDING + XCLAIM). Entries idle longer than the threshold move to you and their delivery count goes up.
- **How do you build a dead-letter queue on Streams?**
  > Watch the delivery count. Above a limit, XADD the entry to a DLQ stream and then XACK it, in that order. There is no built-in DLQ.
- **Why are stream IDs monotonic even if the clock jumps back?**
  > XADD never issues an ID lower than the last one. If the clock is behind, it reuses the last millisecond and increments the sequence.
