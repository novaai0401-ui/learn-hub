---
title: Compound indexes and the ESR rule
description: Index prefixes, field order by Equality-Sort-Range, and avoiding in-memory sorts.
minutes: 13
objectives:
  - Apply the prefix rule to decide if an index can serve a query
  - Order compound index fields by Equality, Sort, Range
  - Spot queries that will sort in memory
---

## Explain it like I'm 10

A compound index sorts by several fields, one after another. The order you pick decides which queries it can help. The ESR rule is a simple recipe for that order.

**Picture it:** a phone book sorted by surname, then first name. You can find all "Khan"s fast, and "Khan, Ali" fast. But you cannot quickly find everyone named "Ali", because Alis are scattered across every surname.

**Tiny example:** tickets for company "acme", status "open", sorted by newest, with priority above 3. Put equal-match fields first (company, status), then the sort field (date), then the range field (priority). That way results come out already sorted and nothing is sorted in memory.

**Words to know:**
- **Compound index**: an index on several fields in a fixed order.
- **Prefix**: the leading fields of an index; a query can use the index if it uses a prefix.
- **ESR**: Equality fields first, then Sort fields, then Range fields.
- **Range**: conditions like greater than or less than.
- **In-memory sort**: sorting after fetching, which costs memory and time.
- **totalKeysExamined / nReturned**: index entries looked at / documents returned; a big gap means waste.

```mongo setup
db.tickets.insertMany([
  { _id: 1, tenant: "acme", status: "open",   priority: 3, createdAt: 10 },
  { _id: 2, tenant: "acme", status: "closed", priority: 1, createdAt: 11 },
  { _id: 3, tenant: "acme", status: "open",   priority: 5, createdAt: 12 },
  { _id: 4, tenant: "beta", status: "open",   priority: 4, createdAt: 13 },
  { _id: 5, tenant: "acme", status: "open",   priority: 2, createdAt: 14 },
  { _id: 6, tenant: "acme", status: "open",   priority: 4, createdAt: 15 }
]);
```

## The prefix rule

An index `{ a: 1, b: 1, c: 1 }` serves queries on `a`, `a,b`, `a,b,c` (its **prefixes**). It does not
efficiently serve a query on just `b` or `c`. So `{ tenant: 1, status: 1 }` also replaces a separate
`{ tenant: 1 }` index.

## ESR: Equality, then Sort, then Range

For a query like "open tickets of tenant acme with priority >= 3, newest first":

```mongo run
db.tickets.find({ tenant: "acme", status: "open", priority: { $gte: 3 } }, { _id: 1, priority: 1, createdAt: 1 }).sort({ createdAt: -1 })
```

The best index is:

```mongo
db.tickets.createIndex({ tenant: 1, status: 1, createdAt: -1, priority: 1 })
//                        E           E           S              R
```

* **Equality** fields first: they pin the scan to one contiguous slice of the index.
* **Sort** fields next: inside that slice keys are already in `createdAt` order, so no in-memory `SORT` stage.
* **Range** fields last: they are filtered while walking; putting them before the sort field would break the sort order.

If you put the range first (`{ tenant, status, priority, createdAt }`) the planner reads a tighter range but
must sort the results in memory (`SORT` stage, 100 MB limit). ESR trades a few extra keys examined for no sort.

> `$in` with few values behaves like equality for filtering but like a range for sort: the server may need a
> merge-sort. `$ne`, `$nin` and `$regex` without a `^` anchor are effectively ranges or full scans.

## Reading the signs (conceptual explain)

| Plan stage | Meaning |
|---|---|
| `COLLSCAN` | no usable index; read every document |
| `IXSCAN` | walking an index range |
| `FETCH` | loading full documents for index hits |
| `SORT` | in-memory sort: an index does not provide the order |
| `PROJECTION_COVERED` | answered from the index only |

Healthy query: `nReturned ~ totalKeysExamined ~ totalDocsExamined`. A ratio of 1 : 10,000 means the index is
not selective for that query.

## Exercise: write the ESR query

Find **acme**'s **open** tickets with `priority` between 2 and 4 inclusive, sorted by `createdAt` ascending,
projecting `_id` and `createdAt` only.

```mongo exercise id=esr-query
// TODO
```

```text expect id=esr-query
[
  {
    "_id": 1,
    "createdAt": 10
  },
  {
    "_id": 5,
    "createdAt": 14
  },
  {
    "_id": 6,
    "createdAt": 15
  }
]
```

```mongo solution id=esr-query
db.tickets.find({ tenant: "acme", status: "open", priority: { $gte: 2, $lte: 4 } }, { _id: 1, createdAt: 1 }).sort({ createdAt: 1 })
```

## Exercise: name the ESR index

Create the index that follows ESR for the query above (equality `tenant`, `status`; sort `createdAt`
ascending; range `priority`) and echo its name.

```mongo exercise id=esr-index
// TODO: db.tickets.createIndex({ ... })
```

```text expect id=esr-index
tenant_1_status_1_createdAt_1_priority_1
```

```mongo solution id=esr-index
db.tickets.createIndex({ tenant: 1, status: 1, createdAt: 1, priority: 1 })
```

## Interview check

- **State the ESR rule and justify the order.**
  > Equality fields first to narrow to one contiguous range, Sort next so keys come out pre-sorted, Range last so it filters within that order without breaking it.
- **An index `{a:1,b:1}` exists. Can it serve `find({b: 5})`?**
  > Not efficiently: `b` is not a prefix. The planner would scan the whole index or the collection.
- **Why is an in-memory SORT a production risk?**
  > It must hold all matching documents, is limited to 100 MB per stage, and grows with data, so a query that is fine in staging fails or slows in production.
- **What does `totalKeysExamined` much larger than `nReturned` tell you?**
  > The index is not selective for this query, usually because a range field precedes equality fields or the predicate is not part of the index.
