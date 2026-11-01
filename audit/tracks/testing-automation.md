# Testing automation track audit (2026-11-01)

Auditor: the track's author (self-audit, not independent). All lessons were written in this pass and every run-cell output was read against its prose from a verifier dump.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 35 | 35 | 0 | 0 | 100% |
| Senior | 15 | 15 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 19 | 19 | 0 | 0 | 100% |

Verify: 51 lessons, 55 exercises, 55 passed, 0 failed, 0 structural problems, 0 run-cell warnings.

## Round history

| Round | Finding | Action |
|---|---|---|
| 1 | One exercise failed: `rate<0.01` with 3/200 is a true FAIL, so the written expectation was wrong | Changed the data to 1/200 |
| 1 | MSW 3 differs from common knowledge: `msw/http` imports, `onUnhandledFrame` | Found while building the lab; taught and run with the new API |
| 1 | `msw/graphql` exports only `graphql` and needs the `graphql` package; `HttpResponse` lives in `msw/http` | Confirmed from the installed package, lesson corrected |
| 2 | Checklist strengthened with Vitest Browser Mode, `expect.soft`, `test.step`, tags, Playwright component testing | Added to 02/01 and 05/02 |
| 2 | Three unclear passages and a broken `cy.findByLabelText` line, a stray label, a pointless handler cell | Fixed |
| 3 | Every run-cell output compared with its prose; hand checks of 0.995^200 = 0.367, 149 repeats, shards 70 and 65, thresholds, wall times | No mismatch |

## Executed versus documented only

Really executed here: everything in `workbench/testing-lab` (Vitest 5, RTL, user-event, MSW 3, TypeScript 7, Playwright 1.64.1 with Chromium), and all track cells.

Static fences not executed, taken from official docs or registries: Jest, Cypress, Supertest, Pact, Newman, axe, Lighthouse CI, Storybook, k6, Appium, Maestro, JUnit, Mockito, Testcontainers, pytest, GitHub Actions, Next.js examples, MSW GraphQL and browser snippets.

## Lower-confidence facts

- Maestro CLI install, `--format junit`, `runFlow`: the page fetched covered Studio only, so these come from prior knowledge.
- k6 running TypeScript directly: not on the page fetched.
- "Roughly half" of accessibility issues found automatically: from memory of Deque's figure, stated loosely.
- JUnit latest 6.x: sources disagreed (6.1.x to 6.2 development), so the lesson names no exact version.
- `@vitest/browser-playwright` provider name: inferred from the naming of the webdriverio provider.
- PostgreSQLContainer in the 2.x package: non-generic form inferred from release notes, not compiled.
