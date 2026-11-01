# Testing automation track audit (independent, 2026-11-02)

Auditor: independent of the author; the earlier self-audit was not relied on. All 51 lessons were read in full. Section-level evidence is the lesson named in each row.

## Final scores

| Area | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 37 | 37 | 0 | 0 | 100% |
| Senior | 22 | 22 | 0 | 0 | 100% |
| Top-20 | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 21 | 21 | 0 | 0 | 100% |

| Round | Core | Senior | Top-20 | Hands-on |
|---|---|---|---|---|
| 1 (strengthened checklist) | 29/6/2 (78%) | 12/5/5 (55%) | 18/2/0 (90%) | 19/0/2 (90%) |
| 2 (after fill) | 37/0/0 | 22/0/0 | 20/0/0 | 21/0/0 |

Counts are Covered/Partial/Missing. These grades are the auditor's judgement from reading, applied to a checklist the auditor extended.

Verify: 51 lessons, 57 exercises, 57 passed, 0 failed, 0 structural problems, 0 run-cell warnings.

## Core
| # | Lesson | Round 1 | Final |
|---|---|---|---|
| 1 | 01/01 | Covered | Covered |
| 2 | 01/02 | Covered | Covered |
| 3 | 01/03 | Covered | Covered |
| 4 | 01/04 | Covered | Covered |
| 5 | 02/01 | Covered | Covered |
| 6 | 02/02 | Covered | Covered |
| 7 | 02/03 | Covered | Covered |
| 8 | 02/04 | Covered | Covered |
| 9 | 02/05 | Covered | Covered |
| 10 | 03/01 | Covered | Covered |
| 11 | 03/02 | Covered | Covered |
| 12 | 03/03 | Covered | Covered |
| 13 | 03/04 | Covered | Covered |
| 14 | 03/05 | Covered | Covered |
| 15 | 04/01 | Partial | Covered |
| 16 | 05/01 | Covered | Covered |
| 17 | 05/02 | Covered | Covered |
| 18 | 05/03 | Partial | Covered |
| 19 | 05/04 | Covered | Covered |
| 20 | 05/05 | Covered | Covered |
| 21 | 05/06 | Covered | Covered |
| 22 | 05/07 | Covered | Covered |
| 23 | 06/01 | Covered | Covered |
| 24 | 06/02 | Covered | Covered |
| 25 | 06/03 | Covered | Covered |
| 26 | 07/01 | Covered | Covered |
| 27 | 07/03 | Covered | Covered |
| 28 | 08/01 | Partial | Covered |
| 29 | 08/02 | Partial | Covered |
| 30 | 08/03 | Covered | Covered |
| 31 | 08/04 | Covered | Covered |
| 32 | 10/01 | Partial | Covered |
| 33 | 10/02 | Partial | Covered |
| 34 | 11/01 | Covered | Covered |
| 35 | 12/01 | Covered | Covered |
| 36 | 05/02 | Missing | Covered |
| 37 | 02/01 | Missing | Covered |

## Senior
| # | Lesson | Round 1 | Final |
|---|---|---|---|
| 1 | 02/05 | Covered | Covered |
| 2 | 04/02 | Covered | Covered |
| 3 | 04/03 | Covered | Covered |
| 4 | 05/05 | Covered | Covered |
| 5 | 06/02 | Covered | Covered |
| 6 | 07/02 | Partial | Covered |
| 7 | 09/01 | Covered | Covered |
| 8 | 09/02 | Covered | Covered |
| 9 | 09/03 | Partial | Covered |
| 10 | 10/03 | Partial | Covered |
| 11 | 12/02 | Covered | Covered |
| 12 | 12/03 | Covered | Covered |
| 13 | 13/01 | Covered | Covered |
| 14 | 13/02 | Covered | Covered |
| 15 | 14/05 | Covered | Covered |
| 16 | 07/02 | Missing | Covered |
| 17 | 06/02 | Missing | Covered |
| 18 | 12/01 | Missing | Covered |
| 19 | 13/01 | Missing | Covered |
| 20 | 13/01 | Missing | Covered |
| 21 | 10/03 | Partial | Covered |
| 22 | 03/03 | Partial | Covered |

## Top-20
All in 14/01, each now with follow-ups. Q17 and Q19 were Partial in round 1, because of the axe figure and the LHCI claim. The others were Covered through their lessons.

## Hands-on
Items 1 to 19 as listed in the checklist: Covered. Items 20 and 21 were Missing and were added as checked exercises `tags` (09/03) and `drill` (14/02).

## Fact corrections
| Lesson | Was | Now | Source |
|---|---|---|---|
| 08/02 | LHCI assertions use the median run | Default is `optimistic`; `median-run` must be set | LHCI configuration docs |
| 08/01 | "Roughly half" | 57% on average, by issue volume | axe-core README |
| 10/02 | Strict stubs warn on argument mismatch | Throws `PotentialStubbingProblem` | Mockito strictness behaviour (from knowledge, not refetched) |
| 05/03 | Page object field initialisers read `this.page` | Constructor assignment (TS2729 otherwise); fixture missing from its type | TypeScript semantics |
| 05/02 | `await locator.first()` with no action | Real action | Playwright API |
| 04/01, 04/02 | Migration table incomplete; `delay` from MSW root | `msw/utils/delay`, callback signature, event rename, `getResponse`; Node 22.12 | MSW migration guide, package.json |
| 12/01 and lab ci.yml | checkout/setup-node v6, upload v4, download v5; gate described but absent | v7, v7, v7, v8; gate job added | GitHub releases |
| 02/01 | Vague Vitest 5 notes | Exact coverage, `.vitest`, `exact`, `toHaveTextContent` details | Vitest migration guide |
| 10/01 | No version; missing upgrade traps | 6.1.3, Kotlin 2.2, FastCSV, Surefire 3 | Maven Central, JUnit notes |
| 04/02 | Exercise title promised a call log | Title fixed | Lesson text |

## Claims confirmed
MSW 3.0.3 and `onUnhandledFrame`; Vitest 5.0.5; TypeScript 7.0.2; jest-dom 7.0.1; Cypress 16.2.1 and its breaking changes; Testcontainers 2.0.5 and non-generic `PostgreSQLContainer` (read from source); Storybook 10.6.5; Appium 3.9.0; JUnit 6.0 date; `@vitest/browser-playwright` 5.0.5 exporting `playwright`; k6 TypeScript since v0.57, no type checking; Pact 17 `Pact` is PactV4 and `Matchers` is V3; `v1.64.1-noble` image.

## Hand checks
Expected outputs worked by hand: cost, shardfiles, wall, thresh, mask, flakes, affected, cid, canary, grill, accounts, monthend, page, tags, drill. No wrong solution found.

All 50 TS run cells were executed with node and compared with their prose. No mismatch. The Java and Python cells were run by the verifier only.

## Lab
`workbench/testing-lab`: Vitest 6 of 6, `tsc --noEmit` clean, Playwright 2 of 2 (Chromium). No code fix needed; only the action versions in the example workflow changed.

## Lower confidence
- Maestro: JUnit, tags and `--shard-split` come from Maestro docs and a Maestro blog post. `retry`, `runScript`, `-e`, `extendedWaitUntil` and the Java requirement are from prior knowledge, not a fetched page.
- Static fences for Jest, Cypress, Pact, k6, Appium, JUnit, Testcontainers, Tekton and others were not executed.
- Playwright has an undocumented `PWTEST_SHARD_WEIGHTS` variable; the lesson's "splits by count" follows the docs.
