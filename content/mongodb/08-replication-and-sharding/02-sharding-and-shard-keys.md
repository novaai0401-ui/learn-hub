---
title: Sharding and shard keys
description: mongos, config servers and shards; ranged vs hashed keys; cardinality, frequency, monotonicity and hotspots; targeted vs scatter-gather queries.
minutes: 15
objectives:
  - Describe the components of a sharded cluster
  - Evaluate a shard key by cardinality, frequency and monotonicity
  - Predict whether a query is targeted or scatter-gather
---

## Explain it like I'm 10

When data is too big or busy for one server team, you split it across several teams. That is sharding. The field you split by, the shard key, decides whether the load spreads evenly.

**Picture it:** a huge library split across four rooms by the first letter of the author's name. A guide at the door looks at your request and sends you to the right room. If you split by "date added", every new book goes to the last room, which gets crowded while others sit idle.

**Tiny example:** split by country when 90 percent of users are in one country: one room is overloaded. A hashed key spreads users evenly, but range questions then have to ask every room.

**Words to know:**
- **Shard**: one part of the data, usually a replica set.
- **mongos**: the router that sends queries to the right shards.
- **Config servers**: store which ranges live where.
- **Chunk**: a range of shard-key values; the balancer moves chunks between shards.
- **Cardinality / frequency**: how many distinct key values / how often each appears.
- **Monotonic key**: always increasing, like a timestamp, which creates a hotspot.
- **Targeted / scatter-gather**: a query sent to one shard / to all.
- **Zone sharding**: pinning ranges to particular shards, such as by region.

```mongo setup
db.events.insertMany([
  { _id: 1, tenant: "acme", ts: 100, type: "click" },
  { _id: 2, tenant: "acme", ts: 101, type: "view" },
  { _id: 3, tenant: "beta", ts: 102, type: "click" },
  { _id: 4, tenant: "acme", ts: 103, type: "click" },
  { _id: 5, tenant: "gamma", ts: 104, type: "view" },
  { _id: 6, tenant: "acme", ts: 105, type: "view" }
]);
```

## Why and how

Sharding partitions a collection across **shards** (each a replica set) to scale writes and storage
horizontally. Clients connect to **mongos** routers; **config servers** (a replica set) store which key
range lives on which shard. That contiguous range of shard-key values is a **chunk** (the docs also
call it a range); chunks remain the unit the **balancer** migrates. What changed is how balancing is
decided: older versions split chunks at a size limit and evened out the **number of chunks** per shard,
while 6.0.3+ balances by **data size per shard** and no longer auto-splits chunks on insert (big ranges
are only split when they need to move).

```js
sh.enableSharding("app")
sh.shardCollection("app.events", { tenant: 1, ts: 1 })        // ranged compound key
sh.shardCollection("app.sessions", { userId: "hashed" })      // hashed key
```

## Choosing a shard key

| Property | Want | Failure mode |
|---|---|---|
| **Cardinality** | many distinct values | few values -> few chunks ("jumbo" chunks that cannot split) |
| **Frequency** | values evenly used | one very common value -> a hot chunk |
| **Monotonicity** | not ever-increasing | `ts` or ObjectId -> every insert hits the last chunk: **hotspot** |
| **Query isolation** | key appears in common filters | otherwise every query is scatter-gather |

* **Hashed** keys spread monotonically increasing values evenly, but range queries on the key become scatter-gather.
* **Compound** keys like `{ tenant: 1, ts: 1 }` give locality per tenant (targeted queries) and spread writes
  across tenants. One giant tenant can still be a hotspot: consider `{ tenant: 1, hashedBucket: 1 }`.
* Since 5.0 you can **reshard** (`reshardCollection`), and since 4.4 refine a key by adding suffix fields; it is still expensive.
* The shard key must be indexed; unique indexes must have the shard key as a prefix.

## Targeted vs scatter-gather

mongos routes a query to only the shards owning matching ranges when the filter includes the shard key (or its
prefix). Otherwise it asks **every** shard and merges: latency is the slowest shard and load grows with the
cluster.

```mongo run
db.events.find({ tenant: "acme", ts: { $gte: 101, $lte: 104 } }, { _id: 1 }).sort({ ts: 1 })
db.events.find({ type: "click" }, { _id: 1 }).sort({ _id: 1 })
```

With shard key `{ tenant: 1, ts: 1 }` the first query is targeted, the second is scatter-gather.

## Zones, multi-region and DR

**Zone sharding** pins shard-key ranges to particular shards, for data residency or locality:

```js
sh.addShardToZone("shard-eu-1", "EU")
sh.addShardToZone("shard-us-1", "US")
// shard key { region: 1, userId: 1 }
sh.updateZoneKeyRange("app.users", { region: "EU", userId: MinKey }, { region: "EU", userId: MaxKey }, "EU")
sh.updateZoneKeyRange("app.users", { region: "US", userId: MinKey }, { region: "US", userId: MaxKey }, "US")
```

The balancer then keeps EU ranges only on EU shards, so EU users are stored (and written) in the EU.
The shard key must start with the zone field.

**Member placement across regions.** For a replica set (or each shard) that must survive a region loss,
spread voting members so no single region holds a majority, for example 2 + 2 + 1 across three regions.
With 3 members in region A and 2 in B, losing A leaves B with no majority: no primary, writes stop.
Keep electable, high-priority members in the region where the app writes, and use `w: "majority"` so
acknowledged writes survive failover.

**DR vocabulary.** RPO (data you may lose) is driven by write concern and backup frequency: `w: "majority"`
plus cross-region members gives near-zero RPO. RTO (time to recover) is driven by automatic elections
(seconds) versus restoring backups (hours). Test region failover with planned step-downs.

## When not to shard

Sharding adds mongos routers, config servers, shard-key constraints, balancer migrations and
scatter-gather queries. Scale up and out within a replica set first:

* **Scale vertically** while the working set fits in RAM of an affordable instance and disk IOPS keep up.
* **Add secondaries** only for availability and some reads; they do **not** add write capacity, and
  secondary reads can be stale.
* **Shard** when the working set exceeds the RAM you can buy, write throughput exceeds one primary,
  a single replica set's data becomes too large to back up and restore within your RTO (often several
  TB), or data residency needs zones.

## Check your key's frequency

Before choosing a key, measure its distribution:

```mongo run
db.events.aggregate([ { $sortByCount: "$tenant" }, { $sort: { count: -1, _id: 1 } } ])
```

## Exercise: hottest share

Compute what fraction of events belongs to the most frequent tenant: return `{ tenant, share }` where
`share` is `count / total` rounded to 2 decimals. Hint: `$group` by tenant, `$sort` by count desc then `_id`,
`$limit` 1, then divide by `6` (the total).

```mongo exercise id=hot-share
db.events.aggregate([
  // TODO
])
```

```text expect id=hot-share
[
  {
    "share": 0.67,
    "tenant": "acme"
  }
]
```

```mongo solution id=hot-share
db.events.aggregate([
  { $group: { _id: "$tenant", count: { $sum: 1 } } },
  { $sort: { count: -1, _id: 1 } },
  { $limit: 1 },
  { $project: { _id: 0, tenant: "$_id", share: { $round: [{ $divide: ["$count", 6] }, 2] } } }
])
```

## Interview check

- **What makes a good shard key?**
  > High cardinality, low frequency skew, non-monotonic writes, and presence in the most common query filters so they are targeted.
- **Why is `_id: ObjectId` a bad ranged shard key?**
  > It increases monotonically, so all inserts land in the max-key chunk on one shard: a write hotspot, with the balancer constantly migrating behind it. Hash it or use a compound key.
- **Hashed vs ranged sharding?**
  > Hashed distributes writes evenly but turns range queries on the key into scatter-gather; ranged keeps locality for range queries but risks hotspots.
- **What is a jumbo chunk?**
  > A chunk exceeding the max size that cannot split because all its documents share the same shard key value (low cardinality). It cannot be migrated by the balancer.
- **What does mongos do with a query lacking the shard key?**
  > Broadcasts it to all shards (scatter-gather), merges results, and applies sort/limit on the merged stream.
