---
title: insertOne, insertMany and find
description: Writing documents, reading them back with equality filters, and what the shell echoes for each operation.
minutes: 10
objectives:
  - Insert single and multiple documents and read the acknowledgement
  - Filter with implicit equality on top-level, nested and array fields
  - Explain ordered vs unordered insertMany
---

## Explain it like I'm 10

Before you can ask a database anything, you put data in. This lesson is about saving documents and then finding them again by saying "give me the ones where this field equals that value".

**Picture it:** you drop labelled cards into a box (insert). Later you ask a helper, "hand me every card where colour is blue" (find). The helper does not dump the whole pile at once; they pass cards to you a handful at a time.

**Tiny example:** you add three cards: Ana who likes go, Ben who likes java, Cy who likes go and rust. Asking for "likes go" gives Ana and Cy, because a list counts as matching if any item matches.

Asking for a card with a whole nested section exactly equal to something is strict: every field and its order must match.

**Words to know:**
- **insertOne / insertMany**: save one document, or a batch.
- **Ordered insert**: stop at the first error; unordered keeps going.
- **find**: return documents that match a filter.
- **Filter**: the description of what you want, like `{ city: "Berlin" }`.
- **Cursor**: a handle that fetches results in batches as you read them.
- **findOne**: return the first match, or null if none.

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

## The dataset for this module

Every lesson in this module starts with the same six `employees` documents (seeded by a hidden setup cell).
Some have `address`, some have `remote`, one has an empty `skills` array. That irregularity is deliberate:
it is exactly what element operators and projections have to cope with.

```mongo run
db.employees.find({}, { _id: 1, name: 1, dept: 1 }).sort({ _id: 1 })
```

## Inserting

`insertOne(doc)` returns `{ acknowledged, insertedId }`; `insertMany([docs])` returns `insertedIds` keyed by
array position. If you omit `_id`, the driver creates an `ObjectId` before sending the request.

```mongo run
db.employees.insertOne({ _id: 7, name: "Gus", dept: "ops", salary: 77, level: 1, skills: [] })
db.employees.insertMany([
  { _id: 8, name: "Hal", dept: "eng", salary: 99, level: 2, skills: ["js"] },
  { _id: 9, name: "Ivy", dept: "eng", salary: 105, level: 3, skills: ["go"] }
])
db.employees.countDocuments({})
```

**Ordered vs unordered.** By default `insertMany` is *ordered*: documents are inserted in sequence and the
operation stops at the first error (earlier documents stay inserted - there is no rollback). With
`{ ordered: false }` the server attempts every document and reports all errors at the end, which is faster for
bulk loads because inserts can be parallelised.

```mongo run
try {
  db.employees.insertMany([{ _id: 10, name: "Jo" }, { _id: 1, name: "dup" }, { _id: 11, name: "Kim" }])
} catch (e) {
  print("stopped at the duplicate")
}
db.employees.find({ _id: { $gte: 10 } }, { _id: 1 })
```

Only `_id: 10` made it in: ordered mode stopped at the duplicate and never tried `_id: 11`.

## Reading with `find`

`find(filter, projection)` returns a **cursor**; the shell iterates it and echoes an array. An empty filter
`{}` matches everything. Field: value is an **implicit `$eq`**.

```mongo run
db.employees.find({ dept: "sales" }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ "address.city": "Berlin" }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ skills: "go" }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ skills: ["go", "js"] }, { _id: 0, name: 1 })
```

Three equality rules to memorise:

1. **Dot notation** reaches into embedded documents: `"address.city"`.
2. A scalar against an **array field** matches if *any element* equals it: `{ skills: "go" }`.
3. An **array literal** matches only the *exact* array (same elements, same order): `["go", "js"]` matches
   Ada but not Fay, whose array is `["go", "rust", "js"]`.

> **Pitfall:** `{ address: { city: "Berlin" } }` is an exact sub-document match; it fails because the stored
> sub-document also has `country`. Interviewers love this one. Always use dot notation unless you really
> mean whole-document equality.

```mongo run
db.employees.find({ address: { city: "Berlin" } }).count()
db.employees.find({ address: { city: "Berlin", country: "DE" } }).count()
```

## `findOne` and null

`findOne(filter, projection)` returns the first matching document (in natural order unless you sort via
`find().sort().limit(1)`) or `null` when nothing matches. It never returns an empty array.

```mongo run
db.employees.findOne({ name: "Ada" }, { _id: 0, name: 1, salary: 1 })
db.employees.findOne({ name: "Nobody" })
```

## Exercise: load and read a catalogue

Insert three products into `db.products` with `_id` 1..3: `"pen"` (price 2, tags `["office"]`),
`"desk"` (price 150, tags `["office", "furniture"]`) and `"lamp"` (price 30, tags `["furniture"]`).
Then echo, sorted by `_id`, the names (projection `{ _id: 0, name: 1 }`) of products tagged `"furniture"`.

```mongo exercise id=catalogue
// TODO: const r = db.products.insertMany([...])
// TODO: find furniture, project name only, sort by _id
```

```text expect id=catalogue
[
  {
    "name": "desk"
  },
  {
    "name": "lamp"
  }
]
```

```mongo solution id=catalogue
const r = db.products.insertMany([
  { _id: 1, name: "pen", price: 2, tags: ["office"] },
  { _id: 2, name: "desk", price: 150, tags: ["office", "furniture"] },
  { _id: 3, name: "lamp", price: 30, tags: ["furniture"] }
])
db.products.find({ tags: "furniture" }, { _id: 0, name: 1 }).sort({ _id: 1 })
```

## Exercise: sub-document pitfall

Echo how many employees have `address.country` equal to `"UK"` using dot notation, then how many match the
whole-document filter `{ address: { country: "UK" } }`. Two numbers, one per line.

```mongo exercise id=subdoc-pitfall
// TODO: countDocuments with dot notation
// TODO: countDocuments with a whole sub-document filter
```

```text expect id=subdoc-pitfall
2
0
```

```mongo solution id=subdoc-pitfall
db.employees.countDocuments({ "address.country": "UK" })
db.employees.countDocuments({ address: { country: "UK" } })
```

## Interview check

- **What does `insertMany` do when the third of five documents violates a unique index?**
  > In ordered mode (default) documents 1 and 2 are inserted, the operation throws, and 4 and 5 are never attempted. There is no rollback. With `ordered: false` all non-failing documents are inserted and the error lists every failure.
- **Why is `{ skills: "go" }` not an error when `skills` is an array?**
  > MongoDB query semantics treat a scalar comparison against an array field as "any element matches". This is also why multikey indexes exist.
- **How do you match a document whose embedded `address` has city Berlin regardless of its other fields?**
  > `{ "address.city": "Berlin" }`. The sub-document literal form requires the whole embedded document to be equal, field order included.
- **Does `find` return data immediately?**
  > No, it returns a cursor. The driver fetches the first batch (101 documents or 16 MB by default) when you start iterating, then `getMore`s the rest. Cursors idle for 10 minutes are killed unless `noCursorTimeout` is set.
