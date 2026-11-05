---
title: Grill-me mock and scenarios
description: A mock with follow-ups, plus team-level scenarios.
minutes: 15
objectives:
  - Hold up under follow-up questions
  - Reason through team-scale quality scenarios
---

## Explain it like I'm 10

This is a practice interview with tough follow-up chains and real-world scenarios, like inheriting a huge untested app or a shared library slowing every team. The aim is to show calm, step-by-step judgment under pressure.

Think of a coach throwing harder and harder balls at you in practice so the real match feels easy.

Tiny example: "You inherit 400,000 lines with no tests and weekly crashes. What first?" A good start: "Find the files that crash and change most, add characterization tests around them, and add monitoring, before any big clean-up."

Words to know:
- **Follow-up chain**: question after question digging deeper into your last answer.
- **Scenario**: a realistic situation to reason through.
- **Shared `common` library**: one library every team depends on, which can block them all.
- **p99**: the time the slowest 1 in 100 requests take.
- **Self-score**: grading your own answers against a checklist.

## Mock: chains of follow-ups

**Q: You said short functions are good. Show me when they aren't.**
> Six one-line functions sharing fields mean jumping everywhere, so an interface as large as the implementation.

**Q: How do you decide then, objectively?**
> I ask whether the piece has a meaningful name, can be understood alone, and hides detail. If not, I leave it in place.

**Q: Your team says tests slow them down.**
> I check which tests: are they coupled to implementation, flaky, or slow? I would measure failure causes, delete brittle ones, and move logic to pure tests.

**Q: The CTO demands 90% coverage in a quarter.**
> I would warn about Goodhart. I propose coverage on changed code, mutation sampling on critical modules, and escaped-defect tracking.

**Q: A senior refuses review comments.**
> Move it to a conversation about outcomes, agree a written standard, and automate. Escalate only for repeated risk.

## Scenario 1: inherited 400k-line app with no tests and weekly incidents

> Stabilise first: observability, incident causes, and CI with a formatter. Map hot spots with churn and complexity. Add characterization tests around the top five. Introduce seams, then strangle the riskiest slice behind a flag. Ratchet new code. Report incident rate and lead time monthly. No big-bang rewrite.

## Scenario 2: a shared `common` library blocks all teams

> It has low cohesion and every team must coordinate. Split it by concern, move domain code back to owners, allow duplication across team boundaries, and keep only stable utilities with versioning.

## Scenario 3: a hot path was refactored and p99 doubled

> Roll back or flag off. Profile before and after. Likely allocation per request or lost caching. Contain a tuned implementation behind the clean interface, comment the reason, and add a performance test.

```typescript run
type Plan = { step: string; weeks: number };
const plan: Plan[] = [
  { step: "observe", weeks: 2 }, { step: "pin hot spots", weeks: 4 },
  { step: "seams", weeks: 4 }, { step: "strangle one slice", weeks: 6 },
];
let week = 0;
console.log(plan.map((p) => `w${(week += p.weeks)}: ${p.step}`).join("\n"));
```

## Exercise: self-score

Each of 5 answers is scored 0 to 2 (position, reason, limit). Print average and `ready` when at least 1.5.

```typescript exercise id=ready
const scores = [2, 2, 1, 2, 1];
function verdict(s: number[]): string { return ""; } // TODO: "1.60 ready" or "x.xx practise"
console.log(verdict(scores), verdict([1, 1]));
```

```text expect id=ready
1.60 ready 1.00 practise
```

```typescript solution id=ready
const scores = [2, 2, 1, 2, 1];
function verdict(s: number[]): string {
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return `${avg.toFixed(2)} ${avg >= 1.5 ? "ready" : "practise"}`;
}
console.log(verdict(scores), verdict([1, 1]));
```

## Interview check

**Q: First 30 days on a messy codebase?**
> Read, measure, ship small fixes, build trust, then propose a targeted plan.

**Q: How do you show quality work paid off?**
> Lead time, change failure rate, incidents, and onboarding time in the target area.

**Q: When would you actually rewrite?**
> Small, well-bounded component, tests or contracts exist, and the platform is a dead end.

**Q: One rule you would enforce on all teams?**
> Automated formatting and CI on every change, as it removes noise cheaply.

**Q: What would you never automate?**
> Judgement on design and whether a change should exist.
