# Front-end and automation testing track: topic checklist (acceptance test)

Sources consulted:
- Playwright docs: sharding, authentication (https://playwright.dev/docs/test-sharding, https://playwright.dev/docs/auth)
- Vitest migration guide, Vitest 5 (https://vitest.dev/guide/migration)
- Next.js testing guides, plus the installed 16.4.3 docs (https://nextjs.org/docs/app/guides/testing/vitest)
- MSW quick start and 2.x to 3.x migration (https://mswjs.io/docs/quick-start, https://mswjs.io/docs/migrations/2.x-to-3.x)
- Storybook testing docs (https://storybook.js.org/docs/writing-tests)
- Grafana k6 thresholds (https://grafana.com/docs/k6/latest/using-k6/thresholds/)
- Testcontainers JUnit 5 docs and 2.0.0 release notes (https://java.testcontainers.org/test_framework_integration/junit_5/, https://github.com/testcontainers/testcontainers-java/releases/tag/2.0.0)
- Pact JS consumer docs (https://docs.pact.io/implementation_guides/javascript/docs/consumer)
- Appium 2 to 3 migration (https://appium.io/docs/en/latest/guides/migrating-2-to-3/)
- Maestro first flow (https://docs.maestro.dev/getting-started/writing-your-first-flow)
- Cypress changelog (https://docs.cypress.io/app/references/changelog), pytest changelog (https://docs.pytest.org/en/stable/changelog.html), JUnit 6 release notes (https://docs.junit.org/6.0.0/release-notes/), Mockito Javadoc (https://javadoc.io/doc/org.mockito/mockito-core/latest/org.mockito/org/mockito/Mockito.html)
- Interview lists: GreatFrontEnd (https://www.greatfrontend.com/blog/frontend-testing-interview-questions-for-freshers), TestDino Playwright questions (https://testdino.com/blog/playwright-interview-questions-answers-2026), Guru99 SDET (https://www.guru99.com/sdet-interview-questions.html), PracHub QA and SDET guide (https://prachub.com/resources/qa-and-sdet-interview-guide-2026-test-strategy-automation-flaky-tests-and-debugging)
- npm registry versions read on 2026-11-01

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/testing-automation/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Purpose of tests, pyramid, trophy, ice-cream cone | 01/01 | Covered |
| 2 | Runner internals: collect and run, hooks, false passes | 01/02 | Covered |
| 3 | Test doubles | 01/03 | Covered |
| 4 | Determinism, AAA, boundary values, property tests | 01/04 | Covered |
| 5 | Vitest setup, config, CI, Vitest 5 changes, Browser Mode | 02/01 | Covered |
| 6 | vi.mock hoisting, spies, fake timers | 02/02 | Covered |
| 7 | Jest setup and comparison, migration | 02/03 | Covered |
| 8 | Snapshots and diffing | 02/04 | Covered |
| 9 | Coverage | 02/05 | Covered |
| 10 | RTL setup, query priority, variants | 03/01 | Covered |
| 11 | Roles and accessible names | 03/02 | Covered |
| 12 | waitFor, findBy, act | 03/03 | Covered |
| 13 | user-event versus fireEvent | 03/04 | Covered |
| 14 | Providers, renderHook, reducers, error boundaries | 03/05 | Covered |
| 15 | MSW setup, overrides, 2 to 3 changes | 04/01 | Covered |
| 16 | Playwright setup, architecture, CLI | 05/01 | Covered |
| 17 | Locators, actionability, web-first assertions, soft, steps, tags | 05/02 | Covered |
| 18 | Fixtures and page objects | 05/03 | Covered |
| 19 | Tracing and debugging | 05/04 | Covered |
| 20 | Parallelism and workers | 05/05 | Covered |
| 21 | Auth state | 05/06 | Covered |
| 22 | Network mocking, HAR, clock | 05/07 | Covered |
| 23 | Cypress and comparison | 06/01 | Covered |
| 24 | Next.js components and what cannot be unit tested | 06/02 | Covered |
| 25 | Route handlers and Server Actions | 06/03 | Covered |
| 26 | Supertest | 07/01 | Covered |
| 27 | Postman and Newman | 07/03 | Covered |
| 28 | axe | 08/01 | Covered |
| 29 | Lighthouse CI | 08/02 | Covered |
| 30 | Visual regression | 08/03 | Covered |
| 31 | Storybook | 08/04 | Covered |
| 32 | JUnit 5 and 6 | 10/01 | Covered |
| 33 | Mockito | 10/02 | Covered |
| 34 | pytest | 11/01 | Covered |
| 35 | GitHub Actions pipeline | 12/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Mutation testing | 02/05 | Covered |
| 2 | Request interception internals | 04/02 | Covered |
| 3 | MSW browser worker, GraphQL, stateful handlers, drift | 04/03 | Covered |
| 4 | Sharding, duration balancing | 05/05 | Covered |
| 5 | RSC rendering model, why fetch is invisible to page.route | 06/02 | Covered |
| 6 | Pact flow, states, can-i-deploy | 07/02 | Covered |
| 7 | k6, open and closed models, coordinated omission | 09/01 | Covered |
| 8 | Appium 3 architecture | 09/02 | Covered |
| 9 | Maestro | 09/03 | Covered |
| 10 | Testcontainers lifetimes and 2.x | 10/03 | Covered |
| 11 | Flake measurement, quarantine, retries | 12/02 | Covered |
| 12 | Test data, environments, selection | 12/03 | Covered |
| 13 | Framework architecture | 13/01 | Covered |
| 14 | Quality strategy, migration, TDD | 13/02 | Covered |
| 15 | Micro-frontend test architecture | 14/05 | Covered |

## Top 20 interview questions
All 20 are answered in 14/01, with detail in the lessons named there.

| # | Question | Lesson |
|---|---|---|
| 1 | Test pyramid | 01/01 |
| 2 | Unit, integration, E2E | 01/01 |
| 3 | Mock, stub, spy, fake | 01/03 |
| 4 | What makes RTL different | 03/01 |
| 5 | getBy, queryBy, findBy | 03/01 |
| 6 | The act warning | 03/03 |
| 7 | fireEvent or user-event | 03/04 |
| 8 | Why MSW | 04/01 |
| 9 | Vitest or Jest | 02/03 |
| 10 | Playwright or Cypress | 06/01 |
| 11 | Auto-waiting | 05/02 |
| 12 | Auth in E2E | 05/06 |
| 13 | Parallel-safe E2E | 05/05 |
| 14 | Flaky tests | 12/02, 14/03 |
| 15 | Server Components | 06/02 |
| 16 | Contract testing | 07/02 |
| 17 | Accessibility testing | 08/01 |
| 18 | Visual regression | 08/03 |
| 19 | Performance testing | 09/01, 08/02 |
| 20 | CI pipeline design | 12/01 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Mini runner and recursive equality | 01/02 |
| 2 | Spy from scratch, fix a leaking spy | 01/03 |
| 3 | Fake clock, fix debounce | 02/02 |
| 4 | Snapshot differ and store | 02/04 |
| 5 | Mini mutation tester | 02/05 |
| 6 | DOM query by role over a fake tree | 03/02 |
| 7 | wait-for retry | 03/03 |
| 8 | Request interceptor | 04/02 |
| 9 | Fixture resolver and cycle check | 05/03 |
| 10 | Duration-balanced shards | 05/05 |
| 11 | Pact shape matcher, can-i-deploy | 07/02 |
| 12 | Pixel diff with masks | 08/03 |
| 13 | Load test simulator, threshold evaluator | 09/01 |
| 14 | JUnit-style engine in Java | 10/01 |
| 15 | pytest-style fixture engine | 11/01 |
| 16 | Flake detector from run records | 12/02 |
| 17 | Fix-the-failing-test exercises (17) | 01/02, 01/03, 02/02, 03/02, 03/03, 03/05, 04/01, 05/02, 05/07, 06/01, 07/01, 10/01, 13/01, 14/02, 14/03 |
| 18 | Debug-this-flaky-test rounds | 14/03 |
| 19 | Real app with Vitest, RTL, MSW, Playwright, CI | `workbench/testing-lab/` |

## Auditor additions
Added by the independent audit on 2026-11-02, from a check against the Playwright, Pact and LHCI docs and the TestDino, SoftwareTestPilot and PactFlow pages. Numbering continues the tables above.

| Area | # | Topic or task | Lesson |
|---|---|---|---|
| Core | 36 | iframes, dialogs, popups, downloads, uploads, shadow DOM | 05/02 |
| Core | 37 | Vitest projects and browser provider config | 02/01 |
| Senior | 16 | Consumer version selectors, pending and WIP pacts, bi-directional contracts | 07/02 |
| Senior | 17 | Hydration testing | 06/02 |
| Senior | 18 | Tekton, Harness and OpenShift pipelines (target JD) | 12/01 |
| Senior | 19 | AI-assisted testing and its limits | 13/01 |
| Senior | 20 | Reporting: JUnit XML, Allure, traces | 13/01 |
| Senior | 21 | Testcontainers reuse and Docker-less CI | 10/03 |
| Senior | 22 | IS_REACT_ACT_ENVIRONMENT | 03/03 |
| Hands-on | 20 | Maestro tag selection | 09/03 |
| Hands-on | 21 | Drill grader | 14/02 |
