---
title: Schema design patterns
description: Model for how the data is read. Bucket, computed, subset, extended reference, outlier, attribute and schema versioning.
minutes: 15
objectives:
  - Start a design from access patterns, not entities
  - Apply the main patterns and name their trade-offs
  - Implement the computed and bucket patterns with updates
---

## Explain it like I'm 10

Schema design patterns are tried-and-tested ways to shape documents so common reads are fast. You choose them by asking how the data is read, not just what it is.

**Picture it:** a sweet jar. Instead of one tiny jar per sweet, you put an hour's sweets in one jar (bucket). You write the running count on the lid (computed). You keep the five newest wrappers on top and the rest in the cellar (subset). You stick the shop's name on the jar but keep its full details elsewhere (extended reference). One giant order gets its own overflow jar (outlier).

**Tiny example:** sensor readings every minute: one document per hour with 60 readings and a stored average, instead of 60 documents.

**Words to know:**
- **Bucket**: group many small items into one document by time or count.
- **Computed**: store a precalculated value.
- **Subset**: keep the most-used part inside, the rest outside.
- **Extended reference**: a pointer plus copied fields.
- **Outlier**: special handling for rare huge cases.
- **Attribute**: store varied properties as a list of key-value pairs.
- **Schema versioning**: a version field so old and new shapes can coexist.
- **Time-series collection**: built-in bucketed storage for measurements.

```mongo setup
db.readings.insertMany([
  { _id: "s1:2024-05-01T10", sensor: "s1", hour: "2024-05-01T10", count: 3, sum: 66, temps: [21, 22, 23] },
  { _id: "s1:2024-05-01T11", sensor: "s1", hour: "2024-05-01T11", count: 2, sum: 50, temps: [24, 26] }
]);
db.movies.insertOne({ _id: 1, title: "Arrival", reviewCount: 2, ratingSum: 9, topReviews: [ { by: "ann", stars: 5 }, { by: "bob", stars: 4 } ] });
db.products.insertMany([
  { _id: 1, name: "Shirt", attrs: [ { k: "color", v: "blue" }, { k: "size", v: "M" } ] },
  { _id: 2, name: "Lamp",  attrs: [ { k: "color", v: "blue" }, { k: "watts", v: 40 } ] }
]);
```

## Rule zero: design for the queries

Relational design normalises entities first and lets queries join. MongoDB design starts from the
**workload**: list the operations, their frequency and latency targets, then shape documents so the hot
reads touch one document. "Data that is accessed together should be stored together."

## The patterns

| Pattern | Problem | Idea | Cost |
|---|---|---|---|
| **Bucket** | millions of tiny time-series docs | group N readings per document (per sensor per hour) | more complex updates; capped bucket size |
| **Computed** | expensive aggregate on every read | maintain totals/averages at write time | write amplification, possible drift |
| **Subset** | huge embedded array, only a few needed | embed top N, reference the rest | duplication |
| **Extended reference** | always join to show a few fields | copy those fields (`customer: { _id, name }`) | must update copies when they change |
| **Outlier** | 99% of docs small, a few huge (celebrity followers) | flag `hasExtras: true` and overflow to another collection | branch in app code |
| **Attribute** | many sparse, varying fields to search | `attrs: [{k, v}]` with one index on `{ "attrs.k": 1, "attrs.v": 1 }` | less natural queries |
| **Schema versioning** | evolving shape | `schemaVersion` field, migrate lazily on read/write | multiple shapes in flight |
| **Polymorphic** | similar entities with different fields | one collection, `type` discriminator | validation per type |

Time-series collections (5.0+) implement the bucket pattern for you inside the server.

## Time-series and clustered collections

```js
db.createCollection("readings", {
  timeseries: { timeField: "ts", metaField: "sensor", granularity: "minutes" },  // or bucketMaxSpanSeconds
  expireAfterSeconds: 60 * 60 * 24 * 90
})
db.createCollection("events", { clusteredIndex: { key: { _id: 1 }, unique: true } })   // 5.3+
```

* A **time-series collection** (5.0+) stores the bucket pattern for you: the server groups measurements
  by `metaField` and time into compressed internal buckets, so you insert one document per reading and
  query it like a normal collection. Choose `metaField` as the thing you filter by (sensor, host) and
  `granularity` close to the arrival interval. Use the hand-made bucket pattern when you need custom
  pre-aggregated fields in each bucket or update individual readings often.
* A **clustered collection** stores documents in `_id` order in the collection B-tree itself (no separate
  `_id` index), which makes range scans and TTL deletes on `_id` cheaper and saves storage.

## Bucket + computed in one update

Adding a reading to the current hour's bucket updates the computed `count` and `sum` atomically, and the
upsert creates the bucket on the first reading of the hour.

```mongo run
db.readings.updateOne(
  { _id: "s1:2024-05-01T11" },
  { $push: { temps: 25 }, $inc: { count: 1, sum: 25 }, $set: { sensor: "s1", hour: "2024-05-01T11" } },
  { upsert: true }
)
db.readings.aggregate([ { $project: { _id: 1, count: 1, avg: { $divide: ["$sum", "$count"] } } }, { $sort: { _id: 1 } } ])
```

## Subset + computed: reviews

The movie page shows the average and the top reviews; the full review list lives in `reviews`.

```mongo run
db.movies.updateOne({ _id: 1 }, { $inc: { reviewCount: 1, ratingSum: 3 }, $push: { topReviews: { $each: [ { by: "cid", stars: 3 } ], $sort: { stars: -1 }, $slice: 2 } } })
db.movies.aggregate([ { $project: { _id: 0, avg: { $divide: ["$ratingSum", "$reviewCount"] }, topReviews: 1 } } ])
```

## Attribute pattern query

```mongo run
db.products.find({ attrs: { $elemMatch: { k: "color", v: "blue" } } }, { _id: 0, name: 1 }).sort({ name: 1 })
```

## Exercise: start a new bucket

A reading of `19` arrives for sensor `s1` at hour `"2024-05-01T12"`. With a single upsert on
`_id: "s1:2024-05-01T12"`, push it to `temps`, increment `count` by 1 and `sum` by 19, and `$set` `sensor`
and `hour`. Then echo that bucket with `findOne`.

```mongo exercise id=new-bucket
// TODO
db.readings.findOne({ _id: "s1:2024-05-01T12" })
```

```text expect id=new-bucket
{
  "_id": "s1:2024-05-01T12",
  "temps": [
    19
  ],
  "count": 1,
  "sum": 19,
  "sensor": "s1",
  "hour": "2024-05-01T12"
}
```

```mongo solution id=new-bucket
const r = db.readings.updateOne(
  { _id: "s1:2024-05-01T12" },
  { $push: { temps: 19 }, $inc: { count: 1, sum: 19 }, $set: { sensor: "s1", hour: "2024-05-01T12" } },
  { upsert: true }
)
db.readings.findOne({ _id: "s1:2024-05-01T12" })
```

## Exercise: attribute search

Find products that have attribute `watts` with a value of at least 30, returning `name` only.

```mongo exercise id=attr-range
// TODO: $elemMatch with k and v conditions together
```

```text expect id=attr-range
[
  {
    "name": "Lamp"
  }
]
```

```mongo solution id=attr-range
db.products.find({ attrs: { $elemMatch: { k: "watts", v: { $gte: 30 } } } }, { _id: 0, name: 1 })
```

## Interview check

- **How does MongoDB schema design differ from relational design?**
  > It starts from access patterns and optimises the hot reads, accepting duplication; relational starts from normalised entities and relies on joins.
- **When would you use the bucket pattern?**
  > High-volume time-series or event data where per-event documents would bloat indexes; group by entity and time window, keep buckets bounded.
- **Extended reference: what is the risk?**
  > The copied fields go stale when the source changes; choose fields that rarely change, and update copies asynchronously or accept eventual consistency.
- **Why does the attribute pattern need `$elemMatch`?**
  > Without it, `k` and `v` conditions could match different array elements (color=blue on one, watts on another), returning false positives.
- **How do you evolve a schema without downtime?**
  > Add a `schemaVersion`, make the code read both shapes, migrate documents on write or in a background job, then drop old-shape support.
