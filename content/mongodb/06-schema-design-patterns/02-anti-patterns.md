---
title: Schema anti-patterns
description: Unbounded arrays, massive numbers of collections, bloated documents, unnecessary indexes, separating data read together, and case-insensitive queries without collation.
minutes: 11
objectives:
  - Recognise the common MongoDB anti-patterns
  - Explain the failure mode of each
  - Propose the fix
---

## Explain it like I'm 10

Anti-patterns are shapes that look fine early on but hurt later. Knowing them lets you spot trouble in a design review.

**Picture it:** a scrapbook where you glue every birthday card ever received onto page one. It works for a year, then the page tears (unbounded array). Making a separate scrapbook for every friend means a shelf of 10,000 thin books (too many collections). Keeping the heavy photo album in your school bag means carrying it every day even when you only need a pencil (bloated documents).

**Tiny example:** a post that embeds every comment. With 100 comments it is fine. With 200,000 it nears the 16 MB limit and every read drags them all. Moving comments to their own collection with a post id fixes it.

**Words to know:**
- **Unbounded array**: a list that can grow without limit.
- **Bloated document**: a document carrying much more than reads usually need.
- **Working set**: the data and indexes your app touches often, which should fit in memory.
- **Unnecessary index**: an index nothing uses that still slows writes.
- **Collation**: comparison rules, such as case-insensitive, that an index can use.
- **Case-insensitive regex**: a pattern search that cannot use an index efficiently.

```mongo setup
db.authors.insertOne({ _id: 1, name: "Ann", followers: [101, 102, 103, 104, 105] });
db.follows.insertMany([
  { _id: "1:101", author: 1, follower: 101 },
  { _id: "1:102", author: 1, follower: 102 },
  { _id: "1:103", author: 1, follower: 103 },
  { _id: "2:101", author: 2, follower: 101 }
]);
```

## The list

| Anti-pattern | Why it hurts | Fix |
|---|---|---|
| **Unbounded arrays** | document grows until 16 MB; every update rewrites a big doc; huge multikey index | reference (child collection) or bucket / subset |
| **Massive number of collections** (one per user/day) | each collection + index is a WiredTiger file; thousands degrade the node | one collection with a discriminator field |
| **Bloated documents** | the working set (hot docs) no longer fits RAM | split rarely used fields out (subset) |
| **Unnecessary indexes** | slow writes, wasted RAM | drop unused (`$indexStats`), merge redundant prefixes |
| **Separating data read together** | `$lookup` on every page view | embed or extended reference |
| **Case-insensitive regex** | `/^ann$/i` cannot use an index efficiently | case-insensitive **collation** index, or store a normalised copy |
| **Using `_id` ObjectId but querying by a natural key** | extra index for no reason | use the natural key as `_id` when stable |

## Unbounded array vs child collection

The `followers` array on a popular author grows forever. A `follows` collection with a compound
`_id` (or a unique index on `{ author, follower }`) scales and makes "who does 101 follow?" queryable.

```mongo run
db.follows.countDocuments({ author: 1 })
db.follows.find({ follower: 101 }, { _id: 0, author: 1 }).sort({ author: 1 })
```

Following twice is idempotent because the key is deterministic:

```mongo run
db.follows.updateOne({ _id: "1:101" }, { $set: { author: 1, follower: 101 } }, { upsert: true })
```

## Exercise: migrate the array

For each id in author 1's `followers` array, upsert a `follows` document with `_id` `"1:<id>"`. Use a
`for...of` loop over `db.authors.findOne({ _id: 1 }).followers`. Then echo `countDocuments({ author: 1 })`.

```mongo exercise id=migrate-followers
const a = db.authors.findOne({ _id: 1 })
// TODO: for (const f of a.followers) { db.follows.updateOne(...) }
db.follows.countDocuments({ author: 1 })
```

```text expect id=migrate-followers
5
```

```mongo solution id=migrate-followers
const a = db.authors.findOne({ _id: 1 })
for (const f of a.followers) { db.follows.updateOne({ _id: "1:" + f }, { $set: { author: 1, follower: f } }, { upsert: true }) }
db.follows.countDocuments({ author: 1 })
```

## Interview check

- **What is wrong with storing all comments of a post in the post?**
  > It is unbounded: hot posts approach 16 MB, every new comment rewrites a growing document, and the page loads all comments when it shows ten. Store comments separately and embed only the latest few (subset).
- **Why not one collection per customer?**
  > Every collection and index is a file with metadata and cache overhead; tens of thousands degrade performance and complicate indexing. Use one collection keyed by `customerId`.
- **How do you make case-insensitive lookups index-friendly?**
  > Create the index with a collation of strength 2 and query with the same collation, or store a lowercased field and index that.
- **What is the working set and why do bloated documents matter?**
  > The frequently accessed documents and indexes. When it exceeds the WiredTiger cache, reads hit disk; large documents carrying cold fields waste cache.
