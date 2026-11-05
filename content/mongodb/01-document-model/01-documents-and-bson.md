---
title: Documents, collections and BSON
description: What a MongoDB document is, how it maps to the relational world, and which BSON types matter in interviews.
minutes: 10
objectives:
  - Describe a document, a collection and a database in MongoDB terms
  - Map relational vocabulary (table, row, column, join) onto MongoDB
  - Name the BSON types that behave differently from JSON
---

## Explain it like I'm 10

MongoDB is a database that stores each record as one self-contained bundle of named facts, instead of splitting it across many tables. That makes it quick to save and load things that belong together, like a user and their addresses.

**Picture it:** a school keeps one folder per pupil. Inside each folder is a filled-in form: name, age, a list of clubs. All folders sit in one drawer labelled "pupils". You pull one folder and you have the whole pupil.

**Tiny example:** a folder might say name "Asha", age 10, clubs "chess" and "art". Another folder in the same drawer may have an extra line, like a nickname, and that is allowed.

Where the picture stops working: a real folder can hold any amount of paper, but one MongoDB record has a hard size cap of 16 MB.

**Words to know:**
- **Document**: one record, a set of named fields and their values.
- **Collection**: a group of documents, like the drawer.
- **Database**: a group of collections.
- **BSON**: the compact binary form MongoDB saves documents in, with extra types such as dates.
- **Dot notation**: writing a path like `address.city` to reach a field inside a field.

## A document is a typed, ordered JSON-like object

MongoDB stores **documents**: field/value pairs serialized as **BSON** (Binary JSON). A document lives in a
**collection**, a collection lives in a **database**. There is no fixed schema at the storage level: two
documents in the same collection may have different fields. Schema is enforced by your application code
(and optionally by JSON Schema validation, covered later).

| Relational | MongoDB | Note |
|---|---|---|
| database | database | same idea |
| table | collection | created lazily on first insert |
| row | document | up to **16 MB** of BSON |
| column | field | may be absent, may hold an array or sub-document |
| primary key | `_id` | mandatory, unique, immutable |
| JOIN | `$lookup` / embedding | embedding is the default design move |
| index | index | B-tree, same mental model |

The shell you are typing into is `mongosh`-style: `db.<collection>.<method>()`. The result of each
top-level expression is echoed back, exactly like the real shell. Prefer bare expressions over `print()`
for output: `db.books.countDocuments({})` echoes `2`, and a string expression like `"done"` echoes `done`.
(Inside `if`/`for`/`try` blocks `print()` is fine; this emulator echoes a stray number after a top-level `print()`.)

> **Where this emulator differs from real MongoDB** (the prose always describes the real server):
> * **Key order.** Projected `find` output and `$project` output come back with keys in alphabetical
>   order, and an implicit `_id` is printed last (`$bucket` also prints `_id` last). `$group` keeps its order. The real server puts `_id` first, then
>   keeps stored field order, with computed fields in the order you wrote them. Expected outputs in
>   exercises follow the emulator's order; never read meaning into it.
> * **Result shapes are abbreviated.** Real mongosh prints `insertedId: null` in every `updateOne` result,
>   reports an upsert as `insertedId: <id>` (the emulator says `upsertedId`), and `bulkWrite` also returns
>   `matchedCount`, `upsertedCount`, `insertedIds` and `upsertedIds`. Error text is shortened too.
> * **Not supported:** `arrayFilters`, `$setOnInsert`, `$text`, `$jsonSchema` validation, `findOneAndUpdate`,
>   `explain()`, sessions/transactions and `watch()`. Lessons show these as static snippets and practise the
>   same idea with supported operators.
> * **Each cell starts fresh** from the lesson's hidden setup when checked, so a cell never sees documents
>   inserted by an earlier cell. Documents returned by `findOne` here are live references; in the real
>   shell they are copies.

```mongo run
db.books.insertOne({ _id: 1, title: "Designing Data-Intensive Applications", year: 2017, tags: ["systems", "databases"], author: { first: "Martin", last: "Kleppmann" } })
db.books.insertOne({ _id: 2, title: "MongoDB: The Definitive Guide", year: 2019, pages: 514 })
db.books.find().sort({ _id: 1 })
```

Notice: document 1 has `tags` and an embedded `author`; document 2 has `pages` instead. Both are legal
in the same collection. The field order you insert is the field order you get back (BSON preserves order).

## BSON adds types JSON does not have

JSON knows string, number, boolean, null, object, array. BSON adds the types a database needs:

| BSON type | Why it matters |
|---|---|
| `ObjectId` | 12-byte default `_id`, roughly time-ordered (next lesson) |
| `Date` | 64-bit ms since epoch, UTC. Shown as `ISODate(...)` in mongosh |
| `int32` / `int64` (`Long`) / `double` / `Decimal128` | numeric precision. Drivers default to double or int; money should be `Decimal128` |
| `Binary` | raw bytes (hashes, small blobs) |
| `Timestamp` | internal, used by the oplog; not for application dates |
| `Regex` | stored patterns, used by `$regex` |
| `MinKey` / `MaxKey` | sort sentinels |

> **Pitfall:** JavaScript numbers are doubles. In the real shell `{ n: 1 }` stores an `int32` while a driver
> in another language may store `int64`; comparisons still work, but `$type: "int"` vs `"long"` checks and
> the `$type` aggregation operator will differ. Interviewers like to ask why `$type: "number"` is the safe alias.

```mongo run
db.types.insertOne({ _id: 1, when: ISODate("2024-03-05T10:00:00Z"), n: 42, f: 2.5, ok: true, nothing: null, list: [1, "two", { three: 3 }] })
db.types.find({ when: { $lt: ISODate("2025-01-01") } }, { _id: 0, when: 1 })
db.types.aggregate([{ $project: { _id: 0, typeOfN: { $type: "$n" }, typeOfF: { $type: "$f" }, typeOfWhen: { $type: "$when" }, typeOfList: { $type: "$list" } } }])
```

Dates compare as instants, so `$lt: ISODate(...)` is a real range comparison, not a string comparison.
That is why you store dates as `Date`, never as `"2024-03-05"` strings. (This emulator prints stored dates
as plain ISO strings inside documents; the real shell wraps them in `ISODate(...)`.)

## Field names and paths

* Field names are case-sensitive strings. Nested access uses **dot notation**: `"author.last"`.
* Arrays are indexed in dot paths: `"tags.0"` is the first tag.
* A query on an array field matches if **any element** matches: `{ tags: "systems" }` finds book 1.

```mongo run
const reset = db.books.deleteMany({})
const seed = db.books.insertMany([
  { _id: 1, title: "Designing Data-Intensive Applications", year: 2017, tags: ["systems", "databases"], author: { first: "Martin", last: "Kleppmann" } },
  { _id: 2, title: "MongoDB: The Definitive Guide", year: 2019, pages: 514 }
])
db.books.find({ "author.last": "Kleppmann" }, { _id: 0, title: 1 })
db.books.find({ tags: "systems" }, { _id: 0, title: 1 })
db.books.find({ "tags.1": "databases" }, { _id: 0, title: 1 })
```

All three queries return book 1 only (each cell starts from an empty database, so this one re-seeds the
two books first): dot notation into `author`, any-element match on `tags`, and the positional path
`tags.1`, which is the second element.

## Exercise: model a user document

Insert two user documents into `db.users` with explicit numeric `_id`s 1 and 2. User 1 is `"ada"` with
`roles: ["admin", "dev"]` and an embedded `profile: { city: "London" }`. User 2 is `"linus"` with only
`roles: ["dev"]`. Then query for every user whose roles include `"dev"`, returning only `name`, sorted by `_id`.

Assign the insert result to a `const` so the shell does not echo it.

```mongo exercise id=model-user
// TODO: const r = db.users.insertMany([...]) with explicit _ids
// TODO: find users with the "dev" role, project { _id: 0, name: 1 }, sort by _id
```

```text expect id=model-user
[
  {
    "name": "ada"
  },
  {
    "name": "linus"
  }
]
```

```mongo solution id=model-user
const r = db.users.insertMany([
  { _id: 1, name: "ada", roles: ["admin", "dev"], profile: { city: "London" } },
  { _id: 2, name: "linus", roles: ["dev"] }
])
db.users.find({ roles: "dev" }, { _id: 0, name: 1 }).sort({ _id: 1 })
```

## Interview check

- **How does MongoDB differ from a relational database at the storage level?**
  > It stores self-describing BSON documents instead of fixed-width rows. Each document carries its own field names and types, so there is no table-level schema and related data is usually embedded rather than joined.
- **What is BSON and why not store plain JSON?**
  > BSON is a binary, length-prefixed encoding of JSON-like documents with extra types (Date, ObjectId, int/long/decimal, binary). Length prefixes allow skipping fields quickly without parsing the whole document, and the extra types give the server real date and numeric semantics for comparison and indexing.
- **What is the maximum document size and what does it imply?**
  > 16 MB. Documents that grow without bound (an ever-growing `comments` array) will eventually fail writes, so unbounded one-to-many relationships must be referenced or bucketed instead of embedded.
- **Why store dates as `Date` rather than strings?**
  > `Date` compares as an instant and supports date operators (`$year`, `$dateToString`, `$dateDiff`) and TTL indexes. Strings compare lexically and only work if every writer uses exactly the same format and timezone.
- **Does MongoDB preserve field order inside a document?**
  > Yes, BSON is ordered. This matters for sub-document equality: `{ a: 1, b: 2 }` and `{ b: 2, a: 1 }` are *not* equal as whole-document values, which is why dot-notation queries are preferred over matching an entire embedded object.
