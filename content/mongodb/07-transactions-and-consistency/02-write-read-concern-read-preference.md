---
title: Write concern, read concern and read preference
description: Durability with w and j, isolation levels with readConcern, routing reads with readPreference, and causal consistency.
minutes: 13
objectives:
  - Choose a write concern and explain what acknowledgement means
  - Contrast local, majority, linearizable and snapshot read concerns
  - Choose a read preference and explain stale reads
---

## Explain it like I'm 10

A MongoDB setup usually has several copies of the data on different servers. These settings answer three questions: when is a save "done", how fresh must a read be, and which copy do I read from.

**Picture it:** a class keeps three copies of the homework list: one with the teacher and two with helpers. Telling one helper is quick but risky if they lose the note. Waiting until most copies have it is safer. Reading from a helper is handy, but their copy might be a minute behind.

**Tiny example:** you add "maths page 5" and immediately read from a helper. If the helper has not copied it yet, you do not see it. Causal consistency makes your session wait until it can see your own write.

**Words to know:**
- **Write concern (w)**: how many copies must confirm a write; `majority` means most.
- **j (journal)**: wait until the write is on disk in the journal.
- **wtimeout**: how long to wait; a timeout does not mean the write failed.
- **Read concern**: what data a read may see, such as local, majority or linearizable.
- **Read preference**: which server to read from, such as primary or secondary.
- **Stale read**: reading old data from a lagging copy.
- **Causal consistency**: you always see your own earlier writes.

```mongo setup
db.orders.insertMany([
  { _id: 1, status: "paid", amount: 40 },
  { _id: 2, status: "new", amount: 15 }
]);
```

## Write concern: when is a write "done"?

```js
db.orders.insertOne(doc, { writeConcern: { w: "majority", j: true, wtimeout: 5000 } })
```

| Setting | Acknowledged when | Risk |
|---|---|---|
| `w: 0` | never (fire and forget) | silent loss |
| `w: 1` | primary applied it in memory | **rolled back** if the primary dies before replicating |
| `w: "majority"` (default since 5.0) | a majority of voting members have it | survives failover |
| `j: true` | also written to the on-disk journal | power loss on the acknowledging nodes |
| `wtimeout` | give up waiting (the write may still succeed!) | ambiguous result |

## Read concern: what may a read see?

| Level | Returns |
|---|---|
| `local` (default) | latest data on that node, may be rolled back |
| `available` | like local; on sharded secondaries may return orphans |
| `majority` | data acknowledged by a majority: never rolled back |
| `linearizable` | majority + reflects all writes acknowledged before the read began; primary only, slow |
| `snapshot` | a consistent point-in-time view (transactions, `atClusterTime`) |

## Read preference: which node?

`primary` (default), `primaryPreferred`, `secondary`, `secondaryPreferred`, `nearest`, optionally with
**tags** (e.g. analytics nodes) and `maxStalenessSeconds`. Reading from secondaries scales reads but returns
**stale** data due to replication lag. It does not scale writes.

## Causal consistency

A session with `causalConsistency: true` plus `majority` read and write concerns guarantees
read-your-own-writes and monotonic reads even when reads go to secondaries: the driver passes the
operation time it last saw and the secondary waits until it has caught up.

## The emulator acknowledges every write immediately

Options like `writeConcern` are accepted structurally on a real server; here every write is a single-node
in-memory write. The result shape is what drivers return:

```mongo run
db.orders.insertOne({ _id: 3, status: "new", amount: 99 })
db.orders.updateOne({ _id: 2 }, { $set: { status: "paid" } })
db.orders.find({ status: "paid" }, { _id: 1 }).sort({ _id: 1 })
```

## Exercise: read your write

Insert order `{ _id: 4, status: "paid", amount: 10 }` (assign to a `const`) and then echo the sum of
`amount` for paid orders with an aggregation grouped on `null`, projecting `{ _id: 0, total: 1 }`.

```mongo exercise id=ryw
// TODO
```

```text expect id=ryw
[
  {
    "total": 50
  }
]
```

```mongo solution id=ryw
const r = db.orders.insertOne({ _id: 4, status: "paid", amount: 10 })
db.orders.aggregate([ { $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }, { $project: { _id: 0, total: 1 } } ])
```

## Interview check

- **What does `w: 1` risk?**
  > The primary acknowledges before replication; if it fails before a secondary copies the write, the new primary does not have it and the old primary rolls it back on rejoin.
- **Why would a read from a secondary not see a write you just made?**
  > Replication is asynchronous; secondaries lag. Use primary reads, or a causally consistent session with majority concerns.
- **What is `wtimeout` and what does a timeout mean?**
  > Maximum wait for the requested acknowledgement. A timeout does not undo the write; it may still replicate, so the outcome is unknown and the operation should be idempotent.
- **Difference between `majority` and `linearizable` read concern?**
  > `majority` returns majority-committed data as of the node's view (may be slightly old); `linearizable` additionally guarantees the read reflects every write acknowledged before it started, at the cost of a round trip to confirm primacy.
- **Do secondaries scale writes?**
  > No. Every member applies every write. To scale writes you shard.
