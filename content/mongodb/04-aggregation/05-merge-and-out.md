---
title: "$merge and $out: materialized views"
description: Write aggregation results to a collection with $out (replace) or $merge (upsert-style, incremental), and build an on-demand materialized view.
minutes: 11
objectives:
  - Choose between $out and $merge
  - Configure on, whenMatched and whenNotMatched
  - Refresh a materialized view incrementally
---

## Explain it like I'm 10

A pipeline normally just returns results. But you can also save them into a collection, so later reads are instant. That saved result is called a materialized view.

**Picture it:** every morning a teacher works out each class's average and writes it on a poster. Pupils read the poster instead of recalculating. Rewriting the whole poster from scratch is $out. Updating only the lines that changed, and adding new lines, is $merge.

**Tiny example:** orders per day. Yesterday's poster says Monday 5. Today a refresh with $merge updates Monday to 6 and adds Tuesday 3, leaving other days untouched.

Where the picture stops working: a normal view in MongoDB is not a poster at all; it reruns the pipeline every time you read it.

**Words to know:**
- **$out**: replace a whole collection with the pipeline output.
- **$merge**: insert, update or keep rows in a target collection, matching on chosen fields.
- **on field**: the fields $merge matches by; it needs a unique index.
- **Materialized view**: precomputed results stored as data.
- **Standard view**: a saved query recomputed on every read.

## Two ways to write a pipeline's output

| | `$out` | `$merge` |
|---|---|---|
| Effect | **replaces** the whole target collection | inserts, replaces, merges or skips per document |
| Incremental refresh | no, recomputes everything | yes, process only new data and fold it in |
| Target | same or other database (5.0+); not a sharded collection | same or other database; may be sharded |
| Position | must be the last stage | must be the last stage |
| Atomicity | builds a temp collection, then renames: readers see old or new, never half | per document; readers can see a partially refreshed view |

```js
db.orders.aggregate([
  { $group: { _id: "$day", revenue: { $sum: "$amount" } } },
  { $out: "daily_revenue" }                                  // full rebuild
])

db.orders.aggregate([
  { $match: { day: { $gte: "2024-06-02" } } },               // only new data
  { $group: { _id: "$day", revenue: { $sum: "$amount" } } },
  { $merge: {
      into: "daily_revenue",
      on: "_id",                       // must be backed by a unique index
      whenMatched: "replace",          // "merge" | "keepExisting" | "fail" | [pipeline]
      whenNotMatched: "insert"         // "discard" | "fail"
  } }
])
```

`whenMatched` can also be a pipeline that uses `$$new` (the incoming document), for example
`[{ $set: { revenue: { $add: ["$revenue", "$$new.revenue"] } } }]` to **add** to a running total.

`$merge` and `$out` return an empty cursor to the caller. Query the target collection to see the result (the
cells below assign the aggregate call to a variable so nothing is echoed).

```mongo setup
db.orders.insertMany([
  { _id: 1, day: "2024-06-01", amount: 40 },
  { _id: 2, day: "2024-06-01", amount: 60 },
  { _id: 3, day: "2024-06-02", amount: 25 },
  { _id: 4, day: "2024-06-03", amount: 10 },
  { _id: 5, day: "2024-06-03", amount: 15 }
]);
db.daily_revenue.insertMany([
  { _id: "2024-06-01", revenue: 100 },
  { _id: "2024-06-02", revenue: 5 }
]);
```

The view was last refreshed early on 2024-06-02, so that day is stale and 2024-06-03 is missing.
Recompute from 2024-06-02 on and merge:

```mongo run
const refresh = db.orders.aggregate([
  { $match: { day: { $gte: "2024-06-02" } } },
  { $group: { _id: "$day", revenue: { $sum: "$amount" } } },
  { $merge: { into: "daily_revenue", on: "_id", whenMatched: "replace", whenNotMatched: "insert" } }
]);
db.daily_revenue.find().sort({ _id: 1 })
```

2024-06-01 was untouched, 2024-06-02 was replaced, 2024-06-03 was inserted. `$out` would have thrown
away 2024-06-01 because the `$match` excluded it.

## When to use which

* **`$out`**: nightly full rebuilds, exports, building a collection for a one-off migration.
* **`$merge`**: on-demand materialized views refreshed on a schedule, rollups that only touch new
  data, folding results into an existing collection.
* For a view that is always current, use a **standard view** (`db.createView`, computed on every read)
  or keep a summary document updated with `$inc` at write time (the computed pattern).

## Exercise: count orders per day into a view

Using `$merge`, write `{ _id: day, orders: <count> }` for **all** days into a new collection
`daily_orders`, then return it sorted by `_id`.

```mongo exercise id=merge-counts
// TODO: $group then $merge into daily_orders
db.daily_orders.find().sort({ _id: 1 })
```

```text expect id=merge-counts
[
  {
    "_id": "2024-06-01",
    "orders": 2
  },
  {
    "_id": "2024-06-02",
    "orders": 1
  },
  {
    "_id": "2024-06-03",
    "orders": 2
  }
]
```

```mongo solution id=merge-counts
const done = db.orders.aggregate([
  { $group: { _id: "$day", orders: { $sum: 1 } } },
  { $merge: { into: "daily_orders", whenMatched: "replace", whenNotMatched: "insert" } }
]);
db.daily_orders.find().sort({ _id: 1 })
```

## Interview check

- **$out vs $merge?**
  > `$out` replaces the whole target collection atomically (temp collection, then rename). `$merge` folds results into an existing collection per document with configurable whenMatched / whenNotMatched, so it supports incremental refreshes and sharded targets.
- **How do you build a materialized view in MongoDB?**
  > An aggregation that ends in `$merge`, run on a schedule (or triggered by change streams), processing only data newer than the last refresh. Reads hit the precomputed collection.
- **What does the `on` field of $merge require?**
  > A unique index on those fields in the target (`_id` has one by default); it identifies which existing document an output document matches.
- **Can you see a half-refreshed result?**
  > With `$merge`, yes, because documents are written one at a time. With `$out`, no: readers see the old collection until the rename.
- **A view vs a materialized view?**
  > A standard view (`createView`) stores only the pipeline and runs it on every read, so it is always fresh but costs every time. A materialized view stores results, so reads are cheap but data is as fresh as the last refresh.
