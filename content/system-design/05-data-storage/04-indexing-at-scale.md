---
title: Indexing at scale
description: B-trees vs LSM trees, write and read amplification, secondary indexes on sharded data, and search/inverted indexes.
minutes: 14
objectives:
  - Compare B-tree and LSM-tree storage engines and their amplification
  - Choose local vs global secondary indexes in a sharded store
  - Explain bloom filters and inverted indexes
---

## Explain it like I'm 10

An index is an extra structure that helps a database find records quickly instead of reading everything. This lesson compares the two main ways databases store indexes and how indexing works when data is split across machines.

Think of a book's index at the back: "volcano, pages 12 and 40". A B-tree is like a neat, sorted index you update in place each time. An LSM tree is like writing new notes on sticky pads, then every so often tidying the pads into a fresh sorted list: very fast to write, a bit more looking around to read. A bloom filter is a quick bouncer that can say "definitely not here" so you skip a pad.

Tiny example: three docs: 1 "red apple", 2 "green apple", 3 "red car". The word index says red: 1, 3 and apple: 1, 2. Searching "red apple" means both lists, so the answer is doc 1.

Words to know:
- **Index**: a lookup structure that speeds up finding rows.
- **B-tree**: a sorted tree index updated in place.
- **LSM tree**: writes go to memory and sorted files that are merged later.
- **Compaction**: merging and cleaning those sorted files.
- **Amplification**: extra reads or writes the engine does beyond what you asked for.
- **Bloom filter**: a tiny structure that says "definitely not" or "maybe" for a key.
- **Secondary index**: an index on a field other than the main key.
- **Inverted index**: a map from each word to the documents that contain it.

## Two engine families

| | B-tree (Postgres, MySQL InnoDB) | LSM tree (RocksDB, Cassandra, ScyllaDB, HBase) |
|---|---|---|
| Write | update page in place (+ WAL) | append to memtable + WAL, flush sorted SSTables |
| Read | O(log n) page reads, predictable | check memtable + several SSTables (bloom filters skip most) |
| Amplification | write amp from page rewrites | write amp from compaction; read amp from many levels |
| Good for | read-heavy, mixed OLTP | write-heavy, append-heavy |
| Tuning | fill factor, vacuum | compaction strategy (size-tiered vs leveled) |

```text
LSM write path
write -> WAL (durable) -> memtable (sorted, in RAM)
            memtable full -> flush -> L0 SSTable
            compaction merges L0 -> L1 -> L2 ... (drops overwritten/deleted keys)
```

## Bloom filters

A bloom filter says "definitely not present" or "maybe present" with tunable false positive rate. With `m` bits, `n` keys and `k` hashes, the false positive rate ≈ `(1 - e^(-kn/m))^k`; optimal `k = (m/n) ln 2`. About 10 bits per key gives ~1% false positives.

```js run
function fnv(s, seed) { let h = 0x811c9dc5 ^ seed; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
class Bloom {
  constructor(m, k) { this.m = m; this.k = k; this.bits = new Uint8Array(m); }
  add(s) { for (let i = 0; i < this.k; i++) this.bits[fnv(s, i * 0x9e3779b9) % this.m] = 1; }
  has(s) { for (let i = 0; i < this.k; i++) if (!this.bits[fnv(s, i * 0x9e3779b9) % this.m]) return false; return true; }
}
const n = 1000, m = 10 * n, k = 7;
const b = new Bloom(m, k);
for (let i = 0; i < n; i++) b.add("key" + i);
let fp = 0; for (let i = 0; i < 10000; i++) if (b.has("other" + i)) fp++;
console.log("all inserted found:", Array.from({ length: n }, (_, i) => b.has("key" + i)).every(Boolean));
console.log("measured FP rate:", (fp / 10000 * 100).toFixed(2) + "%");
console.log("theory:", ((1 - Math.exp(-k * n / m)) ** k * 100).toFixed(2) + "%");
```

## Secondary indexes on sharded data

| | Local (document-partitioned) | Global (term-partitioned) |
|---|---|---|
| Where | each shard indexes its own rows | index partitioned by the indexed value |
| Write | one shard, synchronous | may touch another shard; usually async |
| Read by indexed value | scatter-gather all shards | one index shard, then fetch |
| Examples | MongoDB, Elasticsearch, Cassandra secondary indexes | DynamoDB GSIs (eventually consistent) |

## Indexing practice at scale

- Composite index order follows the query: equality columns first, then range/sort (`(tenant_id, created_at)`).
- Covering indexes avoid table lookups; each extra index costs write throughput and storage.
- Build indexes online (`CREATE INDEX CONCURRENTLY` in Postgres; online DDL / gh-ost in MySQL).
- Full text needs an **inverted index** (term → posting list of doc ids), usually in a search engine.

## Exercise: an inverted index

Build `index` mapping lowercased terms to sorted doc ids, then implement `search(q)` returning ids that contain **all** terms (intersection). Print results.

```js exercise id=sd-inverted
const docs = { 1: "Red running shoes", 2: "Blue running jacket", 3: "red jacket", 4: "Shoes for trail running" };
const index = {};
// TODO build index
function search(q) {
  // TODO
  return [];
}
console.log(search("running"));
console.log(search("red jacket"));
console.log(search("running shoes"));
```

```text expect id=sd-inverted
[
  1,
  2,
  4
]
[
  3
]
[
  1,
  4
]
```

```js solution id=sd-inverted
const docs = { 1: "Red running shoes", 2: "Blue running jacket", 3: "red jacket", 4: "Shoes for trail running" };
const index = {};
for (const [id, text] of Object.entries(docs)) {
  for (const t of new Set(text.toLowerCase().split(/\s+/))) (index[t] ||= []).push(Number(id));
}
function search(q) {
  const lists = q.toLowerCase().split(/\s+/).map(t => index[t] || []);
  return lists.reduce((acc, l) => acc.filter(id => l.includes(id))).sort((a, b) => a - b);
}
console.log(search("running"));
console.log(search("red jacket"));
console.log(search("running shoes"));
```

## Interview check

**Q: Why are LSM trees good for writes?**
> Writes are sequential appends to a WAL and an in-memory memtable, flushed as immutable sorted files; no random in-place page updates. The cost moves to compaction and reads across levels.

**Q: What is the role of a bloom filter in an LSM read?**
> Each SSTable has one, so a read can skip files that definitely do not contain the key, keeping point reads to roughly one disk read.

**Q: Local vs global secondary index?**
> Local: writes stay on one shard, but queries by the indexed field must scatter-gather. Global: queries hit one index partition, but writes update another partition, usually asynchronously, so the index is eventually consistent.

**Q: What does each extra index cost?**
> Write amplification (every insert/update maintains it), storage, cache memory, and planner complexity. Drop unused indexes; measure with `pg_stat_user_indexes` or equivalent.

**Q: How would you add an index to a 2 TB table in production?**
> Online build (`CREATE INDEX CONCURRENTLY` / online DDL tools), at low traffic, with monitoring of replication lag and I/O, and validate it is used before relying on it.
