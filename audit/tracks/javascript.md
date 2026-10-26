# JavaScript track audit

Auditor: independent pass, 2026-10-26. Checklist: `## JavaScript` in `audit/interview-topics.md` (11 hands-on tasks, plus 4 added from current sources). Runtime claims were checked against a real Node v24 (V8 13.6) on Windows 11, using scripts in the session scratchpad. The four checks are: hands-on coverage, run cells against their prose, expected outputs worked out by hand, and a fact check.

Final verify line: `51 lessons, 106 exercises, 106 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (before the audit: 50 lessons, 100 exercises).

## Hands-on score

| Round | Covered | Partial | Missing | Score |
|---|---|---|---|---|
| Round 1 (11 listed tasks + 4 added = 15) | 11 | 1 | 3 | 11/15 = 73.3% |
| Round 2 (after fills) | 15 | 0 | 0 | 15/15 = **100%** |

Against only the author's 11 listed tasks, round 1 was 8 Covered, 1 Partial, 2 Missing (72.7%). The partial grade was `Promise.race`. The missing grades were `chunk` and `getElementsByClassName`. `promisify`/`sleep` was considered as an added task but was already practised in a run cell (07/01 "promisify"), so it is not counted as a gap.

Sources used for the added tasks: [GreatFrontEnd get-elements-by-class-name](https://www.greatfrontend.com/questions/javascript/get-elements-by-class-name), [Dropbox phone screen report (LeetCode)](https://leetcode.com/discuss/interview-question/427896/Dropbox-or-Phone-Screen-or-Implement-getByClassName-and-getByClassnameHierarchy), [Glassdoor frontend engineer reports](https://static.glassdoor.fr/Interview/frontend-engineer-interview-questions-SRCH_KO0,17_IP5.htm), [ExplainThis handwritten utilities (lodash get, Promise.race)](https://www.explainthis.io/zh-hans/swe/javascript-utility-functions), [GreatFrontEnd expert coding questions (DEV)](https://dev.to/greatfrontend/top-10-expert-crafted-javascript-coding-interview-questions-4gge).

## Per-task grades (final)

| # | Task | R1 | Final | Evidence |
|---|---|---|---|---|
| 1 | debounce / throttle with leading/trailing | Covered | Covered | 03/06 run cells (debounce `leading`, throttle leading+trailing), exercise `debounce-cancel-flush` |
| 2a | Promise.all / allSettled + concurrency limit | Covered | Covered | 10/04 `polyfill-promise-all`, 07/04 `impl-allsettled`, `impl-any`, 10/03 `promise-pool` |
| 2b | Promise.race | Partial (table and usage only) | Covered | 07/04 new exercise `impl-race` (empty input stays pending, plain values) |
| 3 | bind / call / apply polyfills | Covered | Covered | 03/02 `my-bind`, 10/04 `polyfill-bind`, 10/05 `my-apply-new` |
| 4 | deep clone with cycles, Date, Map/Set | Covered | Covered | 10/01 run cell `deepClone` (WeakMap, Map, Set, Date, RegExp, symbols), 09/01 structuredClone cell |
| 5 | curry, compose/pipe, memoize | Covered | Covered | 03/05 `curry-placeholder`, `partial-right`; 09/02 `fp-pipeline`, `pipe-async`; 03/06 `memoize-limited` |
| 6a | flatten recursive and iterative, groupBy | Covered | Covered | 10/01 `flatten` (stack version, depth 20000), 09/05 `impl-groupby` |
| 6b | chunk | Missing | Covered | 05/01 new exercise `chunk` |
| 7 | EventEmitter, pub/sub | Covered | Covered | 10/02 `event-emitter`, 09/03 `pubsub-broker` |
| 8 | LRU cache with Map | Covered | Covered | 10/02 `lru-cache`, `lru-linked-list` |
| 9 | event-loop ordering puzzles | Covered | Covered | 07/03 `predict-order`, 07/06 `node-order` |
| 10a | event delegation | Covered | Covered | 09/04 `event-delegation` |
| 10b | getElementsByClassName / DOM traversal | Missing | Covered | 09/04 new exercise `get-by-class` (all tokens, descendants only, document order, iterative) |
| 11 | retry with backoff + AbortController timeout | Covered | Covered | 10/05 `fetch-retry`, 07/02 `retry-backoff` |
| 12 (added) | lodash `get(obj, path, default)` | Missing | Covered | 09/05 new exercise `get-path` |
| 13 (added) | classnames | Missing | Covered | 10/06 new lesson, exercise `classnames` |
| 14 (added) | implement JSON.stringify | Missing | Covered | 10/06 new lesson, exercise `json-stringify` (toJSON, holes, cycles vs shared refs, BigInt) |

Note: tasks 2, 6 and 10 were split into a/b rows for grading. That gives 17 rows. The score table counts the 11 listed tasks as 11 (a split task is Covered only when both halves are) plus 4 added tasks = 15. In round 1, task 2 was Partial and tasks 6 and 10 were Missing. The 4 added tasks were 1 Covered (promisify) and 3 Missing (get, classnames, stringify). That gives 11 Covered, 1 Partial, 3 Missing.

## Run cells against their prose

All 141 run cells in the original dump were read, along with the 1 new cell (142 total after the audit). Four mismatches were fixed and confirmed in a re-dump:

1. **07/02 "The rules"**: the cell printed `sync: false` for `result instanceof Promise`, which contradicts "an async function always returns a promise". The cause is a realm mismatch: the verifier's vm context receives the host `Promise`, while async functions use the context's own intrinsic. The check now uses `Object.prototype.toString.call(result)`, and the re-dump shows `sync: [object Promise]`.
2. **09/06 prototype pollution**: `delete Object.prototype.isAdmin` printed `after cleanup = true`, so the cleanup claim was false, for the same realm reason. It now deletes from `Object.getPrototypeOf(victim)`, and the re-dump shows `after cleanup = undefined`.
3. **07/06 Node queue model**: the note "(Real Node 24 prints `P1, P2, tick` for this case.)" was wrong for CommonJS. Real Node 24 gives `sync tick P1 P2 tick-from-P1` for a .cjs file and `sync P1 P2 tick tick-from-P1` for a .mjs file, both verified. The note now states both cases. The classic-puzzle comment above it now gives the ESM order as well (`sync, promise, nextTick`, verified). The step-2 sentence about nextTicks queued from microtasks was reworded to match the observed order. The earlier nextTick-vs-promise and `highWaterMark` fixes are unchanged.
4. **03/01 `predict-this`**: the starter comment "(module/function scope here has no object this)" contradicted the solution (`"has-this"`, which the lesson explains afterwards). The comment now poses the question without giving a wrong hint.

## Expected outputs worked out by hand (19)

These are existing exercises: `predict-order` (B E C F G D A), `predict-hoisting`, `predict-this` (values correct, but the comment was misleading, see above), `predict-logical`, `node-order` (also confirmed against real Node inside an I/O callback), `to-number`, `split-bill`, `add-days`, `title-truncate`, `sort-products`, `lru-cache`, `debounce-cancel-flush` (traced timestamps 220/520), `curry-placeholder`. These are the new exercises, whose expected outputs were written by hand before running: `impl-race`, `chunk`, `get-path`, `get-by-class`, `classnames`, `json-stringify` (this one also asserts equality with native `JSON.stringify`). All 19 matched. None encoded wrong behaviour.

## Fact corrections

| Where | Was | Now | Source |
|---|---|---|---|
| 09/05 ES-year table | `Array.fromAsync` listed in ES2024 | moved to ES2026 (shipping since 2024); ES2024 row adds `Atomics.waitAsync` and resizable `ArrayBuffer`; objective now says ES2020 to ES2026 | [OpenReplay: what's new in ES2026](https://blog.openreplay.com/whats-new-ecmascript-2026/) |
| 06/04 Dates | "`Temporal` (now shipping)" | shipping in Firefox 139+ and Chrome 144+, not in Node 24 (`typeof Temporal` is `undefined` on V8 13.6, verified), slated for the 2027 spec edition | same source, plus local Node check |
| 08/02 interop | `require(esm)` in "Node 22+" | unflagged since 22.12 and 20.19, synchronous graphs only | Node release notes (Vite 8 states the same 20.19+/22.12+ floor) |
| 08/05 and 08/02 bundlers | "Vite (Rollup/esbuild)" | Vite 8 (March 2026) uses Rolldown; Rollup plus esbuild before | [Vite 8 announcement](https://vite.dev/blog/announcing-vite8) |

Spot-checked and correct: ES2025 contents (iterator helpers, Set methods, `Promise.try`, all present in Node 24), Maglev since Chrome 117, `UV_THREADPOOL_SIZE` max 1024, the 4 ms nested-timer clamp, `Object.groupBy` in ES2024, `Error` `cause` in ES2022, and `Atomics.wait` being disallowed on the main thread.

## Files changed

`content/javascript/`: 03-functions/01, 05-arrays-and-iteration/01, 06-strings-regex-numbers/04, 07-async/02, 07-async/04, 07-async/06, 08-errors-modules-memory/02, 08-errors-modules-memory/05, 09-patterns-and-modern-js/04, 09-patterns-and-modern-js/05, 09-patterns-and-modern-js/06, and the new lesson 10-interview-implementations/06-classnames-and-json-stringify.md.
