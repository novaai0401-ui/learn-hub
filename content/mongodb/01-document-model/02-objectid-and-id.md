---
title: ObjectId and the _id field
description: The anatomy of a 12-byte ObjectId, why it is roughly sortable by time, and when to use a natural key instead.
minutes: 9
objectives:
  - Explain the four parts of an ObjectId
  - State the uniqueness and immutability rules of _id
  - Choose between ObjectId and a natural key for _id
---

## Explain it like I'm 10

Every document needs a name tag that no other document in its collection shares. MongoDB calls that tag `_id`. If you do not give one, your program makes one for you, called an ObjectId.

**Picture it:** a library stamps each new book with a number. The first part of the number is the date it arrived, so newer books usually have bigger numbers. Two books can never share a number, and once stamped the number never changes.

**Tiny example:** books stamped on Monday start with "Mon", books on Tuesday with "Tue". Sorting by stamp roughly sorts by arrival day, but two books stamped in the same second may come out in either order.

Sometimes a book already has a natural unique number, like an ISBN, and you can use that as the tag instead.

**Words to know:**
- **_id**: the required, unique, unchangeable key of a document.
- **ObjectId**: a 12-byte generated id that begins with a timestamp.
- **Driver**: the library your app uses to talk to MongoDB; it usually creates the ObjectId.
- **Natural key**: a real-world unique value, like an email, used as the id.
- **E11000**: the error code for "this unique value already exists".

## Every document has an `_id`

If you insert without `_id`, the **driver** (not the server) generates an `ObjectId`. `_id` is:

* **required** - the server adds it if missing,
* **unique** per collection - enforced by the automatic `_id` index,
* **immutable** - you cannot `$set` it; you must delete and re-insert.

Any BSON type except an array can be an `_id`: numbers, strings, even embedded documents (used for
compound natural keys like `{ year: 2024, month: 3 }`).

```mongo run
db.events.insertOne({ _id: 1, kind: "login" })
db.events.insertOne({ _id: "evt-2", kind: "logout" })
db.events.insertOne({ _id: { tenant: "acme", seq: 3 }, kind: "purchase" })
db.events.countDocuments({})
db.events.findOne({ _id: { tenant: "acme", seq: 3 } })
```

Inserting a duplicate `_id` fails with error code **E11000** - the same error every unique index raises.
The real message also names the database and the index, for example
`E11000 duplicate key error collection: test.events index: _id_ dup key: { _id: 1 }`; the emulator's is shorter.

```mongo run
db.events.insertOne({ _id: 1, kind: "login" })
try {
  db.events.insertOne({ _id: 1, kind: "duplicate" })
} catch (e) {
  print(e.message)
}
```

## Anatomy of an ObjectId (12 bytes)

```text
 65f1a2b3  c4d5e6f7a8b9  c0d1e2
 |         |             |
 4 bytes   5 bytes       3 bytes
 seconds   random value  counter, random start,
 since     per process   increments per ObjectId
 epoch
```

Consequences interviewers probe:

1. **Roughly time-ordered.** Sorting by `_id` approximates insertion order *within one process*; across
   many app servers the clock skew and per-process random part mean it is **not** a strict global order.
   Never rely on it for ordering that matters; store an explicit `createdAt`.
2. **Creation time is embedded.** `ObjectId().getTimestamp()` recovers the second; you can range-query by
   `_id` to approximate "created after X" without a separate index.
3. **Generated client-side.** No round trip and no central sequence; that is why it is 12 bytes rather than
   an 8-byte auto-increment. There is no `AUTO_INCREMENT` in MongoDB; emulate it with a counters document
   and `$inc` + `findOneAndUpdate` if you really need gapless integers.
4. **Not a secret.** It leaks creation time and a per-process value; do not use it as a security token.

In this emulator `ObjectId()` yields a deterministic-looking stand-in, so lessons use explicit numeric
`_id`s for reproducible output. The real shell prints `ObjectId("65f1a2b3c4d5e6f7a8b9c0d1")`.

```mongo run
const id = ObjectId("65f1a2b3c4d5e6f7a8b9c0d1")
id.toString().length
parseInt(id.toString().slice(0, 8), 16)
new Date(parseInt(id.toString().slice(0, 8), 16) * 1000).toISOString()
```

24 hex characters encode the 12 bytes. The first 8 hex characters are the timestamp, 1710334643 seconds,
which is 2024-03-13T12:57:23Z. The real shell gives the same date with `id.getTimestamp()`.

## Natural key or ObjectId?

| Use `ObjectId` when... | Use a natural key when... |
|---|---|
| there is no stable business identifier | the domain already has one (`email`, `sku`, ISO country code) |
| documents are created from many processes | you want idempotent inserts (re-insert the same key = E11000, not a duplicate row) |
| you want ordering hints for free | you shard on it and want locality by that key |

> **Pitfall:** a natural key that can change (email address!) makes a bad `_id` because `_id` is immutable.
> Store it as a regular field with a unique index instead.

## Exercise: idempotent insert with a natural key

A nightly job imports exchange rates keyed by currency code. Insert `{ _id: "EUR", rate: 1.08 }` and
`{ _id: "GBP", rate: 1.27 }` into `db.rates` (assign the result to a `const` so nothing is echoed). Then
attempt to insert `EUR` again inside a `try/catch` and print `"duplicate"` when it fails. Finally echo the
document count as a bare expression.

```mongo exercise id=natural-key
// TODO: const r = insert EUR and GBP
// TODO: try to insert EUR again; print "duplicate" in the catch block
// TODO: echo the count (a bare db.rates.countDocuments({}) expression)
```

```text expect id=natural-key
duplicate
2
```

```mongo solution id=natural-key
const r = db.rates.insertMany([{ _id: "EUR", rate: 1.08 }, { _id: "GBP", rate: 1.27 }])
try {
  db.rates.insertOne({ _id: "EUR", rate: 1.09 })
} catch (e) {
  print("duplicate")
}
db.rates.countDocuments({})
```

## Exercise: an auto-increment sequence

Interviewers often ask for "an auto-increment id in MongoDB". The real answer is one atomic call on a
counters document:

```mongo
db.counters.findOneAndUpdate({ _id: "invoice" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" })
```

The emulator has no `findOneAndUpdate`, so practise the same atomic step with an upsert `$inc` followed by
a read. Allocate **three** invoice numbers: each time run the upsert on `{ _id: "invoice" }`, then read
`seq` with `findOne` and insert `{ _id: <seq>, customer }` into `db.invoices` for customers `"ann"`, `"bob"`,
`"cid"` in that order. Assign every write to a `const`. Echo the invoices sorted by `_id`.

```mongo exercise id=sequence
// TODO: for each customer: upsert $inc on counters, read seq, insert the invoice
db.invoices.find().sort({ _id: 1 })
```

```text expect id=sequence
[
  {
    "_id": 1,
    "customer": "ann"
  },
  {
    "_id": 2,
    "customer": "bob"
  },
  {
    "_id": 3,
    "customer": "cid"
  }
]
```

```mongo solution id=sequence
for (const customer of ["ann", "bob", "cid"]) {
  const r = db.counters.updateOne({ _id: "invoice" }, { $inc: { seq: 1 } }, { upsert: true })
  const seq = db.counters.findOne({ _id: "invoice" }).seq
  const ins = db.invoices.insertOne({ _id: seq, customer })
}
db.invoices.find().sort({ _id: 1 })
```

The first upsert creates `{ _id: "invoice", seq: 1 }` because `$inc` on a missing field starts from 0. In
production the separate read is a race (two clients can read the same `seq`), which is exactly why the real
code uses `findOneAndUpdate` with `returnDocument: "after"`: it increments and returns in one atomic step.
Numbers are not gapless either: an invoice insert that fails after the increment leaves a hole.

## Interview check

- **Is `_id` generated by the server or the client?**
  > By the driver on the client, unless the document already has one. That is what makes `ObjectId` 12 bytes with a random component: many clients must generate unique ids with no coordination.
- **Can you sort by `_id` to get insertion order?**
  > Approximately, within one process and one second resolution. Across servers it is unreliable because of clock skew and the random middle bytes. Use an explicit timestamp for correctness.
- **What happens if you `$set` the `_id`?**
  > The write fails: `_id` is immutable. Changing an identity means inserting a new document and deleting the old one (ideally in a transaction).
- **Why is there no auto-increment?**
  > A monotonically increasing counter requires a single coordinator, which conflicts with sharding. ObjectId gives uniqueness without coordination; if the business needs gapless numbers, use a counter document with `findOneAndUpdate` and `$inc`.
