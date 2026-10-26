---
title: Atomicity and multi-document transactions
description: Why single-document atomicity covers most needs, how transactions work, their limits, and the retry pattern.
minutes: 14
objectives:
  - Explain single-document atomicity and use it in place of transactions
  - Write a transaction with the callback API
  - Name the limits and costs of transactions
---

```mongo setup
db.accounts.insertMany([
  { _id: "A", balance: 100, version: 1 },
  { _id: "B", balance: 50, version: 1 }
]);
db.carts.insertOne({ _id: 9, items: [ { sku: "pen", qty: 2 } ], total: 6 });
```

## Single-document atomicity first

Every write to one document is atomic, including all its embedded arrays and sub-documents. If you embed
an order with its lines, adding a line and updating the total is one atomic update: no transaction.

```mongo run
db.carts.updateOne({ _id: 9 }, { $push: { items: { sku: "ink", qty: 1 } }, $inc: { total: 4 } })
db.carts.findOne({ _id: 9 })
```

## Optimistic concurrency with a version field

Read, compute, then write **only if the version is unchanged**. If someone else wrote first,
`modifiedCount` is 0 and you re-read and retry.

```mongo run
const acc = db.accounts.findOne({ _id: "A" })
db.accounts.updateOne({ _id: "A", version: acc.version }, { $set: { balance: acc.balance - 30 }, $inc: { version: 1 } })
db.accounts.updateOne({ _id: "A", version: acc.version }, { $set: { balance: acc.balance - 30 }, $inc: { version: 1 } })
```

The second write uses the stale version and loses; nothing is overwritten.

## Multi-document transactions (4.0 replica sets, 4.2 sharded)

When an invariant spans documents (transfer A -> B), use a transaction. Transactions are **not supported in
this emulator**; this is the driver/mongosh shape:

```js
const session = db.getMongo().startSession();
session.withTransaction(async () => {
  const accts = session.getDatabase("bank").accounts;
  const r = accts.updateOne({ _id: "A", balance: { $gte: 30 } }, { $inc: { balance: -30 } });
  if (r.modifiedCount !== 1) throw new Error("insufficient funds");   // aborts
  accts.updateOne({ _id: "B" }, { $inc: { balance: 30 } });
}, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
session.endSession();
```

* `withTransaction` **retries** on `TransientTransactionError` (e.g. write conflict) and retries the commit on
  `UnknownTransactionCommitResult`. Your callback must therefore be idempotent apart from the DB writes.
* Isolation is **snapshot**: reads see a consistent point in time; a write to a document another transaction
  modified causes a write conflict and abort, not a wait.
* Limits: default 60 s lifetime (`transactionLifetimeLimitSeconds`), the oplog entries must fit (multiple
  16 MB entries allowed since 4.2), no creating collections across shards in older versions, cache pressure
  from long transactions.
* Cost: extra round trips, locks held until commit, cross-shard 2-phase commit. If you need transactions
  everywhere, your schema is probably relational.

Without a transaction, the two writes below can be observed half-done (A debited, B not yet credited):

```mongo run
db.accounts.updateOne({ _id: "A", balance: { $gte: 30 } }, { $inc: { balance: -30 } })
db.accounts.updateOne({ _id: "B" }, { $inc: { balance: 30 } })
db.accounts.find({}, { _id: 1, balance: 1 }).sort({ _id: 1 })
```

## Exercise: guarded withdrawal

Withdraw 120 from account `B` (balance 50) using a guard so the balance can never go negative. Echo the
update result. Then echo B's `balance` with `findOne` projecting `{ _id: 0, balance: 1 }`.

```mongo exercise id=guarded
// TODO
```

```text expect id=guarded
{
  "acknowledged": true,
  "matchedCount": 0,
  "modifiedCount": 0,
  "upsertedCount": 0
}
{
  "balance": 50
}
```

```mongo solution id=guarded
db.accounts.updateOne({ _id: "B", balance: { $gte: 120 } }, { $inc: { balance: -120 } })
db.accounts.findOne({ _id: "B" }, { _id: 0, balance: 1 })
```

## Exercise: optimistic update

Read account `A`, then set its `balance` to `balance + 25` and increment `version`, only if `version` still
matches. Echo the resulting `A` document.

```mongo exercise id=optimistic
const a = db.accounts.findOne({ _id: "A" })
// TODO: conditional updateOne on version
db.accounts.findOne({ _id: "A" })
```

```text expect id=optimistic
{
  "_id": "A",
  "balance": 125,
  "version": 2
}
```

```mongo solution id=optimistic
const a = db.accounts.findOne({ _id: "A" })
const r = db.accounts.updateOne({ _id: "A", version: a.version }, { $set: { balance: a.balance + 25 }, $inc: { version: 1 } })
db.accounts.findOne({ _id: "A" })
```

## Interview check

- **Does MongoDB support ACID transactions?**
  > Yes. Single-document operations have always been atomic; multi-document ACID transactions exist since 4.0 on replica sets and 4.2 on sharded clusters, with snapshot isolation.
- **Why are transactions discouraged as the default?**
  > They add latency, hold resources until commit, have a 60 s default limit, abort on write conflicts, and cross-shard ones need two-phase commit. Good document design makes most operations single-document.
- **What happens on a write conflict inside a transaction?**
  > The transaction aborts with a `TransientTransactionError` label; the callback API retries the whole transaction.
- **How do you prevent lost updates without a transaction?**
  > Atomic operators, conditional filters, or a version field (optimistic concurrency) checking `modifiedCount`.
- **Can a transaction span shards?**
  > Yes since 4.2: the coordinator runs two-phase commit across participant shards, which is the most expensive form.
