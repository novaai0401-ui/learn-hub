---
title: Rapid-fire drill
description: Short questions to answer in a sentence.
minutes: 18
objectives:
  - Recall key facts quickly
---

## Explain it like I'm 10

This lesson is a fast drill of short questions, each answered in one sentence. It helps the key facts come to mind instantly in an interview. There is also a broken test to fix.

It is like times-table practice. You go fast, again and again, until the answers are automatic.

Tiny example: "getBy or findBy for something that appears later?" findBy, because it waits. "Workers or shards?" Workers are processes on one machine; shards split the suite across machines. "What is a web-first assertion?" One that retries until it passes or times out.

Words to know:
- Rapid-fire: many quick questions answered quickly.
- findBy: a query that waits for an element.
- Worker: a parallel test process.
- Shard: a slice of the suite on its own machine.
- Web-first assertion: a retrying assertion.
- Drill: repeated practice to build speed.

Cover each answer and say yours aloud.

| Question | Answer |
|---|---|
| `toBe` compares with? | `Object.is` |
| Why is `vi.mock` hoisted? | Imports run first |
| Vitest 5 Node minimum? | 22.12 |
| MSW 3 unhandled option? | `onUnhandledFrame` |
| RTL default `waitFor` timeout? | 1000 ms |
| Playwright default `expect` timeout? | 5 s |
| Default test timeout in Playwright? | 30 s |
| `fullyParallel` does what? | Parallelises tests in a file, not just files |
| `storageState` misses? | sessionStorage |
| Most recent route runs? | First |
| Report for merging shards? | `blob` |
| `--ci` in Jest prevents? | Writing new snapshots |
| JUnit 6 baseline? | Java 17 |
| Mockito default mock maker? | Inline |
| Testcontainers 2 artifact prefix? | `testcontainers-` |
| k6 fixed-rate executor? | `constant-arrival-rate` |
| Lab proxy for INP? | Total Blocking Time |
| 401 means? | Not authenticated |
| pytest teardown lives? | After `yield` |
| Appium Android driver? | UiAutomator2 |
| `toEqual` ignores what that `toStrictEqual` checks? | `undefined` properties, sparse arrays, types |
| Vitest 5 `clearMocks` default? | `true` |
| `vi.restoreAllMocks` undoes? | `spyOn` replacements |
| Make `vi.mock` factory reach a local value? | `vi.hoisted` |
| Async fake-timer advance? | `advanceTimersByTimeAsync` |
| Vitest 5 regex text matcher? | `toMatchTextContent` |
| Real-browser Vitest provider package? | `@vitest/browser-playwright` |
| Assert absence in RTL? | `queryBy` |
| Waiting for removal in RTL? | `waitForElementToBeRemoved` |
| Peer dependency since RTL 16? | `@testing-library/dom` |
| Does jsdom do layout? | No |
| MSW network failure helper? | `HttpResponse.error()` |
| MSW 3 `delay` import? | `msw/utils/delay` |
| MSW 3 GraphQL entry? | `graphql.link(url)` |
| Which MSW call removes overrides? | `server.resetHandlers()` |
| Playwright locator on many matches? | Throws (strict mode) |
| Fresh isolation unit per test? | BrowserContext |
| Stable per-worker index? | `parallelIndex` |
| Fail the run on a retried pass? | `failOnFlakyTests` |
| Arm `waitForResponse` when? | Before the action |
| Skip to network from a route? | `route.continue()` |
| Hand on to the next route? | `route.fallback()` |
| Cypress retries what? | Queries and assertions, not actions |
| Cypress 16 replaced `Cypress.env()` with? | `Cypress.expose()` and `cy.env()` |
| Why no `page.route` for an RSC fetch? | It runs on the server |
| Pact's pipeline gate? | `can-i-deploy` |
| Flag for a new pact not failing the provider? | `enablePending` |
| axe coverage per its README? | 57% of issues on average |
| LHCI default aggregation? | `optimistic` |
| Core Web Vitals good limits? | LCP 2.5 s, INP 200 ms, CLS 0.1 |
| k6 failed `check` changes exit code? | No, thresholds do |
| k6 TypeScript type-checks? | No, esbuild strips types |
| Appium 3 session list endpoint? | `GET /appium/sessions` |
| Maestro reuse command? | `runFlow` |
| JUnit 6 CSV parser? | FastCSV |
| Mockito argument mismatch under strict stubs? | `PotentialStubbingProblem` |
| Testcontainers cleanup sidecar? | Ryuk |
| pytest parallel plugin? | `pytest-xdist` |
| `0.995^200`? | About 0.37 |
| Repeats to see a 1% flake at 95%? | About 300 |

```ts run
const deck = ["hoisting", "act", "blob", "storageState"];
const seed = 7;
console.log(deck.map((c, i) => [(i * seed) % deck.length, c] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
```

## Exercise: run the drill

Grade a drill. Each card has an answer and a given reply. Matching ignores case and surrounding spaces. Print `score/total`, then the missed questions, comma-separated, so they can be repeated.

```ts exercise id=drill
const cards = [
  { q: "toBe uses", a: "Object.is", given: " object.is " },
  { q: "LHCI default", a: "optimistic", given: "median" },
  { q: "RTL timeout", a: "1000", given: "1000" },
  { q: "k6 gate", a: "threshold", given: "check" },
];
// TODO
```

```text expect id=drill
2/4
LHCI default,k6 gate
```

```ts solution id=drill
const cards = [
  { q: "toBe uses", a: "Object.is", given: " object.is " },
  { q: "LHCI default", a: "optimistic", given: "median" },
  { q: "RTL timeout", a: "1000", given: "1000" },
  { q: "k6 gate", a: "threshold", given: "check" },
];
const norm = (s: string) => s.trim().toLowerCase();
const missed = cards.filter((c) => norm(c.a) !== norm(c.given));
console.log(`${cards.length - missed.length}/${cards.length}`);
console.log(missed.map((c) => c.q).join(","));
```

## Exercise: fix the failing test

`toBe` should treat `NaN` as equal to `NaN`. Fix `same`.

```ts exercise id=objis
const same = (a: unknown, b: unknown) => a === b; // BUG
console.log(same(NaN, NaN) && !same(0, -0) ? "PASS" : "FAIL");
```

```text expect id=objis
PASS
```

```ts solution id=objis
const same = (a: unknown, b: unknown) => Object.is(a, b);
console.log(same(NaN, NaN) && !same(0, -0) ? "PASS" : "FAIL");
```

## Interview check

**Q: `expect.assertions(2)` does what?**
> Fails the test unless exactly two assertions ran, catching skipped async paths.

**Q: `test.fixme` versus `test.skip`?**
> Both skip. `fixme` declares that it's known broken and should be fixed.

**Q: What's a soft assertion?**
> `expect.soft` records a failure and continues the test.

**Q: What does `webServer.reuseExistingServer` do?**
> Uses a running dev server locally, and starts a fresh one in CI.

**Q: `globalSetup` versus a setup project?**
> Setup projects are preferred, as they appear in reports, get traces and can use fixtures.
