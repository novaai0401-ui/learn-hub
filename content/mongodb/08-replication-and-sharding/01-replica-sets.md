---
title: Replica sets, elections and the oplog
description: How a replica set replicates through the oplog, how elections work, rollbacks, and why oplog entries are idempotent.
minutes: 13
objectives:
  - Describe primary, secondary, arbiter and hidden/delayed members
  - Explain elections, terms and rollback
  - Explain why oplog operations are idempotent
---

## Explain it like I'm 10

A replica set is a small team of servers that each hold a copy of the data. One leads and takes writes; the others copy it. If the leader fails, the team votes in a new one.

**Picture it:** a class captain writes every decision in a diary. Two deputies copy the diary line by line. If the captain is ill, the class votes, and whoever gets more than half the votes becomes captain. If the old captain had written lines nobody copied, those lines are torn out when they return.

**Tiny example:** three servers. One goes down; two of three is still a majority, so a new leader is elected. With only two servers, losing one leaves no majority, which is why odd numbers are used.

**Words to know:**
- **Replica set**: servers holding copies of the same data.
- **Primary / secondary**: the server taking writes / the ones copying it.
- **Election**: the vote that picks a new primary.
- **Oplog**: the log of changes secondaries replay; entries are idempotent, so replaying twice is safe.
- **Rollback**: undoing writes that never reached a majority.
- **Arbiter**: a voting member that holds no data.
- **Initial sync**: a fresh member copying everything.

```mongo setup
db.stock.insertMany([
  { _id: 1, sku: "pen", qty: 10 },
  { _id: 2, sku: "ink", qty: 4 }
]);
```

## Topology

A **replica set** is a group of `mongod`s holding the same data: one **primary** accepts writes, **secondaries**
replicate asynchronously. Typical production: 3 data-bearing members across 3 failure domains.

| Member | Votes | Data | Notes |
|---|---|---|---|
| primary | 1 | yes | only node accepting writes |
| secondary | 1 | yes | can serve reads (stale) |
| arbiter | 1 | no | breaks ties; avoid with majority write concern (it cannot acknowledge) |
| hidden | 1 | yes | priority 0, invisible to clients: backups, analytics |
| delayed | 1 | yes | hidden + `secondaryDelaySecs`: protection from fat-finger deletes |

Up to 50 members, at most 7 voting.

## Elections

* Members heartbeat every 2 s. If the primary is unreachable for `electionTimeoutMillis` (10 s default), an
  eligible secondary calls an election and increments the **term** (Raft-like protocol, `pv1`).
* A candidate needs votes from a **majority of voting members** and must be at least as up to date as voters.
* Typical failover is a few seconds; drivers with **retryable writes** (default on) retry once on the new primary.
* With an even split (e.g. 2 + 2 across data centres) neither side has a majority: no primary, read-only. That
  is why you deploy an odd number of voters.

## The oplog

`local.oplog.rs` is a capped collection of operations the primary applied. Secondaries tail it and replay it.
Entries are rewritten into **idempotent** form: an `$inc` becomes the resulting `$set`, so replaying an entry
twice is safe.

```text
{ op: "u", ns: "shop.stock", o2: { _id: 1 }, o: { $v: 2, diff: { u: { qty: 9 } } }, ts: Timestamp(...), t: 7 }
```

The oplog **window** (hours of history it holds) determines how long a secondary can be down and still catch
up; beyond it, it needs a full **initial sync**.

The same idea shows up in application code: turn relative updates into absolute ones when you need safe replays.

```mongo run
db.stock.updateOne({ _id: 1 }, { $inc: { qty: -1 } })
db.stock.updateOne({ _id: 1 }, { $set: { qty: 9 } })
db.stock.updateOne({ _id: 1 }, { $set: { qty: 9 } })
db.stock.findOne({ _id: 1 })
```

The `$inc` replayed would change the value again; the `$set: { qty: 9 }` replayed is a no-op (`modifiedCount: 0`).

## Rollback

If a primary accepted `w: 1` writes that never reached a majority and then lost primacy, when it rejoins it
**rolls back** those writes (saving them to a rollback directory) to match the new primary. `w: "majority"`
writes are never rolled back.

## Exercise: idempotent replay

Apply the "replicated" form of selling 2 ink cartridges: compute the new quantity from the current document
and `$set` it. Apply that same `$set` **twice** (assign both to `const`s) and echo the ink document.

```mongo exercise id=replay
const ink = db.stock.findOne({ _id: 2 })
const newQty = ink.qty - 2
// TODO: apply { $set: { qty: newQty } } twice
db.stock.findOne({ _id: 2 })
```

```text expect id=replay
{
  "_id": 2,
  "sku": "ink",
  "qty": 2
}
```

```mongo solution id=replay
const ink = db.stock.findOne({ _id: 2 })
const newQty = ink.qty - 2
const r1 = db.stock.updateOne({ _id: 2 }, { $set: { qty: newQty } })
const r2 = db.stock.updateOne({ _id: 2 }, { $set: { qty: newQty } })
db.stock.findOne({ _id: 2 })
```

## Interview check

- **How does a secondary become primary?**
  > After missing heartbeats for the election timeout, it calls an election with a higher term; it wins with votes from a majority of voting members and an oplog at least as recent as theirs.
- **Why an odd number of voting members?**
  > A majority must be reachable to elect a primary; an odd count tolerates the same failures as the next even count with one less node and avoids split ties.
- **What is the oplog and why are its entries idempotent?**
  > A capped collection of applied writes that secondaries replay. Entries store the resulting state (e.g. `$set` of the final value) so replays after crashes or overlaps produce the same result.
- **When does a rollback happen and how do you avoid it?**
  > When a former primary has writes that did not replicate to a majority before failover. Using `w: "majority"` makes acknowledged writes rollback-proof.
- **What is the danger of an arbiter in a PSA set?**
  > If the secondary is down, majority write concern cannot be satisfied (the arbiter holds no data), so majority writes stall and majority-committed reads lag, increasing cache pressure.
