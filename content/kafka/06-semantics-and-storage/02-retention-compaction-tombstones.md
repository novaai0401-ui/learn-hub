---
title: Retention, compaction and tombstones
description: Delete versus compact cleanup policies, how the log cleaner keeps the latest value per key, and how tombstones remove keys.
minutes: 16
objectives:
  - Choose between cleanup.policy=delete, compact and both
  - Explain how the log cleaner compacts the tail while the head stays intact
  - Explain tombstones and delete.retention.ms
---

## Explain it like I'm 10

Kafka cannot keep every record forever, so each topic has a clean-up rule. "Delete" removes old records after a time or size limit. "Compact" keeps only the newest record for each key. A tombstone is a special record that says "forget this key".

Think of a whiteboard listing each student's lunch choice. The delete rule wipes everything older than a week. The compact rule keeps only each student's latest choice: if Mia wrote pizza on Monday and salad on Tuesday, only "Mia: salad" stays. A tombstone is writing "Mia: (blank)", meaning Mia has left, and after a while her line disappears completely.

Tiny example: compacted topic records: (A,1), (B,2), (A,3), (B,null). After compaction, A keeps 3 and B is removed once the tombstone's waiting time passes.

Words to know:
- **Retention**: how long or how much data is kept.
- **cleanup.policy=delete**: drop old segments by time or size.
- **cleanup.policy=compact**: keep the latest value per key.
- **Log cleaner**: the background process that compacts.
- **Tombstone**: a record with a key and an empty (null) value.
- **delete.retention.ms**: how long tombstones stay visible before removal.

## Two cleanup policies

| `cleanup.policy` | Keeps | Use for |
|---|---|---|
| `delete` (default) | Everything newer than `retention.ms` / within `retention.bytes` | Event streams: clicks, orders, logs |
| `compact` | At least the **latest record per key**, forever | Changelogs/snapshots: user profile, current price, Streams state changelogs, `__consumer_offsets` |
| `compact,delete` | Latest per key, but also drop anything older than retention | Bounded-size tables, windowed state |

A compacted topic is a **table encoded as a log**: replay it from the start and you rebuild the current state of every key.

## How compaction works

```text
 offset:   0    1    2    3    4    5    6    7   |  8    9   (active segment)
 key:      A    B    A    C    B    A   C:null D  |  A    E
 value:    a1   b1   a2   c1   b2   a3  (tomb)  d1 |  a4   e1
           ─────────── tail (cleanable) ──────────  ── head ──
 after:              b2@4  a3@5  C:null@6  d1@7    |  a4@8  e1@9
```

* The **log cleaner** threads (`log.cleaner.threads`) build an offset map of the latest offset per key in the dirty section, then rewrite older segments keeping only records that are the latest for their key.
* The **active segment is never compacted**, and `min.compaction.lag.ms` can guarantee a minimum time a record stays uncompacted. `max.compaction.lag.ms` forces compaction eventually.
* `min.cleanable.dirty.ratio` (0.5) controls when a log is worth cleaning.
* **Offsets are preserved**; compaction only removes records, leaving gaps. Order of the surviving records is unchanged.
* Compacted topics reject records with a **null key**.

Note `a3@5` survives because the cleaner's offset map covers only the cleanable section, and `a4` is in the active segment. A consumer reading from the start can still see more than one value per key: compaction guarantees *at least* the latest, not *only* the latest.

## Tombstones

A record with a key and a **null value** is a tombstone: "delete this key". The cleaner first compacts older values of the key away, keeps the tombstone for `delete.retention.ms` (default 24 h) so slow consumers see the delete, then removes the tombstone itself.

If a consumer that was rebuilding state is down longer than `delete.retention.ms`, it may miss the tombstone and keep a deleted key forever. That is a real interview trap.

## Compaction simulator

```js run
// Simplified cleaner: builds the latest-offset-per-key map over the cleanable tail only (offsets below
// headStart), keeps the head untouched, and drops tombstones older than deleteRetention. Real Kafka
// compacts in passes, segment by segment, and times tombstones from when the segment was cleaned.
function compact(records, headStart, now, deleteRetentionMs) {
  const latest = new Map();
  for (const r of records) if (r.offset < headStart) latest.set(r.key, r.offset);
  return records.filter(r => {
    if (r.offset >= headStart) return true;                         // head/active: untouched
    if (latest.get(r.key) !== r.offset) return false;               // superseded
    if (r.value === null && now - r.ts > deleteRetentionMs) return false; // expired tombstone
    return true;
  });
}
const recs = [
  { offset: 0, key: "A", value: "a1", ts: 0 },  { offset: 1, key: "B", value: "b1", ts: 10 },
  { offset: 2, key: "A", value: "a2", ts: 20 }, { offset: 3, key: "C", value: "c1", ts: 30 },
  { offset: 4, key: "B", value: "b2", ts: 40 }, { offset: 5, key: "C", value: null, ts: 50 },
  { offset: 6, key: "D", value: "d1", ts: 60 }, { offset: 7, key: "A", value: "a3", ts: 70 },
];
const show = rs => rs.map(r => `${r.offset}:${r.key}=${r.value ?? "∅"}`).join(" ");
console.log("before:      ", show(recs));
console.log("t=100 keep∅: ", show(compact(recs, 7, 100, 1000)));
console.log("t=5000 drop∅:", show(compact(recs, 7, 5000, 1000)));
```

## Exercise: rebuild the table

Replay a compacted topic into a `Map` the way a cache or KTable would: set on a value, delete on a tombstone. Return the final state as an object with keys sorted.

```js exercise id=rebuild-table
function rebuild(records) {
  const state = new Map();
  // TODO
  return Object.fromEntries([...state].sort());
}
console.log(rebuild([
  { key: "user-1", value: "ada" }, { key: "user-2", value: "bob" },
  { key: "user-1", value: "ada lovelace" }, { key: "user-3", value: "cy" },
  { key: "user-2", value: null }, { key: "user-4", value: "dee" }, { key: "user-3", value: null },
  { key: "user-3", value: "cy again" },
]));
```

```text expect id=rebuild-table
{
  "user-1": "ada lovelace",
  "user-3": "cy again",
  "user-4": "dee"
}
```

```js solution id=rebuild-table
function rebuild(records) {
  const state = new Map();
  for (const r of records) r.value === null ? state.delete(r.key) : state.set(r.key, r.value);
  return Object.fromEntries([...state].sort());
}
console.log(rebuild([
  { key: "user-1", value: "ada" }, { key: "user-2", value: "bob" },
  { key: "user-1", value: "ada lovelace" }, { key: "user-3", value: "cy" },
  { key: "user-2", value: null }, { key: "user-4", value: "dee" }, { key: "user-3", value: null },
  { key: "user-3", value: "cy again" },
]));
```

## Interview check

**Q: What is log compaction?**
> A cleanup policy that keeps at least the latest record for every key, removing older values in closed segments. Offsets and order of survivors are preserved. It turns a topic into a durable, replayable key-value table.

**Q: How do you delete a key from a compacted topic?**
> Produce a tombstone: same key, null value. Older values are compacted away, and the tombstone itself is removed after `delete.retention.ms`.

**Q: Can a consumer see two values for the same key on a compacted topic?**
> Yes. The head and active segment are never compacted, and the cleaner runs lazily (dirty ratio, `min.compaction.lag.ms`). Compaction guarantees the latest value is retained, not that it is the only one.

**Q: When do you use compact,delete?**
> When you want table semantics but bounded storage, e.g. windowed aggregates or session state where old keys should eventually disappear even without tombstones.

**Q: Why is `__consumer_offsets` compacted?**
> Only the latest committed offset per (group, topic, partition) key matters. Compaction keeps it small, and a group's offsets are deleted via tombstones after `offsets.retention.minutes` (7 days) once the group is empty.
