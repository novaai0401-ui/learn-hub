# Clean code track: topic checklist (acceptance test)

Sources consulted:
- Google Engineering Practices, code review guide (https://google.github.io/eng-practices/review/)
- SonarSource rule S3776, Cognitive Complexity (https://rules.sonarsource.com/java/tag/brain-overload/RSPEC-3776)
- InterviewStack, clean code and best practices question bank (https://www.interviewstack.io/solutions_architect/categories/question-bank/clean-code-and-best-practices)
- Vitalflux, top interview questions for tech leads and senior developers (https://vitalflux.com/top-10-interview-questions-tech-lead-senior-developers/)
- eokultv, refactoring mistakes interview question (https://interviewquestions.eokultv.com/5242-software-engineer-software-engineer-interview-question-what-mistakes-do-people-make-in-refactoring-strong-vs-weak-answers)
- Kinda Technical, clean code principles that impress interviewers (https://kindatechnical.com/technical-interview-preparation/clean-code-principles-that-impress-interviewers.html)
- The New Stack on Muratori's "Clean Code, Horrible Performance" (https://thenewstack.io/when-clean-code-hampers-application-performance/)

Status legend: Covered = real explanation plus a runnable example or exercise. Lesson = module/lesson under `content/clean-code/`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Definition of clean, cost of change, essential vs accidental complexity | 01/01 | Covered |
| 2 | Naming: intent, scope, units, booleans, noise | 02/01 | Covered |
| 3 | Naming idioms TS, Python, Java; ubiquitous language | 02/02 | Covered |
| 4 | Function size and abstraction levels | 03/01 | Covered |
| 5 | Parameters, flags, CQS, output arguments | 03/02 | Covered |
| 6 | Control flow, nesting, exhaustiveness | 03/03 | Covered |
| 7 | Comments | 04/01 | Covered |
| 8 | Formatting and file layout | 04/02 | Covered |
| 9 | Error handling, Result, cause chains | 05/01 | Covered |
| 10 | Python and Java error idioms | 05/02 | Covered |
| 11 | Boundaries, parse don't validate, wrapping vendors, learning tests | 05/03 | Covered |
| 12 | Objects vs data structures | 06/01 | Covered |
| 13 | Immutability | 06/02 | Covered |
| 14 | Primitive obsession, illegal states | 06/03 | Covered |
| 15 | DRY limits | 07/01 | Covered |
| 16 | KISS and YAGNI limits | 07/02 | Covered |
| 17 | Smell catalogue | 08/01, 08/02 | Covered |
| 18 | Refactoring techniques before and after | 09/01-09/05 | Covered |
| 19 | Test design, doubles | 11/01 | Covered |
| 20 | TDD | 11/02 | Covered |
| 21 | Testable code | 11/03 | Covered |
| 22 | Code review practice | 13/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Hyrum's law, parallel change | 09/01 | Covered |
| 2 | Characterization and approval tests | 10/01 | Covered |
| 3 | Seams, sprout, wrap, extract and override | 10/02 | Covered |
| 4 | Strangler fig, shadow reads, technical debt | 10/03 | Covered |
| 5 | Mutation and property-based testing | 11/01, 11/03 | Covered |
| 6 | Dependency direction, import rules | 12/01 | Covered |
| 7 | Clean architecture and when it is overkill | 12/02 | Covered |
| 8 | Concurrency cleanliness | 12/03 | Covered |
| 9 | Complexity metrics, Goodhart | 13/02 | Covered |
| 10 | ESLint, Prettier, Sonar, ratchets | 13/03 | Covered |
| 11 | Criticisms: performance, deep modules, data-oriented design | 13/04 | Covered |
| 12 | Custom lint rules and ASTs | 08/03 | Covered |

## Top 20 interview questions
All 20 are answered in 14/01, with lesson-level follow-ups: clean code definition; top smells; top refactorings; untested code; regression causes; exceptions vs Result; comments; DRY; YAGNI; objects vs data; immutability; seams; mocks; TDD; coverage; complexity; dependency direction; review; performance; raising team quality.

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Refactor with locked output | 02/01, 03/01, 03/03, 09/02, 09/03, 10/01, 14/03 |
| 2 | Name, comment, width, parameter, magic number detectors | 02/01, 04/01, 04/02, 08/01, 08/02 |
| 3 | Function report and Python AST detector | 08/03 |
| 4 | Golden master equivalence | 09/01, 10/01 |
| 5 | Mini mutation tester | 11/01 |
| 6 | Layer violation checker, cyclomatic counter, lint ratchet | 12/01, 13/02, 13/03 |
| 7 | Bounded parallelism | 12/03 |
| 8 | Live code-review round | 14/03 |

## Auditor additions

Checked against ESLint docs (configuration files, bulk suppressions, migrate to v10, complexity rule), Prettier docs (options, integrating with linters), typescript-eslint docs, JEP 525, SonarQube quality gate docs, and interview lists (dev.to code smell questions, Vitalflux, Kinda Technical, Yogen, Sentry on refactoring).

| # | Item | Kind | Lesson |
|---|---|---|---|
| A1 | God class: detection and incremental fix | Core | 08/01 |
| A2 | Two hats and the boy scout rule | Core | 09/01 |
| A3 | Logging as error design: log once, levels, correlation ids, no secrets | Core | 05/01 |
| A4 | Technical debt quadrant | Senior | 10/03 |
| A5 | ESLint version history, flat config merge order, v10 lookup change | Senior | 13/03 |
| A6 | `defineConfig`, Prettier defaults, why not `eslint-plugin-prettier` | Senior | 13/03 |
| A7 | Bulk suppressions as a built-in ratchet | Senior | 13/03 |
| A8 | Cognitive complexity detail; ESLint `complexity` counting and variants | Senior | 13/02 |
| A9 | Top-20 follow-up: how do you fix a god class? | Top 20 | 08/01 |
| H9 | Flag removal, value record, stream refactor, constructor seam, suppressed exceptions in Java | Hands-on | 03/02, 06/03, 09/05, 10/02, 05/02 |
| H10 | Flat config resolver | Hands-on | 13/03 |
| H11 | Refactor exercises must fail on the unchanged starter | Hands-on | all refactor exercises |
