---
title: WiredTiger storage engine and journaling
description: Document-level concurrency and MVCC, the WiredTiger cache and eviction, compression, checkpoints and the journal, tickets, and why MMAPv1 was removed.
minutes: 13
objectives:
  - Explain document-level concurrency and MVCC snapshots
  - Size the WiredTiger cache and read eviction pressure
  - Describe how checkpoints and the journal make writes durable
  - Compare WiredTiger with MMAPv1
---

## Explain it like I'm 10

WiredTiger is the part of MongoDB that actually stores data on disk and in memory. Understanding it explains speed, memory use and what happens in a crash.

**Picture it:** a busy kitchen. Popular ingredients sit on the counter (cache); the rest are in the cellar (disk). When the counter gets too full, someone carries things back (eviction), and if it overflows the cooks themselves must stop and help, which slows orders. Every order is jotted on a notepad first (journal), and every minute the counter is tidied into the cellar (checkpoint). After a power cut, the notepad says what to redo.

**Tiny example:** a server with 17 GB of RAM gets a cache of 8 GB, half of RAM minus 1 GB, leaving room for the operating system's own file cache.

**Words to know:**
- **Storage engine**: the layer that reads and writes data files.
- **MVCC**: readers see a snapshot while writers make new versions.
- **Document-level concurrency**: two writers clash only on the same document.
- **Eviction**: moving data out of the cache.
- **Checkpoint**: a consistent save of data to disk, about every 60 seconds.
- **Journal**: a write-ahead log replayed after a crash.
- **Tickets**: limits on concurrent operations inside the engine.
- **MMAPv1**: the old engine, removed in 4.2.

## What WiredTiger is

WiredTiger has been the default storage engine since 3.2 and the only general-purpose one since
**MMAPv1 was removed in 4.2** (the in-memory engine is an Enterprise option). Each collection and each
index is its own B-tree file on disk.

| | MMAPv1 (removed 4.2) | WiredTiger |
|---|---|---|
| Concurrency | collection-level locks (database-level before 3.0) | **document-level** optimistic concurrency |
| Compression | none | snappy (default) / zstd / zlib for data, prefix compression for indexes |
| Memory | relied on the OS page cache via memory-mapped files | own cache plus the OS file cache |
| Updates | in place, documents padded to allow growth | copy-on-write, MVCC versions |
| Durability | journal every 100 ms | journal plus checkpoints |

## Concurrency: MVCC and document-level locks

Readers get a **snapshot** (a point-in-time view) and never block writers. Two writers changing the
same document conflict: one wins, the other gets a `WriteConflict`, which the server retries
internally (inside a multi-document transaction it surfaces as a `TransientTransactionError` that
the driver's `withTransaction` retries). Different documents in the same collection are written in
parallel.

Old versions live in the cache until no snapshot needs them, which is why a long-running
transaction or a very slow cursor makes cache pressure grow (and why transactions are limited to
60 seconds by default via `transactionLifetimeLimitSeconds`).

## The cache and eviction

* Default size: **the larger of 50% of (RAM - 1 GB) or 256 MB** (`storage.wiredTiger.engineConfig.cacheSizeGB`).
* The rest of RAM is not wasted: the OS caches the compressed files, and connections, sorts and
  aggregations use memory too. Do not raise the cache to 90%.
* In containers, set the cache explicitly or make sure mongod sees the cgroup memory limit.
* Data in the cache is **uncompressed**; on disk it is compressed. The working set (hot documents
  plus indexes) should fit in the cache.

Eviction threads write dirty pages out and drop clean ones. Key thresholds (defaults):

| Metric | Target | Trigger | What happens at the trigger |
|---|---|---|---|
| cache used | 80% | 95% | application threads are drafted to evict: latency spikes |
| dirty bytes in cache | 5% | 20% | same, writes stall |

So "cache 95% full" or "dirty 20%" in `db.serverStatus().wiredTiger.cache` means application threads are
doing eviction instead of serving queries: grow RAM, reduce the working set, add indexes that avoid
scans, or shard.

## Checkpoints and the journal

1. A write changes pages in the cache and appends a record to the **journal** (a write-ahead log).
2. Every **60 seconds** a **checkpoint** writes a consistent snapshot of all data files to disk.
3. After a crash, mongod opens the last checkpoint and **replays the journal** from there.

The journal is flushed every **100 ms** by default (`storage.journal.commitIntervalMs`), or
immediately when a write asks for `j: true` (and `w: "majority"` implies journaling on replica set
members by default, via `writeConcernMajorityJournalDefault`). So:

* `w: 1, j: false`: acknowledged from memory; a crash can lose up to about 100 ms of writes.
* `j: true`: the client waits for the journal fsync, adding latency (group commit batches
  concurrent writers so throughput holds up).
* Since 6.1 journaling is always on and cannot be disabled (`--nojournal` was removed).

Checkpoint **stalls** appear when a checkpoint has a lot of dirty data to write at once; slow disks
show up as periodic latency spikes every minute.

## Tickets (concurrent operations inside the engine)

WiredTiger limits how many operations run in the engine at once using read and write **tickets**.
Older versions had a fixed 128 of each. **Since 7.0** the number is adjusted dynamically by the server.
"Tickets available: 0" means the engine is saturated, usually by slow operations (collection scans)
holding them, not by too few tickets: fix the queries before raising limits.

## Reading engine metrics

The `metrics` collection holds simplified `serverStatus()` samples from three nodes.

```mongo setup
db.metrics.insertMany([
  { _id: 1, node: "rs0-a", cacheMaxMB: 7680, cacheUsedMB: 6100, dirtyMB: 250, readTicketsAvail: 120 },
  { _id: 2, node: "rs0-b", cacheMaxMB: 7680, cacheUsedMB: 7400, dirtyMB: 1700, readTicketsAvail: 0 },
  { _id: 3, node: "rs0-c", cacheMaxMB: 7680, cacheUsedMB: 6300, dirtyMB: 300, readTicketsAvail: 98 }
]);
```

```mongo run
db.metrics.aggregate([
  { $project: {
      _id: 0, node: 1, readTicketsAvail: 1,
      usedPct: { $round: [{ $multiply: [{ $divide: ["$cacheUsedMB", "$cacheMaxMB"] }, 100] }, 1] },
      dirtyPct: { $round: [{ $multiply: [{ $divide: ["$dirtyMB", "$cacheMaxMB"] }, 100] }, 1] }
  } },
  { $sort: { node: 1 } }
])
```

`rs0-b` is above 95% used and above 20% dirty: application threads are evicting, and its read tickets are
exhausted (`readTicketsAvail: 0`).

## Exercise: nodes under eviction pressure

Return the nodes where application threads are likely doing eviction: cache used at least 95% of max
**or** dirty at least 20% of max. Output `{ node }` only, sorted by node.

```mongo exercise id=evicting
// TODO: compare used and dirty with the trigger thresholds
db.metrics.find({}, { _id: 0, node: 1 }).sort({ node: 1 })
```

```text expect id=evicting
[
  {
    "node": "rs0-b"
  }
]
```

```mongo solution id=evicting
db.metrics.find(
  { $expr: { $or: [
    { $gte: ["$cacheUsedMB", { $multiply: ["$cacheMaxMB", 0.95] }] },
    { $gte: ["$dirtyMB", { $multiply: ["$cacheMaxMB", 0.2] }] }
  ] } },
  { _id: 0, node: 1 }
).sort({ node: 1 })
```

## Interview check

- **WiredTiger vs MMAPv1?**
  > MMAPv1 used memory-mapped files, collection-level locking and no compression, and was removed in 4.2. WiredTiger has document-level concurrency with MVCC snapshots, compression for data and indexes, its own cache, and checkpoints plus a journal.
- **How big is the WiredTiger cache and why not give it all the RAM?**
  > By default the larger of 50% of (RAM - 1 GB) or 256 MB. The OS file cache holds compressed data, and connections, sorts and aggregations need memory too, so an oversized cache causes swapping or OOM kills.
- **How does journaling make writes durable and what does j:true cost?**
  > Writes go to the journal (WAL) and the cache; checkpoints every 60 s write consistent data files, and recovery replays the journal from the last checkpoint. The journal is flushed every 100 ms; `j: true` waits for that fsync, adding latency up to the commit interval but closing the window of loss.
- **What happens when the cache is 95% full?**
  > Eviction cannot keep up, so application threads are drafted to evict pages, and latency jumps. Same at 20% dirty. Fix with more RAM, a smaller working set, better indexes, or sharding.
- **Tickets are at zero. Do you raise the limit?**
  > Usually not. It means operations are slow and holding tickets, often collection scans or disk saturation. Find the slow operations first; since 7.0 ticket counts are dynamic anyway.
