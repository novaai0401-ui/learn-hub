---
title: Covered queries, explain and the query planner
description: Answering from the index alone, the three explain verbosities, plan caching and hints.
minutes: 11
objectives:
  - Write a covered query
  - Read explain output at the three verbosity levels
  - Explain how the planner picks and caches a plan
---

```mongo setup
db.accounts.insertMany([
  { _id: 1, email: "ann@x.io", plan: "pro",  balance: 120 },
  { _id: 2, email: "bob@x.io", plan: "free", balance: 0 },
  { _id: 3, email: "cid@x.io", plan: "pro",  balance: 75 },
  { _id: 4, email: "dee@x.io", plan: "team", balance: 300 }
]);
```

## Covered queries

A query is **covered** when every field in the filter **and** the projection is in one index, so the server
never fetches documents (`totalDocsExamined: 0`). The catch: `_id` is returned by default, so exclude it
unless it is in the index.

```mongo
db.accounts.createIndex({ plan: 1, email: 1 })
db.accounts.find({ plan: "pro" }, { _id: 0, email: 1 })          // covered
db.accounts.find({ plan: "pro" }, { email: 1 })                  // NOT covered: needs _id -> FETCH
db.accounts.find({ plan: "pro" }, { _id: 0, email: 1, balance: 1 })  // NOT covered: balance not indexed
```

```mongo run
db.accounts.find({ plan: "pro" }, { _id: 0, email: 1 }).sort({ email: 1 })
```

Multikey indexes cannot cover queries on the array field, and a covered query on a sharded collection must
include the shard key in the index.

## explain()

```mongo
db.accounts.find({ plan: "pro" }).explain()                     // "queryPlanner": winning plan only
db.accounts.find({ plan: "pro" }).explain("executionStats")      // + runs it: nReturned, keys/docs examined, ms
db.accounts.find({ plan: "pro" }).explain("allPlansExecution")   // + stats for rejected candidate plans
```

Abridged `executionStats` for the covered query:

```text
winningPlan: PROJECTION_COVERED <- IXSCAN { plan: 1, email: 1 }
nReturned: 2   totalKeysExamined: 2   totalDocsExamined: 0   executionTimeMillis: 0
```

## How the planner chooses

1. Find candidate indexes for the query **shape** (filter/sort/projection structure, not values).
2. Race the candidates for a trial period; the one that returns results with least work wins.
3. Cache the winner per shape. The cache entry is evicted when the collection's indexes change, on restart,
   or when the cached plan performs much worse than when it was cached.

`hint({ plan: 1, email: 1 })` forces an index (use sparingly); `$indexStats` shows how often each index is used.

## Indexing at scale

* **Write cost.** Every index is updated on every insert and on updates that touch its fields, so 15
  indexes means roughly 15 extra B-tree writes per insert, more cache and more IOPS. Remove unused
  indexes: `db.coll.aggregate([{ $indexStats: {} }])` shows per-index usage since restart.
* **Hidden indexes (4.4+).** `db.coll.hideIndex("status_1")` keeps the index maintained but invisible
  to the planner. Watch latency; `unhideIndex` is instant, whereas re-creating a dropped index on a
  large collection can take hours.
* **Collation indexes.** `createIndex({ name: 1 }, { collation: { locale: "en", strength: 2 } })` gives
  case-insensitive matching; the query must specify the **same collation** to use the index.
* **Index builds.** Since 4.2 builds hold an exclusive lock only briefly at the start and end. On a
  replica set they run on all data-bearing members together (4.4+ commit quorum). For very large
  collections on busy clusters, a **rolling build** (one member at a time, taken out as a standalone,
  then the primary after a step-down) avoids load on every member at once.
* **Index intersection** exists but the planner rarely picks it; a compound index designed with ESR
  almost always wins.

## Exercise: make it coverable

Write the query that returns only `email` for `pro` accounts in email order, shaped so that the index
`{ plan: 1, email: 1 }` would cover it.

```mongo exercise id=covered
// TODO: remember _id
```

```text expect id=covered
[
  {
    "email": "ann@x.io"
  },
  {
    "email": "cid@x.io"
  }
]
```

```mongo solution id=covered
db.accounts.find({ plan: "pro" }, { _id: 0, email: 1 }).sort({ email: 1 })
```

## Exercise: count positive balances

Echo how many accounts have a `balance` greater than 0 with `countDocuments`.

```mongo exercise id=count-positive
// TODO
```

```text expect id=count-positive
3
```

```mongo solution id=count-positive
db.accounts.countDocuments({ balance: { $gt: 0 } })
```

## Interview check

- **What makes a query covered and how do you confirm it?**
  > Filter, sort and projected fields all live in one index and `_id` is excluded (or indexed). `explain("executionStats")` shows `totalDocsExamined: 0` and no `FETCH` stage.
- **Difference between `queryPlanner` and `executionStats`?**
  > `queryPlanner` only plans; `executionStats` actually runs the winning plan and reports counts and timing; `allPlansExecution` also reports the losing candidates' trial runs.
- **What is a query shape and why does it matter?**
  > The structure of filter, sort and projection without literal values. Plans are cached per shape, so a plan chosen for a selective value can be reused for an unselective one.
- **When would you use `hint()`?**
  > Rarely: to pin a known-good plan when the planner flips, or in tests. It bypasses the planner, so it can become wrong as data changes.
