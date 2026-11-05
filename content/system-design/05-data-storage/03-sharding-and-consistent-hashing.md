---
title: Sharding and consistent hashing
description: Range, hash and directory partitioning, a consistent hashing ring with virtual nodes, hot keys and resharding.
minutes: 17
objectives:
  - Compare range, hash and directory-based sharding
  - Build a consistent hashing ring with virtual nodes and measure key movement
  - Handle hot partitions, cross-shard queries and resharding
---

## Explain it like I'm 10

Sharding means splitting a large dataset across many machines so each holds only part of it. Consistent hashing is a clever way to decide which machine gets which data, so adding a machine only moves a small slice instead of everything.

Think of sorting kids into classrooms by birthday. If you assign by "number mod 3" and then open a fourth room, almost every kid has to move. Instead, imagine a round clock face with rooms placed at points around it. Each kid walks clockwise to the next room. Add a new room and only the kids just before it move over.

Tiny example: 9,000 writes per second hit one popular key, but each shard can take 2,000. Splitting that key into 5 numbered buckets (key#0 to key#4) spreads it to about 1,800 per shard.

Words to know:
- **Shard (partition)**: one slice of the data living on one machine.
- **Shard key**: the field used to decide which shard a record goes to.
- **Hash**: a function that turns a key into a number that looks random but is always the same for that key.
- **Consistent hashing**: placing machines and keys on a ring so few keys move when machines change.
- **Virtual nodes**: many points on the ring per machine, so load spreads evenly.
- **Hot partition**: one shard getting far more traffic than the others.
- **Resharding**: moving data to a new layout of shards.

## Partitioning schemes

| Scheme | Good | Bad | Used by |
|---|---|---|---|
| Range (by key ranges) | range scans, ordered | hot spots on sequential keys (timestamps) | HBase, Bigtable, CockroachDB, MongoDB ranged |
| Hash (`hash(key) mod N`) | even spread | `mod N` moves almost all keys when N changes; no range scans | naive app sharding |
| Consistent hashing | adding a node moves ~1/N of keys | needs virtual nodes for balance | Cassandra, DynamoDB (Dynamo paper), Riak, many caches |
| Fixed many partitions | move whole partitions between nodes | choose count up front | Kafka, Elasticsearch, Redis Cluster (16384 slots) |
| Directory / lookup | arbitrary placement, tenant moves | lookup service is critical path | multi-tenant SaaS, Vitess vindexes |

## Why `mod N` hurts

```js run
// FNV-1a 32-bit hash: deterministic and decent spread for a demo.
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; } // FNV-1a + murmur3 finalizer for better spread
const keys = Array.from({ length: 10000 }, (_, i) => "user:" + i);
let moved = 0;
for (const k of keys) if (fnv(k) % 4 !== fnv(k) % 5) moved++;
console.log(`mod 4 -> mod 5 moves ${(moved / keys.length * 100).toFixed(1)}% of keys`);
```

## Consistent hashing ring

Hash nodes and keys onto the same circle; a key belongs to the first node clockwise. Each physical node gets many **virtual nodes** to smooth the distribution and spread a leaving node's load across many others.

```js run
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; } // FNV-1a + murmur3 finalizer for better spread
class Ring {
  constructor(vnodes) { this.vnodes = vnodes; this.points = []; }
  add(node) { for (let i = 0; i < this.vnodes; i++) this.points.push([fnv(`${node}#${i}`), node]); this.points.sort((a, b) => a[0] - b[0]); }
  remove(node) { this.points = this.points.filter(p => p[1] !== node); }
  get(key) {
    const h = fnv(key); let lo = 0, hi = this.points.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.points[mid][0] < h) lo = mid + 1; else hi = mid; }
    return this.points[lo % this.points.length][1];
  }
}
const keys = Array.from({ length: 10000 }, (_, i) => "user:" + i);
for (const v of [1, 100]) {
  const ring = new Ring(v); ["A", "B", "C", "D"].forEach(n => ring.add(n));
  const before = new Map(keys.map(k => [k, ring.get(k)]));
  const load = {}; for (const n of before.values()) load[n] = (load[n] || 0) + 1;
  ring.add("E");
  const moved = keys.filter(k => ring.get(k) !== before.get(k)).length;
  console.log(`vnodes=${v} load=${JSON.stringify(load)} adding E moves ${(moved / keys.length * 100).toFixed(1)}%`);
}
```

> Reading the output: with 100 vnodes the load is roughly even and adding E moves about a quarter of the keys, close to the ideal 1/(N+1) = 20% (the exact share depends on where E's virtual nodes land). With one point per node the load is badly skewed and E happened to take only a small arc.

> Simplified: FNV-1a with a Murmur3 finalizer instead of MD5/Murmur3 (Cassandra uses Murmur3), no replication. Real systems also place each key's replicas on the next distinct physical nodes clockwise (Cassandra's SimpleStrategy) or across racks/AZs.

## Hot keys, cross-shard work, resharding

- **Hot partition:** a celebrity, a big tenant, or "today" in a time-range key. Fixes: salt the key (`key#0..N`, scatter-gather reads), split the partition, cache in front, or isolate big tenants to their own shard.
- **Cross-shard queries:** scatter-gather to all shards (latency = slowest shard), or maintain a global secondary index (async, eventually consistent).
- **Cross-shard transactions:** avoid by choosing the shard key so a transaction stays in one shard (e.g. shard by `tenant_id`); otherwise sagas/2PC (module 07).
- **Resharding:** double-write or log-based copy to new layout, backfill, verify, cut reads over, then writes. Pre-split into many logical shards so you move partitions, not rehash keys.

## Exercise: replicas on the ring

Using the ring, implement `replicas(key, n)` returning the first `n` **distinct physical nodes** clockwise from the key. Print replicas for three keys with n=3 (5 nodes, 50 vnodes each).

```js exercise id=sd-ring-replicas
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; } // FNV-1a + murmur3 finalizer for better spread
const points = [];
for (const node of ["A", "B", "C", "D", "E"]) for (let i = 0; i < 50; i++) points.push([fnv(`${node}#${i}`), node]);
points.sort((a, b) => a[0] - b[0]);
function replicas(key, n) {
  // TODO walk clockwise from the first point >= hash(key), collecting distinct nodes
  return [];
}
for (const k of ["order:1", "order:2", "cart:99"]) console.log(k, replicas(k, 3).join(","));
```

```text expect id=sd-ring-replicas
order:1 E,A,D
order:2 A,C,D
cart:99 D,B,A
```

```js solution id=sd-ring-replicas
function fnv(s) { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; } // FNV-1a + murmur3 finalizer for better spread
const points = [];
for (const node of ["A", "B", "C", "D", "E"]) for (let i = 0; i < 50; i++) points.push([fnv(`${node}#${i}`), node]);
points.sort((a, b) => a[0] - b[0]);
function replicas(key, n) {
  const h = fnv(key);
  let i = points.findIndex(p => p[0] >= h); if (i < 0) i = 0;
  const out = [];
  for (let step = 0; step < points.length && out.length < n; step++) {
    const node = points[(i + step) % points.length][1];
    if (!out.includes(node)) out.push(node);
  }
  return out;
}
for (const k of ["order:1", "order:2", "cart:99"]) console.log(k, replicas(k, 3).join(","));
```

## Exercise: salting a hot key

A hot key receives 9,000 writes per second; each shard handles 2,000. Print the minimum number of salt buckets, then which bucket (0-based) write number `i` goes to for i = 0..4 using `i % buckets`, and how many shards a read must fan out to.

```js exercise id=sd-salt
const writes = 9000, perShard = 2000;
// TODO
const buckets = 1;
console.log("buckets", buckets);
console.log([0, 1, 2, 3, 4].map(i => `hot#${i % buckets}`).join(" "));
console.log("read fan-out", buckets);
```

```text expect id=sd-salt
buckets 5
hot#0 hot#1 hot#2 hot#3 hot#4
read fan-out 5
```

```js solution id=sd-salt
const writes = 9000, perShard = 2000;
const buckets = Math.ceil(writes / perShard);
console.log("buckets", buckets);
console.log([0, 1, 2, 3, 4].map(i => `hot#${i % buckets}`).join(" "));
console.log("read fan-out", buckets);
```

## Interview check

**Q: Why consistent hashing instead of `hash mod N`?**
> With `mod N`, changing N remaps almost every key (about N/(N+1) of them), causing a cache wipe or massive data movement. With a ring only the keys between the new node and its predecessor move, about 1/(N+1).

**Q: Why virtual nodes?**
> With one point per node, arc lengths are very uneven, so load is skewed. Many points per node average this out, allow weighting by capacity, and spread a failed node's keys across all survivors instead of one neighbour.

**Q: How do you pick a shard key?**
> High cardinality, even distribution, and aligned with the main access pattern so most queries and transactions hit one shard (e.g. `tenant_id`, `user_id`). Avoid monotonically increasing keys for range sharding.

**Q: How would you reshard a live system?**
> Use many logical partitions mapped to physical nodes and move partitions; or dual-write/CDC into the new layout, backfill, verify with checksums, switch reads, then writes, then clean up. Throttle to protect live traffic.

**Q: Redis Cluster uses hash slots. How is that different from a ring?**
> It has a fixed 16384 slots (CRC16 mod 16384) assigned to nodes; resharding moves slots. Same goal as consistent hashing (move a fraction of keys) with explicit, operator-controlled assignment. Hash tags `{user1}` force keys into one slot for multi-key ops.
