---
title: Efficient pagination and idempotent writes
description: Keyset pagination on a compound sort, why skip does not scale, and idempotent upserts for at-least-once consumers.
minutes: 12
objectives:
  - Implement keyset pagination with a tiebreaker
  - Explain why skip is O(n)
  - Make an event consumer idempotent with upserts and unique keys
---

## Explain it like I'm 10

Two everyday problems: showing results page by page without slowing down, and making sure a message processed twice does not cause double effects.

**Picture it:** reading a long list of high scores. Instead of counting from the top each time ("skip 200, show 10"), you remember the last score and name you saw and say "show me the 10 after that". For the second problem, imagine a postman who sometimes delivers the same letter twice. If each letter has a number and you tick numbers off, a repeat changes nothing.

**Tiny example:** scores 90 Ana, 90 Ben, 80 Cy. The last item on page one was 90 Ben, so page two asks for scores below 90, or equal to 90 with a name after Ben. For credits: event 7 adds 10 coins. If event 7 arrives three times, a record of seen event ids keeps the total at 10.

**Words to know:**
- **Keyset pagination**: next page by "after the last key".
- **Tiebreaker**: a unique field added to the sort.
- **At-least-once delivery**: a message can arrive more than once.
- **Idempotent**: safe to apply repeatedly.
- **Event id**: a unique number per message used to detect repeats.

```mongo setup
db.articles.insertMany([
  { _id: 1, score: 90, title: "a" },
  { _id: 2, score: 75, title: "b" },
  { _id: 3, score: 90, title: "c" },
  { _id: 4, score: 60, title: "d" },
  { _id: 5, score: 75, title: "e" },
  { _id: 6, score: 99, title: "f" },
  { _id: 7, score: 60, title: "g" }
]);
db.balances.insertOne({ _id: "u1", balance: 0, applied: [] });
```

## Keyset pagination on a non-unique sort

Sorting by `score` alone is ambiguous (ties), so add `_id` as a tiebreaker and index `{ score: -1, _id: -1 }`.
The next page continues **after** the last `(score, _id)` seen:

```mongo run
const page1 = db.articles.find({}, { _id: 1, score: 1 }).sort({ score: -1, _id: -1 }).limit(3).toArray()
page1
const last = page1[page1.length - 1]
db.articles.find({ $or: [ { score: { $lt: last.score } }, { score: last.score, _id: { $lt: last._id } } ] }, { _id: 1, score: 1 }).sort({ score: -1, _id: -1 }).limit(3)
```

Why it scales: each page is an index seek plus `limit` keys, regardless of page number. `skip(n)` walks and
discards n keys, so deep pages get linearly slower, and inserted/deleted documents shift pages (duplicates
or gaps). Keyset cannot jump to page 57 directly; offer "next/previous" or cursor tokens instead.

## Idempotent consumers

Message brokers deliver **at least once**. Replaying "add 10 to u1" with `$inc` double-credits. Two fixes:

1. Upsert keyed on the **event id** (unique by `_id`): `updateOne({ _id: eventId }, { $set: ... }, { upsert: true })`.
2. Guard with the applied-event list in the same document, atomically:

```mongo run
db.balances.updateOne({ _id: "u1", applied: { $ne: "evt-1" } }, { $inc: { balance: 10 }, $push: { applied: "evt-1" } })
db.balances.updateOne({ _id: "u1", applied: { $ne: "evt-1" } }, { $inc: { balance: 10 }, $push: { applied: "evt-1" } })
db.balances.findOne({ _id: "u1" })
```

The second delivery matches nothing. (Bound the `applied` array with `$slice`, or keep processed ids in a
separate collection with a TTL index.)

## Exercise: page 2 by score

Return the **second** page of 2 articles ordered by `score` desc, `_id` desc, using keyset pagination: get
page 1 with `toArray()`, take its last element, then query page 2 projecting `_id` and `score`.

```mongo exercise id=keyset
const p1 = db.articles.find({}, { _id: 1, score: 1 }).sort({ score: -1, _id: -1 }).limit(2).toArray()
const last = p1[p1.length - 1]
// TODO: page 2
```

```text expect id=keyset
[
  {
    "_id": 1,
    "score": 90
  },
  {
    "_id": 5,
    "score": 75
  }
]
```

```mongo solution id=keyset
const p1 = db.articles.find({}, { _id: 1, score: 1 }).sort({ score: -1, _id: -1 }).limit(2).toArray()
const last = p1[p1.length - 1]
db.articles.find({ $or: [ { score: { $lt: last.score } }, { score: last.score, _id: { $lt: last._id } } ] }, { _id: 1, score: 1 }).sort({ score: -1, _id: -1 }).limit(2)
```

## Exercise: replay-safe credit

Deliver event `"evt-9"` (credit 5) **three times** with the guarded update (assign each to a `const`), then
echo `balance` only (`{ _id: 0, balance: 1 }`).

```mongo exercise id=replay-safe
// TODO
db.balances.findOne({ _id: "u1" }, { _id: 0, balance: 1 })
```

```text expect id=replay-safe
{
  "balance": 5
}
```

```mongo solution id=replay-safe
const a = db.balances.updateOne({ _id: "u1", applied: { $ne: "evt-9" } }, { $inc: { balance: 5 }, $push: { applied: "evt-9" } })
const b = db.balances.updateOne({ _id: "u1", applied: { $ne: "evt-9" } }, { $inc: { balance: 5 }, $push: { applied: "evt-9" } })
const c = db.balances.updateOne({ _id: "u1", applied: { $ne: "evt-9" } }, { $inc: { balance: 5 }, $push: { applied: "evt-9" } })
db.balances.findOne({ _id: "u1" }, { _id: 0, balance: 1 })
```

## Interview check

- **Why is `skip` pagination slow and how do you fix it?**
  > The server must walk and discard every skipped entry, so cost grows with page depth; use keyset pagination on an indexed, unique (or tiebroken) sort key.
- **Why do you need a tiebreaker in the sort?**
  > Equal sort values have no defined order, so documents can repeat or vanish between pages. Adding `_id` makes the order total.
- **How do you make an upsert-based consumer idempotent and race-free?**
  > Key the write on a deterministic id (event or natural key) backed by a unique index, use absolute `$set` or guarded `$inc`, and retry duplicate-key errors as updates.
- **What does "at least once" delivery imply for your writes?**
  > Every handler must tolerate replays: idempotent writes, dedup by message id, no side effects outside the guarded write.
