---
title: Why we test, and the shape of a test suite
description: Confidence per unit of cost, the pyramid, the trophy, and how to choose a test level.
minutes: 12
objectives:
  - Define the job of a test suite as fast, trustworthy feedback
  - Compare the test pyramid and the testing trophy
  - Choose the cheapest level that can catch a given bug
---

## What a test is for

A test is an automated claim about behaviour. Its value is the **confidence** it gives you to change code, and its cost
is writing time, run time, flake and maintenance. A test that never fails, or fails when nothing is wrong, has negative
value: it costs time and teaches nothing.

A good suite gives four things, and they trade off against each other:

| Property | Meaning | Hurt by |
|---|---|---|
| Fidelity | A pass means real users are fine | Too much mocking |
| Speed | Feedback in seconds or minutes | Too many browsers |
| Determinism | Same code, same result | Time, order, network, shared data |
| Refactor resistance | Fails on behaviour, not on structure | Testing internals |

## The shapes

| Level | Example tool | Scope | Speed |
|---|---|---|---|
| Static | TypeScript, ESLint | Whole program, no execution | Fastest |
| Unit | Vitest, JUnit, pytest | One function or class | Milliseconds |
| Integration | RTL + MSW, Supertest, Testcontainers | Several real parts | Tens of milliseconds to seconds |
| Contract | Pact | One consumer/provider boundary | Seconds |
| End-to-end | Playwright, Cypress, Appium | The real system | Seconds to minutes |

**The pyramid** (Mike Cohn) says many unit tests, fewer integration, few end-to-end, because cost climbs as you go up.
**The testing trophy** (Kent C. Dodds) puts static checks at the base and makes *integration* the biggest band, because a
component test with real children and a mocked network catches most UI bugs and survives refactors. They do not really
disagree: both say "buy the most confidence per unit of cost". Logic-heavy services stay pyramid shaped. UI code, where
the bugs live between the pieces, leans towards the trophy.

An **ice-cream cone** (mostly manual and end-to-end) is the anti-pattern: slow, flaky, and the people who own it stop
believing it.

## Choosing a level

The rule: **test at the lowest level that can actually see the bug.** A date-parsing edge case needs a unit test. A
button that is disabled at the wrong time needs a component test. A cookie that does not survive a redirect needs a
browser.

```ts run
type Bug = { name: string; needs: string[] };
const levels = [
  { level: "unit", sees: ["logic"] },
  { level: "component", sees: ["logic", "dom", "state"] },
  { level: "api-integration", sees: ["logic", "http", "db"] },
  { level: "e2e", sees: ["logic", "dom", "state", "http", "db", "browser", "cookies"] },
];
const bugs: Bug[] = [
  { name: "rounding in tax()", needs: ["logic"] },
  { name: "button stays disabled", needs: ["dom", "state"] },
  { name: "unique index missing", needs: ["http", "db"] },
  { name: "cookie lost on redirect", needs: ["browser", "cookies"] },
];
for (const b of bugs) {
  const hit = levels.find((l) => b.needs.every((n) => l.sees.includes(n)));
  console.log(`${b.name} -> ${hit?.level}`);
}
```

## Exercise: what does the suite cost?

CI runs every test once per pull request. Given level counts and per-test seconds, print each level's total seconds and
then the overall total, one per line as `level total`, finishing with `total N`.

```ts exercise id=cost
const suite = [
  { level: "unit", count: 2000, secs: 0.005 },
  { level: "component", count: 300, secs: 0.1 },
  { level: "e2e", count: 40, secs: 15 },
];
// TODO: print each level and the sum
```

```text expect id=cost
unit 10
component 30
e2e 600
total 640
```

```ts solution id=cost
const suite = [
  { level: "unit", count: 2000, secs: 0.005 },
  { level: "component", count: 300, secs: 0.1 },
  { level: "e2e", count: 40, secs: 15 },
];
let total = 0;
for (const s of suite) {
  const t = Math.round(s.count * s.secs);
  total += t;
  console.log(`${s.level} ${t}`);
}
console.log(`total ${total}`);
```

Notice that 40 tests cost 60 times what 2000 tests cost. That is the whole argument of the pyramid in three lines.

## Interview check

**Q: Pyramid or trophy?**
> Neither is a law. Both optimise confidence per unit of cost. I start from where bugs actually occur: in a UI, integration tests with a mocked network give the best ratio; in a calculation engine, unit tests do. I check the choice against escaped defects, not against a diagram.

**Q: What is an ice-cream cone and how do you get out of one?**
> A suite dominated by manual and end-to-end tests. Classify end-to-end tests by what they actually prove, push each behaviour down to the lowest level that can see it, delete the duplicates, and keep a thin set of critical journeys.

**Q: Is 100% coverage a sensible target?**
> No. Coverage shows what was executed, not what was asserted. It is useful for finding untested code, and harmful as a target because people write assertion-free tests to reach it.

**Q: What makes a test valuable?**
> It fails when behaviour breaks, passes when only structure changes, runs fast, and gives the same answer every time. Refactor resistance is the property most often missing.

**Q: How do you decide what not to test?**
> By risk: likelihood of breaking multiplied by impact. Trivial pass-through code, framework behaviour and third-party libraries get nothing. Payments, auth and data migrations get several levels.
