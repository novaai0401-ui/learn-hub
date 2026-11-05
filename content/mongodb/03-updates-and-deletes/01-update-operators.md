---
title: Update operators
description: updateOne vs updateMany, $set/$unset/$inc/$mul/$min/$max/$rename, and how to read matchedCount vs modifiedCount.
minutes: 12
objectives:
  - Choose between updateOne and updateMany
  - Use the field update operators correctly
  - Interpret matchedCount and modifiedCount
---

## Explain it like I'm 10

Updating means changing documents that already exist. You say which ones (a filter) and what to change (operators like "set this", "add 1 to that").

**Picture it:** a shopkeeper's stock book. "For the line marked apples, add 5 to the count" is an update. Doing it as one move matters: if two helpers each read "10", add 5, and write "15", one addition is lost. Saying "add 5" directly avoids that.

**Tiny example:** stock 1. The rule "subtract 1 only if stock is more than 0" safely sells the last apple, and a second buyer finds nothing matches, so stock never goes below zero.

The result tells you how many matched and how many actually changed; setting a value to what it already was matches but does not change.

**Words to know:**
- **updateOne / updateMany**: change the first match, or every match.
- **$set / $unset**: write a field / remove it.
- **$inc / $mul**: add to / multiply a number.
- **$min / $max**: replace only if the new value is smaller / bigger.
- **$rename**: change a field's name.
- **matchedCount / modifiedCount**: matched the filter / really changed.
- **Lost update**: one writer silently overwriting another's change.

```mongo setup
db.products.insertMany([
  { _id: 1, sku: "KB-01", name: "Keyboard", price: 50, stock: 10, tags: ["input"] },
  { _id: 2, sku: "MS-01", name: "Mouse", price: 20, stock: 0, tags: ["input"] },
  { _id: 3, sku: "MN-27", name: "Monitor", price: 300, stock: 4, tags: ["display"], legacyCode: "X9" },
  { _id: 4, sku: "CB-01", name: "Cable", price: 5, stock: 200, tags: [] }
]);
```

## An update is a filter plus a modifier document

`updateOne(filter, update)` modifies the **first** matching document; `updateMany` modifies all of them.
The update document is made of **operators**. Without operators you would be replacing the whole
document, which is what `replaceOne` is for (and the real server rejects an operator-less `updateOne`).

| Operator | Effect |
|---|---|
| `$set` | set a field (creates it, and any missing parents in a dot path) |
| `$unset` | remove a field (value is ignored, `""` by convention) |
| `$inc` | add a number (negative to subtract); creates the field as the increment |
| `$mul` | multiply; creates the field as `0` if missing |
| `$min` / `$max` | set only if the new value is lower / higher |
| `$rename` | rename a field |
| `$currentDate` | set to the server's current date |

Every single-document update is **atomic**: no reader ever sees half of a `$set` + `$inc`.

```mongo run
db.products.updateOne({ sku: "KB-01" }, { $inc: { stock: -1 }, $set: { "meta.lastSold": "today" } })
db.products.updateMany({ tags: "input" }, { $mul: { price: 1.1 } })
db.products.updateOne({ _id: 3 }, { $unset: { legacyCode: "" }, $rename: { name: "title" } })
db.products.find({}, { _id: 1, price: 1, stock: 1, title: 1, name: 1, meta: 1 }).sort({ _id: 1 })
```

Read the output: the keyboard lost one unit (stock 9) and gained `meta.lastSold`; the two `input` products
were multiplied by 1.1, and the keyboard's price became `55.00000000000001`, not 55. That is binary
floating point, and the real server stores the same double. Money belongs in `Decimal128`
(`NumberDecimal("50.00")`) or in integer cents. Product 3 lost `legacyCode` and its `name` became `title`.

## matchedCount vs modifiedCount

`matchedCount` is how many documents the filter found. `modifiedCount` is how many actually **changed**.
Setting a field to the value it already has matches but does not modify, and the server skips the write
(no oplog entry). This is how you detect "nothing to do" without a separate read.

```mongo run
db.products.updateOne({ _id: 4 }, { $set: { price: 5 } })
db.products.updateOne({ _id: 4 }, { $max: { price: 7 } })
db.products.updateOne({ _id: 99 }, { $set: { price: 1 } })
```

> **Pitfall:** `$inc` on a field holding a string throws. `$inc` on a missing field creates it. Interviewers
> ask: "two clients do `find` then `$set stock: stock-1` - what breaks?" Lost updates. Use `$inc` (atomic
> read-modify-write on the server) or a conditional filter like `{ _id: 1, stock: { $gt: 0 } }`.

## Conditional updates are the concurrency primitive

Put the precondition **in the filter**. If another client already took the last item, the filter no
longer matches and `modifiedCount` is `0`: no lock, no transaction.

```mongo run
db.products.updateOne({ _id: 2, stock: { $gt: 0 } }, { $inc: { stock: -1 } })
db.products.updateOne({ _id: 3, stock: { $gt: 0 } }, { $inc: { stock: -1 } })
```

## Exercise: restock and reprice

Using `updateMany`, add `5` to `stock` for every product whose stock is below `5`. Then, with one
`updateOne`, lower the Monitor's (`_id: 3`) price to `250` using `$min`. Assign both results to `const`s
and finally echo `name`, `price`, `stock` for all products (no `_id`) sorted by `_id`.

```mongo exercise id=restock
// TODO: const a = db.products.updateMany(...)
// TODO: const b = db.products.updateOne(...)
db.products.find({}, { _id: 0, name: 1, price: 1, stock: 1 }).sort({ _id: 1 })
```

```text expect id=restock
[
  {
    "name": "Keyboard",
    "price": 50,
    "stock": 10
  },
  {
    "name": "Mouse",
    "price": 20,
    "stock": 5
  },
  {
    "name": "Monitor",
    "price": 250,
    "stock": 9
  },
  {
    "name": "Cable",
    "price": 5,
    "stock": 200
  }
]
```

```mongo solution id=restock
const a = db.products.updateMany({ stock: { $lt: 5 } }, { $inc: { stock: 5 } })
const b = db.products.updateOne({ _id: 3 }, { $min: { price: 250 } })
db.products.find({}, { _id: 0, name: 1, price: 1, stock: 1 }).sort({ _id: 1 })
```

## Exercise: safe decrement

Try to sell one Mouse (`_id: 2`, stock 0) using a conditional filter so stock never goes negative. Echo
the update result.

```mongo exercise id=safe-decrement
// TODO: db.products.updateOne({ _id: 2, ... }, { $inc: { stock: -1 } })
```

```text expect id=safe-decrement
{
  "acknowledged": true,
  "matchedCount": 0,
  "modifiedCount": 0,
  "upsertedCount": 0
}
```

```mongo solution id=safe-decrement
db.products.updateOne({ _id: 2, stock: { $gt: 0 } }, { $inc: { stock: -1 } })
```

## Interview check

- **What is the difference between `matchedCount` and `modifiedCount`?**
  > Matched counts filter hits; modified counts documents whose bytes actually changed. A no-op `$set` matches but does not modify and writes nothing to the oplog.
- **Is an update to a single document atomic? What about `updateMany`?**
  > Single-document writes are always atomic, including embedded arrays and sub-documents. `updateMany` is atomic per document only: a crash or concurrent reader can observe some documents updated and others not. Use a transaction if all-or-nothing matters.
- **How do you avoid lost updates without transactions?**
  > Use server-side operators (`$inc`, `$push`) instead of read-modify-write, and put preconditions in the filter (`stock: {$gt: 0}`, or a `version` field for optimistic concurrency). Check `modifiedCount` to know if you won.
- **What happens if you `$set` a dotted path whose parent does not exist?**
  > The parents are created as embedded documents. If a parent exists but is a scalar, the update fails.
- **Can you change `_id` with `$set`?**
  > No, `_id` is immutable. You must insert a new document and delete the old one (inside a transaction if both must happen together).
