# MongoDB track audit, original-track finishing pass (2026-10-26)

Brief: `original-audit-brief.md`, four checks. Runtime: the mongosh emulator on mingo (`src/runners/mongo.ts`).
Verify: `npm run verify:content -- mongodb --run-cells`.

Final verify line: **34 lessons, 63 exercises, 63 passed, 0 failed, 0 structural problems, 0 run-cell warnings**
(it was 58 exercises before this pass).

## 1. Hands-on coverage

### Score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list (10) | 10 | 7 | 3 | 0 | 70.0% |
| 1, list + 5 added tasks, before fill | 15 | 10 | 4 | 1 | 66.7% |
| 2, after fill (re-graded) | 15 | 15 | 0 | 0 | **100%** |

Sources for added tasks: designgurus.io (a "top N most frequent" query for experienced candidates),
ccbp.in (aggregation-heavy advanced questions with $match/$group/$sort/$lookup), golinuxcloud.com (2026: read an explain
plan, ESR index design, defend schema choices), datacamp.com (practical queries and index types).

### Per-task grades (final)

| # | Task | R0 | Final | Evidence |
|---|---|---|---|---|
| 1 | Count / average per department with `$group` | C | C | 04/01 exercise `avg-city`, `count-status`; 10/01 run cell |
| 2 | Department with highest average (`$group`+`$sort`+`$limit`) | P (only second-highest salary and the share query) | C | 10/01 new exercise `top-dept` |
| 3 | Totals per year/month with `$year`/`$dateToString` | C | C | 04/02 exercise `monthly` |
| 4 | `$lookup` + `$unwind` + `$project` | C | C | 04/03 exercise units per customer; 10/01 `self-join` |
| 5 | `updateMany` `$set`/`$inc`, `$push`/`$pull`, positional `$` | C | C | 03/01 `restock`; 03/02 last-two-tags, upvote-comment exercises; `$pull` run cell |
| 6 | Schema design blog/e-commerce, embed vs reference | C | C | 01/03 comments exercise (subset + reference) |
| 7 | Compound index + verify with `explain("executionStats")` | P (explain only static) | C | 05/02 ESR exercises; 05/03 new exercise `explain-triage` (reads executionStats counters and stages) |
| 8 | Range pagination on `_id` + text search | P (text search only in a table row) | C | 02/05, 10/02 keyset exercises; 05/01 new exercise `text-score` (relevance ranking; real `$text`/`textScore` shown statically) |
| 9 | Transaction with session + retry on `TransientTransactionError` | P (static snippet) | C | 07/01 new exercise `txn-retry` (retry loop on error labels) |
| 10 | `$facet` results + counts; `$merge` view | C | C | 04/04 count-and-page exercise; 04/05 `$merge` exercise |
| 11 (added) | Find duplicate documents | C | C | 10/03 find-duplicates exercise |
| 12 (added) | Top-N per group / most frequent | C | C | 04/04 top-rated-per-city; 08/02 `$sortByCount` run cell, `hot-share` |
| 13 (added) | `$elemMatch` on arrays of sub-documents | C | C | 02/04 one-review-element; 10/03 elemMatch-fix |
| 14 (added) | Auto-increment sequence / `findOneAndUpdate` counter | M | C | 01/02 new exercise `sequence` (upsert `$inc` stand-in; real `findOneAndUpdate` + race explained) |
| 15 (added) | Atomic conditional update / optimistic concurrency | C | C | 03/01 `safe-decrement`; 07/01 `guarded`, `optimistic` |

Emulator limits that forced stand-ins (each flagged in the lesson): no `explain()`, `$text`, sessions or
`findOneAndUpdate`.

## 2. Run cells against prose

All 84 run cells in the dump were read (`dump-mongodb.md`). Mismatches fixed:

1. **01/01 run#3**: prose said the queries "find book 1", but all three returned `[]`. Each cell starts empty,
   so the books inserted by run#1 were not there. The cell now re-seeds the books, and the new prose says all
   three return book 1.
2. **01/02 run#3**: top-level `print()` echoed stray numbers (`1`, `3`). The cell now uses bare expressions
   and adds the decoded date. The prose gives 1710334643 = 2024-03-13T12:57:23Z.
3. **01/03 run#3**: the product price update showed `matchedCount: 0`, because product 100 did not exist in
   that cell, so the "price changed later" story never happened. The cell now seeds the product: matched 1,
   order still 45.
4. **07/01 run#2 (behaviour bug)**: the optimistic-concurrency demo claimed "the second write loses", but
   the output showed it matched and modified. Cause: the emulator's `findOne` returns a live reference, so
   `acc.version` changed after the first write. The read now uses a projection (a copy), the second write
   shows `matchedCount: 0`, and the final document (70, version 2) is echoed. The emulator quirk is flagged.
5. **10/03 run#3**: the prose said "both pipelines return the same answer", but only one pipeline was in the
   cell. The second (group-first) pipeline was added and its output is described.
6. **10/03 run#1**: unexplained duplicate `ann 91, ann 91` in math's top 2. Explained as the deliberate
   duplicate document 7.
7. **09/02 run#1**: the prose said rs0-b's "tickets are exhausted", but no ticket field was shown.
   `readTicketsAvail` was added to the projection (0 for rs0-b).
8. **03/01 run#1**: `55.00000000000001` was not explained. Prose now covers the double precision and the
   Decimal128 advice, which applies to the real server too.
9. **03/03 run#1**: the prose did not mention that `/home` already existed. Added that, plus the real mongosh
   `insertedId` labelling against the emulator's `upsertedId`.
10. **04/04 run#2**: `$bucket` boundaries were explained, and the `_id` printed last was flagged as an
    emulator difference.

Global emulator-difference box added to 01/01, and an aggregation key-order note in 04/01. They cover
alphabetical keys in `find` projections and `$project` (implicit `_id` last), and abbreviated result shapes.
They also cover the unsupported features (`arrayFilters`, `$setOnInsert`, `$text`, `$jsonSchema`,
`findOneAndUpdate`, `explain`, transactions, `watch`), per-cell fresh state and live `findOne` references.
Measured correction to the briefing: **`$group` output is not alphabetical** in this emulator. It keeps
accumulator order, as in 04/02 `cond-sum` (`total`, `bigCount`). Only `find` projections and `$project` sort
keys. Re-dumped: all fixed cells confirmed.

## 3. Hand-checked exercises (17)

Worked out from the seed data by hand and compared with `expect`. All 17 matched: `avg-city` (Delhi 50/2,
Pune 210/2), `count-status` (paid 4), `monthly` (350/540/75), `cond-sum` (east 825/2, west 140/0),
`hot-share` (4/6 = 0.67), `restock` (Mouse 5, Monitor 9 at 250), `safe-decrement` (matched 0), `guarded`
(50, no match), `optimistic` (125, v2), `covered`, `count-positive` (3), `second-highest` (120),
`self-join`, and the new `top-dept` (130), `sequence`, `txn-retry` (3; 70/80) and `explain-triage`
(90000/400/60). No solution or expect encoded wrong server behaviour. One caveat: key order inside `expect`
blocks (for example `self-join` printing `manager` before `name`) follows the emulator, and the lessons now
say so.

## 4. Fact corrections

- 02/05 counting table: inaccuracy "after unclean shutdown" was attributed to `count()`. It belongs to
  `estimatedDocumentCount()` (metadata), and orphaned documents on sharded clusters affect both. Fixed.
- 02/04 `$expr`: the vague "simple `$eq`/`$gt` in newer versions" is now the 5.0+ rule: `$eq/$lt/$lte/$gt/$gte`
  against a constant can use an index, and field-to-field comparisons cannot.
- 01/02: the E11000 message format was noted (the real message includes `db.coll` and `index: _id_`).
- Verified unchanged (WebSearch, official docs): dynamic ticket algorithm since 7.0, still the default in
  8.0/8.2, max 128; Community 8.2 search/vector search public preview via `mongot`; Queryable Encryption GA 7.0,
  range in 8.0. Also checked against known release notes: `$lookup` into sharded collections 5.1,
  resharding 5.0, refine shard key 4.4, `allowDiskUseByDefault` 6.0, `w: majority` default 5.0, clustered
  collections 5.3, time-series 5.0, hidden indexes 4.4, balancer by data size 6.0.3, journal 100 ms.
