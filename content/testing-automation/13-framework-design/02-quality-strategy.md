---
title: Quality strategy for a team
description: Shift left and right, ownership, and rolling out change in an existing organisation.
minutes: 10
objectives:
  - Write a risk-based test strategy
  - Set team ownership of quality
  - Plan a migration without a big bang
---

## Explain it like I'm 10

A quality strategy is a team's plan for keeping software good: testing earlier, watching production, deciding who owns what, and changing an existing organisation step by step. It fits on one page.

It is like a school's plan for safe trips: check plans early, watch the children during the trip, name who is responsible for each group, and bring in new rules gradually instead of all at once.

Tiny example: a new release goes to a small group of users first, as a canary. The old version has 0.4 percent errors and a p95 of 200 milliseconds. If the canary's errors rise by more than half a point, or its p95 goes above 240, the gate rolls it back. Otherwise it is promoted. A slow old test suite is migrated one area at a time.

Words to know:
- Quality strategy: an overall plan for software quality.
- Shift-left: testing earlier in development.
- Shift-right: testing and monitoring in production.
- Ownership: who is responsible for which tests.
- Canary: releasing to a small group first.
- Gate: an automatic go or no-go decision.
- Migration: moving from an old setup to a new one gradually.

## Strategy on a page

For each product area: risk, chosen test levels, owner, and non-functional coverage. Shift **left** (types, lint, unit, contract in PR) and **right** (canary, feature flags, synthetic checks, RUM, error tracking). Pre-production tests cannot find everything, so reduce the blast radius and detect quickly too.

Developers own the tests for what they build, and SDETs or platform engineers own the framework and coach. A separate QA team that "tests later" produces slow, adversarial handoffs.

## Migrating a suite

Do not rewrite. Strangle: new tests in the new tool, migrate the flakiest or most valuable as they are touched, track parity, retire the old job at the end. Selenium to Playwright typically takes this form.

A review checklist: does it fail for the right reason (see it fail first)? Is it independent? Does it have a clear name? Is it at the lowest level possible?

**TDD:** red, green, refactor. Its value is design feedback, and it suits clear logic and bug fixes (write the failing test that reproduces the bug). It's less useful for exploratory UI work.

```ts run
const areas = [
  { name: "payments", likelihood: 3, impact: 5 },
  { name: "profile page", likelihood: 2, impact: 2 },
  { name: "search", likelihood: 4, impact: 3 },
];
for (const a of [...areas].sort((x, y) => y.likelihood * y.impact - x.likelihood * x.impact)) {
  console.log(a.name, a.likelihood * a.impact);
}
```

## Exercise: gate a canary

Roll back if the canary's error rate exceeds baseline by more than 0.5 percentage points, or its p95 is more than 1.2 times the baseline. Print the decision.

```ts exercise id=canary
const base = { err: 0.4, p95: 200 };
const decide = (c: { err: number; p95: number }) => "promote"; // TODO
console.log(decide({ err: 0.5, p95: 210 }));
console.log(decide({ err: 1.2, p95: 210 }));
console.log(decide({ err: 0.5, p95: 260 }));
```

```text expect id=canary
promote
rollback
rollback
```

```ts solution id=canary
const base = { err: 0.4, p95: 200 };
const decide = (c: { err: number; p95: number }) =>
  c.err - base.err > 0.5 || c.p95 > base.p95 * 1.2 ? "rollback" : "promote";
console.log(decide({ err: 0.5, p95: 210 }));
console.log(decide({ err: 1.2, p95: 210 }));
console.log(decide({ err: 0.5, p95: 260 }));
```

## Interview check

**Q: Who owns quality?**
> The team that ships. Specialists build the platform, coach, and handle hard exploratory and non-functional work.

**Q: How would you migrate Selenium to Playwright?**
> Incrementally, starting with new tests and high-value flaky ones, with a parity tracker, never with a freeze for a rewrite.

**Q: What does shift right mean?**
> Validating in production through canaries, flags, monitoring and synthetic checks.

**Q: Is TDD worth it?**
> For logic and bug fixes, yes: a failing test first proves that the test works. I don't insist on it for visual exploration.

**Q: How do you convince leadership to fund test work?**
> With numbers: CI hours wasted, rerun costs, escaped defects, deploy frequency.
