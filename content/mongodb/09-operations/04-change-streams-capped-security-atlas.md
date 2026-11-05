---
title: Change streams, capped collections, security and Atlas
description: Change streams for CDC with resume tokens, fullDocument and pre/post images, capped collections and tailable cursors, SCRAM/x.509 and RBAC, CSFLE vs Queryable Encryption, and Atlas vs self-hosted.
minutes: 15
objectives:
  - Build a resumable change stream consumer and size the oplog for it
  - Explain capped collections and tailable cursors
  - Create users and custom roles and choose between CSFLE and Queryable Encryption
  - Compare Atlas with self-hosted MongoDB
---

## Explain it like I'm 10

This lesson collects several operating tools: listening to changes live, keeping a fixed-size log, stronger security and encryption choices, and whether to use MongoDB's hosted service.

**Picture it:** a bell that rings every time someone changes the class register, with a bookmark so if you leave the room you can pick up exactly where you stopped (change stream with resume token). A notebook with a fixed number of pages that overwrites the oldest page when full (capped collection). Sealed envelopes the school can store but not open (client-side encryption).

**Tiny example:** your listener processes change 41, crashes, and restarts. It hands back the token for change 41 and continues from 42. It may see 41 again, so the handler must be safe to repeat.

**Words to know:**
- **Change stream**: a live feed of inserts, updates and deletes, built on the oplog.
- **Resume token**: a bookmark to restart a stream.
- **At-least-once**: each event arrives one or more times.
- **fullDocument / pre-post images**: ways to get the whole document before or after a change.
- **Capped collection**: fixed size, insertion order, oldest overwritten.
- **RBAC**: permissions given by role.
- **CSFLE / Queryable Encryption**: encrypting fields in the client; the second still allows some queries.
- **Atlas**: MongoDB's managed cloud service.

## Change streams

A change stream is a cursor over the **oplog**, filtered and shaped with an aggregation pipeline. It
needs a replica set or sharded cluster, and can watch a collection, a database or the whole deployment.

```js
const stream = db.orders.watch(
  [{ $match: { operationType: { $in: ["insert", "update"] }, "fullDocument.status": "paid" } }],
  {
    fullDocument: "updateLookup",                   // include the current document on updates
    fullDocumentBeforeChange: "whenAvailable",      // pre-image (6.0+, needs changeStreamPreAndPostImages)
    resumeAfter: savedToken                          // or startAfter / startAtOperationTime
  }
);
for await (const change of stream) {
  await publish(change);                             // e.g. to Kafka
  await db.checkpoints.updateOne({ _id: "orders-cdc" }, { $set: { token: change._id } }, { upsert: true });
}
```

* Every event has `_id`, the **resume token**. Persist it **after** processing, and resume with
  `resumeAfter` (or `startAfter`, which also works after an invalidate event) when the consumer restarts.
  Delivery is therefore **at-least-once**: make the downstream idempotent.
* `fullDocument: "updateLookup"` returns the document as it is **now**, which may be newer than the
  change; for exact before/after state enable pre- and post-images on the collection
  (`collMod: "orders", changeStreamPreAndPostImages: { enabled: true }`).
* Events: insert, update (with `updateDescription`), replace, delete, drop, rename, invalidate.
* With `w: "majority"` semantics, streams only return majority-committed changes, so a rollback never
  shows up as a phantom event.

**Oplog window.** A token is only usable while its entry is still in the oplog. If the consumer is down
longer than the oplog window, resuming fails (`ChangeStreamHistoryLost`) and you must re-snapshot.
Size the oplog (`replSetResizeOplog`, or `oplogMinRetentionHours`) for the longest consumer outage you
must survive.

**CDC and the outbox pattern.** Write the business change and an `outbox` event document in one
transaction; a change stream on `outbox` publishes to Kafka. No dual-write to two systems, no lost
events. The MongoDB Kafka connector is built on change streams.

> The emulator has no oplog, so `watch()` is not available. Below, `changes` stands in for the stream
> (with resume tokens in `_id`) and `checkpoints` for the token store.

```mongo setup
db.changes.insertMany([
  { _id: "t001", operationType: "insert", documentKey: { _id: 101 } },
  { _id: "t002", operationType: "update", documentKey: { _id: 101 } },
  { _id: "t003", operationType: "insert", documentKey: { _id: 102 } },
  { _id: "t004", operationType: "delete", documentKey: { _id: 99 } },
  { _id: "t005", operationType: "insert", documentKey: { _id: 103 } }
]);
db.checkpoints.insertOne({ _id: "orders-cdc", token: "t002" });
```

After a restart, read the saved token and continue from the event **after** it:

```mongo run
const cp = db.checkpoints.findOne({ _id: "orders-cdc" });
db.changes.find({ _id: { $gt: cp.token } }).sort({ _id: 1 })
```

## Capped collections

A capped collection has a fixed size (and optionally a document count) and behaves like a ring
buffer: inserts keep **insertion order**, and the oldest documents are removed automatically when it
is full. The oplog itself is a capped collection.

```js
db.createCollection("recent_logs", { capped: true, size: 10 * 1024 * 1024, max: 50000 })
db.recent_logs.find().sort({ $natural: -1 }).limit(20)        // newest first
// a tailable cursor stays open and returns new documents as they arrive (like tail -f)
db.recent_logs.find().tailable({ awaitData: true })
```

Limits: you cannot delete individual documents, and you cannot shard a capped collection. For most "keep the last N days" needs, a **TTL index**
on a normal collection is more flexible; change streams have replaced most tailable-cursor uses.

## Security in practice

```js
// SCRAM-SHA-256 is the default auth mechanism; x.509 certificates for members and services
db.getSiblingDB("admin").createUser({
  user: "ordersApp", pwd: passwordPrompt(),
  roles: [{ role: "readWrite", db: "orders" }]
})
db.getSiblingDB("admin").createRole({
  role: "ordersReporter",
  privileges: [{ resource: { db: "orders", collection: "invoices" }, actions: ["find"] }],
  roles: []
})
db.getSiblingDB("admin").grantRolesToUser("analyst", ["ordersReporter"])
```

| Feature | Protects against | Can the server query the field? |
|---|---|---|
| TLS | network sniffing | n/a |
| Encryption at rest (WiredTiger encrypted engine / cloud KMS) | stolen disks or snapshots | yes, data is plaintext in memory |
| **CSFLE** (client-side field level encryption, 4.2+) | DBAs, server compromise | only equality, and only with deterministic encryption |
| **Queryable Encryption** (GA 7.0; range queries 8.0) | DBAs, server compromise | equality and range on randomised ciphertext |

With CSFLE and Queryable Encryption the driver encrypts before sending, and keys live in a KMS the server
never sees. Choose Queryable Encryption for new work that needs to query encrypted fields; CSFLE
deterministic mode leaks equality patterns.

## Atlas vs self-hosted

| | Atlas (managed) | Self-hosted / Enterprise Advanced |
|---|---|---|
| Provisioning, upgrades, patching | automated, rolling | your team, your runbooks |
| Backups | continuous cloud backup with point-in-time restore | mongodump / snapshots / Ops Manager |
| Scaling | cluster tier and storage auto-scaling, a click to shard | manual capacity planning |
| Search | **Atlas Search** (Lucene) and Vector Search inside the cluster | run Elasticsearch yourself (Community 8.2+ has search in preview) |
| Data Federation / Online Archive | query S3 and clusters together; archive cold data | not available |
| Control | limited OS access and some restricted commands | full control of OS, kernel, network, versions |
| Cost | pay per cluster hour; expensive at very large steady scale | hardware plus people; cheaper only with a strong ops team |
| Compliance | multi-cloud, many certifications; data in the provider's cloud | required for air-gapped or on-prem mandates |

## Exercise: resume and filter

Continue the consumer from the saved checkpoint, but return only **insert** events after it, projected to `_id` (the token)
and `documentKey`, sorted by `_id`.

```mongo exercise id=resume-inserts
// TODO: read the checkpoint, then filter events after it
db.changes.find({}, { _id: 1 }).sort({ _id: 1 })
```

```text expect id=resume-inserts
[
  {
    "_id": "t003",
    "documentKey": {
      "_id": 102
    }
  },
  {
    "_id": "t005",
    "documentKey": {
      "_id": 103
    }
  }
]
```

```mongo solution id=resume-inserts
const cp = db.checkpoints.findOne({ _id: "orders-cdc" });
db.changes.find({ _id: { $gt: cp.token }, operationType: "insert" }, { _id: 1, documentKey: 1 }).sort({ _id: 1 })
```

## Interview check

- **How do you make a change stream consumer survive restarts?**
  > Persist the resume token (each event's `_id`) after processing and reopen with `resumeAfter` or `startAfter`. Delivery is at-least-once, so the consumer must be idempotent, and the oplog window must be longer than any outage or the token is lost.
- **fullDocument: "updateLookup" vs pre/post images?**
  > updateLookup fetches the current document at read time, which can be newer than the event. Pre- and post-images (6.0+, enabled per collection) store the exact before and after versions of each change.
- **What is a capped collection and when would you use one?**
  > A fixed-size, insertion-ordered ring buffer that drops the oldest documents automatically, readable with tailable cursors. Used for the oplog and recent logs; no individual deletes and no sharding, so TTL indexes are usually more flexible.
- **CSFLE vs Queryable Encryption vs encryption at rest?**
  > At rest protects disks and backups but the server sees plaintext. CSFLE and Queryable Encryption encrypt in the driver with keys the server never sees; CSFLE supports equality only via deterministic encryption, Queryable Encryption supports equality and range on randomised ciphertext.
- **Atlas or self-hosted?**
  > Atlas buys automated upgrades, backups with PITR, autoscaling, Atlas Search, Vector Search and Data Federation for a premium and less control. Self-hosting fits strict on-prem or air-gapped requirements, or very large steady workloads with a strong ops team.
