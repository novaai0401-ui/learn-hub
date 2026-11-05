---
title: SQL vs MongoDB and design questions
description: When to choose MongoDB, translating SQL to MQL, $lookup vs embedding, and the 16 MB limit, with crisp answers.
minutes: 14
objectives:
  - Argue for or against MongoDB for a given workload
  - Translate common SQL into queries and pipelines
  - Defend an embed vs reference decision
---

## Explain it like I'm 10

Interviewers often ask, "Why MongoDB and not a relational database?" and then give you SQL-style questions to solve in MongoDB. This lesson prepares crisp answers.

**Picture it:** a toolbox. A relational database is a set of labelled drawers linked by cards, great when many things relate in many ways and must stay strictly consistent. MongoDB is a set of ready-packed lunchboxes, great when you usually grab one whole box. Redis is a sticky note on the fridge for fast, small things. Cassandra is a giant warehouse built for endless writes.

**Tiny example:** students and courses. Each student document can hold a list of course ids, and a course can be found by searching that list. Moving from SQL, you plan documents around the screens your app shows, copy data over, keep both in sync for a while, then switch.

**Words to know:**
- **MQL**: MongoDB Query Language.
- **Many-to-many**: each item on either side can relate to many on the other.
- **Dual writes / outbox**: writing to both systems / recording changes to replay reliably.
- **Backfill**: copying existing data into the new system.
- **GridFS**: a way to store files larger than 16 MB in chunks.
- **JSONB**: PostgreSQL's binary JSON column type.

```mongo setup
db.employees.insertMany([
  { _id: 1, name: "Ann", dept: "eng",   salary: 150, managerId: null },
  { _id: 2, name: "Bob", dept: "eng",   salary: 120, managerId: 1 },
  { _id: 3, name: "Cid", dept: "sales", salary: 90,  managerId: 1 },
  { _id: 4, name: "Dee", dept: "sales", salary: 95,  managerId: 3 },
  { _id: 5, name: "Eve", dept: "eng",   salary: 120, managerId: 1 }
]);
```

## When MongoDB is a good choice

* The data is naturally hierarchical / aggregate-shaped (orders with lines, profiles, catalogues, CMS content).
* Schema varies or evolves quickly (product attributes, event payloads).
* You need horizontal write scaling (sharding) and high availability built in.
* Hot reads fetch one aggregate by key.

**Prefer relational** when the domain is highly relational with many-to-many joins in ad hoc queries,
reporting across entities is the main workload, or most operations need multi-entity transactions.

## MongoDB vs Redis, Cassandra and PostgreSQL JSONB

| Need | Best fit | Why |
|---|---|---|
| Flexible documents, rich queries and secondary indexes, aggregations | **MongoDB** | document model, indexes on any field, transactions |
| Sub-millisecond cache, counters, queues, leaderboards | **Redis** | in-memory data structures; persistence secondary |
| Massive write throughput across regions, queries known in advance by partition key | **Cassandra** | leaderless, tunable consistency, wide-column; few ad hoc queries, no joins |
| Mostly relational data with some semi-structured fields | **PostgreSQL JSONB** | joins, constraints and SQL, plus GIN-indexed JSON; one database to run |

## Migrating from a relational database

1. **Model from queries, not tables**: embed what is read together (order + lines), reference what is
   shared or unbounded. Denormalize deliberately and decide how each copy is kept in sync.
2. **Backfill**: bulk-copy existing data (ETL, Relational Migrator) into the new shape.
3. **Keep in sync during the cut-over** with CDC (Debezium on the SQL binlog/WAL into Mongo), not
   **dual writes** from the application: two independent writes without a shared transaction will
   diverge when one fails. If the app must emit events, use the **outbox** pattern (event row in the
   same SQL transaction, published by CDC).
4. **Verify**: row counts, checksums per entity, and shadow reads comparing both systems.
5. **Switch reads, then writes**, with a rollback plan; retire the old path after a soak period.

## SQL to MQL

| SQL | MongoDB |
|---|---|
| `SELECT name FROM emp WHERE dept='eng' ORDER BY salary DESC LIMIT 2` | `find({dept:"eng"},{_id:0,name:1}).sort({salary:-1}).limit(2)` |
| `SELECT dept, AVG(salary) FROM emp GROUP BY dept HAVING AVG(salary) > 100` | `$group` + `$match` |
| `SELECT DISTINCT dept` | `distinct("dept")` |
| `UPDATE emp SET salary = salary*1.1 WHERE dept='eng'` | `updateMany({dept:"eng"},{$mul:{salary:1.1}})` |
| `INSERT ... ON CONFLICT DO UPDATE` | `updateOne(filter, update, {upsert:true})` |
| self join | `$lookup` on the same collection or `$graphLookup` for hierarchies |

```mongo run
db.employees.aggregate([
  { $group: { _id: "$dept", avg: { $avg: "$salary" } } },
  { $match: { avg: { $gt: 100 } } }
])
db.employees.aggregate([
  { $match: { _id: 4 } },
  { $graphLookup: { from: "employees", startWith: "$managerId", connectFromField: "managerId", connectToField: "_id", as: "chain" } },
  { $project: { _id: 0, name: 1, chainSize: { $size: "$chain" } } }
])
```

## $lookup vs embedding: the decision

| Question | Embed | Reference + `$lookup` |
|---|---|---|
| Read together? | always | sometimes |
| Cardinality | one-to-few | one-to-many / many-to-many, unbounded |
| Child changes independently? | rarely | often, by other writers |
| Child queried on its own? | no | yes |
| Atomic updates across both? | free | need a transaction |

## The 16 MB limit

It caps a single BSON document (and every pipeline stage's output document). Hitting it is a **design**
signal: an unbounded array. Fixes: reference, bucket, subset. For files use **GridFS**, which splits binaries
into 255 KB chunks.

## Exercise: second highest salary

Classic puzzle: return the second highest **distinct** salary as `{ salary }`. Use `$group` on salary,
`$sort` descending, `$skip` 1, `$limit` 1, then `$project`.

```mongo exercise id=second-highest
db.employees.aggregate([
  // TODO
])
```

```text expect id=second-highest
[
  {
    "salary": 120
  }
]
```

```mongo solution id=second-highest
db.employees.aggregate([
  { $group: { _id: "$salary" } },
  { $sort: { _id: -1 } },
  { $skip: 1 },
  { $limit: 1 },
  { $project: { _id: 0, salary: "$_id" } }
])
```

## Exercise: manager names

Self-join: for each employee who has a manager, output `{ name, manager }` sorted by `name`.

```mongo exercise id=self-join
db.employees.aggregate([
  // TODO: $match managerId not null, $lookup into employees, $unwind, $project, $sort
])
```

```text expect id=self-join
[
  {
    "manager": "Ann",
    "name": "Bob"
  },
  {
    "manager": "Ann",
    "name": "Cid"
  },
  {
    "manager": "Cid",
    "name": "Dee"
  },
  {
    "manager": "Ann",
    "name": "Eve"
  }
]
```

```mongo solution id=self-join
db.employees.aggregate([
  { $match: { managerId: { $ne: null } } },
  { $lookup: { from: "employees", localField: "managerId", foreignField: "_id", as: "m" } },
  { $unwind: "$m" },
  { $project: { _id: 0, name: 1, manager: "$m.name" } },
  { $sort: { name: 1 } }
])
```

## Exercise: department with the highest average salary

Return the single department with the highest average salary as `{ dept, avgSalary }`: `$group`,
`$sort` descending, `$limit` 1, `$project`.

```mongo exercise id=top-dept
db.employees.aggregate([
  // TODO
])
```

```text expect id=top-dept
[
  {
    "avgSalary": 130,
    "dept": "eng"
  }
]
```

```mongo solution id=top-dept
db.employees.aggregate([
  { $group: { _id: "$dept", avgSalary: { $avg: "$salary" } } },
  { $sort: { avgSalary: -1, _id: 1 } },
  { $limit: 1 },
  { $project: { _id: 0, dept: "$_id", avgSalary: 1 } }
])
```

eng averages (150 + 120 + 120) / 3 = 130 and sales (90 + 95) / 2 = 92.5. The `_id` tiebreaker in the sort
keeps the answer deterministic if two departments tie. The optimizer merges `$sort` + `$limit` into a top-1
sort, so only one group is held at a time.

## Interview check

- **When would you not choose MongoDB?**
  > Heavily relational data with ad hoc multi-way joins, reporting-first workloads, or pervasive multi-entity transactional invariants: a relational database models and enforces these more naturally.
- **Is MongoDB schemaless?**
  > Schema-flexible: the server does not require a table definition, but the application has an implicit schema and the server can enforce one with `$jsonSchema`.
- **How do you model many-to-many (students and courses)?**
  > Arrays of references on one or both sides when bounded (`courseIds` on student), or a join collection (`enrollments`) when large or when the relationship carries data (grade, date).
- **What happens when a document would exceed 16 MB?**
  > The write fails. The fix is a schema change (reference/bucket) or GridFS for binaries, not a configuration flag.
- **How do you query a hierarchy (org chart)?**
  > Parent references with `$graphLookup`, or materialised paths / ancestor arrays for fast subtree queries.
