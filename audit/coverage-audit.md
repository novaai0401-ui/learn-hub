# LearnHub coverage audit v2: senior (10+ yrs) interview readiness

Date: 2026-10-25. This replaces v1, which is preserved in `audit/coverage-audit-v1.md`.

**Inputs:**
- `audit/interview-topics.md`, the checklist.
- `audit/curriculum-outline.md`, regenerated after the gap-filling round.
- The lesson files in `content/<track>/`.

**Method:**
- Every item v1 graded Missing or Partial was re-graded from the lessons, by grepping and then reading the passage. 95 lesson files have changed since v1.
- Covered means a real explanation, usually a section plus an exercise or Interview check question. A passing mention is not enough.
- At least 5 items v1 graded Covered were spot-checked in every track. None were inflated.
- Hibernate/JPA has no changed files, so its v1 grades carry over after a grep re-check.

**Scoring and verdict rule:** unchanged from v1. Coverage % = (Covered + 0.5 × Partial) / total.
- **Sufficient:** core ≥ 90%, senior ≥ 75% and top-20 ≥ 85%, with no Missing core item.
- **Nearly sufficient:** core ≥ 80%, senior ≥ 65% and top-20 ≥ 75%.
- **Insufficient:** anything else.

**Item totals:** the same as v1. There is one v1 counting error:
- **Spring Boot senior:** the v1 header claims 7 Covered / 8 Partial of 15 (73.3%), but the v1 gaps table lists only 7 senior Partial items. Going by the table, v1 senior was 76.7%. The likely unlisted 8th Partial is resilience, since v1 noted that bulkhead and time limiter were missing. That would make 73.3% right. The v1 figure is kept below, and the point is moot because all 15 are Covered in v2.
- All other v1 counts match their gaps tables.

## Summary

| Track | Lessons (v1 → v2) | Exercises (v1 → v2) | Core % | Senior % | Top-20 % | Verdict |
|---|---|---|---|---|---|---|
| Python | 54 → 61 → 62 | 118 → 132 → 138 | 96 → 100 → 100 | 50 → 97 → 100 | 85 → 100 → 100 | Insufficient → **Sufficient** → **Sufficient** (v3) |
| JavaScript | 45 → 50 | 91 → 100 | 98 → 100 | 67 → 100 | 100 → 100 | Nearly sufficient → **Sufficient** |
| TypeScript | 36 → 41 | 72 → 78 | 98 → 100 | 73 → 100 | 98 → 100 | Nearly sufficient → **Sufficient** |
| Java | 35 → 46 | 57 → 71 | 90 → 100 | 63 → 100 | 98 → 100 | Insufficient → **Sufficient** |
| Spring Boot | 33 → 37 | 42 → 47 | 90 → 100 | 73 → 100 | 93 → 100 | Nearly sufficient → **Sufficient** |
| Hibernate / JPA | 35 → 35 → 36 | 50 → 50 → 57 | 94 → 94 → 100 | 83 → 83 → 100 | 93 → 93 → 100 | Sufficient → Sufficient → **Sufficient** (v3) |
| JSP & Servlets | 25 → 31 | 26 → 33 | 90 → 100 | 58 → 100 | 90 → 100 | Insufficient → **Sufficient** |
| PostgreSQL | 39 → 46 | 77 → 96 | 74 → 100 | 50 → 100 | 73 → 100 | Insufficient → **Sufficient** |
| MySQL | 25 → 29 → 31 | 33 → 38 → 41 | 90 → 100 → 100 | 73 → 93 → 100 | 80 → 100 → 100 | Nearly sufficient → **Sufficient** → **Sufficient** (v3) |
| MongoDB | 30 → 34 | 54 → 58 | 82 → 100 | 68 → 100 | 83 → 100 | Nearly sufficient → **Sufficient** |
| Redis | 33 → 39 | 61 → 70 | 90 → 100 | 63 → 100 | 95 → 100 | Insufficient → **Sufficient** |

The v2 lesson and exercise counts come from the outline and match the number of `.md` files in each `content/<track>/` folder.

## Overall verdict

**The curriculum now meets the senior-interview bar in all 11 tracks.** Every track scores at least 94% on core, 83% on senior and 93% on top-20, and no track has a Missing core item.

Read the 100% scores carefully. They mean every checklist bullet now has a real explanation. They do not mean every topic can be practised for real. Some Covered items are taught through static examples or simulations, because the in-browser runtimes cannot run them:
- Redis bitmap, HyperLogLog and Geo commands.
- MongoDB explain output and transactions.
- MySQL EXPLAIN output.
- Two-session concurrency in PostgreSQL.

Explaining these will be fine. Live demos of them in an interview need outside practice.

What is left:
- **Hibernate/JPA** is the only track that was not touched. It passes, but it still lacks the most-asked basics: SessionFactory vs Session thread safety, `find` vs `getReference`, and legacy `save`/`update`. It is now the weakest track.
- **Two MySQL senior items** and **one Python senior item** are still Partial.
- **About 15 hands-on tasks** are still Partial.
- **Small fact fixes** (1 wrong, 1 outdated and 3 imprecise claims, plus 2 wording issues) and **duplication cleanup** remain.

---

## Per track: remaining Missing and Partial items

Every item not listed below is Covered. Where a track has no checklist gaps left, only the hands-on tasks that are still Partial or No are listed.

### Python (v3: core 25/0/0, senior 15/0/0, top-20 20/0/0)
| Item | v3 grade | Justification |
|---|---|---|
| Senior: CPython internals (eval loop, frames, code objects, specializing interpreter) | **Covered** | 10/07 explains PyObject header, refcount + generational GC, code objects/frames/`_PyEval_EvalFrameDefault`, PEP 659 quickening with inline caches and deopt, pymalloc, dict/list internals, GIL release, 3.13 JIT/free-threading; `dis` exercise compares global vs local loads |

Hands-on tasks from v2 (deep-merge, log pipeline, downloader, pytest fixtures, prime generator) were not re-graded in v3.

### JavaScript (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: getElementsByClassName / DOM tree traversal | Partial | Add a fake-DOM traversal exercise to 09-patterns-and-modern-js/04-browser-apis.md |

### TypeScript (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: generic `fetchJson<T>` | Partial | Add a `fetchJson(url, schema)` exercise to 07-async-and-errors/04 |

### Java (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: Fibonacci recursion / hand-written binary search | Partial | Add both, with memoization, to 10-patterns-and-interview-exercises/03 |

### Spring Boot (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: end-to-end CRUD (validation, ProblemDetail, paging) | Partial | Add one capstone exercise in 03-mvc-and-rest |
| Task: custom Micrometer metric | Partial (prose only) | Add a runnable counter/timer model in 09-microservices-production/02 |
| Task: `@WebMvcTest` / `@DataJpaTest` | Partial (needs the external spring-lab project) | Keep as is, and link the lab project from 08-testing |

### Hibernate / JPA (v3: core 25/0/0, senior 15/0/0, top-20 20/0/0)
| Item | v3 grade | Justification |
|---|---|---|
| Core + Q2: EMF/SessionFactory vs EM/Session, thread safety | **Covered** | 01/01: lifecycle/cost/state table, why a Session races, Spring's shared `EntityManager` proxy, `getCurrentSession`, runnable model, exercise and Interview check |
| Core + Q3 + Q5: persist/save/merge/update/saveOrUpdate; `find` vs `getReference` | **Covered** | 05/01: per-method table (returns, SQL timing, argument state, pitfalls), Spring Data `save`/`isNew`, find vs getReference table with proxy model, predict-the-SQL exercise |
| Core: `StatelessSession` | **Covered** | 09/02: comparison table (no context, no dirty checking, cascades ignored, L2 bypassed), scroll example, when to use, exercise |
| Senior: multi-tenancy | **Covered** | New 10/04: DATABASE/SCHEMA/DISCRIMINATOR trade-offs, both SPIs with code, schema-reset leak, `@TenantId` and its native-SQL gap, L2 cache keys, Flyway per schema, two exercises |
| Senior: Hibernate 6 changes | **Covered** | 01/01: 10-row 5-vs-6 table (jakarta, SQM, positional reads, Criteria removal, type system, `@SQLRestriction`, deprecated legacy API, id defaults, distinct) plus Interview check |
| Senior: Hibernate vs jOOQ vs Spring Data JDBC | **Covered** | 10/03: four-way table (model, dirty checking, SQL control, best/weak at) plus "mix them" guidance and signs you are fighting the ORM |
| Senior: HikariCP, long transactions | **Covered** | 08/01: connection hold semantics, OSIV, defaults, throughput math, `REQUIRES_NEW` pool deadlock, practices table, exercise |

The Specification / L2 statistics hands-on task was not re-graded in v3.

### JSP & Servlets (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: end-to-end Servlet + JSP MVC CRUD | Partial | Capstone exercise in 06-spring-mvc-with-jsp |
| Task: convert a scriptlet JSP to JSTL/EL | Partial | Conversion exercise in 04-beans-and-el/03 |
| Task: ServletContextListener pool init | Partial | Exercise in 02-request-handling/04 |

### PostgreSQL (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: SKIP LOCKED job queue | Partial (single-connection runtime) | Scripted two-session interleaving walkthrough in 07/04 |
| Senior: PG13-18 features (Covered, table only) | Covered | Optional: add a one-line "why it matters" note per row in 11/03 |

### MySQL (v3: core 24/0/0, senior 15/0/0, top-20 20/0/0)
| Item | v3 grade | Justification |
|---|---|---|
| Senior: utf8 to utf8mb4 migration, collation performance | **Covered** | New 02/06: utf8mb3 limit, 767/3072 key limits with 191/768 math, `CONVERT TO` vs table default, connection charset, double-encoding repair, ERROR 1267 and index loss, `_0900_ai_ci` vs `unicode_ci` vs `_bin` |
| Senior: JSON columns with generated-column indexes | **Covered** | New 02/07: `->`/`->>`, VIRTUAL vs STORED, indexed generated column, functional (8.0.13) and multi-valued (8.0.17) indexes with predicates and limits, when to normalize, runnable `json_extract` cells |

Hands-on tasks from v2 (cursor procedure, annotated EXPLAIN / upsert / replica-status outputs) were not re-graded in v3.

### MongoDB (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Tasks: explain verification, `$text` search, transaction retry | Partial (emulator limits) | Add annotated sample explain output and a retry-loop exercise that uses a simulated TransientTransactionError |

### Redis (100 / 100 / 100)
| Item | Status | Recommended fix |
|---|---|---|
| Task: HyperLogLog / bitmap DAU | Partial (the runnable exercise uses exact sets) | Add a JS HyperLogLog or bitmap model exercise in 04-sets/03 |
| Task: key schema + eviction policy design | Partial | Design exercise in 07-caching-patterns/03 |

---

## Fact-check results

| Claim (where) | Result | Correct statement |
|---|---|---|
| MySQL: START/STOP REPLICA and SHOW REPLICA STATUS in 8.0.22; CHANGE REPLICATION SOURCE TO in 8.0.23; SHOW BINARY LOG STATUS in 8.2; old names removed in 8.4 (mysql/09-replication-and-scaling/01-replication.md) | **Correct** | As stated. The v1 error (8.4 for SHOW BINARY LOG STATUS) is fixed. |
| mysql_native_password disabled by default in 8.4, removed in 9.0 (mysql/06-modifying-data-and-programmability/03-users-privileges-roles.md) | **Correct**, with one imprecision | The lesson's "deprecated in 8.0" should say **deprecated in 8.0.34**. |
| mysqlpump deprecated in 8.0.34, removed in 8.4 (mysql/09/03, 10/02) | **Correct** | MySQL Shell `util.dumpInstance()` is named as the replacement. |
| MongoDB Community 8.2 search preview (mongodb/09-operations/04-change-streams-capped-security-atlas.md:122) | **Correct but misleading** | MongoDB Community and Enterprise 8.2 have `$search`/`$vectorSearch` as a public preview through a separate `mongot` process, not for production. The cell opens with "run Elasticsearch yourself", which reads as the only option. Reword it: "8.2+: `$search`/`$vectorSearch` via `mongot` (public preview); otherwise Elasticsearch/OpenSearch". |
| Redis licensing: BSD until March 2024, then RSALv2/SSPLv1 from 7.4; Valkey fork; AGPLv3 added in Redis 8 (redis/12-interview-prep/01-core-concept-questions.md) | **Correct** | Valkey was forked from 7.2.4 under BSD by the Linux Foundation. Redis 8 (2025) added AGPLv3 as a third option. |
| Python free-threading officially supported in 3.14 (PEP 779), experimental in 3.13 (PEP 703) (python/10-concurrency-and-performance/01-gil-threads-processes.md) | **Correct** | The lesson also says the default build still has the GIL, which is right. |
| Generational ZGC opt-in in 21, default in 23, non-generational removed in 24 (java/08-jvm-and-memory/02-garbage-collection-and-reference-types.md:29) | **Correct** | The v1 error is fixed, and 08/05 agrees. |
| Redis "`aof-use-rdb-preamble yes` (hybrid, default since 4.0)" (redis/11-performance-and-operations/04-internals-encodings-threads-and-fork.md:123) | **Wrong** | The option was added in 4.0 with a default of `no`. It has defaulted to `yes` since **5.0**. |
| Node "`highWaterMark` 16 KiB for byte streams" (javascript/07-async/06-node-event-loop-libuv-and-streams.md:178) | **Outdated** | The default is **64 KiB since Node 22** (16 KiB before). Object mode is still 16 objects. |
| MongoDB balancer: "7.0 balances by data size per shard and no longer auto-splits chunks on insert" (mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md:26-30) | **Imprecise** | Both changes arrived in **6.0.3**: balancing by data size per shard, and no automatic chunk splitting. |
| Java `--illegal-access` (java/09-modern-java-and-io/05-jpms-modules-and-strong-encapsulation.md) | **Imprecise** | Since JDK 17 (JEP 403) the flag is ignored with a warning. It has not been removed as a flag. |
| Spring Boot `org.springframework.boot.loader.launch.JarLauncher` and `-Djarmode=tools` (spring-boot/10-interview/04) | **Correct but unlabelled** | Add the versions: the `launch` package is Boot 3.2+ (it was `org.springframework.boot.loader.JarLauncher` before), and `jarmode=tools` is Boot 3.3+. |

**Also checked and correct:**
- TypeScript: `NoInfer` 5.4, `const` type parameters 5.0, depth limits 100/1000.
- JavaScript: Maglev, INP replacing FID in 2024, `UV_THREADPOOL_SIZE` 4.
- Java: JEP 491 in 24, FFM final in 22, ScopedValue final in 25.
- MongoDB: WiredTiger cache sizing, Queryable Encryption GA in 7.0.
- PostgreSQL 13-18 feature table, including async I/O and `uuidv7()` in 18.

Some of these were confirmed from reference knowledge, not with WebSearch.

---

## New quality issues

1. **Duplication. Keep one copy of each topic and link to it from the others:**
   - Redis: fragmentation, jemalloc and activedefrag are explained in 11/02, 11/04 and 11/05. The KeyDB/Dragonfly/Valkey threading text is nearly identical in 10/03 and 11/04.
   - PostgreSQL: MVCC and the xmin/ctid demo appear in both 07/03 and 12/02. Reduce 07/03 to a pointer.
   - MongoDB: 09/01 still has a "Change streams (concept)" stub and a security checklist that overlap 09/04.
   - Spring Boot: the run-listener event order is taught in both 10/01 and 10/04. Bulkhead is introduced twice in 09/01.
   - Java: virtual threads appear in 09/02 and 07/06, and JIT/classloading in 08/03 and 08/07. Some of this overlap is intentional.
   - JavaScript: the "Node notes" in 07/03 overlap 07/06. Add a cross-link.
2. **A contradiction between MongoDB lessons.** 09/01 says change streams are "not available in this emulator", but 09/04 has a runnable resume exercise. Remove the stub from 09/01.
3. **Thin Interview checks:**
   - MongoDB 09/01 has 4 questions and none on security. MongoDB 08/02 has no questions on its new zones, multi-region and "when not to shard" sections.
   - Older JSP lessons (05/02, 05/03, 06/01-03, 07/01-03) have about 4 items each.
   - TypeScript 07/04, 09/01 and 09/04 have 4 each.
   - Hibernate lessons still have 3-4 each.
4. **Format inconsistency.** The new Spring Boot lessons write their Interview checks as "**Q:**" blocks instead of the bullet format used elsewhere.
5. **Placement.** The MySQL durability and buffer-pool tuning table sits in 09/03 (backups) rather than 01/03 (InnoDB internals). Add a cross-link.
6. **v1 issues confirmed fixed:**
   - MySQL buffer pool contradiction, SERIALIZABLE autocommit qualifier and mysqlpump caveat.
   - JavaScript truncated "Use." objective.
   - TypeScript depth-limit wording.
   - MongoDB "project late".
   - Spring Boot `jakarta`, `ResponseStatusException` and bulkhead.
   - JSP hidden form fields and the JSTL `sql` note.
   - Java CyclicBarrier and Semaphore.

---

## Remaining backlog

| # | Fix | Track / location |
|---|---|---|
| 1 | SessionFactory/Session thread safety, `find` vs `getReference`, legacy `save`/`update`/`saveOrUpdate`, with a predict-the-SQL exercise | hibernate-jpa 01/01, 05/01 |
| 2 | Multi-tenancy lesson, plus a Hibernate 6 changes section, StatelessSession, and HikariCP/long transactions | hibernate-jpa 10, 01/01, 09/02, 08/01 |
| 3 | Fix the wrong or imprecise claims: Redis `aof-use-rdb-preamble` (5.0), Node `highWaterMark` (64 KiB since 22), MongoDB balancer (6.0.3), mysql_native_password deprecation (8.0.34), MongoDB 8.2 search wording, `--illegal-access`, Boot version labels | various |
| 4 | MySQL utf8mb4 migration and JSON generated-column index sections | mysql 02/03, 02/02 |
| 5 | Deduplicate and resolve the contradiction: MongoDB 09/01 stub, Redis fragmentation and threading text, PostgreSQL MVCC demo | mongodb, redis, postgres |
| 6 | CPython internals section with a `dis` exercise | python 10 or 06/07 |
| 7 | Remaining hands-on tasks: deep-merge, CRUD capstones (Spring Boot, JSP), DOM traversal, `fetchJson`, HyperLogLog model, cursor procedure | various |
| 8 | Add 1-2 "why / what breaks / how to diagnose" Interview check questions to lessons with 4 or fewer | jsp, hibernate, mongodb, typescript |

---

## v3 addendum (2026-10-26)

Re-grade of Hibernate/JPA, Python and MySQL after the final gap-fill. Other tracks are unchanged from v2. Every remaining checklist item in these three tracks is now Covered (formula and totals as v1: Hibernate 25/15/20, Python 25/15/20, MySQL 24/15/20).

Fact corrections made in v3:

| File | Was | Now |
|---|---|---|
| python/10-concurrency-and-performance/07-cpython-internals.md | pymalloc blocks are "8-byte multiples" | 16-byte multiples on 64-bit builds (alignment changed in 3.8) |
| mysql/02-ddl-types-and-schema-design/06-utf8mb4-migration.md | DYNAMIC row format "default since 5.7.7" | default since 5.7.9 (`innodb_default_row_format`; 5.7.7 only turned on `innodb_large_prefix`) |

Not changed, worth a later check: 06-utf8mb4 says `SHOW CREATE TABLE` reports `utf8mb3` "from 8.0.30"; the switch from `utf8` to `utf8mb3` in metadata output may have started earlier (8.0.28 or before), with 8.0.30 renaming the collations. Hibernate 09/02 says StatelessSession uses JDBC batching "since 6.x" without naming the minor version.

After the edits, `npm run verify:content -- <track> --run-cells` reports 0 failed, 0 structural problems and 0 run-cell warnings for python (138/138) and mysql (41/41). Hibernate was not edited; it also passes (57/57).
