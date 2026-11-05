---
title: acks and min.insync.replicas
description: What each producer acks setting waits for, how min.insync.replicas turns acks=all into a real durability guarantee, and the availability trade-off.
minutes: 15
objectives:
  - Explain acks=0, acks=1 and acks=all precisely
  - Combine RF, min.insync.replicas and acks into a durability guarantee
  - Predict when produce requests fail with NOT_ENOUGH_REPLICAS
---

## Explain it like I'm 10

When a producer sends a record, it can choose how much confirmation to wait for. The acks setting says how many copies must have it, and min.insync.replicas sets the smallest number of in-sync copies allowed before writes are refused.

Think of handing in homework. acks=0: you drop it on the desk and walk away. acks=1: the teacher nods. acks=all: the teacher and every helper currently keeping up have each written it in their records. min.insync.replicas=2 adds a rule: if fewer than 2 people are present to record it, the teacher refuses homework rather than risk losing it.

Tiny example: replication factor 3, min.insync.replicas 2, acks=all. If one broker is down, writes still succeed with 2 copies. If two are down, the producer gets an error instead of a false "saved".

Words to know:
- **acks**: how many replicas must confirm a write (0, 1 or all).
- **Replication factor**: total copies of each partition.
- **min.insync.replicas**: minimum in-sync copies needed for acks=all writes.
- **Durability**: not losing data that was confirmed.
- **Availability**: still accepting writes when things fail.
- **NotEnoughReplicas**: the error when too few in-sync replicas remain.

## acks

| `acks` | Leader responds when | Can lose acknowledged data when |
|---|---|---|
| `0` | Never (fire and forget) | Any failure, even a full socket buffer |
| `1` | Written to the leader's log (page cache, not fsynced) | Leader dies before followers copy the record |
| `all` (`-1`) | Every **current ISR** member has it | ISR had shrunk to just the leader, and the leader dies |

Since **Kafka 3.0** the producer defaults are `acks=all` and `enable.idempotence=true` (before 3.0 the default was `acks=1`).

The catch with `acks=all`: "all ISR" can be **one** replica if followers fell out. That is why `min.insync.replicas` exists.

## min.insync.replicas

A topic or broker config (default **1**). With `acks=all`, the leader rejects a write with `NOT_ENOUGH_REPLICAS` if the ISR is smaller than `min.insync.replicas`. It has no effect on `acks=0/1`.

The standard production setting is **RF=3, min.insync.replicas=2, acks=all**:

* One broker down: ISR=2, writes continue, every acked record is on 2 brokers.
* Two brokers down: ISR=1, writes fail (availability lost), but no acked write is held by a single disk.

> Kafka acks after replicas have the data in memory (page cache), not after fsync. Durability comes from replication across failure domains, not from fsync. `flush.messages` / `flush.ms` exist but are rarely changed.

## Durability table

```js run
// For each config, what happens with k brokers down (assume the failed brokers were the followers first).
function outcome(rf, minIsr, acks, down) {
  const isr = Math.max(rf - down, 0);
  if (isr === 0) return "OFFLINE";
  if (acks === "all" && isr < minIsr) return "REJECT (NOT_ENOUGH_REPLICAS)";
  const copies = acks === "all" ? isr : acks === "1" ? 1 : 0;
  return `accept, acked on ${copies} replica(s)`;
}
const configs = [ [3, 1, "1"], [3, 1, "all"], [3, 2, "all"], [3, 3, "all"], [5, 3, "all"] ];
for (const [rf, m, a] of configs) {
  const row = [0, 1, 2].map(d => `down=${d}: ${outcome(rf, m, a, d)}`).join(" | ");
  console.log(`RF=${rf} minISR=${m} acks=${a} -> ${row}`);
}
```

Read the rows: `min.insync.replicas=3` with RF=3 makes any single broker restart an outage for producers. `RF=3, min=1, acks=all` looks safe but degrades silently to one copy.

## Exercise: classify a config

Write `classify(rf, minIsr, acks)` returning one of:

* `"unsafe"`: acks is not `"all"`, or `minIsr` is 1 (an acked write can live on one broker)
* `"fragile"`: `minIsr` equals `rf` (any single broker loss blocks writes)
* `"invalid"`: `minIsr` greater than `rf`
* `"balanced"`: otherwise

Check `"invalid"` first, then `"unsafe"`, then `"fragile"`.

```js exercise id=classify-acks
function classify(rf, minIsr, acks) {
  // TODO
  return "balanced";
}
const cases = [[3, 2, "all"], [3, 1, "all"], [3, 2, "1"], [3, 3, "all"], [2, 3, "all"], [5, 3, "all"]];
for (const c of cases) console.log(`${c.join("/")}: ${classify(...c)}`);
```

```text expect id=classify-acks
3/2/all: balanced
3/1/all: unsafe
3/2/1: unsafe
3/3/all: fragile
2/3/all: invalid
5/3/all: balanced
```

```js solution id=classify-acks
function classify(rf, minIsr, acks) {
  if (minIsr > rf) return "invalid";
  if (acks !== "all" || minIsr === 1) return "unsafe";
  if (minIsr === rf) return "fragile";
  return "balanced";
}
const cases = [[3, 2, "all"], [3, 1, "all"], [3, 2, "1"], [3, 3, "all"], [2, 3, "all"], [5, 3, "all"]];
for (const c of cases) console.log(`${c.join("/")}: ${classify(...c)}`);
```

Note that `minIsr > rf` is not rejected at topic creation; every `acks=all` write simply fails.

## Exercise: survive N failures

Return the smallest RF and the matching `min.insync.replicas` that let writes continue with `f` brokers down while every acked write is on at least 2 brokers. (Hint: writes need ISR ≥ min, so RF - f ≥ min, and min ≥ 2.)

```js exercise id=min-rf
function sizeFor(f) {
  // TODO
  return { rf: 0, minIsr: 0 };
}
[0, 1, 2].forEach(f => console.log(`f=${f}:`, JSON.stringify(sizeFor(f))));
```

```text expect id=min-rf
f=0: {"rf":2,"minIsr":2}
f=1: {"rf":3,"minIsr":2}
f=2: {"rf":4,"minIsr":2}
```

```js solution id=min-rf
function sizeFor(f) {
  const minIsr = 2;
  return { rf: f + minIsr, minIsr };
}
[0, 1, 2].forEach(f => console.log(`f=${f}:`, JSON.stringify(sizeFor(f))));
```

## Interview check

**Q: Is `acks=all` enough for durability?**
> No. It waits for the current ISR, which can shrink to the leader alone. Pair it with `min.insync.replicas` ≥ 2 so writes are rejected rather than acked on a single copy.

**Q: RF=3, min.insync.replicas=2, two brokers fail. What happens?**
> ISR is 1, so `acks=all` producers get `NOT_ENOUGH_REPLICAS` (retriable; they retry until `delivery.timeout.ms`). Consumers can still read already-committed data from the remaining leader. Durability is preserved, availability for writes is lost.

**Q: What changed in Kafka 3.0 producer defaults?**
> `acks` went from 1 to `all`, and `enable.idempotence` became true by default.

**Q: Does Kafka fsync before acking?**
> No, by default it relies on the page cache and replication. A record acked with `acks=all` is in memory on all ISR brokers; losing it requires all of them to crash before flushing.

**Q: Does min.insync.replicas affect acks=1 producers?**
> No. It only applies to `acks=all` requests. An acks=1 producer will keep writing to a lone leader.
