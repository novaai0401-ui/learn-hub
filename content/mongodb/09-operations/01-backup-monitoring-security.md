---
title: Backups, monitoring and security
description: Backup strategies, the metrics that matter, the profiler and slow query log, authentication, authorisation and encryption.
minutes: 13
objectives:
  - Choose a backup approach and explain point-in-time recovery
  - Find slow queries with the profiler and $currentOp
  - Apply the production security checklist
---

## Explain it like I'm 10

Running a database in real life means keeping safe copies, watching its health, finding slow queries and locking the doors.

**Picture it:** a shop owner photocopies the accounts book every night and keeps a till roll so she can rebuild any moment of the day (backups). She checks the queue length and the stockroom (monitoring). She notices which customers take ages (slow queries). She locks the door, gives staff only the keys they need, and never lets a customer write their own price on a label (security).

**Tiny example:** a login filter built from user input. If someone types an object like "greater than nothing" instead of a password, a careless filter matches every user. Forcing the input to be a plain string stops it.

**Words to know:**
- **Point-in-time recovery**: restoring to an exact moment using a backup plus the change log.
- **Replication lag**: how far behind a secondary is.
- **WiredTiger cache**: the engine's in-memory data area.
- **Query targeting**: documents examined per document returned.
- **Profiler**: records slow operations.
- **TLS / encryption at rest**: protecting data in transit / on disk.
- **NoSQL injection**: user input that changes a query's meaning.
- **Change stream**: a live feed of data changes.

```mongo setup
db.slowlog.insertMany([
  { _id: 1, ns: "shop.orders", op: "query", millis: 820, planSummary: "COLLSCAN", docsExamined: 900000, nreturned: 12 },
  { _id: 2, ns: "shop.orders", op: "query", millis: 15, planSummary: "IXSCAN { status: 1 }", docsExamined: 40, nreturned: 40 },
  { _id: 3, ns: "shop.users", op: "update", millis: 310, planSummary: "COLLSCAN", docsExamined: 120000, nreturned: 0 },
  { _id: 4, ns: "shop.orders", op: "query", millis: 640, planSummary: "COLLSCAN", docsExamined: 880000, nreturned: 3 },
  { _id: 5, ns: "shop.carts", op: "query", millis: 120, planSummary: "IXSCAN { userId: 1 }", docsExamined: 1, nreturned: 1 }
]);
```

## Backups

| Method | Notes |
|---|---|
| `mongodump` / `mongorestore` | logical BSON export; fine for small data, slow for large, indexes rebuilt on restore |
| filesystem / volume snapshots | fast; needs journaling on the same volume or `fsyncLock` |
| Atlas / Ops Manager cloud backup | continuous, **point-in-time** restore by replaying the oplog on top of a snapshot |

On a sharded cluster a consistent backup must coordinate all shards and config servers (stop the balancer
for snapshot-based methods). **Test restores**: a backup you have never restored is a hope, not a backup.

## Monitoring: what to watch

* **Replication lag** and the oplog window
* **WiredTiger cache** usage and dirty ratio (eviction pressure)
* **Query targeting**: `docsExamined / nreturned` ratio (Atlas alerts on it)
* connections, queues (`globalLock.currentQueue`), page faults, disk latency
* tools: `mongostat`, `mongotop`, `db.serverStatus()`, `rs.status()`, Atlas metrics

## Finding slow queries

```js
db.setProfilingLevel(1, { slowms: 100 })   // profile ops slower than 100 ms into system.profile
db.system.profile.find().sort({ millis: -1 }).limit(5)
db.currentOp({ secs_running: { $gte: 5 } })  // what is running right now
db.killOp(opid)
```

`slowlog` above mimics `system.profile`. Analyse it with a pipeline:

```mongo run
db.slowlog.aggregate([
  { $match: { planSummary: "COLLSCAN" } },
  { $group: { _id: "$ns", ops: { $sum: 1 }, worstMs: { $max: "$millis" } } },
  { $sort: { worstMs: -1 } }
])
```

## Security checklist

1. **Enable auth** (`security.authorization: enabled`); never expose 27017 to the internet.
2. **Least-privilege roles** (RBAC): `read`, `readWrite` per database; custom roles for apps; no app uses `root`.
3. **TLS** for client and intra-cluster traffic; keyfile or x.509 for member auth.
4. **Encryption at rest** (WiredTiger encrypted storage engine / cloud KMS); **Client-Side Field Level
   Encryption** or **Queryable Encryption** for PII the server should never see in plaintext.
5. **Auditing**, network allow-lists, and avoid server-side JS (`$where`, `$function`).
6. **NoSQL injection**: never build filters from raw JSON input; `{ password: { $ne: null } }` from a login
   form bypasses checks. Validate types and use `$eq` explicitly.

## Change streams (concept)

`db.orders.watch([{ $match: { operationType: "insert" } }])` streams changes from the oplog with a resume
token, enabling event-driven integrations without polling. Requires a replica set. The emulator has no real `watch()`; [Change streams, capped collections, security and Atlas](/learn/mongodb/09-operations/04-change-streams-capped-security-atlas) covers resume tokens and pre/post images and models CDC in a runnable exercise.

## Exercise: worst targeting ratio

From `slowlog`, compute `ratio = docsExamined / nreturned` for operations with `nreturned > 0`, and return the
single worst one as `{ _id, ratio }` (ratio rounded to 0 decimals).

```mongo exercise id=worst-ratio
db.slowlog.aggregate([
  // TODO
])
```

```text expect id=worst-ratio
[
  {
    "ratio": 293333,
    "_id": 4
  }
]
```

```mongo solution id=worst-ratio
db.slowlog.aggregate([
  { $match: { nreturned: { $gt: 0 } } },
  { $project: { ratio: { $round: [{ $divide: ["$docsExamined", "$nreturned"] }, 0] } } },
  { $sort: { ratio: -1 } },
  { $limit: 1 }
])
```

## Exercise: injection-safe filter

A login form sends `input = { username: "ann", password: { $ne: null } }`. Write the safe filter that
forces equality with `$eq` on both fields and echo `countDocuments` on `db.logins` (seeded below by you) with it.
Insert `{ _id: 1, username: "ann", password: "s3cret" }` first (assign to a `const`).

```mongo exercise id=injection
const input = { username: "ann", password: { $ne: null } }
// TODO: insert the login doc, then countDocuments with $eq on both fields
```

```text expect id=injection
0
```

```mongo solution id=injection
const input = { username: "ann", password: { $ne: null } }
const r = db.logins.insertOne({ _id: 1, username: "ann", password: "s3cret" })
db.logins.countDocuments({ username: { $eq: input.username }, password: { $eq: input.password } })
```

## Interview check

- **How do you do point-in-time recovery?**
  > Restore the latest snapshot before the target time, then replay the oplog up to that timestamp (Atlas/Ops Manager automate this; manually `mongorestore --oplogReplay --oplogLimit`).
- **How do you find the query causing high CPU?**
  > `db.currentOp()` for live ops, the profiler or slow query log for history, then `explain("executionStats")` on the offender; look for `COLLSCAN` and high docsExamined/nReturned.
- **What is a NoSQL injection and how do you prevent it?**
  > Attacker-supplied objects become operators (`{ $ne: null }`, `$where`). Validate and coerce input types, wrap values with `$eq`, disable server-side JS, use ODM sanitisation.
- **Why test restores?**
  > Backups fail silently (missing shards, wrong permissions, incompatible versions). Only a restore proves RPO/RTO.
