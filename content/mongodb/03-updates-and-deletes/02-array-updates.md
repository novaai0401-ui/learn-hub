---
title: Array updates, $ and arrayFilters
description: $push with modifiers, $addToSet, $pull, $pop, the positional $ operator, $[] and filtered $[ident] updates.
minutes: 13
objectives:
  - Add and remove array elements with $push, $addToSet, $pull and $pop
  - Update the matched element with positional $
  - Update all or some elements with $[] and $[ident] + arrayFilters
---

## Explain it like I'm 10

Many documents hold lists. This lesson shows how to add to a list, remove from it, and change just the right items inside it without rewriting the whole document.

**Picture it:** a class register is a list of names. You can add a name at the end, add it only if it is not already there, cross out names that match, or pull off the first or last one. To fix one pupil's mark, you point at that exact row.

**Tiny example:** tags ["a","b"]. Push "c" and keep only the last two: ["b","c"]. Comments with votes: to add votes to the comment by Ben, point at "the comment the filter matched" (`$`). To flag every comment with 5 or more votes, use a named filter that picks all of them (`$[c]`).

**Words to know:**
- **$push / $addToSet**: append / append only if absent.
- **$each, $slice**: push several items / then keep only some, making a capped array.
- **$pull / $pop**: remove matching items / remove first or last.
- **Positional $**: the first array element the filter matched.
- **$[]**: every element of the array.
- **$[ident] with arrayFilters**: only elements that meet a named condition.
- **Capped array**: a list kept to a fixed maximum length.

```mongo setup
db.posts.insertMany([
  { _id: 1, title: "Intro", tags: ["mongo"], comments: [ { by: "ann", votes: 2 }, { by: "bob", votes: 7 }, { by: "cid", votes: 0 } ] },
  { _id: 2, title: "Indexes", tags: ["mongo", "perf"], comments: [ { by: "bob", votes: 1 } ] }
]);
```

## Adding and removing elements

| Operator | Effect |
|---|---|
| `$push` | append; with `$each`, `$sort`, `$slice`, `$position` modifiers |
| `$addToSet` | append only if not already present (set semantics, whole-value equality) |
| `$pull` | remove every element matching a value or condition |
| `$pullAll` | remove every element equal to any listed value |
| `$pop` | remove first (`-1`) or last (`1`) element |

`$push` with `$each` + `$slice: -N` is the classic **capped array** ("keep the last N events"), which
is how you keep an embedded array bounded and the document under 16 MB.

```mongo run
db.posts.updateOne({ _id: 1 }, { $addToSet: { tags: "mongo" } })
db.posts.updateOne({ _id: 1 }, { $push: { tags: { $each: ["intro", "basics", "nosql"], $slice: -3 } } })
db.posts.updateOne({ _id: 1 }, { $pull: { comments: { votes: { $lt: 1 } } } })
db.posts.findOne({ _id: 1 }, { _id: 0, tags: 1, comments: 1 })
```

## Positional `$`: the element the filter matched

`$` refers to the **first** array element matched by the query filter. The array field must appear in the filter.

```mongo run
db.posts.updateOne({ _id: 1, "comments.by": "bob" }, { $inc: { "comments.$.votes": 1 } })
db.posts.findOne({ _id: 1 }, { _id: 0, comments: 1 })
```

## All elements: `$[]`

```mongo run
db.posts.updateMany({}, { $inc: { "comments.$[].votes": 10 } })
db.posts.find({}, { _id: 1, "comments.votes": 1 }).sort({ _id: 1 })
```

## Some elements: `$[ident]` with arrayFilters

`$[ident]` updates every element matching a condition given in the `arrayFilters` option. Unlike `$`, it can
update many elements, and it does not need the array in the main filter.

```mongo
db.posts.updateOne(
  { _id: 1 },
  { $set: { "comments.$[c].flagged": true } },
  { arrayFilters: [ { "c.votes": { $gte: 5 } } ] }
)
```

> This emulator does not pass `arrayFilters` through, so the snippet above is static. On a real server it
> flags only bob's comment. An equivalent that runs everywhere is an **update with an aggregation pipeline**
> using `$map`, shown below. Pipeline updates (MongoDB 4.2+) can also compute a field from other fields.

```mongo run
db.posts.updateOne({ _id: 1 }, [
  { $set: { comments: { $map: { input: "$comments", as: "c",
      in: { $mergeObjects: ["$$c", { flagged: { $gte: ["$$c.votes", 5] } }] } } } } }
])
db.posts.findOne({ _id: 1 }, { _id: 0, comments: 1 })
```

## Exercise: track the last two tags

Push `"replication"` and `"sharding"` onto post 2's `tags` but keep only the **last two** tags.
Then echo post 2's `tags` (no `_id`) with `findOne`.

```mongo exercise id=capped-tags
// TODO: $push with $each and $slice
db.posts.findOne({ _id: 2 }, { _id: 0, tags: 1 })
```

```text expect id=capped-tags
{
  "tags": [
    "replication",
    "sharding"
  ]
}
```

```mongo solution id=capped-tags
const r = db.posts.updateOne({ _id: 2 }, { $push: { tags: { $each: ["replication", "sharding"], $slice: -2 } } })
db.posts.findOne({ _id: 2 }, { _id: 0, tags: 1 })
```

## Exercise: upvote a specific comment

Use the positional `$` operator to add `5` votes to `ann`'s comment on post 1, then echo post 1's `comments`.

```mongo exercise id=positional-vote
// TODO: filter must include "comments.by"
db.posts.findOne({ _id: 1 }, { _id: 0, comments: 1 })
```

```text expect id=positional-vote
{
  "comments": [
    {
      "by": "ann",
      "votes": 7
    },
    {
      "by": "bob",
      "votes": 7
    },
    {
      "by": "cid",
      "votes": 0
    }
  ]
}
```

```mongo solution id=positional-vote
const r = db.posts.updateOne({ _id: 1, "comments.by": "ann" }, { $inc: { "comments.$.votes": 5 } })
db.posts.findOne({ _id: 1 }, { _id: 0, comments: 1 })
```

## Interview check

- **`$` vs `$[]` vs `$[ident]`?**
  > `$` updates the first element the query matched; `$[]` updates every element; `$[ident]` updates every element matching the corresponding `arrayFilters` condition.
- **`$push` vs `$addToSet`?**
  > `$push` always appends (duplicates allowed); `$addToSet` appends only if no equal element exists. Equality for embedded documents is whole-document and field-order-sensitive.
- **How do you keep an embedded array from growing forever?**
  > `$push` with `$each` and `$slice: -N` (optionally `$sort`), or move the data to its own collection / bucket documents.
- **Why might `$` update the wrong element?**
  > With multiple array conditions in the filter not wrapped in `$elemMatch`, different conditions can match different elements and `$` points at whichever the last condition matched. Use `$elemMatch` so one element satisfies all conditions.
