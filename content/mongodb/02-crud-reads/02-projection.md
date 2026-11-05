---
title: Projection
description: Returning only the fields you need, including nested fields, array slices and the special status of _id.
minutes: 8
objectives:
  - Write inclusion and exclusion projections and know why you cannot mix them
  - Project nested fields and array slices
  - Explain why projection matters for covered queries and network cost
---

## Explain it like I'm 10

When you look something up, you often need only a few fields, not the whole document. Projection is how you tell MongoDB which fields to send back.

**Picture it:** you ask the school office for a class list. You do not want each pupil's whole file, just names and seat numbers. The office copies only those two columns, so the paper is lighter and private details stay in the office.

**Tiny example:** a user document has name, email, password hash and 20 other fields. A projection of name and email returns just those two (plus the id, unless you say no). You can also ask for only the first item of a list.

You either list what to include or what to leave out, not both, with the id as the one exception.

Where the picture stops working: the office still has to find every file first; projection trims what is sent, it does not make finding faster on its own.

**Words to know:**
- **Projection**: the choice of fields a query returns.
- **Inclusion / exclusion**: listing fields to keep, or fields to drop.
- **Covered query**: a query answered entirely from an index, without opening documents.
- **$slice**: return only part of an array.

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

## Inclusion or exclusion, never both

The second argument of `find` is the projection. `{ field: 1 }` includes, `{ field: 0 }` excludes. A single
projection must be all-inclusion or all-exclusion - mixing raises an error - with one exception: `_id` is
returned by default and may be switched off inside an inclusion projection.

```mongo run
db.employees.find({ dept: "ops" }, { name: 1, salary: 1 })
db.employees.find({ dept: "ops" }, { _id: 0, name: 1, salary: 1 })
db.employees.find({ dept: "ops" }, { skills: 0, start: 0, address: 0, remote: 0 })
```

(This emulator orders projected keys alphabetically and puts `_id` last when it is implicit; the real server
keeps the document's stored order. Do not read anything into the key order in echoed output.)

## Nested fields and arrays

Dot notation works in projections too. `$slice` returns part of an array without filtering the documents.

```mongo run
db.employees.find({ _id: { $lte: 2 } }, { _id: 0, "address.city": 1 })
db.employees.find({ _id: 6 }, { _id: 0, skills: { $slice: 2 } })
db.employees.find({ _id: 6 }, { _id: 0, skills: { $slice: -1 } })
```

In the real server, `$elemMatch` in a projection returns only the first matching element of an array, and
`$` (positional) returns the element that matched the query filter. Both are handy for "find the one line
item in this order" queries.

## Why projection matters

1. **Network and memory**: a 200 KB document with a 190 KB `history` array costs 200 KB per read unless you
   project it away.
2. **Covered queries**: if every field in the filter *and* the projection is in one index, and `_id` is
   excluded (or in the index), the server answers from the index alone - no document fetch. Projection is
   the enabler.
3. **Security**: never return `passwordHash` because you forgot to exclude it. Prefer inclusion projections
   in application code so new sensitive fields are not leaked by default.

## Exercise: lean payload

Return, for employees whose `level` is at least 3, only `name` and `level` (no `_id`), sorted by `name`.

```mongo exercise id=lean
// TODO: find level >= 3, inclusion projection without _id, sort by name
```

```text expect id=lean
[
  {
    "level": 3,
    "name": "Ada"
  },
  {
    "level": 3,
    "name": "Ed"
  },
  {
    "level": 4,
    "name": "Fay"
  }
]
```

```mongo solution id=lean
db.employees.find({ level: { $gte: 3 } }, { _id: 0, name: 1, level: 1 }).sort({ name: 1 })
```

## Exercise: first skill only

For employees in `dept: "eng"`, show `name` and only the **first** element of `skills`, without `_id`,
sorted by `name`.

```mongo exercise id=first-skill
// TODO: use $slice in the projection
```

```text expect id=first-skill
[
  {
    "name": "Ada",
    "skills": [
      "go"
    ]
  },
  {
    "name": "Bo",
    "skills": [
      "js"
    ]
  },
  {
    "name": "Fay",
    "skills": [
      "go"
    ]
  }
]
```

```mongo solution id=first-skill
db.employees.find({ dept: "eng" }, { _id: 0, name: 1, skills: { $slice: 1 } }).sort({ name: 1 })
```

## Interview check

- **Can you include some fields and exclude others in one projection?**
  > No, except for excluding `_id` inside an inclusion projection. Mixing raises "Cannot do exclusion on field X in inclusion projection".
- **What is a covered query and how does projection enable it?**
  > A query whose filter, sort and returned fields all live in a single index. The server never loads documents. It requires the projection to exclude `_id` (unless `_id` is in the index) and to list only indexed fields.
- **How do you return only the array element that matched the filter?**
  > With the positional projection `{ "items.$": 1 }` or `{ items: { $elemMatch: {...} } }`. Both return at most one element; for several matching elements use the `$filter` aggregation operator.
- **Does projection reduce the work the server does to find documents?**
  > Not for scanning: the filter still touches the same documents. It reduces what is serialized and shipped, and it can enable a covered query, which does avoid document fetches.
