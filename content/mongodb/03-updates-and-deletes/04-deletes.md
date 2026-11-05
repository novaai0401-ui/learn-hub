---
title: Deletes, soft deletes and TTL
description: deleteOne vs deleteMany, the empty-filter trap, soft deletes, and when to drop a collection instead.
minutes: 9
objectives:
  - Delete documents safely
  - Implement a soft delete and query around it
  - Know when drop() or a TTL index beats deleteMany
---

## Explain it like I'm 10

Deleting removes documents. It sounds simple, but there are traps, cheaper ways to wipe a lot, and a gentler option called a soft delete.

**Picture it:** cleaning a classroom. Throwing out one broken pencil is a delete. Saying "throw out everything matching nothing in particular" means throwing out everything, so an empty filter is dangerous. Removing the entire cupboard is a drop. Putting a "binned" sticker on an item but leaving it on the shelf is a soft delete. A rule like "milk cartons are thrown out after 7 days" is a TTL index.

**Tiny example:** 100 sessions, each with a created time. A TTL index of one hour lets a background job remove old ones, roughly once a minute, not to the exact second.

**Words to know:**
- **deleteOne / deleteMany**: remove the first match / all matches.
- **Empty filter**: `{}`, which matches every document.
- **drop**: delete the whole collection and its indexes at once.
- **Soft delete**: mark as deleted with a flag instead of removing.
- **TTL index**: an index that automatically expires documents after a time.
- **Partial index**: an index on only the documents matching a condition, such as "not deleted".

```mongo setup
db.sessions.insertMany([
  { _id: 1, user: "ann", active: true },
  { _id: 2, user: "bob", active: false },
  { _id: 3, user: "cid", active: false },
  { _id: 4, user: "ann", active: false }
]);
db.notes.insertMany([
  { _id: 1, text: "keep me" },
  { _id: 2, text: "old draft" },
  { _id: 3, text: "todo" }
]);
```

## deleteOne and deleteMany

```mongo run
db.sessions.deleteOne({ user: "ann", active: false })
db.sessions.deleteMany({ active: false })
db.sessions.find().sort({ _id: 1 })
```

> **The empty-filter trap:** `deleteMany({})` deletes **everything**. It is the Mongo equivalent of
> `DELETE FROM t` without `WHERE`. Review filters that come from user input: `{ user: undefined }` is
> serialized by some drivers as `{}`.

## Deleting a lot: drop vs deleteMany vs TTL

* `deleteMany` removes documents one by one, writes an oplog entry each, updates every index. Slow at scale.
* `drop()` removes the collection and its indexes in one metadata operation, but you must recreate indexes.
* A **TTL index** (`createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })`) has a background thread
  delete expired documents about every 60 seconds. Ideal for sessions, tokens, caches.

```mongo
db.sessions.createIndex({ lastSeen: 1 }, { expireAfterSeconds: 3600 })   // delete 1h after lastSeen
```

## Soft delete

Many systems never hard-delete (audit, undo, legal). Mark the document and filter it out everywhere.
Pair it with a **partial index** on `{ deletedAt: null }` documents so live queries stay fast.

```mongo run
db.notes.updateOne({ _id: 2 }, { $set: { deletedAt: ISODate("2024-05-01T00:00:00Z") } })
db.notes.find({ deletedAt: { $exists: false } }, { _id: 0, text: 1 }).sort({ _id: 1 })
```

## Exercise: clean up

Delete every note whose `text` starts with `"old"` (use `$regex` with `^`), then echo the remaining
`text` values sorted by `_id` with no `_id`. Assign the delete result to a `const`.

```mongo exercise id=delete-regex
// TODO
db.notes.find({}, { _id: 0, text: 1 }).sort({ _id: 1 })
```

```text expect id=delete-regex
[
  {
    "text": "keep me"
  },
  {
    "text": "todo"
  }
]
```

```mongo solution id=delete-regex
const r = db.notes.deleteMany({ text: { $regex: "^old" } })
db.notes.find({}, { _id: 0, text: 1 }).sort({ _id: 1 })
```

## Exercise: how many were inactive?

Delete all inactive sessions and echo the delete result directly.

```mongo exercise id=delete-count
// TODO: db.sessions.deleteMany(...)
```

```text expect id=delete-count
{
  "acknowledged": true,
  "deletedCount": 3
}
```

```mongo solution id=delete-count
db.sessions.deleteMany({ active: false })
```

## Interview check

- **Does deleting documents shrink the data files?**
  > Not immediately. WiredTiger reuses freed space for new writes; returning space to the OS needs `compact` or a resync.
- **How do TTL indexes work and how precise are they?**
  > A background task on the primary runs roughly every 60 s and deletes documents whose indexed date plus `expireAfterSeconds` is past. Deletion can lag under load, so never rely on it for exact expiry: also filter on the date in queries.
- **Soft delete trade-offs?**
  > Pros: undo, audit, referential safety. Cons: every query must remember the filter, unique indexes must account for deleted rows (use partial unique indexes), and the collection keeps growing.
- **`drop()` vs `deleteMany({})`?**
  > `drop` is a fast metadata operation that also removes indexes and validation rules; `deleteMany({})` is slow, generates one oplog entry per document, and keeps indexes.
