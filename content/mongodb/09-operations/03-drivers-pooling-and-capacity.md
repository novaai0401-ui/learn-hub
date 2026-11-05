---
title: Drivers, connection pools and capacity planning
description: One MongoClient per process, maxPoolSize and wait queues, server selection, retryable writes and reads, timeouts, and sizing the working set, connections and IOPS.
minutes: 13
objectives:
  - Configure a driver connection pool and explain its options
  - Explain retryable writes and reads and their limits
  - Size a deployment from working set, connections and IOPS
---

## Explain it like I'm 10

Your app talks to MongoDB through a driver. The driver keeps a pool of open connections so requests do not pay to connect every time. Capacity planning means making sure servers have enough memory, connections and disk speed.

**Picture it:** a taxi rank. Instead of building a new taxi for every ride, a fleet of, say, 10 waits. If all 10 are out, the next passenger waits in line. If every shop on the street builds its own fleet, the road jams.

**Tiny example:** a serverless function that creates a new client on every call can open thousands of connections and hit the server's limit. Creating the client once, outside the handler, reuses it.

**Words to know:**
- **Driver**: the library your code uses to talk to MongoDB.
- **MongoClient**: the driver object that owns the pool; create one per process.
- **Connection pool / maxPoolSize**: reusable connections / their maximum.
- **Wait queue**: requests waiting for a free connection.
- **Server selection**: choosing which server to send an operation to.
- **Retryable writes**: the driver retries a failed write once, safely, without applying it twice.
- **Working set**: the hot data that should fit in RAM.
- **IOPS**: disk reads and writes per second.

## One client per process

A `MongoClient` is heavy: it discovers the topology, monitors every member, and owns a **connection
pool per server**. Create it once at startup and share it. Creating a client per request (a classic
serverless and PHP mistake) opens new TCP + TLS + auth handshakes each time and can exhaust the
server's connection limit.

```js
// Node.js driver
const client = new MongoClient(process.env.MONGO_URI, {
  maxPoolSize: 50,                 // per server; default 100
  minPoolSize: 5,                  // keep warm connections
  maxIdleTimeMS: 60000,
  waitQueueTimeoutMS: 2000,        // (some drivers) fail fast when the pool is exhausted
  serverSelectionTimeoutMS: 5000,  // how long to look for a suitable server (default 30 s)
  connectTimeoutMS: 10000,
  socketTimeoutMS: 0,
  retryWrites: true,               // default true since 4.2-compatible drivers
  retryReads: true,
  w: "majority",
  readPreference: "primary",
  appName: "orders-api"            // shows up in logs and currentOp
});
await client.connect();            // once, at startup; reuse `client` everywhere
```

In serverless functions, create the client **outside the handler** so warm invocations reuse it, and
keep `maxPoolSize` small because every concurrent function instance has its own pool.

## How the pool behaves

* An operation checks out a connection, runs, and returns it. With all `maxPoolSize` connections in use,
  further operations **wait**; if the wait exceeds the timeout you get a pool or server-selection
  timeout error, not a slow query.
* A bigger pool is not automatically faster: if the server is saturated, more concurrent operations
  just queue inside mongod. Size the pool to the concurrency your app actually needs.
* Each connection costs about 1 MB on the server. Watch `db.serverStatus().connections` and set limits
  (`net.maxIncomingConnections`).

## Retryable writes and reads

With `retryWrites=true` the driver retries a write **once** after a network error or a primary
step-down (`NotWritablePrimary`, `InterruptedDueToReplStateChange`). The server records each write's
transaction id, so the retry is **not applied twice**.

* Covered: insertOne/insertMany, updateOne, replaceOne, deleteOne, findAndModify, bulkWrite of those.
* **Not** covered: `updateMany` / `deleteMany` (multi-document writes), and writes with `w: 0`.
* Needs a replica set or sharded cluster (not a standalone).
* Only one retry: an outage longer than server selection still fails, so the app needs its own
  idempotency (natural keys, upserts) for business-level retries.

Retryable reads (`retryReads=true`) retry find, aggregate (without `$out`/`$merge`), count, distinct
and change stream creation once.

## Capacity planning

Questions to answer, in order:

1. **Working set**: hot documents + indexes used by frequent queries. It should fit in the WiredTiger
   cache (about 50% of RAM - 1 GB). Indexes must fit first; check `db.coll.stats().indexSizes`.
2. **Connections**: app instances x `maxPoolSize` per server, plus monitoring connections. 40 pods x
   100 = 4,000 possible connections per member: lower `maxPoolSize`.
3. **Write throughput and IOPS**: each insert writes the document, every index entry and the oplog
   entry, plus journal. More indexes means more IOPS per write (write amplification).
4. **Oplog window**: oplog size / oplog generation rate should cover your longest maintenance window
   (hours, ideally a day or more), or a lagging member needs a full resync.
5. **Headroom**: plan to run at about 50-60% of peak capacity so a failover (one member down) still fits.

```mongo setup
db.sizing.insertMany([
  { _id: "orders",   dataGB: 120, indexGB: 18, hotPct: 15 },
  { _id: "users",    dataGB: 8,   indexGB: 2,  hotPct: 100 },
  { _id: "auditLog", dataGB: 400, indexGB: 30, hotPct: 2 }
]);
```

Working set per collection = indexes + the hot fraction of data:

```mongo run
db.sizing.aggregate([
  { $project: { workingSetGB: { $add: ["$indexGB", { $divide: [{ $multiply: ["$dataGB", "$hotPct"] }, 100] }] } } },
  { $sort: { _id: 1 } }
])
```

## Exercise: does it fit?

Sum the working set of all collections into one document `{ _id: null, totalGB }`. With a 64 GB host the
WiredTiger cache is about 31.5 GB: compare in your head.

```mongo exercise id=working-set
// TODO: total working set in GB
db.sizing.aggregate([{ $project: { _id: 1 } }, { $sort: { _id: 1 } }])
```

```text expect id=working-set
[
  {
    "_id": null,
    "totalGB": 84
  }
]
```

```mongo solution id=working-set
db.sizing.aggregate([
  { $group: { _id: null, totalGB: { $sum: { $add: ["$indexGB", { $divide: [{ $multiply: ["$dataGB", "$hotPct"] }, 100] }] } } } }
])
```

84 GB of working set will not fit a 31.5 GB cache: buy more RAM, archive `auditLog` to cheaper
storage (Atlas Online Archive), drop unused indexes, or shard.

## Interview check

- **Why must MongoClient be a singleton?**
  > It owns topology monitoring and a connection pool per server. Creating one per request repeats TCP, TLS and auth handshakes, leaks connections and can hit the server's connection limit.
- **What does maxPoolSize control and what happens when it is exhausted?**
  > The maximum connections per server per client (default 100). Extra operations wait for a free connection and fail with a timeout if they wait too long. Total server connections are instances x pool size.
- **What are retryable writes and what is not retried?**
  > The driver retries a single-document write once after a network error or failover, and the server deduplicates by transaction id so it applies once. `updateMany`/`deleteMany`, `w: 0` and standalone servers are not covered.
- **How do you size a MongoDB deployment?**
  > Working set (indexes plus hot data) must fit in the cache; connections = instances x pool size; IOPS from writes x (1 + indexes) plus oplog and journal; oplog window covering maintenance; and headroom to survive losing a member.
- **Serverless app hitting connection limits?**
  > Create the client outside the handler, use a small maxPoolSize, and consider a data API or a proxy so thousands of cold instances do not each open a pool.
