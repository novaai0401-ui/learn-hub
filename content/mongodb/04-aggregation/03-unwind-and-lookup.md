---
title: $unwind and $lookup
description: Flattening arrays, left outer joins with localField/foreignField and with a sub-pipeline, and their costs.
minutes: 13
objectives:
  - Flatten arrays with $unwind and regroup them
  - Join collections with $lookup
  - Explain why $lookup is not a free JOIN
---

## Explain it like I'm 10

Two stages for working with lists and with other collections. One splits a document's list into one document per item. The other pulls in matching documents from another collection, like a join.

**Picture it:** a lunchbox with three snacks. Unwinding it gives three little trays, each with a copy of the name label and one snack. A lookup is like checking a pupil's name against the library's borrowing book and stapling their borrowed books to their card; pupils who borrowed nothing get an empty list, not removed.

**Tiny example:** order with items [pen, cup] becomes two documents. Customers Ana and Ben; only Ana has orders. A lookup gives Ana [order1] and Ben []. Filtering for an empty list finds customers without orders.

Lookups are fast only when the other collection has an index on the matched field.

**Words to know:**
- **$unwind**: one output document per array element; empty arrays vanish unless you ask to keep them.
- **$lookup**: add an array of matching documents from another collection.
- **Left outer join**: keep every left-side row even with no match.
- **Sub-pipeline**: a pipeline run inside a lookup for richer matching.

```mongo setup
db.customers.insertMany([
  { _id: 1, name: "Ann", tier: "gold" },
  { _id: 2, name: "Bob", tier: "silver" },
  { _id: 3, name: "Cid", tier: "gold" }
]);
db.orders.insertMany([
  { _id: 101, customerId: 1, lines: [ { sku: "pen", qty: 3 }, { sku: "ink", qty: 1 } ] },
  { _id: 102, customerId: 2, lines: [ { sku: "pen", qty: 1 } ] },
  { _id: 103, customerId: 1, lines: [ { sku: "desk", qty: 1 } ] }
]);
```

## $unwind: one output document per array element

```mongo run
db.orders.aggregate([
  { $unwind: "$lines" },
  { $group: { _id: "$lines.sku", units: { $sum: "$lines.qty" } } },
  { $sort: { _id: 1 } }
])
```

By default documents with a missing or empty array disappear. Use
`{ $unwind: { path: "$lines", preserveNullAndEmptyArrays: true } }` to keep them (like a LEFT JOIN).

## $lookup: left outer join into an array

```mongo run
db.customers.aggregate([
  { $lookup: { from: "orders", localField: "_id", foreignField: "customerId", as: "orders" } },
  { $project: { _id: 0, name: 1, orderCount: { $size: "$orders" } } },
  { $sort: { name: 1 } }
])
```

Cid has no orders and still appears with an empty array: `$lookup` is a **left outer** join. Follow it with
`$unwind` (without preserve) to get inner-join behaviour.

### Pipeline form: correlated sub-query

`let` exposes fields of the outer document as `$$vars`; `$expr` compares them inside the sub-pipeline.

```mongo run
db.customers.aggregate([
  { $match: { tier: "gold" } },
  { $lookup: {
      from: "orders",
      let: { cid: "$_id" },
      pipeline: [
        { $match: { $expr: { $eq: ["$customerId", "$$cid"] } } },
        { $project: { _id: 1 } }
      ],
      as: "orders"
  } },
  { $sort: { _id: 1 } }
])
```

> **Cost:** for each input document, `$lookup` queries the foreign collection. Without an index on
> `foreignField` that is a collection scan per document (O(n*m)). Index the foreign key, `$match` and
> `$limit` **before** the lookup, and prefer embedding when the data is always read together. On sharded
> clusters `$lookup` into a sharded collection is supported only from 5.1.

## Exercise: units per customer

Produce `{ name, units }` per customer that **has** orders, where `units` is the total quantity across all
order lines. Start from `orders`: `$unwind` lines, `$group` by `customerId`, `$lookup` the customer,
`$unwind` it, `$project`, and sort by `name`.

```mongo exercise id=units-per-customer
db.orders.aggregate([
  // TODO
])
```

```text expect id=units-per-customer
[
  {
    "name": "Ann",
    "units": 5
  },
  {
    "name": "Bob",
    "units": 1
  }
]
```

```mongo solution id=units-per-customer
db.orders.aggregate([
  { $unwind: "$lines" },
  { $group: { _id: "$customerId", units: { $sum: "$lines.qty" } } },
  { $lookup: { from: "customers", localField: "_id", foreignField: "_id", as: "c" } },
  { $unwind: "$c" },
  { $project: { _id: 0, name: "$c.name", units: 1 } },
  { $sort: { name: 1 } }
])
```

## Exercise: customers without orders

Find the names of customers with **no** orders (anti-join): `$lookup` then `$match` on an empty array.
Project `{ _id: 0, name: 1 }`.

```mongo exercise id=anti-join
db.customers.aggregate([
  // TODO
])
```

```text expect id=anti-join
[
  {
    "name": "Cid"
  }
]
```

```mongo solution id=anti-join
db.customers.aggregate([
  { $lookup: { from: "orders", localField: "_id", foreignField: "customerId", as: "o" } },
  { $match: { o: { $size: 0 } } },
  { $project: { _id: 0, name: 1 } }
])
```

## Interview check

- **Is `$lookup` an inner or outer join?**
  > Left outer: unmatched documents get an empty array. Add `$unwind` (no preserve) or `$match: { arr: { $ne: [] } }` for inner semantics.
- **How do you make `$lookup` fast?**
  > Index `foreignField`, reduce input first with `$match`/`$limit`, project only needed fields in the sub-pipeline, and question whether the data should be embedded instead.
- **What does `$unwind` do to a document with an empty array?**
  > Drops it, unless `preserveNullAndEmptyArrays: true`.
- **Why can `$unwind` + `$group` be expensive?**
  > It multiplies document count by array length before grouping; a large array explodes the stream. Often array expressions (`$size`, `$reduce`, `$filter`) on the original document are cheaper.
