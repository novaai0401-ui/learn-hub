---
title: Embedding versus referencing
description: The single most important modeling decision in MongoDB, with the rules of thumb interviewers expect you to recite and defend.
minutes: 12
objectives:
  - State the questions that decide embed vs reference
  - Model a one-to-few, one-to-many and one-to-squillions relationship
  - Recognise the 16 MB and unbounded-array hazards
---

## Explain it like I'm 10

When two kinds of data are related, you choose: put one inside the other (embed), or keep them apart and store a pointer (reference). The right answer depends on what your app reads together and how big things grow.

**Picture it:** a recipe card can list its ingredients right on the card, because you always read them together and there are only a few. But you would not glue every review ever written about the recipe onto the card; there could be thousands, so you keep reviews in a separate box with the recipe's name on each.

**Tiny example:** a blog post with 3 tags: embed the tags. A blog post with 50,000 comments: give each comment its own document holding the post's id.

A hybrid also exists: copy a small, rarely changing snapshot (like an author's name) and keep a pointer to the full author.

**Words to know:**
- **Embed**: store related data inside the same document.
- **Reference**: store another document's id and look it up separately.
- **Cardinality**: how many of one thing relate to another, like one-to-few or one-to-millions.
- **Atomic**: an update that happens completely or not at all.
- **Extended reference**: a pointer plus a few copied fields.

## Design for the queries, not for the entities

Relational design normalizes first and joins at read time. MongoDB design starts from the question
**"what does the application read together?"** Data that is read together should usually be stored
together (embedded); data that is read independently, updated independently, or grows without bound is
referenced.

Three questions decide it:

1. **Cardinality** - one-to-few (addresses on a user), one-to-many (products in a category),
   one-to-squillions (log lines for a host)?
2. **Access pattern** - is the child ever needed without the parent? Is the parent read far more often
   than the child changes?
3. **Growth** - is the embedded array bounded? Anything unbounded will eventually hit 16 MB and, long
   before that, make every read slow because the whole document is loaded.

| Relationship | Default | Example |
|---|---|---|
| one-to-few, bounded, read together | **embed** | user -> addresses |
| one-to-many, child independently queried | **reference** (child holds parent id) | category -> products |
| one-to-squillions | **reference from the child only** | host -> log entries |
| many-to-many | array of references on one or both sides | students <-> courses |

## Embedding: one read, atomic update

```mongo run
db.users.insertOne({
  _id: 1,
  name: "ada",
  addresses: [
    { label: "home", city: "London" },
    { label: "work", city: "Cambridge" }
  ]
})
db.users.findOne({ _id: 1 }, { _id: 0, "addresses.city": 1 })
db.users.updateOne({ _id: 1, "addresses.label": "work" }, { $set: { "addresses.$.city": "Oxford" } })
db.users.findOne({ _id: 1 }, { _id: 0, addresses: 1 })
```

A single-document update is **always atomic**, so embedding also buys you transactional behaviour
without transactions. That is the strongest argument for embedding in an interview.

## Referencing: independent lifecycle

Put the foreign key on the **many** side (like a relational FK), and join with `$lookup` only when you
truly need both in one response.

```mongo run
db.categories.insertOne({ _id: 10, name: "Books" })
db.products.insertMany([
  { _id: 100, name: "DDIA", categoryId: 10, price: 45 },
  { _id: 101, name: "SICP", categoryId: 10, price: 60 }
])
db.products.find({ categoryId: 10 }, { _id: 0, name: 1 }).sort({ name: 1 })
db.categories.aggregate([
  { $lookup: { from: "products", localField: "_id", foreignField: "categoryId", as: "products" } },
  { $project: { _id: 0, name: 1, productCount: { $size: "$products" } } }
])
```

> **Pitfall:** putting an array of 100k product ids *on the category* is the unbounded-array anti-pattern.
> The side that grows must hold the reference.

## Hybrid: embed a snapshot, reference the source

Order lines usually **copy** the product name and price at purchase time (the order must not change when
the catalogue does) while still keeping `productId` for navigation. This is the **extended reference**
pattern and is a favourite interview follow-up: "what if the product price changes later?"

```mongo run
const reset = db.products.deleteMany({ _id: 100 })
const seed = db.products.insertOne({ _id: 100, name: "DDIA", categoryId: 10, price: 45 })
db.orders.insertOne({
  _id: 500,
  userId: 1,
  lines: [{ productId: 100, name: "DDIA", priceAtPurchase: 45, qty: 2 }],
  total: 90
})
db.products.updateOne({ _id: 100 }, { $set: { price: 50 } })
db.orders.findOne({ _id: 500 }, { _id: 0, "lines.priceAtPurchase": 1 })
```

The product's price update matches and modifies product 100 (now 50), yet the order line still says 45:
the snapshot is deliberately frozen at purchase time.

## Exercise: comments on a blog post

A post has thousands of comments and the UI shows the latest 3 on the post page. Model this as:

* `db.posts` with `_id: 1, title: "Hello", recentComments: [...]` holding **only the latest 3** comment
  texts (embedded, bounded), and
* `db.comments` holding **every** comment with `postId` (referenced, unbounded).

Insert the post plus four comments with `_id` 1..4 and texts `"c1".."c4"`. Set `recentComments` to
`["c2", "c3", "c4"]`. Then echo the count of comments for post 1 and the post's `recentComments`
(projection `{ _id: 0, recentComments: 1 }`). Assign insert results to `const`s to keep the output clean.

```mongo exercise id=comments-model
// TODO: insert the post with its bounded recentComments array
// TODO: insert four comments referencing postId 1
// TODO: echo countDocuments for postId 1, then findOne the post projecting recentComments
```

```text expect id=comments-model
4
{
  "recentComments": [
    "c2",
    "c3",
    "c4"
  ]
}
```

```mongo solution id=comments-model
const p = db.posts.insertOne({ _id: 1, title: "Hello", recentComments: ["c2", "c3", "c4"] })
const c = db.comments.insertMany([
  { _id: 1, postId: 1, text: "c1" },
  { _id: 2, postId: 1, text: "c2" },
  { _id: 3, postId: 1, text: "c3" },
  { _id: 4, postId: 1, text: "c4" }
])
db.comments.countDocuments({ postId: 1 })
db.posts.findOne({ _id: 1 }, { _id: 0, recentComments: 1 })
```

## Interview check

- **When do you embed and when do you reference?**
  > Embed when the child is bounded, read with the parent and rarely needed alone; reference when the child grows without bound, is queried independently, or is shared by many parents. Access patterns decide, not entity boundaries.
- **What is the one-to-squillions problem?**
  > A parent with an effectively unlimited number of children (host and its log lines). Neither embedding nor an array of ids on the parent works; the child holds the parent reference and you query the children collection directly.
- **Why does embedding give you atomicity?**
  > Every single-document write is atomic, so updating a user and their embedded addresses in one `updateOne` can never be observed half-applied. Updating two collections needs a multi-document transaction.
- **How do you keep an embedded snapshot consistent with its source?**
  > Often you do not want to: an order line should keep the price at purchase. When you do, you accept eventual consistency and fan out updates with `updateMany` on the referencing field, which is why you only embed slowly changing fields (extended reference pattern).
- **What is the main cost of referencing?**
  > Extra round trips or a `$lookup`, which is a server-side join that is generally slower than reading a pre-joined document and has restrictions on sharded collections.
