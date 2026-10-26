# Node.js track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/nodejs.md` (23 core + 8 added, 12 senior + 9 added, 20 top questions, 10 hands-on + 10 added). Runtime claims and expected outputs were checked against a real Node v24.13.0 (Windows 11), using scripts in the session scratchpad.

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (31) | 23 Covered, 8 Partial, 0 Missing = 74.2% | 31 Covered, 0 Partial, 0 Missing = **100%** |
| Senior (21) | 13 Covered, 5 Partial, 3 Missing = 61.9% | 21 Covered, 0 Partial, 0 Missing = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (20) | 10 Covered, 0 Partial, 10 Missing = 50.0% | 20 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 23/23, senior 12/12, top-20 20/20 and hands-on 10/10. The author's checklist was accurate but too narrow: the gaps were all in topics it never listed.

Final verify line: `40 lessons, 46 exercises, 46 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (before the audit: 36 lessons, 36 exercises).

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | V8, libuv, bindings | Covered | 01/01 "The layers", fs.readFile trip |
| 2 | thread pool, UV_THREADPOOL_SIZE | Covered | 02/01 "What goes where", "Queue semantics", "Sizing guidance" |
| 3 | event loop phases, nextTick vs microtasks | Covered | 02/02 "One iteration, precisely" (P1, P2, tick confirmed on real Node) |
| 4 | blocking detection | Covered | 02/02 "Measuring blocking", 10/01 "CPU profiling" |
| 5 | CJS vs ESM, require(esm) | Covered | 03/01 all sections |
| 6 | resolution, exports, conditions | Covered | 03/02 "Conditions", resolver cell |
| 7 | package managers, lockfiles, semver | Covered | 03/03 |
| 8 | fs and path | Covered | 04/01 |
| 9 | EventEmitter pitfalls | Covered | 04/02 |
| 10 | Buffers, encodings | Covered | 04/03 |
| 11 | stream types, backpressure, highWaterMark | Covered | 05/01 (default corrected, see facts) |
| 12 | pipeline, Transform, object mode, async iteration | Covered | 05/02, 05/03 "Object mode" |
| 13 | http module, keep-alive, agents | Covered | 06/01 |
| 14 | HTTP/2, fetch/undici | Covered | 06/02, 06/04 |
| 15 | REST design, zod | Covered | 06/03 |
| 16 | Express middleware | Covered | 07/01 |
| 17 | Fastify | Covered | 07/02 |
| 18 | NestJS | Covered | 07/03 |
| 19 | JWT, sessions, OAuth/OIDC | Covered | 08/01 |
| 20 | error handling, exit codes | Covered | 09/01 |
| 21 | config and secrets | Covered | 09/02 |
| 22 | pino, OpenTelemetry | Covered | 09/03 |
| 23 | testing | Covered | 09/04 |
| 24 | (added) `node:` protocol | Covered (R1 Partial: one sentence in 03/02 "From specifier to file") | 01/03 "The node: protocol" |
| 25 | (added) `--env-file` semantics | Covered (R1 Partial: a table row in 01/02 and a line in 09/02) | 01/03 ".env files", parsing table verified on real Node |
| 26 | (added) `--watch` | Covered (R1 Partial: table row only) | 01/03 "--watch" |
| 27 | (added) type stripping | Covered (R1 Partial: table row plus one Q in 01/02) | 01/03 "Running TypeScript" |
| 28 | (added) stream errors, destroy, finished, stream/promises | Covered (R1 Partial: three bullets in 05/02) | 05/03 "Errors and destroy()", teardown model |
| 29 | (added) Web Streams interop | Covered (R1 Partial: one code block in 05/02) | 05/03 "Web Streams interop", desiredSize model |
| 30 | (added) highWaterMark defaults by version/platform | Covered (R1 Partial and wrong: no Windows caveat) | 05/03 "highWaterMark defaults, precisely" |
| 31 | (added) AbortSignal.timeout/any | Covered (R1 Partial: used in 06/02 and 11/01 without semantics) | 10/05 "Deadlines with AbortSignal" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | AsyncLocalStorage | Covered | 02/03 (AsyncContextFrame default in 24 confirmed) |
| 2 | OWASP, prototype pollution | Covered | 08/02 |
| 3 | ReDoS, deps, helmet, rate limiting | Covered | 08/03 |
| 4 | leaks, heap snapshots, GC | Covered | 10/01 |
| 5 | worker_threads vs child_process vs cluster | Covered | 10/02 |
| 6 | graceful shutdown | Covered | 10/03 |
| 7 | horizontal scaling | Covered | 10/04 |
| 8 | BFF | Covered | 11/01 |
| 9 | GraphQL, DataLoader | Covered | 11/02 |
| 10 | Node vs Deno vs Bun | Covered | 11/03 (facts corrected) |
| 11 | undici pooling, timeouts, retries | Covered | 06/02 "fetch and undici", "Retries done right" |
| 12 | dual-package hazard, module-sync | Covered | 03/02 |
| 13 | (added) permission model | Covered (R1 Partial: table row in 01/02, one line in 08/03 and 11/03) | 01/03 "The permission model", verified with a real `--permission` run |
| 14 | (added) test runner coverage | Covered (R1 Partial: flag named once in 09/04) | 09/04 "Coverage and runner controls", verified threshold failure output |
| 15 | (added) single executable applications | Covered (R1 Missing: "SEA" as a word in an 11/03 table cell) | 01/03 "Single executable applications" |
| 16 | (added) diagnostics_channel | Covered (R1 Missing) | 10/05 "diagnostics_channel", model cell matches real event order |
| 17 | (added) perf_hooks ELU | Covered (R1 Covered: 02/02 "Measuring blocking") | 02/02, 10/05 "Event-loop utilisation" |
| 18 | (added) undici pool tuning | Covered (R1 Partial: one `new Agent(...)` line in 06/02) | 06/04 "Tuning undici" |
| 19 | (added) container memory limits | Covered (R1 Partial: 01/02 Q and a 10/01 bullet, no cgroup detection) | 10/05 "Memory limits in containers" |
| 20 | (added) Node-API / native addons | Covered (R1 Missing) | 10/05 "Native addons and Node-API" |
| 21 | (added) HTTP/2 flow control and HPACK | Covered (R1 Partial: conceptual bullets in 06/02) | 06/04 "Flow control", "HPACK" |

Top-20: all Covered in R1 and final. Evidence: Q1-2 02/02 and 12/01 drill; Q3 01/01, 02/01; Q4 02/02; Q5 10/02; Q6 05/01; Q7 05/02, 05/03; Q8 03/01; Q9 03/02; Q10 10/01; Q11 07/01; Q12 09/01; Q13 10/03; Q14 08/01; Q15 08/02, 08/03; Q16 08/02, 08/03; Q17 04/02; Q18 04/03; Q19 10/04; Q20 03/03.

Hands-on
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1-10 | author's tasks | Covered | exercises `ee-snapshot` (04/02), `express-async` (07/01), `bp-max-buffer` (05/01), `pool-dns-starvation` (02/01), `exports-order` (03/02), `shutdown-budget` (10/03), ReDoS run cell (08/03), `jwt-verify` (08/01), `token-bucket` (08/03), `dataloader-order` (11/02) |
| 11 | (added) .env parser | Covered (R1 Missing) | `env-file-parse` (01/03) |
| 12 | (added) permission allow-list | Covered (R1 Missing) | `permission-check` (01/03) |
| 13 | (added) finished() outcomes | Covered (R1 Missing) | `stream-finished` (05/03) |
| 14 | (added) Web/Node stream bridge | Covered (R1 Missing) | `web-node-bridge` (05/03) |
| 15 | (added) HTTP/2 flow control | Covered (R1 Missing) | `h2-flow-control` (06/04) |
| 16 | (added) HPACK eviction | Covered (R1 Missing) | `hpack-eviction` (06/04) |
| 17 | (added) ELU windows | Covered (R1 Missing) | `elu-delta` (10/05) |
| 18 | (added) AbortSignal.any | Covered (R1 Missing) | `abort-any` (10/05) |
| 19 | (added) heap budget | Covered (R1 Missing) | `heap-budget` (10/05) |
| 20 | (added) coverage gate | Covered (R1 Missing) | `coverage-gate` (09/04) |

## Fact corrections

1. **highWaterMark default** (05/01 body and Interview check, 12/01 item 23). The text said "64 KiB for byte streams since Node 22". On real Node 24.13 on Windows, `new Readable().readableHighWaterMark` is 16384. Node's source (`internal/streams/state`) sets `process.platform === 'win32' ? 16 * 1024 : 64 * 1024`. Corrected everywhere to "64 KiB on Linux/macOS since 22, 16 KiB on Windows and before 22".
2. **Deno module support** (11/03). The text said "`npm:` specifiers and `package.json` support since 2.0". `npm:` specifiers date from Deno 1.28 and package.json from 1.31; 2.0 brought full npm/node_modules/workspaces compatibility. Corrected the table and the Interview-check answer.
3. **Bun ownership** (11/03). Confirmed: Anthropic announced the acquisition in early December 2025, and Bun stays MIT-licensed and open. Wording made precise ("Oven, acquired by Anthropic (announced in early December 2025)").
4. **Capacity cell vs prose** (12/03). The prose said only the second case breaks the DB connection budget, but the cell printed `dbOk: false` for both (30 pods x 10 = 300 > 270). Changed `poolPerPod` to 8, so case 1 is 240 (ok) and case 2 is 736 (not ok), which matches the prose.
5. **Permission model version** (01/02 table) now also names the 22.13 backport.

Confirmed as correct (no change needed): require(esm) on by default in 22.12 and 20.19; Express 5.1 as npm `latest` (31 March 2025); AsyncLocalStorage on AsyncContextFrame by default in Node 24; nock 14 intercepts `fetch` (real test: nock 14.0.17 intercepted it, nock 13 did not); pnpm 10 skips dependency lifecycle scripts unless allow-listed; type stripping on by default in 23.6/22.18 (stable in 25.2, backported to 24.12); permission model stable in 23.5; fetch stable in 21; `--env-file` 20.6, `loadEnvFile` 21.7; nextTick-inside-then ordering (P1, P2, tick).

## Expected outputs checked by hand

I worked these out from how the real system behaves, and ran them on real Node where the exercise models Node behaviour. All were correct, so none needed fixing:

`orient-cpu`, `loop-lag`, `pool-dns-starvation`, `cjs-cycle` (real CJS files print the same two lines), `caret-zero` (npm `semver` package agrees), `utf8-chunks` (real TextDecoder gives length 5), `rapid-order` (real Node inside an fs callback prints `S N1 P1 P3 P2 N2 I T`), `token-bucket`, `safe-merge`, `lru-cache`, `shutdown-budget`, `pool-math`, `bff-sequential`, `ws-capacity`, `exit-codes`.

I also hand-checked the new exercises: `h2-flow-control`, `hpack-eviction` (entry sizes 48+54+74+49 = 225), `elu-delta`, `heap-budget` and `abort-any`. `coverage-gate` follows Node's real message format and order (line, branch, function), which I confirmed with a failing `--test-coverage-*` run. I fixed my own first draft of it, which had the order wrong.

## Run-cell output vs prose

I extracted every `run` cell, prepended its lesson's `setup`, ran it with real Node, and compared the output with the surrounding text. That covers all 36 original lessons and the 5 changed or added ones.

- Mismatch fixed: 12/03 capacity (correction 4 above).
- Mismatch fixed in a new lesson before publishing: in 10/05 the diagnostics_channel model skipped `asyncStart`/`asyncEnd` after a rejection. Real Node emits `start, end, error, asyncStart, asyncEnd`, so the model now does too.
- Everything else matched its prose. For example, 01/01 total time is 30, 05/01 shows the same finish time with max buffer 48 vs 80, 06/02 shows the same total time, 08/03 steps roughly double per character, 10/01 SessionEntry grows by about 5,000 per run, 11/02 shows two batched queries, and 03/03 picks 1.9.3 / 1.4.9.

## Lessons added or changed

- Added `01-orientation/03-modern-built-ins-permissions-env-typescript-sea.md` (2 exercises).
- Added `05-streams/03-errors-destroy-stream-promises-and-web-streams.md` (2 exercises).
- Added `06-http-and-apis/04-http2-flow-control-hpack-and-undici-tuning.md` (2 exercises, runnable flow-control and HPACK models).
- Added `10-performance-and-scaling/05-diagnostics-elu-deadlines-memory-limits-and-addons.md` (3 exercises).
- Edited 09/04 (coverage section plus the `coverage-gate` exercise), 05/01, 12/01, 11/03, 12/03 and 01/02 (track map, permission row).

## Checklist additions

See "## Auditor additions" in `audit/topics/nodejs.md`: 8 core, 9 senior and 10 hands-on items, plus 10 further sources.
