---
title: Query puzzles
description: Whiteboard-style MongoDB problems - top N per group, duplicates, elemMatch traps, array intersections and pivoting.
minutes: 15
objectives:
  - Solve top-N-per-group, duplicate detection and pivot problems with pipelines
  - Avoid the multi-condition array trap with $elemMatch
  - Explain why $match goes early in every solution
---

## Explain it like I'm 10

Whiteboard puzzles test whether you can turn a plain question into a MongoDB query or pipeline, and whether you know the classic traps.

**Picture it:** a quiz book of riddles about a school's records. "Who are the top two in each subject?" "Which names appear twice?" "Turn a list of subject marks into one row per pupil with a column per subject." Each riddle has a standard trick, like sorting first and then taking the first two of each group.

**Tiny example:** marks: maths Ana 90, Ben 80, Cy 70. Sort high to low, group by subject, keep a list, slice the first two: Ana and Ben. For duplicates: group by pupil and subject, count, keep groups with count above 1.

The other classic trap is two conditions on an array of objects: they can be met by different elements unless you use an element match.

**Words to know:**
- **Top N per group**: the best few items within each category.
- **Duplicates**: documents sharing a value that should be unique.
- **Pivot**: turning rows into columns.
- **$elemMatch**: one element must satisfy all conditions.
- **$match first**: filter early so later stages do less work.

```mongo setup
db.scores.insertMany([
  { _id: 1, student: "ann", subject: "math", score: 91 },
  { _id: 2, student: "bob", subject: "math", score: 78 },
  { _id: 3, student: "cid", subject: "math", score: 85 },
  { _id: 4, student: "ann", subject: "art",  score: 70 },
  { _id: 5, student: "bob", subject: "art",  score: 95 },
  { _id: 6, student: "cid", subject: "art",  score: 88 },
  { _id: 7, student: "ann", subject: "math", score: 91 }
]);
db.shipments.insertMany([
  { _id: 1, parcels: [ { w: 2, fragile: true }, { w: 10, fragile: false } ] },
  { _id: 2, parcels: [ { w: 12, fragile: true } ] }
]);
```

## Puzzle 1: top 2 per subject

Sort, group with `$push`, then slice. (`$topN` does it in one step on 5.2+.)

```mongo run
db.scores.aggregate([
  { $sort: { score: -1, _id: 1 } },
  { $group: { _id: "$subject", top: { $push: { student: "$student", score: "$score" } } } },
  { $project: { top: { $slice: ["$top", 2] } } },
  { $sort: { _id: 1 } }
])
```

Math's top two are both ann/91: documents 1 and 7 are a deliberate duplicate (the exercise below finds it).
If you need distinct students, group by `{ subject, student }` first. The real server prints `_id`
before `top`.

## Puzzle 2: the `$elemMatch` trap

"Shipments with a fragile parcel heavier than 5 kg." Without `$elemMatch`, each condition can match a
different element, so shipment 1 matches wrongly:

```mongo run
db.shipments.find({ "parcels.fragile": true, "parcels.w": { $gt: 5 } }, { _id: 1 }).sort({ _id: 1 })
db.shipments.find({ parcels: { $elemMatch: { fragile: true, w: { $gt: 5 } } } }, { _id: 1 })
```

## Puzzle 3: why `$match` goes first

Both pipelines return the same answer; only the first can use an index on `subject` and it groups 4
documents instead of 7. The optimizer can move a `$match` ahead of a `$project`, but **not** ahead of a
`$group` that it filters on accumulated values.

```mongo run
db.scores.aggregate([ { $match: { subject: "math" } }, { $group: { _id: "$student", best: { $max: "$score" } } }, { $sort: { _id: 1 } } ])
db.scores.aggregate([
  { $group: { _id: { student: "$student", subject: "$subject" }, best: { $max: "$score" } } },
  { $match: { "_id.subject": "math" } },
  { $project: { _id: "$_id.student", best: 1 } },
  { $sort: { _id: 1 } }
])
```

Both print ann 91, bob 78 and cid 85. The second groups all 7 documents into 6 groups and then throws
half of them away.

## Exercise: find duplicates

Find `(student, subject)` pairs that appear more than once. Output `{ student, subject, ids }` where `ids` is
the array of `_id`s. Sort by `student`.

```mongo exercise id=dupes
db.scores.aggregate([
  // TODO: $group on a compound _id, $match count > 1, $project
])
```

```text expect id=dupes
[
  {
    "ids": [
      1,
      7
    ],
    "student": "ann",
    "subject": "math"
  }
]
```

```mongo solution id=dupes
db.scores.aggregate([
  { $sort: { _id: 1 } },
  { $group: { _id: { student: "$student", subject: "$subject" }, ids: { $push: "$_id" }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
  { $project: { _id: 0, student: "$_id.student", subject: "$_id.subject", ids: 1 } },
  { $sort: { student: 1 } }
])
```

## Exercise: pivot subjects into columns

Produce one document per student with their **best** score per subject as fields:
`{ student: "ann", art: 70, math: 91 }`. Group by student and subject with `$max`, then group by student
pushing `{ k: subject, v: best }`, then `$replaceRoot` with `$mergeObjects` of `{ student }` and
`$arrayToObject`. Sort by `student`.

```mongo exercise id=pivot
db.scores.aggregate([
  // TODO
])
```

```text expect id=pivot
[
  {
    "student": "ann",
    "art": 70,
    "math": 91
  },
  {
    "student": "bob",
    "art": 95,
    "math": 78
  },
  {
    "student": "cid",
    "art": 88,
    "math": 85
  }
]
```

```mongo solution id=pivot
db.scores.aggregate([
  { $group: { _id: { student: "$student", subject: "$subject" }, best: { $max: "$score" } } },
  { $sort: { "_id.subject": 1 } },
  { $group: { _id: "$_id.student", kv: { $push: { k: "$_id.subject", v: "$best" } } } },
  { $replaceRoot: { newRoot: { $mergeObjects: [ { student: "$_id" }, { $arrayToObject: "$kv" } ] } } },
  { $sort: { student: 1 } }
])
```

## Exercise: elemMatch fix

Return the `_id`s of shipments containing a **non-fragile** parcel weighing at least 10.

```mongo exercise id=elem
// TODO
```

```text expect id=elem
[
  {
    "_id": 1
  }
]
```

```mongo solution id=elem
db.shipments.find({ parcels: { $elemMatch: { fragile: false, w: { $gte: 10 } } } }, { _id: 1 })
```

## Interview check

- **How do you get the top N documents per group?**
  > `$sort` then `$group` with `$push` and `$slice` (or `$topN`/`$firstN` on 5.2+), or `$setWindowFields` with `$rank` and a `$match` on the rank.
- **Why does `{ "a.x": 1, "a.y": 2 }` differ from `{ a: { $elemMatch: { x: 1, y: 2 } } }`?**
  > The first lets different elements satisfy each condition; `$elemMatch` requires one element to satisfy all of them.
- **How do you remove duplicates and prevent new ones?**
  > Group by the natural key collecting `_id`s, delete all but one per group, then create a unique index on the key.
- **Why put `$match` first?**
  > Indexes are usable only at the start of the pipeline, and every later stage processes fewer documents and less memory.
- **How do you pivot rows into fields?**
  > Build `{k, v}` pairs with `$push`, then `$arrayToObject`, usually inside `$replaceRoot`/`$mergeObjects`.
