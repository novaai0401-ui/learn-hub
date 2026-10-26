# Hibernate / JPA track audit (2026-10-26)

Auditor: independent finishing pass under `original-audit-brief.md`, covering four checks: hands-on coverage, run cells against their prose, expected outputs checked by hand, and a fact check. Earlier core, senior and top-20 scores (100%) are in `audit/coverage-audit-v1.md` and `audit/coverage-audit.md`.
Verify: `npm run verify:content -- hibernate-jpa --run-cells`.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list (10 tasks) | 10 | 7 | 3 | 0 | 70.0% |
| 1, after adding 3 tasks (before fill) | 13 | 9 | 4 | 0 | 69.2% |
| 2, after fill and re-grade | 13 | 13 | 0 | 0 | 100% |

Sources for the 3 added tasks: DevSkiller "Hibernate attribute converter" coding test (devskiller.com/coding-tests/junior-java-developer-hibernate-attribute-converter); Coding Shuttle "Spring Data JPA for interviews" mock tests on fetch joins and LazyInitializationException (codingshuttle.com/mock-tests/spring-data-jpa-for-interviews); hirist.tech "Top 60 Hibernate interview questions" (practical N+1, LazyInitializationException and batch-processing tasks); Vlad Mihalcea on pessimistic locking and SKIP LOCKED queues.

## Per-task grades (final)

| # | Task | Round 0 | Final | Evidence |
|---|---|---|---|---|
| 1 | Bidirectional `@OneToMany`/`@ManyToOne` with helpers | C | C | 03/05 exercise `sync-helpers`; 03/01 `bidir-insert` |
| 2 | Reproduce N+1 and fix (JOIN FETCH / EntityGraph / BatchSize) | C | C | 06/01 `n1-collection`, 06/02 `fetch-fix`, 06/03 `batch-two`, 10/03 `drill-n1`; workbench pointer in 06/01 |
| 3 | `@Version` plus retry on `OptimisticLockException` | P (retry only described) | C | 08/02 `version-update`, `version-delete`, new `optimistic-retry`; workbench Lab05 |
| 4 | JOINED vs SINGLE_TABLE, compare SQL | C | C | 04/01 `st-total`, 04/02 `joined-sub`, 04/03 `tpc-union` |
| 5 | DTO projection query | C | C | 06/04 `dto-page`, `dto-count`; workbench Lab03 |
| 6 | Batch inserts with SEQUENCE, verify | P (config shown, batching not practised) | C | 02/01 `pooled-calls`; 09/02 new `batch-count` (batches with and without `order_inserts` and `batch_size`) |
| 7 | Spring Data repo: derived, `@Query`, pagination, Specification | C | C | 07/03 `derived-like`, `derived-delete`; 07/02 `spec-compose`, `criteria-both`; 06/04 `dto-page` |
| 8 | Soft delete with `@SQLDelete`/`@SQLRestriction` | C | C | 10/02 run cell plus `soft-unique` |
| 9 | `@EmbeddedId` composite key and many-to-many with extra columns | P (one prose sentence) | C | 03/03 new `m2m-link-entity` |
| 10 | L2 cache hit/miss with statistics | C | C | 09/01 run cells (hit/miss/put model), `l2-hits` |
| 11 (added) | Fix a LazyInitializationException | C | C | 05/04 `lazy-fetch` plus proxy run cell |
| 12 (added) | Pessimistic lock job queue with SKIP LOCKED | C | C | 08/03 `skip-locked` |
| 13 (added) | Write an `AttributeConverter` | P (code shown, not practised) | C | 02/02 new `money-converter` |

## Run cells checked against prose

I read every cell in the dump: 78 `run` cells (SQL and Java) in 36 lessons, then re-dumped after the fixes. Mismatches fixed:

1. **02/01 pooled optimizer cell.** The comment said the first `nextval` (1) gives ids 1..50 and the 51st persist calls again. Hibernate's `PooledOptimizer` (6.6 and main source) sees that the first value equals the initial value and uses it as a block of **one** id. The second persist calls `nextval` (51, block 2..51), and the 52nd gets 101. I rewrote the prose and the cell to make three calls with correct comments. Re-dump shows 1, 51, 101.
2. **09/02 batching cell.** It said "one sequence call serves 50 ids" for ids 1..3 on a fresh sequence. That takes two calls (1 and 51). I added the second call and fixed the comment.
3. **08/01 long-transaction cell.** The alias `other_sessions_would_wait_on_row_2` labelled a plain row count (1) as a count of waiting sessions. I renamed it to `rows_locked_by_this_tx` and added a comment on what would block.

Everything else matched its prose. Examples: 1+N = 5, the batch size 25 giving 1+1, the 12 rows of the Cartesian product, the 0-row stale update, the JOINED `clazz_` values, the Envers rows, and pool math of 500/50/5 tx/s.

## Exercises checked by hand (18)

I worked out each result from Hibernate and PostgreSQL behaviour, then compared it with the `expect` block:

| Exercise | Result |
|---|---|
| 02/01 `pooled-calls` | **Wrong.** 120 persists on a fresh sequence take **4** calls (1, 51, 101, 151), not 3, and `last_value` is 151, not 101. Fixed the prompt, expect and solution. |
| 02/01 `increment-mismatch` | Values correct. The explanation ("both insert id 2") was wrong and is now rewritten: the blocks overlap (-46..3 and -47..2), and Hibernate 6 refuses to start by default. |
| 05/01 `legacy-predict` | OK: insert before update, a blind UPDATE from `update`, no DML from an identical `merge` |
| 05/01 `merge-update` | OK |
| 05/02 `auto-flush` | OK (count 1) |
| 05/03 `l1-count` | OK (3 selects) |
| 03/03 `m2m-counts`, `m2m-bag` | OK |
| 06/03 `batch-two` | OK (keys {1,2} then {3,4}) |
| 08/01 `atomic-update` | OK (20) |
| 08/01 `pool-timeouts` | OK (third wave waits 1200 ms, so 10 time out) |
| 08/02 `version-update`, `version-delete` | OK |
| 08/03 `skip-locked` | OK |
| 09/01 `l2-hits` | OK (DE, FR, IT) |
| 10/02 `envers-at-rev`, `soft-unique` | OK |
| 10/03 `drill-n1`, `drill-version` | OK |

I also checked the 4 new exercises by hand: `optimistic-retry` (succeeds on attempt 3, so stock 9 and version 3; gives up after 2), `batch-count` (6 / 2 / 5), `m2m-link-entity` and `money-converter`.

## Fact corrections

1. 02/01 interview answer: Hibernate 6 removed `hibernate.id.new_generator_mappings`. On MySQL, `AUTO` gives the sequence-style generator backed by a table. Rewritten, with a recommendation to be explicit.
2. 02/01: the allocationSize mismatch check is `hibernate.id.sequence.increment_size_mismatch_strategy` (default `EXCEPTION`), not `ddl-auto=validate`.
3. 01/01: added Hibernate 7 / Spring Boot 4. Boot 4.0 uses Jakarta EE 11 (JPA 3.2) and Hibernate 7.x (4.0.1 bundles 7.2). Hibernate 7.0 removed `save`/`update`/`saveOrUpdate`/`load`/`delete` and `@Where`/`@WhereJoinTable` (Hibernate 7.0 migration guide). `@SQLRestriction` is marked "since 6.3".
4. 05/01 (prose and interview answer) and 10/02: legacy Session methods and `@Where` are now marked "removed in 7.0".

Confirmed correct: `@SQLRestriction` 6.3, `@SoftDelete` 6.4, `@TenantId` 6.0, `LockOptions.SKIP_LOCKED = -2`, HikariCP defaults (10 connections, 30000 ms), StatelessSession batching from Hibernate 6, and Spring Boot's default `open-in-view=true` with its warning.

## Final verify

`36 lessons, 61 exercises, 61 passed, 0 failed, 0 structural problems, 0 run-cell warnings`
