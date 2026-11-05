---
title: Accumulators and expression operators
description: $sum/$avg/$min/$max/$push/$addToSet/$first, plus arithmetic, conditional, string, array and date expressions.
minutes: 13
objectives:
  - Pick the right accumulator
  - Compute fields with $cond, $switch, $concat and $dateToString
  - Transform arrays with $filter, $map and $reduce
---

## Explain it like I'm 10

Inside a group you need ways to combine values (add them, average them, collect them), and anywhere in a pipeline you need small calculators (multiply, compare, pick a month from a date, choose with an if).

**Picture it:** after sorting coins into jars by country, you can count each jar, add up its value, note the biggest coin, or make a list of all years. Those are accumulators. A calculator you use on single coins, such as "value times 2" or "if older than 1950 say old", is an expression.

**Tiny example:** sales on 3 Jan for 10 and 5 Jan for 20. Group by month: January total 30. To count only big sales, sum 1 when price is over 15 and 0 otherwise: 1.

"First in group" only means something if you sorted before grouping.

**Words to know:**
- **Accumulator**: a group function such as `$sum`, `$avg`, `$min`, `$max`, `$push`, `$addToSet`, `$first`.
- **Expression**: a calculation on values, like `$multiply`, `$cond`, `$month`.
- **$cond**: if-then-else.
- **"$field"**: a field's value in the current document.
- **"$$var"**: a named variable, such as one defined in a sub-step.

```mongo setup
db.sales.insertMany([
  { _id: 1, rep: "ann", region: "west", amount: 100, qty: 2, at: ISODate("2024-01-15T10:00:00Z"), items: ["pen", "ink"] },
  { _id: 2, rep: "bob", region: "east", amount: 250, qty: 5, at: ISODate("2024-01-20T10:00:00Z"), items: ["desk"] },
  { _id: 3, rep: "ann", region: "west", amount: 40,  qty: 1, at: ISODate("2024-02-02T10:00:00Z"), items: ["pen"] },
  { _id: 4, rep: "cid", region: "east", amount: 500, qty: 1, at: ISODate("2024-02-10T10:00:00Z"), items: ["chair", "desk", "lamp"] },
  { _id: 5, rep: "bob", region: "east", amount: 75,  qty: 3, at: ISODate("2024-03-01T10:00:00Z"), items: [] }
]);
```

## Accumulators (inside `$group`)

| Accumulator | Result |
|---|---|
| `$sum` | total (`$sum: 1` counts) |
| `$avg`, `$min`, `$max` | statistics, ignoring non-numeric values |
| `$push` | array of all values (duplicates kept) |
| `$addToSet` | array of distinct values (order not guaranteed) |
| `$first` / `$last` | value from the first / last document **in the current order**: sort first! |
| `$top` / `$bottom` / `$topN` | sort-aware alternatives (5.2+) |

```mongo run
db.sales.aggregate([
  { $sort: { at: 1 } },
  { $group: { _id: "$rep", total: { $sum: "$amount" }, biggest: { $max: "$amount" }, firstSale: { $first: "$_id" }, saleIds: { $push: "$_id" } } },
  { $sort: { _id: 1 } }
])
```

## Expression operators (anywhere an expression is allowed)

* Arithmetic: `$add`, `$subtract`, `$multiply`, `$divide`, `$round`
* Conditional: `$cond: [if, then, else]`, `$switch`, `$ifNull`
* String: `$concat`, `$toUpper`, `$substrCP`, `$split`
* Array: `$size`, `$filter`, `$map`, `$reduce`, `$in`, `$arrayElemAt`
* Date: `$year`, `$month`, `$dateToString`, `$dateDiff`, `$dateTrunc`

```mongo run
db.sales.aggregate([
  { $project: {
      _id: 1,
      unitPrice: { $round: [{ $divide: ["$amount", "$qty"] }, 2] },
      tier: { $switch: { branches: [ { case: { $gte: ["$amount", 300] }, then: "big" }, { case: { $gte: ["$amount", 100] }, then: "mid" } ], default: "small" } },
      month: { $dateToString: { format: "%Y-%m", date: "$at" } },
      itemCount: { $size: "$items" },
      label: { $concat: [{ $toUpper: "$rep" }, "/", "$region"] }
  } },
  { $sort: { _id: 1 } }
])
```

`$filter` keeps elements matching a condition; `$map` transforms each element. Inside them `$$this` (or the
`as` name with `$$`) is the current element.

```mongo run
db.sales.aggregate([
  { $match: { _id: 4 } },
  { $project: { _id: 0, notDesk: { $filter: { input: "$items", cond: { $ne: ["$$this", "desk"] } } }, upper: { $map: { input: "$items", as: "i", in: { $toUpper: "$$i" } } } } }
])
```

## Exercise: monthly revenue

Group sales by month string `"%Y-%m"` of `at`, summing `amount` as `revenue`. Sort by `_id` ascending.

```mongo exercise id=monthly
db.sales.aggregate([
  // TODO
])
```

```text expect id=monthly
[
  {
    "_id": "2024-01",
    "revenue": 350
  },
  {
    "_id": "2024-02",
    "revenue": 540
  },
  {
    "_id": "2024-03",
    "revenue": 75
  }
]
```

```mongo solution id=monthly
db.sales.aggregate([
  { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$at" } }, revenue: { $sum: "$amount" } } },
  { $sort: { _id: 1 } }
])
```

## Exercise: big-ticket share

Per `region`, compute `total` (sum of amount) and `bigCount`: the number of sales with amount >= 200,
using `$sum` over a `$cond`. Sort by `_id`.

```mongo exercise id=cond-sum
db.sales.aggregate([
  // TODO: { $group: { _id: "$region", total: ..., bigCount: { $sum: { $cond: [...] } } } }
])
```

```text expect id=cond-sum
[
  {
    "_id": "east",
    "total": 825,
    "bigCount": 2
  },
  {
    "_id": "west",
    "total": 140,
    "bigCount": 0
  }
]
```

```mongo solution id=cond-sum
db.sales.aggregate([
  { $group: { _id: "$region", total: { $sum: "$amount" }, bigCount: { $sum: { $cond: [{ $gte: ["$amount", 200] }, 1, 0] } } } },
  { $sort: { _id: 1 } }
])
```

## Interview check

- **Why must you `$sort` before using `$first` in `$group`?**
  > `$group` has no inherent order; `$first` takes the first document as it arrives, which is only meaningful after an explicit `$sort` (or use `$top` with `sortBy`).
- **`$push` vs `$addToSet`?**
  > `$push` keeps every value including duplicates in arrival order; `$addToSet` deduplicates and does not guarantee order.
- **How do you do conditional counting (SQL `SUM(CASE WHEN ...)`)?**
  > `{ $sum: { $cond: [condition, 1, 0] } }`.
- **What is the difference between `"$field"` and `"$$var"`?**
  > `$field` is a path in the current document; `$$var` is a variable: system ones like `$$ROOT`, `$$NOW`, `$$this`, or ones defined by `let`, `as`, `$lookup` `let`.
