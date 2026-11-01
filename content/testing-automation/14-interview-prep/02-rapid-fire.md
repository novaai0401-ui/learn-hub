---
title: Rapid-fire drill
description: Short questions to answer in a sentence.
minutes: 10
objectives:
  - Recall key facts quickly
---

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

```ts run
const deck = ["hoisting", "act", "blob", "storageState"];
const seed = 7;
console.log(deck.map((c, i) => [(i * seed) % deck.length, c] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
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
