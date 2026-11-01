# Testing fundamentals track: topic checklist (acceptance test)

Sources consulted:
- Fowler / Vocke, "The Practical Test Pyramid" (https://martinfowler.com/articles/practical-test-pyramid.html)
- Spotify, "Testing of Microservices" (honeycomb) (https://engineering.atspotify.com/2018/01/testing-of-microservices)
- Cucumber docs: Gherkin reference, step definitions, example mapping (https://cucumber.io/docs/gherkin/reference/, https://cucumber.io/docs/cucumber/step-definitions/, https://cucumber.io/blog/bdd/example-mapping-introduction/)
- pytest-bdd docs, 9.x (https://pytest-bdd.readthedocs.io/en/stable/)
- Stryker docs: mutant states and metrics, configuration (https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/, https://stryker-mutator.io/docs/stryker-js/configuration/)
- PIT Maven quickstart (https://pitest.org/quickstart/maven/)
- Robert Martin, "The Transformation Priority Premise" (https://blog.cleancoder.com/uncle-bob/2013/05/27/TheTransformationPriorityPremise.html)
- Google Testing Blog flaky test posts by Micco (2016) and Listfield (2017) (https://testing.googleblog.com/search/label/John%20Micco)
- Interview lists: GreatFrontEnd senior testing questions (https://www.greatfrontend.com/blog/senior-testing-developer-interview-questions-advanced-topics-and-answers), Second Talent unit and integration questions (https://secondtalent.com/?p=31885), Testing Strategy Interview Handbook (https://interview-handbooks.pages.dev/operations/testing/)

Status legend: Covered = real explanation plus a runnable example or exercise. Lesson refs are `<module>/<lesson>` under `content/testing-fundamentals/`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Why test, sampling, limits, when not to test | 01/01 | Covered |
| 2 | Error/fault/failure, oracle, metamorphic testing, seven principles | 01/02 | Covered |
| 3 | Pyramid, ice-cream cone, test sizes | 02/01 | Covered |
| 4 | Trophy, honeycomb, choosing a shape | 02/02 | Covered |
| 5 | Test type catalogue, smoke/sanity/regression, snapshot, exploratory | 02/03 | Covered |
| 6 | Runner mechanics: collection, execution, hooks, async | 03/01 | Covered |
| 7 | Assertions and deep equality | 03/02 | Covered |
| 8 | AAA, naming, FIRST, parametrised tests | 04/01 | Covered |
| 9 | Equivalence partitioning and boundary values | 04/02 | Covered |
| 10 | Decision tables and pairwise | 04/03 | Covered |
| 11 | State transition testing | 04/04 | Covered |
| 12 | Property-based testing and shrinking | 04/05 | Covered |
| 13 | Five test doubles, state vs behaviour verification | 05/01 | Covered |
| 14 | Double internals in JS, Java, Python; fake timers | 05/02 | Covered |
| 15 | Misuse of doubles | 05/03 | Covered |
| 16 | Classicist vs mockist | 05/04 | Covered |
| 17 | Red-green-refactor, test lists, three laws | 06/01 | Covered |
| 18 | BDD origin and three practices | 07/01 | Covered |
| 19 | Three Amigos and example mapping | 07/02 | Covered |
| 20 | TDD vs BDD vs ATDD | 07/03 | Covered |
| 21 | Gherkin and Given-When-Then | 08/01, 08/02 | Covered |
| 22 | Coverage kinds and limits | 10/01, 10/02 | Covered |
| 23 | Mutation testing | 10/03, 10/04 | Covered |
| 24 | Flaky tests | 11/01, 11/02 | Covered |
| 25 | Test data | 11/03 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Transformation priority premise, green strategies | 06/02 | Covered |
| 2 | Outside-in, double loop, walking skeleton | 06/05 | Covered |
| 3 | When TDD fails, evidence, adoption | 06/06 | Covered |
| 4 | Consumer-driven contracts | 02/03 | Covered |
| 5 | Stateful and model-based testing, fuzzing | 04/04, 04/05 | Covered |
| 6 | Cucumber in JS | 09/01 | Covered |
| 7 | Cucumber in Java | 09/02 | Covered |
| 8 | pytest-bdd vs behave | 09/03 | Covered |
| 9 | Living documentation | 09/04 | Covered |
| 10 | BDD anti-patterns and recovery | 09/05 | Covered |
| 11 | MC/DC, V8 vs Istanbul, diff coverage | 10/01, 10/02 | Covered |
| 12 | Stryker, PIT, formulas, equivalent mutants, rollout | 10/03, 10/04 | Covered |
| 13 | Test strategy, risk, quadrants, ownership, ROI | 12/01 | Covered |
| 14 | CI: stages, sharding, test impact analysis, gates | 12/02 | Covered |
| 15 | Quality metrics, DORA, DRE | 12/03 | Covered |
| 16 | Shift-left, shift-right, canary, chaos | 12/04 | Covered |

## Top 20 interview questions
Answers and follow-ups are in 13/01; the per-question table is in `audit/tracks/testing-fundamentals.md`. Items 21 to 23 are auditor additions.

## Hands-on tasks
| # | Task | Lesson | Status |
|---|---|---|---|
| 1 | Mini test runner, only/skip, timeouts | 03/01 | Covered |
| 2 | Assert library, deep equality, soft assertions | 03/02 | Covered |
| 3 | Spies, strict mock, fake timers | 05/02 | Covered |
| 4 | Gherkin parser with pickles | 08/03 | Covered |
| 5 | Step runner, snippets, hooks | 08/04 | Covered |
| 6 | Mutation tester | 10/03 | Covered |
| 7 | Property generator with shrinking | 04/05 | Covered |
| 8 | Coverage counter | 10/01 | Covered |
| 9 | Flake detector | 11/02 | Covered |
| 10 | Roman numerals and bowling katas | 06/03, 06/04 | Covered |
| 11 | Strategy design round | 13/04 | Covered |

## Auditor additions

Independent audit, 2026-11-02. Sources: Pact docs and pact-js consumer guide (docs.pact.io, github.com/pact-foundation/pact-js), Grafana k6 test types (grafana.com/docs/k6/latest/testing-guides/test-types/), cucumber-jvm engine README, qaskills.sh QA lead questions 2026, softwaretestpilot.com senior SDET questions, startup.jobs senior automation questions.

| Area | Item | Lesson | Status |
|---|---|---|---|
| Core 26 | Testing async code, deterministic races, idempotency | 04/06 | Covered |
| Core 27 | Performance types, percentiles, security and accessibility layers | 02/05 | Covered |
| Senior 17 | Pact loop: provider states, broker, can-i-deploy, pending, WIP, bi-directional | 02/04 | Covered |
| Senior 18 | Coordinated omission and load model | 02/05 | Covered |
| Senior 19 | AI-generated tests: failure modes and gates | 12/05 | Covered |
| Senior 20 | Parallel BDD: strategies and exclusive resources | 09/02 | Covered |
| Top 21 to 23 | Contracts, performance planning, AI tests | 13/01 | Covered |
| Hands-on 12 | can-i-deploy matrix check | 02/04 | Covered |
| Hands-on 13 | Nearest-rank percentile | 02/05 | Covered |
| Hands-on 14 | Serialise a lost update | 04/06 | Covered |
| Hands-on 15 | Flag test-weakening commits | 12/05 | Covered |
