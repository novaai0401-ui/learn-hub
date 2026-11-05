---
title: Covered queries, explain and the query planner
description: Answering from the index alone, the three explain verbosities, plan caching and hints.
minutes: 11
objectives:
  - Write a covered query
  - Read explain output at the three verbosity levels
  - Explain how the planner picks and caches a plan
---

## Explain it like I'm 10

This lesson is about seeing how a query really runs and making it as cheap as possible, sometimes so cheap that the documents are never opened.

**Picture it:** you want to know every pupil's seat number. If the class list already has names and seat numbers, you read it and never open a single file. That is a covered query. The "explain" button is like the teacher writing down every step she took to find your answer.

**Tiny example:** an index on name and age, and a query asking for name and age only, without the id. The answer comes straight from the index: zero documents examined.

**Words to know:**
- **Covered query**: every filtered and returned field is in the index, so no document is read.
- **explain()**: shows the chosen plan; levels include queryPlanner, executionStats and allPlansExecution.
- **Query planner**: the part that tries candidate indexes and picks a winner.
- **Query shape**: a query's pattern ignoring the actual values; plans are cached per shape.
- **hint()**: force a specific index.
- **Hidden index**: an index kept but ignored by the planner, to test removing it.
- **Collation**: rules for comparing text, such as case-insensitivity.

```mongo setup
db.accounts.insertMany([
  { _id: 1, email: "ann@x.io", plan: "pro",  balance: 120 },
  { _id: 2, email: "bob@x.io", plan: "free", balance: 0 },
  { _id: 3, email: "cid@x.io", plan: "pro",  balance: 75 },
  { _id: 4, email: "dee@x.io", plan: "team", balance: 300 }
]);
db.explains.insertMany([
  { _id: 1, query: "orders by customer", stages: ["FETCH", "IXSCAN"], totalKeysExamined: 50, totalDocsExamined: 50, nReturned: 50 },
  { _id: 2, query: "orders by status", stages: ["SORT", "FETCH", "IXSCAN"], totalKeysExamined: 1200, totalDocsExamined: 1200, nReturned: 20 },
  { _id: 3, query: "users by email", stages: ["COLLSCAN"], totalKeysExamined: 0, totalDocsExamined: 90000, nReturned: 1 },
  { _id: 4, query: "pro emails", stages: ["PROJECTION_COVERED", "IXSCAN"], totalKeysExamined: 2, totalDocsExamined: 0, nReturned: 2 },
  { _id: 5, query: "recent tickets", stages: ["FETCH", "IXSCAN"], totalKeysExamined: 4000, totalDocsExamined: 4000, nReturned: 10 }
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

## Exercise: triage explain output

The emulator cannot run `explain()`, so `db.explains` holds the fields you would copy out of five real
`explain("executionStats")` results: the stage names of the winning plan (from the root down),
`totalKeysExamined`, `totalDocsExamined` and `nReturned`. A healthy plan examines about one key or
document per result. Flag every query that has a `COLLSCAN`, an in-memory `SORT` stage, **or** examines more
than 10 keys/docs per returned document (use the larger of the two counters). Output
`{ query, perReturned }` sorted by `perReturned` descending.

```mongo exercise id=explain-triage
db.explains.aggregate([
  // TODO: $project perReturned = max(keys, docs) / nReturned, plus flags from $in on "$stages"
  // TODO: $match any flag, $project { _id: 0, query, perReturned }, $sort
])
```

```text expect id=explain-triage
[
  {
    "perReturned": 90000,
    "query": "users by email"
  },
  {
    "perReturned": 400,
    "query": "recent tickets"
  },
  {
    "perReturned": 60,
    "query": "orders by status"
  }
]
```

```mongo solution id=explain-triage
db.explains.aggregate([
  { $project: {
      query: 1,
      perReturned: { $divide: [{ $max: ["$totalKeysExamined", "$totalDocsExamined"] }, "$nReturned"] },
      collscan: { $in: ["COLLSCAN", "$stages"] },
      inMemorySort: { $in: ["SORT", "$stages"] }
  } },
  { $match: { $or: [{ collscan: true }, { inMemorySort: true }, { perReturned: { $gt: 10 } }] } },
  { $project: { _id: 0, query: 1, perReturned: 1 } },
  { $sort: { perReturned: -1 } }
])
```

The fixes follow from the numbers. "users by email" needs an index on `email`. "recent tickets" uses an
index whose prefix does not match the filter's equality fields; reorder it by ESR. "orders by status"
uses an index for the filter but not for the sort; add the sort field after the equality fields so the
`SORT` stage disappears. "pro emails" is covered (`totalDocsExamined: 0`), and "orders by customer" is
1:1, so both are healthy.

## Interview check

- **What makes a query covered and how do you confirm it?**
  > Filter, sort and projected fields all live in one index and `_id` is excluded (or indexed). `explain("executionStats")` shows `totalDocsExamined: 0` and no `FETCH` stage.
- **Difference between `queryPlanner` and `executionStats`?**
  > `queryPlanner` only plans; `executionStats` actually runs the winning plan and reports counts and timing; `allPlansExecution` also reports the losing candidates' trial runs.
- **What is a query shape and why does it matter?**
  > The structure of filter, sort and projection without literal values. Plans are cached per shape, so a plan chosen for a selective value can be reused for an unselective one.
- **When would you use `hint()`?**
  > Rarely: to pin a known-good plan when the planner flips, or in tests. It bypasses the planner, so it can become wrong as data changes.
