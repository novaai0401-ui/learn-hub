# Java (core) track audit: hands-on, run cells, expected outputs, facts

Auditor: independent pass, 2026-10-26. Checklist: `## Java (core)` in `audit/interview-topics.md`. Core, senior and top-20 coverage were already 100% (`audit/coverage-audit.md`) and were not re-graded. Every behaviour claim below was checked on a local JDK 26 (`java version "26.0.2.1" 2026-08-18`) with scripts in the session scratchpad.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | Score |
|---|---|---|---|---|---|
| R1 (author's 10 tasks only) | 10 | 8 | 2 | 0 | 80.0% |
| R1 (with 5 auditor-added tasks) | 15 | 8 | 2 | 5 | 53.3% |
| R2 (after fills) | 15 | 15 | 0 | 0 | **100%** |

Added tasks came from current sources: two-thread odd/even alternation and Lock/Condition hand-off (leetcode.com/discuss interview posts, prachub.com, netjstech.com), second-highest salary and first non-repeating character with streams (weekday.works 2026 Java 8 guide, medium.com/@brijesh.sriv.misc, thegeekplanets.medium.com), and token-bucket rate limiting with per-key `ConcurrentHashMap.computeIfAbsent` (dev.to rate-limiter LLD, blog.stackademic.com LLD #5, Bucket4j docs).

## Per-task grades (final)

| # | Task | R1 grade | Final | Evidence |
|---|---|---|---|---|
| 1 | Thread-safe singleton (enum, DCL + volatile, holder) | Covered | Covered | 10/01 run cell (eager, holder, enum, reflection attack); 07/02 DCL run section |
| 2 | Create then fix a deadlock | Covered | Covered | 07/03 `DeadlockDemo` run cell + `ordered-transfer` exercise; 08/06 `dump-triage` |
| 3 | LRU cache (LinkedHashMap and DLL + HashMap) | Covered | Covered | `lru-two` (05/03), `lru-stats` (10/04), 10/04 from-scratch run cell |
| 4 | Producer-consumer with BlockingQueue and wait/notify | Covered | Covered | `poison-pill` (07/04), 10/04 `WaitNotifyBuffer` run cell |
| 5 | Immutable class with defensive copies, equals/hashCode | Covered | Covered | `money-equals`, `immutable-range` (02/05), `record-range` (09/02) |
| 6 | Stream exercises: group by dept, top-N salaries, word frequency, flatten | Partial (top-N only discussed; grouping, frequency, flatten practised) | Covered | `dept-report`, `group-by-length` (06/03), `word-freq` (05/02), new `top-salaries` (10/06) |
| 7 | Reverse string / palindrome / Fibonacci / binary search | Partial (reverse and palindrome practised; Fibonacci absent; binary search one `Arrays.binarySearch` line) | Covered | `reverse-words` (01/03), 10/03 palindrome run cell, new 10/06 `FibVersions` run cell and `fib-binary-search` exercise |
| 8 | Custom HashMap / bucket indexing | Covered | Covered | `bucket-index` (05/02), `custom-map-contains` (10/04) |
| 9 | Simple thread pool / Semaphore rate limiter | Covered | Covered | `simple-pool`, `semaphore-limiter` (07/05) |
| 10 | CompletableFuture.allOf with exception handling | Covered | Covered | 07/04 `CfDemo` run cell (allOf, exceptionally, handle, CompletionException), `cf-combine` |
| 11 | (added) Two threads print odd/even in strict order | Missing | Covered | new 10/05 `OddEvenSemaphores` run cell, `odd-even-monitor` exercise |
| 12 | (added) Bounded buffer with ReentrantLock + Conditions | Missing (Condition named in 07/03 table only) | Covered | new `condition-buffer` (10/05) |
| 13 | (added) Token-bucket rate limiter, per-client buckets | Missing | Covered | new `token-bucket` (10/05) |
| 14 | (added) Second-highest distinct salary with streams | Missing | Covered | new `top-salaries` (10/06) |
| 15 | (added) First non-repeating character / duplicates with streams | Missing (only a HashMap loop in a 10/03 run cell, no stream version) | Covered | new 10/06 `StreamPuzzles` run cell |

## Run cells vs prose

The first dump had 102 `run` cells across 46 lessons. I read every one with its surrounding prose. All outputs matched what the prose said (for example `Aa`/`BB` share bucket 0, `flow(2)` returns without `finally`, LRU prints `[c, a, d]`, the DST cells print `13:00-04:00` for a 24h Duration and `03:30` for the gap time, `Period.between` gives `P4Y1D`). **Mismatches in existing cells: 0.**

The fixes were in my own new cells, made before publishing:

- 10/06 `FibVersions`: my first draft said `fib(93)` fits in a `long` and that `addExact` would fail on `fib(94)`. A real run showed that `fib(93)` had already wrapped negative, so `addExact` never threw. I rewrote the cell to stop at the first `addExact` overflow. It now prints `fib(92) = 7540113804746346429`, `fib(93) overflows` and the silently wrapped plain-`+` value, and the prose matches.
- 10/05 `OddEvenSemaphores`: I confirmed the "odd=1 even=0 permits left" explanation on a real run.

The re-dump covers 105 cells (102 plus 3 new ones) and confirms the new prose.

## Expected outputs checked by hand (18: 14 existing, 4 new)

I worked each one out from Java semantics before reading the `expect` block, then compared:

`prim-predict` (17/5, `(byte)300 = 44`, `MIN_VALUE - 1` wraps, `'x'+2 = z`), `wrapper-equals`, `pool-predict` (constant folding vs runtime concat, `intern`), `dispatch-quiz` (overloads chosen on the static type, fields hidden), `trace-finally`, `ctor-chain`, `bucket-index` (5/21/37/100 at capacity 16 and 32), `remove-index-value`, `top-k` (ties alphabetical: `is`, `not`), `lru-two`, `init-order`, `gc-eligibility`, `move-zeroes`, `switch-status`, plus the new `top-salaries`, `token-bucket`, `fib-binary-search` and `odd-even-monitor`.

**One was wrong: `switch-status`.** The spec, solution and expect classified HTTP `418` as `"server error"` because of a `default` branch. 418 is a 4xx status, so it is a client error. I fixed the spec, the solution and the expect: 418 is now listed with the client errors, 500/502/503 are server errors, `default` is `"unknown"`, and a `999 unknown` line was added.

## Fact corrections

1. **Constructor first-statement rule** (02/01 two code comments, 02/02 bullet). The text said `super(...)`/`this(...)` "must be the first statement". That has not been true since Java 25: JEP 513 (flexible constructor bodies) is final in 25 and allows statements that do not use `this` before the call. I confirmed this on JDK 26 by validating and computing an argument before `super(d)`. Reworded.
2. **LTS table** (09/01). It said "25 | next LTS". JDK 25 went GA on 16 September 2025 and is the current LTS. Changed to "25 (Sept 2025) | current LTS ...", and added module imports.
3. **Structured concurrency status** (07/06). It said "JEP 453/505, preview through Java 25". JEP 525 is the sixth preview, in JDK 26. Changed to "JEP 453/505/525, still preview in Java 26", and noted the 26 API renames (`Joiner.onTimeout`, `anySuccessfulOrThrow`).

Confirmed correct, no change needed: G1 default since 9 with `MaxGCPauseMillis` 200; ZGC generational opt-in in 21 (JEP 439), default in 23 (JEP 474), non-generational removed in 24 (JEP 490); JEP 491 ended `synchronized` pinning in 24; ScopedValue final in 25 (JEP 506); FFM final in 22 (JEP 454); `ExecutorService` is `AutoCloseable` since 19; UTF-8 default charset since 18; JEP 396 (16) and JEP 403 (17) strong encapsulation; JEP 416 method-handle reflection; `finalize` deprecated for removal; ObjectInputFilter (JEP 290, 9) and filter factories (JEP 415, 17); Integer/Character cache ranges.

## Lessons added or changed

- Added `10-patterns-and-interview-exercises/05-concurrency-coding-drills.md` (1 run cell, 3 exercises: `odd-even-monitor`, `condition-buffer`, `token-bucket`).
- Added `10-patterns-and-interview-exercises/06-stream-and-recursion-drills.md` (2 run cells, 2 exercises: `top-salaries`, `fib-binary-search`).
- Edited 02/01, 02/02, 07/06, 09/01 (facts) and 09/01 `switch-status` (expect fix).

## Verify

Final `npm run verify:content -- java --run-cells`: `48 lessons, 76 exercises, 76 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (before the audit: 46 lessons, 71 exercises).
