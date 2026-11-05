---
title: "Pipeline basics: $match, $group, $sort, $project"
description: How documents flow through stages, the four core stages, and SQL equivalents.
minutes: 13
objectives:
  - Explain the pipeline model
  - Group with accumulators and reshape with $project
  - Map GROUP BY / HAVING / ORDER BY onto stages
---

## Explain it like I'm 10

Sometimes you need answers, not just documents: totals, averages, counts per group. The aggregation pipeline is a line of steps; documents flow in, each step changes them, and results come out.

**Picture it:** a factory belt with stations. Station one keeps only red apples. Station two puts them into crates by farm and counts each crate. Station three lines the crates up biggest first. Station four labels each crate with just farm name and count.

**Tiny example:** orders: Pune 10, Pune 20, Delhi 30, all paid. Group by city and average: Pune 15, Delhi 30. To keep only cities averaging over 20, add another filter step after grouping, which is how SQL's HAVING is done here.

**Words to know:**
- **Pipeline**: an ordered list of stages.
- **Stage**: one step, like a station on the belt.
- **$match**: filter documents.
- **$group**: combine documents that share a key and compute values per group.
- **$sort**: order documents.
- **$project**: reshape, keep, rename or compute fields.
- **Field path**: `"$price"` meaning "the value of the price field".
- **_id: null**: group everything into one single group.

```mongo setup
db.orders.insertMany([
  { _id: 1, customer: "ann", status: "paid",     total: 120, items: 3, city: "Pune" },
  { _id: 2, customer: "bob", status: "paid",     total: 80,  items: 1, city: "Delhi" },
  { _id: 3, customer: "ann", status: "refunded", total: 40,  items: 1, city: "Pune" },
  { _id: 4, customer: "cid", status: "paid",     total: 300, items: 6, city: "Pune" },
  { _id: 5, customer: "bob", status: "paid",     total: 20,  items: 2, city: "Delhi" },
  { _id: 6, customer: "dee", status: "pending",  total: 55,  items: 1, city: "Mumbai" }
]);
```

## Documents flow through stages

`db.c.aggregate([stage1, stage2, ...])` streams documents through each stage in order; each stage's output
is the next stage's input. It is a Unix pipe for documents.

| SQL | Pipeline stage |
|---|---|
| `WHERE` | `$match` (before `$group`) |
| `GROUP BY` + aggregates | `$group` with accumulators |
| `HAVING` | `$match` (after `$group`) |
| `SELECT col, expr AS x` | `$project` / `$addFields` (`$set`) |
| `ORDER BY` / `LIMIT` / `OFFSET` | `$sort` / `$limit` / `$skip` |
| `COUNT(*)` | `$count` |
| `JOIN` | `$lookup` |

```mongo run
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$customer", revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
  { $sort: { revenue: -1 } }
])
```

`"$total"` (with a dollar) is a **field path**: the value of `total` in the current document. `_id` in
`$group` is the grouping key; use `null` to group everything into one bucket, or a document for a
compound key.

Ties and order: `$group` output has no defined order, which is why every pipeline here ends with `$sort`.
`$group` output prints `_id` first and then the accumulators in the order you wrote them, here and on the
real server. In `$project` output the real server also puts `_id` first, but this emulator sorts keys
alphabetically and prints an implicit `_id` last, so exercise expectations use its order.

```mongo run
db.orders.aggregate([
  { $group: { _id: { city: "$city", status: "$status" }, n: { $sum: 1 } } },
  { $sort: { "_id.city": 1, "_id.status": 1 } }
])
```

## HAVING is just another $match

```mongo run
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$city", revenue: { $sum: "$total" } } },
  { $match: { revenue: { $gte: 150 } } },
  { $project: { _id: 0, city: "$_id", revenue: 1 } }
])
```

`$project` includes (`1`), excludes (`0`), renames (`city: "$_id"`) or computes fields. `$addFields`
(alias `$set`) keeps all existing fields and adds new ones.

## Exercise: average paid order per city

For **paid** orders, compute per city the average `total` as `avgTotal` and the count as `orders`.
Output documents shaped `{ city, avgTotal, orders }` (no `_id`), sorted by `city` ascending.

```mongo exercise id=avg-city
db.orders.aggregate([
  // TODO: $match, $group, $project, $sort
])
```

```text expect id=avg-city
[
  {
    "avgTotal": 50,
    "city": "Delhi",
    "orders": 2
  },
  {
    "avgTotal": 210,
    "city": "Pune",
    "orders": 2
  }
]
```

```mongo solution id=avg-city
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$city", avgTotal: { $avg: "$total" }, orders: { $sum: 1 } } },
  { $project: { _id: 0, city: "$_id", avgTotal: 1, orders: 1 } },
  { $sort: { city: 1 } }
])
```

## Exercise: count by status

Use `$group` then `$sort` by `_id` to count orders per `status` as `n`.

```mongo exercise id=count-status
db.orders.aggregate([
  // TODO
])
```

```text expect id=count-status
[
  {
    "_id": "paid",
    "n": 4
  },
  {
    "_id": "pending",
    "n": 1
  },
  {
    "_id": "refunded",
    "n": 1
  }
]
```

```mongo solution id=count-status
db.orders.aggregate([
  { $group: { _id: "$status", n: { $sum: 1 } } },
  { $sort: { _id: 1 } }
])
```

## Interview check

- **What is the difference between `find` and `aggregate`?**
  > `find` filters, projects and sorts documents. `aggregate` runs a multi-stage pipeline that can group, join, unwind, reshape and compute. A `$match`/`$sort`/`$project` pipeline is roughly equivalent to `find` and uses the same indexes.
- **How do you express SQL `HAVING`?**
  > A `$match` placed after `$group`, filtering on the accumulated fields.
- **What does `_id: null` in `$group` mean?**
  > All input documents go into one group, e.g. a grand total.
- **What memory limits apply?**
  > Each blocking stage (`$group`, `$sort`) is limited to 100 MB of RAM; beyond that it errors unless `allowDiskUse: true` (default on since 6.0). Output documents still obey the 16 MB limit.
