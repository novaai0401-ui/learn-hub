---
title: Choosing a database - SQL vs NoSQL
description: Relational, key-value, document, wide-column, graph, search and time-series stores, chosen from access patterns and consistency needs.
minutes: 14
objectives:
  - Map access patterns and consistency needs to a storage family
  - Explain what NoSQL gives up and what it gains
  - Justify polyglot persistence without overusing it
---

## The families

| Family | Examples | Strengths | Weak at |
|---|---|---|---|
| Relational | PostgreSQL, MySQL, Oracle | ACID transactions, joins, constraints, ad hoc queries | horizontal write scaling (without Citus/Vitess/NewSQL) |
| NewSQL / distributed SQL | Spanner, CockroachDB, YugabyteDB | SQL + horizontal scale + strong consistency | latency of consensus writes, cost |
| Key-value | Redis, DynamoDB, etcd | O(1) by key, massive scale | queries other than by key |
| Document | MongoDB, Couchbase | flexible nested docs, by-id access, secondary indexes | cross-document joins/transactions (possible but costly) |
| Wide-column | Cassandra, ScyllaDB, HBase, Bigtable | huge write throughput, partition + clustering key queries | ad hoc queries, strong consistency (tunable in Cassandra) |
| Search | Elasticsearch, OpenSearch | full-text, relevance, aggregations | being the source of truth |
| Graph | Neo4j, Neptune | multi-hop relationship traversal | bulk analytics, sharding |
| Time-series | Prometheus, TimescaleDB, InfluxDB | append-heavy metrics, downsampling | random updates |
| Object store | S3, GCS | cheap durable blobs | small random updates, low latency |

## Decide from access patterns

1. List queries and their frequencies (by id? by user and time range? full text? multi-hop?).
2. Consistency needs: money and inventory need transactions; likes and views do not.
3. Scale: write QPS and data size per year; does it fit one primary?
4. Operational maturity: what can the team run at 3 a.m.?

> Senior default: start with PostgreSQL unless a requirement rules it out; add specialised stores for proven needs (search, cache, analytics), fed by change data capture from the source of truth.

## What "NoSQL" trades

Most NoSQL stores are designed around a **partition key**: they scale by spreading partitions and serve queries that hit one partition cheaply. You denormalise to fit queries ("one table per query" in Cassandra; single-table design in DynamoDB) and lose joins and arbitrary queries.

```js run
// Model a Cassandra-style table: partition key -> clustering-ordered rows.
// Query "latest 3 messages in conversation c1" touches exactly one partition.
const table = new Map(); // partitionKey -> rows sorted by clustering key desc
function insert(conv, ts, text) {
  const rows = table.get(conv) || [];
  rows.push({ ts, text }); rows.sort((a, b) => b.ts - a.ts);
  table.set(conv, rows);
}
[["c1", 1, "hi"], ["c2", 2, "yo"], ["c1", 3, "how?"], ["c1", 5, "ok"], ["c1", 4, "fine"]].forEach(r => insert(...r));
console.log(table.get("c1").slice(0, 3).map(r => r.text));
console.log("partitions scanned: 1 of", table.size);
// "all messages containing 'o' across conversations" would need a full scan of every partition.
```

## Exercise: pick a store

For each requirement, print the family from this list: `relational`, `key-value`, `wide-column`, `search`, `graph`, `object`. Use your judgment matching the table; the check expects the conventional choice.

```js exercise id=sd-pick-store
const reqs = [
  "order checkout with inventory decrement and payment record in one transaction",
  "session lookup by token, 1M QPS, sub-ms",
  "append 2M IoT readings/sec, query by device and time range",
  "fuzzy product search with facets",
  "friends-of-friends recommendations 3 hops deep",
  "store 4K video files",
];
const answers = [/* TODO six strings */];
reqs.forEach((r, i) => console.log((answers[i] || "?") + " <- " + r));
```

```text expect id=sd-pick-store
relational <- order checkout with inventory decrement and payment record in one transaction
key-value <- session lookup by token, 1M QPS, sub-ms
wide-column <- append 2M IoT readings/sec, query by device and time range
search <- fuzzy product search with facets
graph <- friends-of-friends recommendations 3 hops deep
object <- store 4K video files
```

```js solution id=sd-pick-store
const reqs = [
  "order checkout with inventory decrement and payment record in one transaction",
  "session lookup by token, 1M QPS, sub-ms",
  "append 2M IoT readings/sec, query by device and time range",
  "fuzzy product search with facets",
  "friends-of-friends recommendations 3 hops deep",
  "store 4K video files",
];
const answers = ["relational", "key-value", "wide-column", "search", "graph", "object"];
reqs.forEach((r, i) => console.log((answers[i] || "?") + " <- " + r));
```

## Interview check

**Q: When would you not use a relational database?**
> When write throughput or data size exceeds what a single primary (plus replicas) can handle and the access pattern is key-based (wide-column/KV), when the data is blobs (object store), or when the query is full text or graph traversal. Even then, often keep SQL as the system of record.

**Q: What does denormalisation cost in NoSQL?**
> Write amplification and consistency work: every copy must be updated (often asynchronously), and new query patterns require new tables and backfills.

**Q: Is MongoDB ACID?**
> Single-document operations are atomic; multi-document transactions exist since 4.0 (replica sets) and 4.2 (sharded clusters), with performance costs. Design to keep transactional data in one document where possible.

**Q: Why is Elasticsearch not a system of record?**
> It is near-real-time (refresh interval), has historically weaker durability/consistency guarantees and reindexing is routine. Feed it from the primary store via CDC and be able to rebuild it.

**Q: What is polyglot persistence and its risk?**
> Using different stores for different needs. Risks: synchronisation between stores (dual writes), more operational expertise, and inconsistent views. Use outbox/CDC to keep derived stores in sync.
