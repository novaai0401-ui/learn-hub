---
title: Element, array and evaluation operators
description: $exists, $type, $all, $size, $elemMatch, positional array paths, $regex and $expr.
minutes: 12
objectives:
  - Query for presence and type of fields in a flexible schema
  - Match arrays by membership, exact set, size and per-element conditions
  - Use $regex and $expr correctly and know their index implications
---

## Explain it like I'm 10

Some questions are about whether a field exists, what kind of value it holds, what is inside a list, or how two fields compare. This lesson covers those operators.

**Picture it:** you search a toy box. "Toys that have a label at all." "Toys whose label is a number." "Boxes that hold both a red car and a blue car." "One single car that is both red and big." That last one is special: without saying "one single car", a red small car plus a blue big car would wrongly count.

**Tiny example:** reviews [ {stars 5, by Ana}, {stars 2, by Ben} ]. Asking "stars 5 and by Ben" with separate conditions matches this document, because different reviews satisfy each part. Wrapping both in one element match finds nothing, which is correct.

**Words to know:**
- **$exists**: does this field appear at all.
- **$type**: is the value a string, number, date and so on.
- **$all**: the array contains every listed value.
- **$size**: the array has exactly this many items.
- **$elemMatch**: one single array element must meet all the conditions.
- **$regex**: match text by a pattern; only ones anchored at the start can use an index well.
- **$expr**: use calculations, such as comparing two fields of the same document.

```mongo setup
db.employees.insertMany([
  { _id: 1, name: "Ada", dept: "eng", salary: 120, level: 3, skills: ["go", "js"], address: { city: "London", country: "UK" }, start: ISODate("2019-02-01T00:00:00Z") },
  { _id: 2, name: "Bo", dept: "eng", salary: 95, level: 2, skills: ["js"], address: { city: "Berlin", country: "DE" }, start: ISODate("2021-06-15T00:00:00Z") },
  { _id: 3, name: "Cy", dept: "sales", salary: 70, level: 1, skills: [], address: { city: "London", country: "UK" }, start: ISODate("2022-01-10T00:00:00Z") },
  { _id: 4, name: "Di", dept: "sales", salary: 88, level: 2, skills: ["sql", "excel"], remote: true, start: ISODate("2020-09-01T00:00:00Z") },
  { _id: 5, name: "Ed", dept: "ops", salary: 101, level: 3, skills: ["k8s", "go"], remote: false, start: ISODate("2018-03-20T00:00:00Z") },
  { _id: 6, name: "Fay", dept: "eng", salary: 140, level: 4, skills: ["go", "rust", "js"], address: { city: "Berlin", country: "DE" }, start: ISODate("2017-11-05T00:00:00Z") }
]);
db.reviews.insertMany([
  { _id: 1, emp: 1, scores: [{ year: 2022, rating: 4 }, { year: 2023, rating: 5 }] },
  { _id: 2, emp: 2, scores: [{ year: 2022, rating: 2 }, { year: 2023, rating: 3 }] },
  { _id: 3, emp: 5, scores: [{ year: 2023, rating: 5 }] }
]);
```

## Element operators: `$exists` and `$type`

Flexible schemas mean fields can be missing or hold the wrong type. `$exists: true` matches documents that
have the field (even if its value is `null`); `$type` checks the BSON type by name or alias.

```mongo run
db.employees.find({ remote: { $exists: true } }, { _id: 0, name: 1, remote: 1 }).sort({ name: 1 })
db.employees.find({ address: { $exists: false } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.countDocuments({ salary: { $type: "number" } })
db.employees.countDocuments({ skills: { $type: "array" } })
```

> **Pitfall:** `{ field: null }` matches both `field: null` *and* missing field. To find only explicit nulls use
> `{ field: { $type: "null" } }`; to find only missing use `{ field: { $exists: false } }`.

## Array operators

| Operator | Meaning |
|---|---|
| `{ arr: "x" }` | any element equals `"x"` |
| `{ arr: { $all: ["x","y"] } }` | contains all listed values, any order |
| `{ arr: { $size: n } }` | exactly n elements (no ranges - use `$expr` + `$size` for that) |
| `{ "arr.0": "x" }` | positional: first element equals `"x"` |
| `{ arr: { $elemMatch: {...} } }` | one single element satisfies all conditions |

```mongo run
db.employees.find({ skills: { $all: ["go", "js"] } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ skills: { $size: 2 } }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ "skills.0": "go" }, { _id: 0, name: 1 }).sort({ name: 1 })
db.employees.find({ skills: [] }, { _id: 0, name: 1 })
```

### The `$elemMatch` trap

Without `$elemMatch`, conditions on an array of sub-documents may be satisfied by **different** elements.
`{ "scores.year": 2022, "scores.rating": 5 }` matches review 1 because *one* element has year 2022 and
*another* has rating 5. `$elemMatch` requires a single element to satisfy both.

```mongo run
db.reviews.find({ "scores.year": 2022, "scores.rating": 5 }, { _id: 1 })
db.reviews.find({ scores: { $elemMatch: { year: 2022, rating: 5 } } }, { _id: 1 })
db.reviews.find({ scores: { $elemMatch: { year: 2023, rating: { $gte: 5 } } } }, { _id: 1 })
```

## Evaluation operators: `$regex` and `$expr`

`$regex` matches strings by pattern. Only a **left-anchored** pattern (`/^Ad/`) can use an index as a range
scan; `/go/` or `/^a/i` (case-insensitive) must examine every indexed string.

```mongo run
db.employees.find({ name: /^A/ }, { _id: 0, name: 1 })
db.employees.find({ name: { $regex: "^b", $options: "i" } }, { _id: 0, name: 1 })
db.employees.find({ "address.city": /don$/ }, { _id: 0, name: 1 }).sort({ name: 1 })
```

`$expr` lets you use **aggregation expressions** in a filter - in particular comparing two fields of the same
document, or computing on arrays. Since 5.0 it can use an index only for `$eq`, `$lt`, `$lte`, `$gt` and `$gte`
of a field against a constant; field-to-field comparisons always examine every document, so keep it for the cases that really need it.

```mongo run
db.employees.find({ $expr: { $gt: [{ $size: "$skills" }, 2] } }, { _id: 0, name: 1 })
db.employees.find({ $expr: { $gte: ["$salary", { $multiply: ["$level", 35] }] } }, { _id: 0, name: 1, salary: 1, level: 1 }).sort({ name: 1 })
```

The second query - "salary at least 35 x level" - is the classic "compare two fields" interview question.
Plain operators compare a field against a **constant**; only `$expr` can compare a field against another field.

## Exercise: polyglots without rust

Find employees whose `skills` contain **both** `"go"` and `"js"` but **not** `"rust"`. Return `name` only, no
`_id`.

```mongo exercise id=polyglots
// TODO: combine $all with $nin (or $ne) on skills
```

```text expect id=polyglots
[
  {
    "name": "Ada"
  }
]
```

```mongo solution id=polyglots
db.employees.find({ skills: { $all: ["go", "js"], $nin: ["rust"] } }, { _id: 0, name: 1 })
```

## Exercise: one review element

Return the `_id`s of reviews that have a single score element with `year: 2023` **and** `rating` less than 4.

```mongo exercise id=elem
// TODO: $elemMatch
```

```text expect id=elem
[
  {
    "_id": 2
  }
]
```

```mongo solution id=elem
db.reviews.find({ scores: { $elemMatch: { year: 2023, rating: { $lt: 4 } } } }, { _id: 1 })
```

## Exercise: senior by ratio

Return `name` (no `_id`) of employees whose `salary` is strictly greater than `40 * level`, sorted by name.

```mongo exercise id=ratio
// TODO: $expr with $gt and $multiply
```

```text expect id=ratio
[
  {
    "name": "Bo"
  },
  {
    "name": "Cy"
  },
  {
    "name": "Di"
  }
]
```

```mongo solution id=ratio
db.employees.find({ $expr: { $gt: ["$salary", { $multiply: ["$level", 40] }] } }, { _id: 0, name: 1 }).sort({ name: 1 })
```

## Interview check

- **Difference between `{ "items.qty": 5, "items.sku": "A" }` and `$elemMatch`?**
  > The dotted form lets different array elements satisfy different conditions. `$elemMatch` requires one element to satisfy all of them. Use `$elemMatch` whenever two or more conditions refer to the same array element.
- **How do you compare two fields of the same document in a filter?**
  > With `$expr` and aggregation operators, e.g. `{ $expr: { $gt: ["$spent", "$budget"] } }`. Regular query operators only compare a field with a constant.
- **Which regexes can use an index?**
  > Case-sensitive patterns anchored at the start (`/^prefix/`) become an index range scan. Unanchored or case-insensitive patterns must scan every key in the index (or the collection).
- **`{ f: null }` vs `{ f: { $exists: false } }`?**
  > `null` matches explicit nulls and missing fields; `$exists: false` matches only missing fields; `$type: "null"` matches only explicit nulls.
- **Can `$size` take a range like `$gt: 2`?**
  > No, `$size` takes an exact number. Use `$expr: { $gt: [{ $size: "$arr" }, 2] }` or store the length as a separate indexed field (computed pattern).
