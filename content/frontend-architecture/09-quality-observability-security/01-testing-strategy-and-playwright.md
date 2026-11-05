---
title: Testing strategy, from unit to Playwright
description: Pyramid vs trophy, what each layer should prove, Testing Library principles, Playwright end-to-end tests (locators, auto-waiting, web-first assertions, network mocking, traces, sharding), and managing flakiness at scale.
minutes: 18
objectives:
  - Design a test portfolio for a large front end and justify the balance between layers
  - Write resilient Playwright tests with role-based locators, auto-waiting assertions and network control
  - Detect, quarantine and fix flaky tests using run history
---

## Explain it like I'm 10

A testing strategy decides how many of each kind of test to write and what each must prove. Playwright is a tool that drives a real browser to test the whole app like a user would.

**Picture it:** checking a bicycle. You test each part alone, like the brakes (unit tests). You test parts working together, like gears and chain (integration tests). Then you ride it round the block (end-to-end tests). Rides are slow, so you do fewer, but they catch what part tests miss.

**Tiny example:** a Playwright test clicks the button whose role is "button" and name is "Pay", then waits for "Thank you" to appear. It does not sleep for a fixed 2 seconds; it waits automatically until the text shows. A test that passes 9 times out of 10 is flaky and must be fixed or quarantined.

**Words to know:**
- **Unit / integration / end-to-end test**: one piece / pieces together / the whole app.
- **Test pyramid / trophy**: many unit tests / more weight on integration tests.
- **Testing Library**: tools encouraging tests that use the page like a user.
- **Locator**: Playwright's way to find elements, ideally by role and name.
- **Auto-waiting**: waiting until an element is ready before acting.
- **Flaky test**: passes and fails without code changes.
- **Sharding**: splitting tests across machines.

## Shapes and what each layer proves

- **Pyramid** (many unit, some integration, few e2e): cheap fast feedback, from back-end tradition.
- **Testing trophy** (Kent C. Dodds): static analysis at the base, then unit, with the **largest** share in **integration** tests (components rendered with real children, mocked network), and a few e2e. Rationale: confidence per cost is highest where tests resemble how users use the software.

| Layer | Proves | Tools | Speed |
|---|---|---|---|
| Static | types, lint rules, a11y lint | TypeScript, ESLint | instant |
| Unit | pure logic: reducers, formatters, hooks | Vitest / Jest | ms |
| Integration (component) | a feature works through its UI with network mocked at the HTTP layer | Testing Library + MSW; Vitest browser mode or Playwright component testing | 10s of ms |
| Contract | provider and consumer agree on API/event shapes | Pact, JSON Schema, OpenAPI checks | fast |
| E2E | critical journeys work in a real browser against a deployed stack | Playwright | seconds |
| Visual | pixels did not change unexpectedly | Playwright screenshots, Chromatic, Percy | seconds |

Testing Library's principle: query the way users perceive the page (`getByRole("button", { name: "Save" })`, `getByLabelText`), not by CSS classes or component internals, so refactors do not break tests and accessibility gets tested for free.

## Playwright

```ts
// checkout.spec.ts (Playwright 1.4x)
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/recommendations", route => route.fulfill({ json: [] }));  // isolate a flaky dependency
});

test("guest can pay with a card", async ({ page }) => {
  await page.goto("/product/42");
  await page.getByRole("button", { name: "Add to cart" }).click();      // auto-waits for visible, enabled, stable
  await page.getByRole("link", { name: "Cart (1)" }).click();
  await page.getByLabel("Email").fill("guest@example.test");
  await page.getByRole("button", { name: "Pay" }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();  // web-first: retries until timeout
  await expect(page).toHaveURL(/\/orders\/\d+/);
});
```

```ts
// playwright.config.ts
export default defineConfig({
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: { baseURL: process.env.BASE_URL, trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },                       // logs in once, saves storageState
    { name: "chromium", use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/user.json" }, dependencies: ["setup"] },
    { name: "mobile-safari", use: { ...devices["iPhone 15"] }, dependencies: ["setup"] },
  ],
});
// CI: npx playwright test --shard=1/4  (merge reports with `npx playwright merge-reports`)
```

Why Playwright over older tools for large suites: out-of-process control of Chromium, Firefox and WebKit, auto-waiting actions, web-first assertions, isolated browser contexts per test (fast, parallel), network interception, trace viewer with DOM snapshots, and sharding.

Rules that keep e2e suites healthy: test **journeys**, not every permutation (permutations belong in integration tests); seed data through APIs, not the UI; no `waitForTimeout`; one logged-in state reused via `storageState`; run against a deployed environment as a post-deploy gate and as synthetic monitoring.

## Flakiness

A flaky test passes and fails on the same code. Causes: timing assumptions, shared state between tests, order dependence, real third-party services, animations, time zones and dates, test data collisions in parallel runs.

```js run
// Flake detection from CI history: same commit, different outcomes => flaky.
const history = [
  { test: "cart adds item", sha: "a1", pass: true }, { test: "cart adds item", sha: "a1", pass: false },
  { test: "cart adds item", sha: "b2", pass: true },
  { test: "login works", sha: "a1", pass: true }, { test: "login works", sha: "b2", pass: true },
  { test: "search filters", sha: "a1", pass: false }, { test: "search filters", sha: "b2", pass: false },
  { test: "pay with card", sha: "b2", pass: true }, { test: "pay with card", sha: "b2", pass: false }, { test: "pay with card", sha: "b2", pass: true },
];
const byTest = {};
for (const r of history) ((byTest[r.test] ??= {})[r.sha] ??= []).push(r.pass);
for (const [test, shas] of Object.entries(byTest)) {
  const runs = Object.values(shas).flat();
  const flakyShas = Object.values(shas).filter(o => o.includes(true) && o.includes(false)).length;
  const failRate = runs.filter(p => !p).length / runs.length;
  const verdict = flakyShas ? "FLAKY -> quarantine + ticket" : failRate === 1 ? "broken (consistently failing)" : "healthy";
  console.log(`${test.padEnd(15)} runs ${runs.length}  fail ${(failRate * 100).toFixed(0).padStart(3)}%  ${verdict}`);
}
```

Policy at scale: retries in CI to keep main green, but **report** tests that passed only on retry; auto-quarantine flaky tests (still run, not blocking) with an owner and an SLA to fix; track the flake rate as a DX metric (module 10).

```js exercise id=flaky
// Implement classify(history): return an object test -> "flaky" | "broken" | "healthy".
// flaky: some commit has both a pass and a fail; broken: every run failed; healthy otherwise.
// Note a test that fails on one commit and passes on another (but is consistent per commit) is healthy:
// the code changed.
function classify(history) {
  // TODO
  return {};
}
console.log(classify([
  { test: "a", sha: "1", pass: true }, { test: "a", sha: "1", pass: false },
  { test: "b", sha: "1", pass: false }, { test: "b", sha: "2", pass: false },
  { test: "c", sha: "1", pass: false }, { test: "c", sha: "2", pass: true },
]));
```

```text expect id=flaky
{
  "a": "flaky",
  "b": "broken",
  "c": "healthy"
}
```

```js solution id=flaky
function classify(history) {
  const by = {};
  for (const r of history) ((by[r.test] ??= {})[r.sha] ??= []).push(r.pass);
  const out = {};
  for (const [t, shas] of Object.entries(by)) {
    const outcomes = Object.values(shas);
    if (outcomes.some(o => o.includes(true) && o.includes(false))) out[t] = "flaky";
    else if (outcomes.flat().every(p => !p)) out[t] = "broken";
    else out[t] = "healthy";
  }
  return out;
}
console.log(classify([
  { test: "a", sha: "1", pass: true }, { test: "a", sha: "1", pass: false },
  { test: "b", sha: "1", pass: false }, { test: "b", sha: "2", pass: false },
  { test: "c", sha: "1", pass: false }, { test: "c", sha: "2", pass: true },
]));
```

## Interview check

**Q: Pyramid or trophy for a React application?**
> A trophy-like balance: strong static checks, unit tests for pure logic, most confidence from integration tests that render features with real child components and mock the network with MSW, contract tests at service boundaries, and a small set of Playwright e2e journeys. The goal is confidence per unit of cost and maintenance.

**Q: How do you make Playwright tests resilient?**
> Role- and label-based locators, rely on auto-waiting actions and web-first assertions instead of sleeps, isolate tests with fresh contexts and API-seeded data, mock unstable third parties with `page.route`, reuse auth via `storageState`, and capture traces on retry.

**Q: How do you deal with flaky tests across 30 teams?**
> Measure: detect tests with mixed results on the same commit, report passed-on-retry, auto-quarantine with an owner and fix SLA, publish flake rates per team, and fix root causes (timing, shared data, real network). Retries alone hide the problem.

**Q: What should not be an e2e test?**
> Combinatorial validation rules, every error state of a component, visual details. Those belong in unit, integration or visual tests. E2E tests cover a few business-critical journeys across the real stack.

**Q: Why query by role in tests?**
> Roles and accessible names are what users and assistive technology perceive; tests stay stable across refactors of markup and classes, and they fail when accessibility regresses, such as a button losing its name.
