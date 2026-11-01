# Testing fundamentals track audit (independent)

Independent audit, 2026-11-02. It replaces the author's self-audit. All 50 original lessons were read in full, then the 4 new ones written and re-read. Grades are this auditor's reading of the lesson text.

## Final scores

| Area | Items | Covered / Partial / Missing | Round 1 | Round 2 (final) |
|---|---|---|---|---|
| Core | 27 | 27 / 0 / 0 | 23/2/2 = 85.2% | 100% |
| Senior | 20 | 20 / 0 / 0 | 10/6/4 = 50.0% | 100% |
| Top 20 + 3 | 23 | 23 / 0 / 0 | 0/20/3 = 0.0% | 100% |
| Hands-on | 15 | 15 / 0 / 0 | 11/0/4 = 73.3% | 100% |

Two rounds: grade and fill, then re-grade. Top-20 round 1 was Partial throughout because answers had no follow-up depth.

## Verification

`npm run verify:content -- testing-fundamentals --run-cells`: 54 lessons, 62 exercises, 62 passed, 0 failed, 0 structural problems, 0 run-cell warnings. No build and no commit.

All 61 TypeScript and Python run cells were executed from a scratch script and outputs read against prose, including the four new lessons. The Java cell in 09/02 was read, not run. No prose mismatch beyond those listed below.

Exercises worked by hand: rank, pairs, bva, trans, shrink, rle, roi, score, rate, ci, tia, dens, ledger, diff, roll, bowl. All correct.

## Fact corrections

| Lesson | Was | Now | Source |
|---|---|---|---|
| 04/05 | QuickCheck by Hughes and Arts | Claessen and Hughes, ICFP 2000 | Author knowledge; well established, not fetched |
| 02/03 | `PactV3` object-style interaction | `Pact` V4 builder | pact-js docs/consumer.md |
| 04/04 | `@xstate/graph` package | `xstate/graph`; `@xstate/test` folded in | stately.ai docs, xstate release notes |
| 04/04 | "Four valid paths" | Four valid transitions | Own check |
| 03/01 | CI needs `allowOnly: false` | Default is `!process.env.CI` | Vitest CLI docs |
| 11/01 | `--sequence.shuffle` | `--sequence.shuffle.tests`, plus `--repeats` | Vitest CLI docs |
| 12/02 | YAML lacked `runs-on`; `--reporter=junit` without output | blob reporter, upload, `--merge-reports` | Vitest performance guide |
| 12/02 | Implied duration awareness | `--shard` splits files evenly | Vitest performance guide |
| 06/02 | Stated bubble versus quicksort as fact | Softened; primary comic text unreadable | cleancoder.com posts |
| 11/01 | 16% attributed to the 2016 post | 1.5% and 84% from the post; 16% flagged | Micco post excerpt, GTAC talk |
| 06/06 | Thin Nagappan and Fucci summaries | Teams, sample sizes, subjective time, sequencing result | Abstracts |
| 12/03 | Four DORA metrics | Rework rate added | cd.foundation; secondary sources |
| 08/03 | `cells` exercise unsolvable from its own starter (pretty JSON expected, compact printed) | Compact in expect and solution | Bug |
| 09/02 | One parallel property | Strategies, exclusive resources, Surefire note | cucumber-jvm README |
| 10/04 | Plugin versions unstated | 1.2.3 needs PIT 1.19.4+; goes on PIT classpath | pitest-junit5-plugin README |
| 03/02 | `-0` output unexplained | Explained | Own run |

Confirmed unchanged: Nagappan 40-90% and 15-35%; Inozemtseva and Holmes low to moderate; Just 73%; Listfield 0.5/1.6/14%; TPP list; pytest-bdd 9.x, Python 3.10+; Hypothesis defaults; fast-check API; Cucumber `@Suite` wiring.

## Not fully verified

- Google blog bodies did not load through fetch; figures come from search excerpts of those posts.
- `MockitoExtension` strict stubs: the javadoc page did not load, so this is from knowledge. Mockito 5 inline default and the Java 21 warning came from secondary sources.
- Pact pending, WIP and CLI flags come from docs excerpts and partly third-party pages; 02/04 tells readers to check `--help`.
- Coordinated omission attribution and the Scenario 4 micro-frontend advice in 13/04 are from knowledge.
- Static fences were not executed.
- Interview question sources were blogs and job sites, directional only. No source addressed contract testing as a question.

## Core

| Item | Evidence | R1 | Final |
|---|---|---|---|
| Why test, sampling, limits | 01/01 | Covered | Covered |
| Error/fault/failure, oracle, principles | 01/02 | Covered | Covered |
| Pyramid, cone, sizes | 02/01 | Covered | Covered |
| Trophy, honeycomb | 02/02 | Covered | Covered |
| Type catalogue | 02/03 | Covered | Covered |
| Runner mechanics | 03/01 | Covered | Covered |
| Assertions, equality | 03/02 | Covered | Covered |
| AAA, naming, FIRST | 04/01 | Covered | Covered |
| Partitions, boundaries | 04/02 | Covered | Covered |
| Decision tables, pairwise | 04/03 | Covered | Covered |
| State transition | 04/04 | Covered | Covered |
| Property-based, shrinking | 04/05 | Partial | Covered |
| Five doubles | 05/01 | Covered | Covered |
| Double internals, fake timers | 05/02 | Covered | Covered |
| Misuse of doubles | 05/03 | Covered | Covered |
| Classicist, mockist | 05/04 | Covered | Covered |
| Red-green-refactor | 06/01 | Covered | Covered |
| BDD origin, practices | 07/01 | Covered | Covered |
| Three Amigos, example mapping | 07/02 | Covered | Covered |
| TDD, BDD, ATDD | 07/03 | Covered | Covered |
| Gherkin | 08/01, 08/02 | Covered | Covered |
| Coverage kinds, limits | 10/01, 10/02 | Covered | Covered |
| Mutation testing | 10/03, 10/04 | Covered | Covered |
| Flaky tests | 11/01, 11/02 | Partial | Covered |
| Test data | 11/03 | Covered | Covered |
| Async, concurrency [added] | 04/06 | Missing | Covered |
| Non-functional [added] | 02/05 | Missing | Covered |

## Senior

| Item | Evidence | R1 | Final |
|---|---|---|---|
| TPP, green strategies | 06/02 | Covered | Covered |
| Outside-in, double loop | 06/05 | Covered | Covered |
| When TDD fails, evidence | 06/06 | Partial | Covered |
| Consumer-driven contracts | 02/03, 02/04 | Partial | Covered |
| Stateful, fuzzing | 04/04, 04/05 | Covered | Covered |
| Cucumber JS | 09/01 | Covered | Covered |
| Cucumber Java | 09/02 | Partial | Covered |
| pytest-bdd, behave | 09/03 | Covered | Covered |
| Living documentation | 09/04 | Covered | Covered |
| BDD anti-patterns | 09/05 | Covered | Covered |
| MC/DC, V8, diff coverage | 10/01, 10/02 | Covered | Covered |
| Stryker, PIT | 10/03, 10/04 | Partial | Covered |
| Strategy, risk, quadrants | 12/01 | Covered | Covered |
| CI, sharding, TIA, gates | 12/02 | Partial | Covered |
| Metrics, DORA, DRE | 12/03 | Partial | Covered |
| Shift-left, shift-right | 12/04 | Covered | Covered |
| Pact lifecycle [added] | 02/04 | Missing | Covered |
| Coordinated omission [added] | 02/05 | Missing | Covered |
| AI-generated tests [added] | 12/05 | Missing | Covered |
| Parallel BDD [added] | 09/02 | Missing | Covered |

## Top 20 per question

| # | Question | Answer + follow-ups | Deep lesson | R1 | Final |
|---|---|---|---|---|---|
| 1 | Explain the test pyramid. Is it still valid? | 13/01 Q1 (3 follow-ups) | 02-test-shapes/02-trophy-and-honeycomb | Partial | Covered |
| 2 | Unit versus integration versus end-to-end? | 13/01 Q2 (3 follow-ups) | 02-test-shapes/01-pyramid | Partial | Covered |
| 3 | Mock, stub, spy, fake, dummy? | 13/01 Q3 (3 follow-ups) | 05-test-doubles/01-taxonomy | Partial | Covered |
| 4 | When is mocking harmful? | 13/01 Q4 (3 follow-ups) | 05-test-doubles/03-misuse | Partial | Covered |
| 5 | Classicist versus mockist? | 13/01 Q5 (3 follow-ups) | 05-test-doubles/04-classicist-vs-mockist | Partial | Covered |
| 6 | Explain TDD and why seeing red matters. | 13/01 Q6 (3 follow-ups) | 06-tdd/01-red-green-refactor | Partial | Covered |
| 7 | Outside-in or inside-out? | 13/01 Q7 (3 follow-ups) | 06-tdd/05-outside-in-vs-inside-out | Partial | Covered |
| 8 | When does TDD fail? | 13/01 Q8 (3 follow-ups) | 06-tdd/06-when-tdd-fails | Partial | Covered |
| 9 | What is BDD? How is it different from TDD? | 13/01 Q9 (3 follow-ups) | 07-bdd-collaboration/03-tdd-bdd-atdd | Partial | Covered |
| 10 | What makes a good Gherkin scenario? | 13/01 Q10 (3 follow-ups) | 08-gherkin/02-writing-good-scenarios | Partial | Covered |
| 11 | BDD anti-patterns? | 13/01 Q11 (3 follow-ups) | 09-bdd-tooling/05-bdd-anti-patterns | Partial | Covered |
| 12 | Is 100% coverage worthwhile? | 13/01 Q12 (3 follow-ups) | 10-coverage-mutation/02-coverage-limits | Partial | Covered |
| 13 | What is mutation testing? | 13/01 Q13 (3 follow-ups) | 10-coverage-mutation/04-stryker-and-pit | Partial | Covered |
| 14 | How do you handle flaky tests? | 13/01 Q14 (3 follow-ups) | 11-flaky-and-data/01-flaky-causes | Partial | Covered |
| 15 | What test design techniques do you use? | 13/01 Q15 (3 follow-ups) | 04-test-design/02-equivalence-and-boundaries | Partial | Covered |
| 16 | What is property-based testing? | 13/01 Q16 (3 follow-ups) | 04-test-design/05-property-based | Partial | Covered |
| 17 | How do you manage test data? | 13/01 Q17 (3 follow-ups) | 11-flaky-and-data/03-test-data | Partial | Covered |
| 18 | How do you speed up CI? | 13/01 Q18 (3 follow-ups) | 12-team-strategy/02-testing-in-ci | Partial | Covered |
| 19 | How do you measure quality? | 13/01 Q19 (3 follow-ups) | 12-team-strategy/03-quality-metrics | Partial | Covered |
| 20 | Build a test strategy for a new product. | 13/01 Q20 (3 follow-ups) | 13-interview-prep/04-strategy-design-round | Partial | Covered |
| 21 | How would you test across microservices without a shared environment? | 13/01 Q21 (2 follow-ups) | 02-test-shapes/04-contract-testing | Missing | Covered |
| 22 | How do you plan performance testing? | 13/01 Q22 (2 follow-ups) | 02-test-shapes/05-non-functional | Missing | Covered |
| 23 | How do you use AI-generated tests safely? | 13/01 Q23 (2 follow-ups) | 12-team-strategy/05-ai-generated-tests | Missing | Covered |

## Hands-on

| Task | Check | Final |
|---|---|---|
| Mini runner | 03/01 only, timeout | Covered |
| Assert library | 03/02 deep, soft | Covered |
| Spies, mock, timers | 05/02 called, runs | Covered |
| Gherkin parser | 08/03 cells | Covered |
| Step runner | 08/04 snip, hooks | Covered |
| Mutation tester | 10/03 mut, kill | Covered |
| Shrinking generator | 04/05 shrink, rle | Covered |
| Coverage counter | 10/01 cond | Covered |
| Flake detector | 11/02 rate | Covered |
| Katas | 06/03 roman, 06/04 bowl | Covered |
| Strategy round | 13/04 ledger | Covered |
| can-i-deploy [added] | 02/04 deploy | Covered |
| Percentile [added] | 02/05 pctl | Covered |
| Lost update [added] | 04/06 mutex | Covered |
| Weakening flag [added] | 12/05 weaken | Covered |

## Checklist additions

See "Auditor additions" in `audit/topics/testing-fundamentals.md`. New lessons: 02/04, 02/05, 04/06, 12/05. Deepened: 13/01 (table, follow-ups, 3 extras), 13/02 (10 cards), 13/03 (3 chains), 13/04 (scenario 4, whiteboard checks).
