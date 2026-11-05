---
title: Comparison and logical operators
description: $eq, $ne, $gt, $gte, $lt, $lte, $in, $nin and the logical combinators $and, $or, $nor, $not.
minutes: 10
objectives:
  - Build range and set-membership filters
  - Combine conditions with implicit AND, explicit $and/$or and $not
  - Know the type-comparison surprises of $ne and $nin
---

## Explain it like I'm 10

Equality is not always enough. You also need "bigger than", "one of these", "not this", and ways to join conditions with "and", "or" and "neither".

**Picture it:** at a sweet shop you say, "show me sweets that cost more than 10p and less than 50p, and are either red or green." Each part is a little rule; together they narrow the shelf.

**Tiny example:** prices 5, 20 and 60. "More than 10" gives 20 and 60. "In the list 5 or 60" gives 5 and 60. A surprise: "status is not active" also returns sweets that have no status label at all, because a missing label is not "active".

Another surprise: comparing a number to the text "10" matches nothing, since MongoDB compares values of the same type.

**Words to know:**
- **$gt, $gte, $lt, $lte**: greater than, greater or equal, less than, less or equal.
- **$eq / $ne**: equal / not equal.
- **$in / $nin**: in a list of values / not in it.
- **$and, $or, $nor**: all true, any true, none true.
- **$not**: flip one condition.
- **Implicit AND**: several fields in one filter must all match.

```mongo setup
db.employees.insertMany([
  { _id: 1, name: "Ada", dept: "eng", salary: 120, level: 3, skills: ["go", "js"], address: { city: "London", country: "UK" }, start: ISODate("2019-02-01T00:00:00Z") },
  { _id: 2, name: "Bo", dept: "eng", salary: 95, level: 2, skills: ["js"], address: { city: "Berlin", country: "DE" }, start: ISODate("2021-06-15T00:00:00Z") },
  { _id: 3, name: "Cy", dept: "sales", salary: 70, level: 1, skills: [], address: { city: "London", country: "UK" }, start: ISODate("2022-01-10T00:00:00Z") },
  { _id: 4, name: "Di", dept: "sales", salary: 88, level: 2, skills: ["sql", "excel"], remote: true, start: ISODate("2020-09-01T00:00:00Z") },
  { _id: 5, name: "Ed", dept: "ops", salary: 101, level: 3, skills: ["k8s", "go"], remote: false, start: ISODate("2018-03-20T00:00:00Z") },
  { _id: 6, name: "Fay", dept: "eng", salary: 140, level: 4, skills: ["go", "rust", "js"], address: { city: "Berlin", country: "DE" }, start: ISODate("2017-11-05T00:00:00Z") }
]);
```

## Comparison operators

Operators live **inside** the field's value: `{ salary: { $gt: 100 } }`. Several operators on one field form
an implicit AND, which is how you express a range.

| Operator | Meaning |
|---|---|
| `$eq`, `$ne` | equal / not equal |
| `$gt`, `$gte`, `$lt`, `$lte` | ordered comparison (numbers, strings, dates - same BSON type only) |
| `$in`, `$nin` | value is / is not in the list (list may contain regexes) |

```mongo run
db.employees.find({ salary: { $gt: 100 } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ salary: { $gte: 88, $lt: 120 } }, { _id: 0, name: 1, salary: 1 }).sort({ salary: 1 })
db.employees.find({ dept: { $in: ["ops", "sales"] } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ start: { $lt: ISODate("2019-01-01") } }, { _id: 0, name: 1 }).sort({ name: 1 })
```

### `$ne` and `$nin` match missing fields

`{ remote: { $ne: true } }` matches documents where `remote` is `false` **and** documents with no `remote`
field at all. Interviewers ask this as "why did my `$ne` return more rows than I expected?"

```mongo run
db.employees.find({ remote: { $ne: true } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ remote: false }, { _id: 0, name: 1 })
```

Comparison operators only compare values of the **same BSON type** (with numbers of all widths treated as
one type). `{ salary: { $gt: "100" } }` matches nothing, silently. There is no implicit cast.

```mongo run
db.employees.countDocuments({ salary: { $gt: "100" } })
```

## Logical operators

| Operator | Meaning |
|---|---|
| implicit | several fields in one filter = AND |
| `$and: [..]` | needed when the same field appears twice or for clarity |
| `$or: [..]` | any clause |
| `$nor: [..]` | none of the clauses |
| `$not: { op }` | negate an operator expression on one field (also matches missing) |

```mongo run
db.employees.find({ dept: "eng", level: { $gte: 3 } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ $or: [{ dept: "ops" }, { salary: { $gte: 120 } }] }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ $nor: [{ dept: "eng" }, { dept: "sales" }] }, { _id: 0, name: 1 })
db.employees.find({ level: { $not: { $gt: 2 } } }, { _id: 0, name: 1 }).sort({ name: 1 })
```

### Why `$and` exists if AND is implicit

A JavaScript object cannot hold the same key twice: `{ salary: { $gt: 100 }, salary: { $lt: 200 } }` silently
keeps only the last key. Write `{ salary: { $gt: 100, $lt: 200 } }` for one field, or `$and` when the
duplicated key is an operator such as two different `$or` arrays.

```mongo run
db.employees.find({ $and: [
  { $or: [{ dept: "eng" }, { dept: "ops" }] },
  { $or: [{ level: 3 }, { level: 4 }] }
] }, { _id: 0, name: 1 }).sort({ name: 1 })
```

### `$or` and indexes

Each `$or` clause is planned separately and may use its own index; the results are merged and de-duplicated.
If **any** clause cannot use an index the whole `$or` falls back to a collection scan. `$in` on one field is
always preferable to an `$or` of equalities on that field.

## Exercise: hiring band

Find employees who earn between 90 and 110 inclusive, **or** work in sales and are level 2. Return `name`
only, no `_id`, sorted by `name`.

```mongo exercise id=band
// TODO: $or of a salary range and a dept+level condition
```

```text expect id=band
[
  {
    "name": "Bo"
  },
  {
    "name": "Di"
  },
  {
    "name": "Ed"
  }
]
```

```mongo solution id=band
db.employees.find({ $or: [
  { salary: { $gte: 90, $lte: 110 } },
  { dept: "sales", level: 2 }
] }, { _id: 0, name: 1 }).sort({ name: 1 })
```

## Exercise: not in these cities

Echo how many employees do **not** live in Berlin, using `$ne` on `address.city`. Then echo how many of
those actually have an `address` field - combine `$ne` with `$exists` in one filter.

```mongo exercise id=not-berlin
// TODO: countDocuments with $ne alone
// TODO: countDocuments with $ne plus address $exists
```

```text expect id=not-berlin
4
2
```

```mongo solution id=not-berlin
db.employees.countDocuments({ "address.city": { $ne: "Berlin" } })
db.employees.countDocuments({ "address.city": { $ne: "Berlin" }, address: { $exists: true } })
```

## Interview check

- **Why did `{ status: { $ne: "active" } }` return documents that have no `status` field?**
  > Negation operators (`$ne`, `$nin`, `$not`) treat a missing field as "not equal", so they match documents without the field. Add `status: { $exists: true }` if you only want documents that have the field.
- **Does `{ price: { $gt: "10" } }` match a document with `price: 20`?**
  > No. Comparisons are type-bracketed: a string is never greater or less than a number. Mismatched types silently match nothing - there is no casting.
- **When is `$and` required rather than implicit?**
  > When the same key must appear twice, typically two `$or` arrays, or two conditions on the same field that cannot be merged into one operator object.
- **How does the planner treat `$or`?**
  > Each clause is planned independently and can use a different index; results are merged with de-duplication. If one clause has no usable index, the entire query becomes a collection scan.
- **`$in` vs `$or` of equalities on the same field?**
  > Prefer `$in`: one index bound scan with multiple point ranges, simpler plan, same result.
