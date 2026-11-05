---
title: Index types and options
description: B-tree indexes in MongoDB, single-field, compound, multikey, unique, partial, sparse, TTL, text, hashed and wildcard.
minutes: 13
objectives:
  - Explain what an index costs and buys
  - Pick the right index type and option for a query
  - Recognise the restrictions on multikey and unique indexes
---

## Explain it like I'm 10

An index is a sorted list that helps the database jump straight to matching documents instead of reading every one. Different shapes of index suit different questions.

**Picture it:** the index at the back of a book lists words in alphabetical order with page numbers. Without it, you would read every page. A book can have several indexes: one by person, one by place. Each one makes looking up faster but must be updated whenever pages change, so too many slow down writing.

**Tiny example:** 1,000 users. With an index on email, finding "ana@x" takes a few steps instead of 1,000 checks.

**Words to know:**
- **B-tree**: the balanced, sorted tree structure most indexes use.
- **Single-field / compound**: on one field / on several in order.
- **Multikey**: an index on an array field, one entry per element.
- **Unique**: forbids duplicate values.
- **Partial / sparse**: indexes only documents matching a condition / only ones that have the field.
- **TTL**: expires documents after a time.
- **Text**: for word search with relevance scores.
- **Hashed**: stores a hash for even spreading, not ordering.
- **Wildcard**: indexes many unknown field names.

```mongo setup
db.users.insertMany([
  { _id: 1, email: "ann@x.io", country: "IN", age: 31, tags: ["admin", "dev"], status: "active" },
  { _id: 2, email: "bob@x.io", country: "US", age: 25, tags: ["dev"], status: "active" },
  { _id: 3, email: "cid@x.io", country: "IN", age: 42, tags: [], status: "banned" },
  { _id: 4, email: "dee@x.io", country: "DE", age: 37, tags: ["ops"], status: "active" }
]);
db.posts.insertMany([
  { _id: 1, body: "How to pick a shard key" },
  { _id: 2, body: "Index every shard key: compound index tips" },
  { _id: 3, body: "Replica set elections explained" },
  { _id: 4, body: "Covered queries need the right INDEX" }
]);
```

## What an index is

A MongoDB index is a **B-tree** of `(key values) -> record id`, kept sorted. A query whose filter or sort
matches an index prefix walks a small key range (`IXSCAN`) instead of reading every document (`COLLSCAN`).
Costs: every insert/update/delete of an indexed field also updates the index, and the working set of
indexes should fit in RAM.

`createIndex` returns the index name, `<field>_<direction>` joined by `_`:

```mongo run
db.users.createIndex({ email: 1 })
db.users.createIndex({ country: 1, age: -1 })
db.users.createIndex({ tags: 1 })
```

## The catalogue

| Index | Spec / option | Use |
|---|---|---|
| single field | `{ email: 1 }` | equality/range/sort on one field; direction irrelevant |
| compound | `{ country: 1, age: -1 }` | multi-field filters and sorts; **prefix** rule applies |
| multikey | automatic when an indexed field holds an array | one key per element; `{ tags: "dev" }` |
| unique | `{ unique: true }` | enforce uniqueness (E11000 on duplicate) |
| partial | `{ partialFilterExpression: { status: "active" } }` | index only a subset: smaller, faster |
| sparse | `{ sparse: true }` | skip docs missing the field (partial is the modern choice) |
| TTL | `{ expireAfterSeconds: N }` on a Date field | auto-expire documents |
| text | `{ body: "text" }` | keyword search with `$text` (Atlas Search is the serious option) |
| 2dsphere | `{ loc: "2dsphere" }` | geo queries `$near`, `$geoWithin` |
| hashed | `{ userId: "hashed" }` | even distribution for hashed shard keys; equality only |
| wildcard | `{ "attrs.$**": 1 }` | unpredictable field names (attribute pattern) |

```mongo
db.users.createIndex({ email: 1 }, { unique: true })
db.users.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { deletedAt: { $exists: false } } })
db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 86400 })
db.users.createIndex({ age: 1 }, { partialFilterExpression: { status: "active" } })
```

### Rules interviewers probe

* A compound index can have **at most one array field** per document (no "parallel arrays").
* A **partial** index is only used if the query filter implies the partial expression: the age index above
  serves `{ age: { $gt: 30 }, status: "active" }` but **not** `{ age: { $gt: 30 } }`.
* A **unique** index treats a missing field as `null`, so two docs without `email` collide; use a partial unique index.
* TTL indexes must be single-field on a Date (or array of Dates).
* Building an index on a live collection holds locks only at the start and end (since 4.2), but still costs I/O.

The filters these indexes serve run here as plain queries (the emulator does not use the indexes):

```mongo run
db.users.find({ tags: "dev" }, { _id: 1 }).sort({ _id: 1 })
db.users.find({ country: "IN" }, { _id: 0, email: 1, age: 1 }).sort({ age: -1 })
```

## Exercise: query a multikey index

Find active users that have **either** the `"admin"` or `"ops"` tag, returning `email` only (no `_id`), sorted by `email`.

```mongo exercise id=multikey
// TODO: use $in on tags
```

```text expect id=multikey
[
  {
    "email": "ann@x.io"
  },
  {
    "email": "dee@x.io"
  }
]
```

```mongo solution id=multikey
db.users.find({ status: "active", tags: { $in: ["admin", "ops"] } }, { _id: 0, email: 1 }).sort({ email: 1 })
```

## Exercise: index name

Create a compound index on `status` ascending, `age` descending and echo the returned name.

```mongo exercise id=index-name
// TODO
```

```text expect id=index-name
status_1_age_-1
```

```mongo solution id=index-name
db.users.createIndex({ status: 1, age: -1 })
```

## Exercise: keyword search with a relevance score

On a real server you would write:

```mongo
db.posts.createIndex({ body: "text" })
db.posts.find({ $text: { $search: "index shard" } }, { score: { $meta: "textScore" } })
  .sort({ score: { $meta: "textScore" } })
```

`$search` terms are OR-ed, matching is case-insensitive with language stemming and stop words, and
`textScore` ranks the documents that match more terms higher. A collection can have only **one** text
index. The emulator does not support `$text`, so build the same ranking by hand. For the terms `"index"` and
`"shard"`, compute `score` as the number of terms found in `body`, case-insensitively, with `$regexMatch`.
Keep documents with a score above 0, and sort by score descending, then `_id`. Output `{ _id, score }`.

```mongo exercise id=text-score
db.posts.aggregate([
  // TODO: $project _id and score = sum of $cond($regexMatch(...), 1, 0) per term
  // TODO: $match score > 0, $sort { score: -1, _id: 1 }
])
```

```text expect id=text-score
[
  {
    "_id": 2,
    "score": 2
  },
  {
    "_id": 1,
    "score": 1
  },
  {
    "_id": 4,
    "score": 1
  }
]
```

```mongo solution id=text-score
db.posts.aggregate([
  { $project: { _id: 1, score: { $add: [
      { $cond: [{ $regexMatch: { input: "$body", regex: "index", options: "i" } }, 1, 0] },
      { $cond: [{ $regexMatch: { input: "$body", regex: "shard", options: "i" } }, 1, 0] }
  ] } } },
  { $match: { score: { $gt: 0 } } },
  { $sort: { score: -1, _id: 1 } }
])
```

Post 2 mentions both terms, and posts 1 and 4 mention one each. The `INDEX` in post 4 matches because the search is
case-insensitive, as `$text` is. The real `textScore` also weighs term frequency and field weights, so post
2 (with "index" twice) would score higher still. For production search with typo tolerance, facets and
better relevance, use Atlas Search (`$search`, Lucene-based) instead of a text index.

## Interview check

- **What is a multikey index and what is its main restriction?**
  > An index on an array field with one entry per element. A compound index may contain at most one array-valued field per document, and multikey indexes cannot cover queries on the array field.
- **When is a partial index used?**
  > Only when the query's filter guarantees the documents fall inside `partialFilterExpression`; otherwise the planner cannot use it because it would miss documents.
- **Why might too many indexes hurt?**
  > Each write updates every index, indexes consume RAM, and the planner has more candidates to evaluate. Remove unused ones (`$indexStats`).
- **Sparse vs partial?**
  > Sparse skips documents missing the field; partial skips documents not matching any filter expression. Partial is a superset and preferred.
- **Does index direction matter?**
  > Not for single-field indexes (they can be walked both ways). For compound indexes it matters for mixed sorts like `{ a: 1, b: -1 }`, which needs an index of `{a:1,b:-1}` or `{a:-1,b:1}`.
