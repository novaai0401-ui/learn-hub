---
title: "Case study: distributed key-value store (Dynamo-style)"
description: Designing a leaderless, highly available key-value store - consistent hashing with preference lists, tunable N/R/W quorums, sloppy quorums and hinted handoff, vector clocks, read repair, Merkle-tree anti-entropy, gossip membership and the storage engine.
minutes: 22
objectives:
  - Combine partitioning, replication and quorums into one coherent key-value store design
  - Keep writes available during failures with sloppy quorums and hinted handoff
  - Repair divergence with read repair and Merkle-tree anti-entropy, and detect conflicts with vector clocks
---

## Explain it like I'm 10

This case study designs a key-value store in the style of Amazon's Dynamo: a database where you put and get values by key, that stays writable even when machines or a whole data centre fail, and that fixes disagreements between copies later.

Think of a club with five secretaries sitting around a round table. Each key belongs to the next secretary clockwise from its seat, and copies go to the next two along too. If a secretary is out sick, a neighbour keeps a note "this belongs to Bea" and hands it over when she returns. At night, secretaries compare summaries of their notebooks page by page to spot and fix differences.

Tiny example: positions are 0 to 99, nodes sit at 10, 30, 50, 70 and 90. A key with hash 42 belongs to the node at 50, with copies at 70 and 90.

Words to know:
- **Key-value store**: a database that stores values looked up by a key.
- **Preference list**: the ordered list of nodes that should hold a key's copies.
- **Sloppy quorum**: accepting writes on stand-in nodes when home nodes are down.
- **Hinted handoff**: a stand-in passing a write back to its real owner later.
- **Vector clock**: counters per node that tell which versions came first or were concurrent.
- **Tombstone**: a marker that a key was deleted.
- **Merkle tree**: a tree of hashes used to find which parts of two copies differ.
- **Gossip**: nodes sharing membership news with random peers.

## 1. Requirements

**Functional.** `put(key, value, context)` and `get(key) -> (values[], context)`; values are opaque blobs up to ~1 MB; optional TTL.

**Non-functional.**

- "Always writeable": a shopping cart add must succeed even during node or AZ failures (the original Amazon Dynamo goal, DeCandia et al., SOSP 2007).
- 100k+ ops/s per cluster, p99 < 10 ms in-region, linear horizontal scaling.
- Tunable consistency per request (eventual by default, quorum when needed).
- No single point of failure, no special nodes, incremental scale-out without downtime.

## 2. Estimates

```text
data: 10 TB logical x RF 3 = 30 TB stored -> 30 nodes with 1 TB usable each (plus headroom: 40)
ops:  200k ops/s / 40 nodes ~ 5k ops/s per node (each write lands on 3 nodes -> 15k replica writes/s per node at 1:1 read:write)
vnodes: 256 tokens per node x 40 nodes = 10,240 ranges -> a joining node takes ~1/41 of the data from all peers
```

## 3. API

```text
GET  /kv/{key}?r=2            -> 200 {values:[...], context:"<opaque vector clock>"}  (several values = siblings)
PUT  /kv/{key}?w=2  {value, context}  -> 204
DELETE /kv/{key}?w=2 {context}        -> 204 (writes a tombstone)
```

The **context** returned by a read is passed back on the next write: it carries the vector clock, so the store knows which versions the client has seen and merged.

## 4. Data model and storage engine

```text
per node: LSM tree (RocksDB-like): memtable + WAL -> SSTables, bloom filters, compaction
row:      key -> [(value | tombstone, vector clock, write timestamp, ttl)]
metadata: ring (tokens -> node), per-range Merkle trees, hint log (writes held for down nodes)
```

LSM engines fit a write-heavy, key-based workload (module 05). Deletes are **tombstones**: a delete must replicate like a write and outlive the anti-entropy window (Cassandra's `gc_grace_seconds`, 10 days by default), otherwise a replica that missed the delete resurrects the value.

## 5. High-level design

```text
client -> any node (coordinator for this request) or a partition-aware client library
          coordinator: hash(key) -> ring -> preference list = first N distinct healthy nodes clockwise
          write: send to N, wait for W acks;  read: ask N (or R), wait for R replies, reconcile
membership: gossip protocol (each node gossips with random peers every second) + phi-accrual failure detector
repair:    read repair (on reads), hinted handoff (after outages), Merkle-tree anti-entropy (background)
```

Each technique answers one problem; Dynamo's paper has a table of exactly this:

| Problem | Technique | Advantage |
|---|---|---|
| Partitioning | consistent hashing with virtual nodes | incremental scaling, even spread |
| High availability for writes | vector clocks with reconciliation on read | version size decoupled from update rate |
| Temporary failures | sloppy quorum and hinted handoff | availability when some replicas are down |
| Permanent failures | anti-entropy with Merkle trees | syncs divergent replicas in the background |
| Membership and failure detection | gossip | no centralised registry |

## 6. Deep dive: quorums, sloppy quorums, hinted handoff

With N=3, W=2, R=2 (`R + W > N`) a read overlaps the latest acknowledged write (module 06). When two of the three home replicas are down, a strict quorum fails the write. A **sloppy quorum** instead writes to the next healthy nodes on the ring, tagging the copy with a **hint** ("this belongs to D"). When D recovers, the hint holder forwards the data (**hinted handoff**) and deletes its copy.

The trade-off is explicit: writes stay available, but a read quorum of home replicas may miss a write sitting on a hint holder, so `R + W > N` no longer guarantees fresh reads during failures.

```js run
// Quorum write with one replica down, then a quorum read that reconciles by version.
const replicas = { A: { up: true, v: 0, val: "cart[]" }, B: { up: true, v: 0, val: "cart[]" }, C: { up: false, v: 0, val: "cart[]" } };
function put(val, v, W) {
  const acks = Object.entries(replicas).filter(([, r]) => r.up).map(([id, r]) => { r.v = v; r.val = val; return id; });
  return acks.length >= W ? `ok acks=${acks.join(",")}` : `failed acks=${acks.length}<${W}`;
}
function get(ids, R) {
  const replies = ids.map(id => replicas[id]).filter(r => r.up).slice(0, R);
  if (replies.length < R) return "failed: not enough replicas";
  return replies.reduce((a, b) => (b.v > a.v ? b : a)).val;
}
console.log("put W=2:", put("cart[a,b]", 1, 2));
console.log("put W=3:", put("cart[a,b,c]", 2, 3));       // fails: C is down, yet A and B now hold v2 (partial write)
replicas.C.up = true;                                     // C comes back stale (v0)
console.log("get R=2 from C,A:", get(["C", "A"], 2));    // newest wins
console.log("get R=1 from C:  ", get(["C"], 1));          // stale read: R + W <= N
```

> The second put "failed" to the client but still changed A and B. Quorum systems do not roll back partial writes, which is one reason they are not linearizable (module 06).

## 7. Deep dive: conflicts and vector clocks

Writes can land on different replicas concurrently (network partition, sloppy quorum). Each version carries a **vector clock**; on read, versions dominated by another are discarded and **concurrent** ones are returned together as **siblings** (module 06 has the comparison code). The application merges them (Dynamo's cart unions items) and writes back with the merged context.

Alternatives: **last-write-wins** by timestamp (Cassandra's default; simple, silently drops concurrent writes, vulnerable to clock skew) or **CRDT** values (Riak data types: counters, sets, maps) that merge automatically.

## 8. Deep dive: anti-entropy with Merkle trees

Read repair only fixes keys that are read. For the rest, each node keeps a **Merkle tree** per key range: leaves are hashes of key buckets, parents hash their children. Two replicas compare roots; if equal, the whole range is in sync with one comparison. If not, they descend only into differing children, so the data exchanged is proportional to the **differences**, not the range size.

Gossip and failure detection: nodes exchange membership and heartbeat versions with random peers; the **phi-accrual failure detector** (Hayashibara et al.) outputs a suspicion level from heartbeat inter-arrival times instead of a binary timeout, used by Cassandra and Akka.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Leaderless + quorums | no failover, writes anywhere | conflicts, siblings, weaker consistency than consensus |
| Sloppy quorum | writes survive multiple failures | stale reads possible during failures |
| Vector clocks | no lost concurrent writes | client merge logic; clock growth (prune by size/age) |
| LWW instead | simple | silent data loss on concurrent writes |
| Tombstones with grace period | deletes do not resurrect | storage held until GC; repairs must run within the window |
| Hot keys | none, by design | a single key lives on N nodes only: cache or split it at the application level |

When to choose this design over a consensus-based store (etcd, Spanner, CockroachDB): when availability and write latency beat linearizability for the use case (carts, sessions, user preferences, IoT readings). For money and inventory counts, use consensus or a relational primary.

## Exercise: preference list and hinted handoff

Ring positions are 0-99. Nodes own tokens `A=10, B=30, C=50, D=70, E=90`; a key belongs to the first token **at or after** its hash, wrapping around. With N=3, the preference list is that node and the next two clockwise. Implement `prefList(hash)` and `writeTargets(hash, down)`: walk clockwise from the key; the first N healthy nodes receive the write, and any healthy node used **in place of** a down home replica stores a hint `holder->owner`. Print results for hash 35 with D down, and hash 95 with A and B down.

```js exercise id=sd-kv-handoff
const ring = [["A", 10], ["B", 30], ["C", 50], ["D", 70], ["E", 90]];
const N = 3;
function prefList(hash) {
  // TODO
  return [];
}
function writeTargets(hash, down) {
  // TODO return { targets: [...], hints: ["E->D", ...] }
  return { targets: [], hints: [] };
}
for (const [h, down] of [[35, ["D"]], [95, ["A", "B"]]]) {
  console.log("hash", h, "pref", prefList(h).join(","), "down", down.join(","));
  console.log("  ", JSON.stringify(writeTargets(h, down)));
}
```

```text expect id=sd-kv-handoff
hash 35 pref C,D,E down D
   {"targets":["C","E","A"],"hints":["A->D"]}
hash 95 pref A,B,C down A,B
   {"targets":["C","D","E"],"hints":["D->A","E->B"]}
```

```js solution id=sd-kv-handoff
const ring = [["A", 10], ["B", 30], ["C", 50], ["D", 70], ["E", 90]];
const N = 3;
function walk(hash) {
  let i = ring.findIndex(([, t]) => t >= hash); if (i < 0) i = 0;
  return ring.map((_, k) => ring[(i + k) % ring.length][0]);
}
function prefList(hash) { return walk(hash).slice(0, N); }
function writeTargets(hash, down) {
  const home = prefList(hash);
  const missing = home.filter(n => down.includes(n));
  const targets = [], hints = [];
  for (const n of walk(hash)) {
    if (targets.length === N) break;
    if (down.includes(n)) continue;
    targets.push(n);
    if (!home.includes(n)) hints.push(`${n}->${missing.shift()}`);
  }
  return { targets, hints };
}
for (const [h, down] of [[35, ["D"]], [95, ["A", "B"]]]) {
  console.log("hash", h, "pref", prefList(h).join(","), "down", down.join(","));
  console.log("  ", JSON.stringify(writeTargets(h, down)));
}
```

## Exercise: Merkle-tree anti-entropy

Eight keys `k0..k7` are split into four leaf buckets of two keys (bucket `i` holds `k(2i)` and `k(2i+1)`). Build a binary Merkle tree over the buckets for each replica (leaf = hash of its keys and values, parent = hash of its two children). Compare top-down, descending only into children whose hashes differ, and print the differing buckets, the keys to sync, and the number of hash comparisons. Replica B has a newer `k3` and is missing `k6`.

```js exercise id=sd-merkle
function h(s) { let x = 0x811c9dc5; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
const A = { k0: "a", k1: "b", k2: "c", k3: "d", k4: "e", k5: "f", k6: "g", k7: "h" };
const B = { k0: "a", k1: "b", k2: "c", k3: "D", k4: "e", k5: "f", k7: "h" };
function tree(rep) {
  // TODO return levels: [leaves(4), parents(2), root(1)]
  return [];
}
let comparisons = 0;
const diffs = [];
// TODO compare from the root down
console.log("buckets", diffs.join(","));
console.log("keys to sync", diffs.flatMap(i => [`k${2 * i}`, `k${2 * i + 1}`]).filter(k => A[k] !== B[k]).join(","));
console.log("comparisons", comparisons);
```

```text expect id=sd-merkle
buckets 1,3
keys to sync k3,k6
comparisons 7
```

```js solution id=sd-merkle
function h(s) { let x = 0x811c9dc5; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 0x01000193) >>> 0; } return x.toString(16); }
const A = { k0: "a", k1: "b", k2: "c", k3: "d", k4: "e", k5: "f", k6: "g", k7: "h" };
const B = { k0: "a", k1: "b", k2: "c", k3: "D", k4: "e", k5: "f", k7: "h" };
function tree(rep) {
  const leaves = [0, 1, 2, 3].map(i => h([2 * i, 2 * i + 1].map(j => `k${j}=${rep["k" + j] ?? ""}`).join(";")));
  const parents = [h(leaves[0] + leaves[1]), h(leaves[2] + leaves[3])];
  return [leaves, parents, [h(parents[0] + parents[1])]];
}
const ta = tree(A), tb = tree(B);
let comparisons = 0;
const diffs = [];
function compare(level, idx) {
  comparisons++;
  if (ta[level][idx] === tb[level][idx]) return;
  if (level === 0) { diffs.push(idx); return; }
  compare(level - 1, idx * 2); compare(level - 1, idx * 2 + 1);
}
compare(2, 0);
console.log("buckets", diffs.join(","));
console.log("keys to sync", diffs.flatMap(i => [`k${2 * i}`, `k${2 * i + 1}`]).filter(k => A[k] !== B[k]).join(","));
console.log("comparisons", comparisons);
```

> With only bucket 1 different, the walk would cost 5 comparisons (root, both parents, two leaves under the left parent); with identical replicas, 1. The cost tracks the differences, not the data size.

## Interview check

**Q: Walk through a write in a Dynamo-style store.**
> The coordinator hashes the key, finds the preference list (first N distinct healthy nodes clockwise on the ring), increments the vector clock from the client's context, sends the write to all N and replies after W acks. Replicas that missed it are fixed later by hinted handoff, read repair or anti-entropy.

**Q: What does a sloppy quorum buy and cost?**
> Writes succeed even when home replicas are down, by writing to the next healthy nodes with hints for later handoff. The cost is that the R/W overlap guarantee breaks during the failure, so reads can be stale until handoff completes.

**Q: Why Merkle trees for anti-entropy?**
> Comparing hashes top-down lets two replicas find differing key ranges with work proportional to the number of differences: one root comparison if in sync, a logarithmic walk per difference otherwise, instead of streaming every key.

**Q: How are deletes handled, and what goes wrong?**
> Deletes write tombstones that replicate like values and are garbage-collected after a grace period. If a replica misses the delete and stays out of sync beyond that period, anti-entropy can resurrect the value; repairs must run more often than the grace period.

**Q: Would you build an inventory counter on this store?**
> Not with plain values: concurrent decrements conflict and LWW loses updates. Use a consensus-backed store or relational primary for the authoritative count, or a CRDT counter only where overselling is tolerable and corrected later.
