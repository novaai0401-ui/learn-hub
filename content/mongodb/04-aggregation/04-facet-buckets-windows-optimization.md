---
title: $facet, $bucket, window functions and pipeline optimization
description: Multi-result pipelines, histograms, running totals with $setWindowFields, and why stage order matters.
minutes: 14
objectives:
  - Build faceted results and histograms
  - Compute running totals and ranks with $setWindowFields
  - Order stages so indexes are used and the stream stays small
---

## Explain it like I'm 10

Four extra tools: running several reports over the same data at once, grouping numbers into ranges, computing running totals and ranks without merging rows, and ordering stages so the pipeline is fast.

**Picture it:** a teacher with a stack of tests. One pass can both count them and pick the top three (facet). She can sort them into piles 0-50, 50-80, 80-100 (buckets). She can write each pupil's rank on their own paper without combining papers (window). And she throws out absent pupils first, before doing any work (match first).

**Tiny example:** scores 40, 70, 90. Buckets give one in each pile. Running total by order: 40, 110, 200.

**Words to know:**
- **$facet**: run several sub-pipelines on the same input and return all results.
- **$bucket**: group values into ranges you choose.
- **$setWindowFields**: compute values like running totals or ranks across neighbouring documents while keeping each one.
- **$sort + $limit**: sorting with a limit keeps only the top few in memory.
- **explain**: a report showing how the database ran a query and whether it used an index.

```mongo setup
db.listings.insertMany([
  { _id: 1, city: "Pune",   price: 40,  rating: 4.5, day: 1 },
  { _id: 2, city: "Pune",   price: 120, rating: 3.9, day: 2 },
  { _id: 3, city: "Delhi",  price: 75,  rating: 4.8, day: 3 },
  { _id: 4, city: "Delhi",  price: 210, rating: 4.1, day: 4 },
  { _id: 5, city: "Mumbai", price: 95,  rating: 4.0, day: 5 },
  { _id: 6, city: "Pune",   price: 60,  rating: 4.9, day: 6 }
]);
```

## $facet: several pipelines over the same input

A search page needs results **and** counts per filter. `$facet` runs sub-pipelines on the same input and
returns one document with one array per facet.

```mongo run
db.listings.aggregate([
  { $match: { price: { $lte: 150 } } },
  { $facet: {
      total: [ { $count: "n" } ],
      byCity: [ { $sortByCount: "$city" }, { $sort: { count: -1, _id: 1 } } ],
      cheapest: [ { $sort: { price: 1 } }, { $limit: 2 }, { $project: { _id: 1, price: 1 } } ]
  } }
])
```

## $bucket: histograms

```mongo run
db.listings.aggregate([
  { $bucket: { groupBy: "$price", boundaries: [0, 50, 100, 200], default: "200+", output: { n: { $sum: 1 } } } }
])
```

Each bucket's `_id` is its inclusive lower boundary (`0` covers 0-49, `50` covers 50-99), and anything
outside the boundaries lands in `default`. The real server prints `_id` before `n`; the emulator puts it last.

`$bucketAuto` picks boundaries itself to produce N evenly filled buckets.

## $setWindowFields: running totals and ranks

Window functions compute over neighbouring documents **without collapsing them** (unlike `$group`).

```mongo run
db.listings.aggregate([
  { $setWindowFields: { partitionBy: "$city", sortBy: { day: 1 }, output: {
      runningSpend: { $sum: "$price", window: { documents: ["unbounded", "current"] } }
  } } },
  { $project: { _id: 1, city: 1, runningSpend: 1 } },
  { $sort: { _id: 1 } }
])
```

## Pipeline optimization: order matters

1. **`$match` first.** Only a `$match` (and `$sort`) at the start of the pipeline can use an index.
   Everything after a `$group`/`$project` works on in-memory documents.
2. **`$sort` + `$limit` together.** The optimizer coalesces them into a top-k sort that keeps only k docs in memory.
3. **Project late, not early.** The optimizer already tracks which fields are needed; an early `$project`
   rarely helps and can block `$match` reordering. Do drop large fields before `$lookup`/`$group`.
   This reconciles the common interview line "push `$project` early": the goal is to stop carrying big
   fields through memory-heavy stages, not to reshape every document at stage two. Exclude large fields
   early when they would otherwise flow into `$group`, `$lookup` or `$sort`, and let the optimizer's
   dependency tracking handle the rest.
4. **Avoid `$unwind` + `$group` on big arrays** when an array expression does the job.
5. `$match` on a field computed by `$addFields` cannot use an index: filter on raw fields.

The optimizer moves a `$match` ahead of `$project`/`$addFields` when it does not depend on computed fields,
and merges adjacent `$match`, `$limit` or `$skip` stages. Verify with `explain("executionStats")`: you want
`IXSCAN` under the first stage, not `COLLSCAN` (explain is not available in this emulator).

## Exercise: top-rated per city

Using `$sort` then `$group` with `$first`, return for each city the `_id` of its highest-rated listing as
`best` and the rating as `rating`. Sort the output by `_id` (city).

```mongo exercise id=best-per-city
db.listings.aggregate([
  // TODO
])
```

```text expect id=best-per-city
[
  {
    "_id": "Delhi",
    "best": 3,
    "rating": 4.8
  },
  {
    "_id": "Mumbai",
    "best": 5,
    "rating": 4
  },
  {
    "_id": "Pune",
    "best": 6,
    "rating": 4.9
  }
]
```

```mongo solution id=best-per-city
db.listings.aggregate([
  { $sort: { rating: -1 } },
  { $group: { _id: "$city", best: { $first: "$_id" }, rating: { $first: "$rating" } } },
  { $sort: { _id: 1 } }
])
```

## Exercise: count and page in one call

With `$facet`, return `total` (`[{ $count: "n" }]`) and `page`: listings sorted by `price` ascending,
skipping 2 and limiting 2, projecting only `_id` and `price`.

```mongo exercise id=facet-page
db.listings.aggregate([
  // TODO
])
```

```text expect id=facet-page
[
  {
    "total": [
      {
        "n": 6
      }
    ],
    "page": [
      {
        "_id": 3,
        "price": 75
      },
      {
        "_id": 5,
        "price": 95
      }
    ]
  }
]
```

```mongo solution id=facet-page
db.listings.aggregate([
  { $facet: {
      total: [ { $count: "n" } ],
      page: [ { $sort: { price: 1 } }, { $skip: 2 }, { $limit: 2 }, { $project: { _id: 1, price: 1 } } ]
  } }
])
```

## Interview check

- **Why should `$match` come first?**
  > It is the only stage (with `$sort`) that can use an index, and filtering early shrinks the stream every later stage processes, reducing CPU and the 100 MB per-stage memory pressure.
- **What does `$sort` followed by `$limit` buy you?**
  > A top-k sort: memory holds only k documents instead of the whole input.
- **`$group` vs `$setWindowFields`?**
  > `$group` collapses documents into one per key; window functions keep every document and add computed fields (running totals, ranks, moving averages).
- **Drawback of `$facet` for counts?**
  > Sub-pipelines cannot use indexes (they operate on the stage's input), and the output is a single document bound by 16 MB.
- **How do you check whether a pipeline used an index?**
  > `db.c.explain("executionStats").aggregate([...])` and look for `IXSCAN` vs `COLLSCAN`, plus `totalDocsExamined` vs `nReturned`.
