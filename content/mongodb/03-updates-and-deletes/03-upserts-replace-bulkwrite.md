---
title: Upserts, replaceOne and bulkWrite
description: Insert-or-update in one round trip, idempotent writes, whole-document replacement and batching mixed writes.
minutes: 12
objectives:
  - Write an upsert and predict the inserted document
  - Distinguish replaceOne from updateOne
  - Batch writes with bulkWrite and choose ordered vs unordered
---

## Explain it like I'm 10

Three handy write tools: an upsert (update it if it exists, otherwise create it), a full replace (swap the whole document), and a bulk write (send many writes in one trip).

**Picture it:** a sticker chart. "Add a star for Mia, and if Mia has no row yet, make one" is an upsert. Tearing up Mia's row and writing a fresh one is a replace, and anything you forgot to rewrite is gone. Handing the teacher one list of ten changes instead of walking up ten times is a bulk write.

**Tiny example:** two helpers both upsert Mia at the same instant. Without a rule saying names must be unique, Mia could get two rows. A unique index makes one of them fail, and a retry then updates the single row.

**Words to know:**
- **Upsert**: update-or-insert in one operation.
- **Idempotent**: doing it twice has the same effect as doing it once.
- **Unique index**: a rule that no two documents share a value.
- **replaceOne**: replace every field except `_id`.
- **bulkWrite**: many inserts, updates and deletes in one request.
- **Ordered / unordered**: stop at first error / keep going.

```mongo setup
db.counters.insertMany([
  { _id: "pageviews:/home", n: 41 },
  { _id: "pageviews:/about", n: 3 }
]);
db.profiles.insertOne({ _id: 7, name: "Ada", email: "ada@example.com", theme: "dark" });
```

## Upsert: update if it exists, insert if it does not

With `{ upsert: true }` and no match, the server builds a new document from the **equality fields in the
filter** and then applies the update operators to it.

```mongo run
db.counters.updateOne({ _id: "pageviews:/home" }, { $inc: { n: 1 } }, { upsert: true })
db.counters.updateOne({ _id: "pageviews:/pricing" }, { $inc: { n: 1 } }, { upsert: true })
db.counters.find().sort({ _id: 1 })
```

The `/home` counter already existed (42 after the increment), so only `/pricing` was upserted. Real mongosh
prints the upsert as `insertedId: 'pageviews:/pricing'` (and `insertedId: null` on the plain update); the
emulator labels it `upsertedId`.

`$setOnInsert` sets fields **only** when the upsert inserts (e.g. `createdAt`). It is not supported by this
emulator, so here is the shape:

```mongo
db.users.updateOne(
  { email: "ada@example.com" },
  { $set: { lastLogin: new Date() }, $setOnInsert: { createdAt: new Date(), plan: "free" } },
  { upsert: true }
)
```

### Upserts and races

Two concurrent upserts with the same filter can **both** miss and both insert, creating duplicates.
The fix is a **unique index** on the filter key: one insert wins, the other gets a duplicate key error
(E11000) and the driver/app retries it as an update. Filtering on `_id` gets this for free.

> Upserts keyed on a natural id are **idempotent**: replaying the same message yields the same state. That
> is why event consumers use `updateOne({ _id: eventKey }, ..., { upsert: true })`.

## replaceOne swaps the whole document

`replaceOne` keeps `_id` and replaces every other field. Fields you omit are **gone**: the classic bug is
sending a partial form as a replacement and wiping data.

```mongo run
db.profiles.replaceOne({ _id: 7 }, { name: "Ada Lovelace", email: "ada@example.com" })
db.profiles.findOne({ _id: 7 })
```

## bulkWrite: many writes, one round trip

```mongo run
db.counters.bulkWrite([
  { insertOne: { document: { _id: "pageviews:/blog", n: 0 } } },
  { updateOne: { filter: { _id: "pageviews:/about" }, update: { $inc: { n: 10 } } } },
  { deleteOne: { filter: { _id: "pageviews:/home" } } }
])
db.counters.find().sort({ _id: 1 })
```

* **ordered** (default): stops at the first error; later operations are not attempted.
* **unordered** (`{ ordered: false }`): continues past errors and the server may run operations in parallel. Faster for independent writes such as bulk loads.
* A bulkWrite is **not** a transaction: successful operations before an error stay applied.

## Exercise: idempotent counter

Record a visit to `/contact` twice with an upsert `$inc` (assign each result to a `const`), then echo the
`/contact` counter with `findOne`.

```mongo exercise id=idem-counter
// TODO: two upserts on _id "pageviews:/contact"
db.counters.findOne({ _id: "pageviews:/contact" })
```

```text expect id=idem-counter
{
  "_id": "pageviews:/contact",
  "n": 2
}
```

```mongo solution id=idem-counter
const a = db.counters.updateOne({ _id: "pageviews:/contact" }, { $inc: { n: 1 } }, { upsert: true })
const b = db.counters.updateOne({ _id: "pageviews:/contact" }, { $inc: { n: 1 } }, { upsert: true })
db.counters.findOne({ _id: "pageviews:/contact" })
```

## Exercise: one bulkWrite

In a single `bulkWrite` on `counters`: insert `{ _id: "pageviews:/faq", n: 1 }`, add `5` to `/about`, and
delete `/home`. Echo the bulkWrite result.

```mongo exercise id=bulk
// TODO: db.counters.bulkWrite([...])
```

```text expect id=bulk
{
  "acknowledged": true,
  "insertedCount": 1,
  "modifiedCount": 1,
  "deletedCount": 1
}
```

```mongo solution id=bulk
db.counters.bulkWrite([
  { insertOne: { document: { _id: "pageviews:/faq", n: 1 } } },
  { updateOne: { filter: { _id: "pageviews:/about" }, update: { $inc: { n: 5 } } } },
  { deleteOne: { filter: { _id: "pageviews:/home" } } }
])
```

## Interview check

- **What does an upsert insert when nothing matches?**
  > The equality conditions of the filter plus the effect of the update operators (and `$setOnInsert` fields). Range conditions in the filter are not copied.
- **Can two concurrent upserts create duplicates? How do you prevent it?**
  > Yes, both can miss before either inserts. A unique index on the filter key makes one fail with E11000; retry it and it becomes an update.
- **`replaceOne` vs `updateOne`?**
  > `replaceOne` overwrites everything except `_id`; `updateOne` modifies only the fields named by operators. Replacing with a partial document loses data.
- **Ordered vs unordered bulkWrite?**
  > Ordered stops at the first failure and runs serially; unordered continues past failures and can be parallelised. Neither is atomic as a whole.
