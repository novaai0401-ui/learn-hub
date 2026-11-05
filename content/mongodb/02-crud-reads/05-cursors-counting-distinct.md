---
title: Cursors, sort, limit, skip, count and distinct
description: Controlling result order and size, why skip-based pagination hurts, and the three ways to count.
minutes: 11
objectives:
  - Chain sort, skip and limit and know the order they are applied in
  - Choose between countDocuments, estimatedDocumentCount and cursor count
  - Use distinct and understand its array-flattening behaviour
---

## Explain it like I'm 10

After finding documents you usually want them in an order, a limited number at a time, or just a count or a list of unique values.

**Picture it:** a teacher sorts test papers by score, skips the first 10, and hands you the next 5. To skip 10, she still has to flip past them, so skipping 10,000 is slow. A faster way: remember the last score you saw and ask for "scores just below 82".

**Tiny example:** scores 90, 85, 85, 70. If two pupils both scored 85 and you page only by score, one may be shown twice or lost. Adding the pupil's id as a tie-breaker fixes it.

**Words to know:**
- **sort / skip / limit**: order results, jump over some, cap how many; always applied in that order.
- **Tiebreaker**: a unique second sort field so order is stable.
- **Keyset pagination**: fetch the next page by "after the last value seen" instead of skipping.
- **countDocuments**: exact count for a filter.
- **estimatedDocumentCount**: fast approximate total from collection metadata.
- **distinct**: the unique values of one field, with arrays flattened.
- **In-memory sort**: sorting without an index, capped at 100 MB.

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

## Cursor modifiers

`find()` returns a cursor. `sort`, `skip` and `limit` are modifiers you chain before iterating; the
**server always applies them as sort -> skip -> limit** regardless of the order you write them in.

```mongo run
db.employees.find({}, { _id: 0, name: 1, salary: 1 }).sort({ salary: -1 }).limit(2)
db.employees.find({}, { _id: 0, name: 1, salary: 1 }).sort({ salary: -1 }).skip(2).limit(2)
db.employees.find({}, { _id: 0, name: 1 }).limit(1).sort({ name: -1 })
```

Sort takes `1` (ascending) or `-1` (descending) per field; several fields form a compound sort evaluated
left to right. **Always add a unique tiebreaker** (usually `_id`) when paginating: without it, documents with
equal sort values can appear on two pages or on none.

```mongo run
db.employees.find({}, { _id: 1, name: 1, level: 1 }).sort({ level: -1, _id: 1 })
```

### Sort without an index

A sort that no index can satisfy is done in memory and is capped at **100 MB** (it errors out beyond that
unless `allowDiskUse` is set). This is one of the most common production incidents: a page that worked on
10k documents fails at 10M. An index whose prefix matches the sort removes the in-memory sort entirely.

## Pagination: skip is O(n)

`skip(n)` still walks the first `n` matching documents and throws them away, so page 1000 costs 1000x page 1.
The scalable alternative is **range (keyset) pagination**: remember the last sort key seen and filter
`{ _id: { $gt: lastId } }` (or `$lt` for descending). The interview module has a full worked example.

```mongo run
const page1 = db.employees.find({}, { _id: 1, name: 1 }).sort({ _id: 1 }).limit(2).toArray()
page1
const lastId = page1[page1.length - 1]._id
db.employees.find({ _id: { $gt: lastId } }, { _id: 1, name: 1 }).sort({ _id: 1 }).limit(2)
```

## Counting

| Method | What it does | Use when |
|---|---|---|
| `countDocuments(filter)` | accurate, runs an aggregation (`$match` + `$group`) | you need the real number for a filter |
| `estimatedDocumentCount()` | reads collection metadata, no filter, instant; can be off after an unclean shutdown and counts orphaned documents on sharded clusters | dashboards, "about N rows" |
| `find(filter).count()` | deprecated in drivers and mongosh; without a filter it uses metadata, and on sharded clusters it can count orphaned documents | legacy code only |

```mongo run
db.employees.countDocuments({ dept: "eng" })
db.employees.estimatedDocumentCount()
db.employees.find({ dept: "eng" }).count()
```

`countDocuments` can be a **covered** operation if the filter fields are indexed - it never needs to load
documents. `estimatedDocumentCount` is O(1) but ignores any filter.

## distinct

`distinct(field, filter)` returns the unique values of a field as an array. For an array field the elements
are **flattened**: you get distinct elements, not distinct arrays. The return order is not guaranteed on a
real server, so sort in your code before comparing.

```mongo run
db.employees.distinct("dept").sort()
db.employees.distinct("skills").sort()
db.employees.distinct("level", { dept: "eng" }).sort()
```

Results are limited to a single 16 MB BSON document; for high-cardinality fields use `$group` in an
aggregation instead - it also lets you count per value.

## Exercise: second page of leaderboard

Show the leaderboard page of size 2 that contains the **3rd and 4th** highest-paid employees. Return
`name` and `salary`, no `_id`, ordered by salary descending with `_id` ascending as tiebreaker.

```mongo exercise id=page2
// TODO: sort, skip, limit
```

```text expect id=page2
[
  {
    "name": "Ed",
    "salary": 101
  },
  {
    "name": "Bo",
    "salary": 95
  }
]
```

```mongo solution id=page2
db.employees.find({}, { _id: 0, name: 1, salary: 1 }).sort({ salary: -1, _id: 1 }).skip(2).limit(2)
```

## Exercise: count and distinct

Echo (1) the number of employees with at least one skill, and (2) the sorted distinct skills of employees in
`sales` or `ops`.

```mongo exercise id=count-distinct
// TODO: countDocuments with $size or $exists trick (skills.0 exists)
// TODO: distinct with a $in filter, then .sort()
```

```text expect id=count-distinct
5
[
  "excel",
  "go",
  "k8s",
  "sql"
]
```

```mongo solution id=count-distinct
db.employees.countDocuments({ "skills.0": { $exists: true } })
db.employees.distinct("skills", { dept: { $in: ["sales", "ops"] } }).sort()
```

## Interview check

- **In what order are sort, skip and limit applied?**
  > Always sort, then skip, then limit, regardless of the chaining order in the shell or driver.
- **Why is skip-based pagination slow for deep pages?**
  > `skip(n)` must scan and discard `n` documents (or index entries) on every request, so cost grows linearly with the page number. Keyset pagination filters on the last seen sort key and stays O(page size).
- **Why does paginating by `createdAt` alone lose or duplicate rows?**
  > Ties: several documents can share a timestamp, and the server's order among ties is not stable between queries. Add `_id` as a secondary sort key and include it in the keyset filter.
- **`countDocuments` vs `estimatedDocumentCount`?**
  > `countDocuments` evaluates the filter and is exact but costs a scan (index-covered when possible). `estimatedDocumentCount` returns metadata instantly, cannot take a filter, and may be off after an unclean shutdown until a checkpoint.
- **What happens if a sort needs more than 100 MB of memory?**
  > The query fails with "Sort exceeded memory limit" unless `allowDiskUse: true` is set (default for aggregation in recent versions). The real fix is an index that provides the sort order.
