---
title: Code review culture and engineering standards
description: What reviews are for, keeping them fast and kind, and setting standards that are automated rather than argued about.
minutes: 13
objectives:
  - State the goals of code review and the behaviors that make it healthy
  - Measure review health with PR size and turnaround
  - Introduce engineering standards through automation and a paved road
---

## Explain it like I'm 10

Code review is when teammates read each other's changes before they are merged. It catches bugs, but just as importantly it spreads knowledge. Standards are the shared rules about how code should look and behave.

**Picture it:** before handing in a group project, a classmate reads your page and points out a spelling mistake and a confusing sentence. It works best when they reply quickly, are kind, and focus on things that matter. Rules like "use blue ink" should not be argued every time; a stamp that checks ink colour automatically is better.

**Tiny example:** reviews take three days to get a first reply, so work piles up. You measure it, set a goal of one working day, and move style arguments into an automatic formatter.

**Words to know:**
- **Code review**: a teammate reading a change before it is merged.
- **Pull request**: a proposed change waiting for review.
- **Time to first review**: how long until someone responds.
- **Linter / formatter**: tools that automatically check or fix style and simple mistakes.
- **Engineering standards**: agreed rules for code, testing and design.
- **Nit**: a minor, optional review comment.

## What code review is for

In rough order of value: **knowledge sharing**, **design feedback**, **catching defects**, **consistency**. Google's published engineering practices state the standard: approve a change once it definitely improves overall code health, even if it is not perfect. Reviews that chase perfection stall delivery.

Healthy review culture:

- **Small PRs.** Review quality drops sharply with size; aim for a few hundred lines changed at most.
- **Fast first response.** Google's guidance is to respond within one business day at most; many teams target a few hours.
- **Label comments:** `nit:`, `suggestion:`, `question:`, `blocking:`. It removes guessing about what must change.
- **Critique code, not people;** ask questions ("what happens if `items` is empty?") rather than issue verdicts.
- **Automate the boring part:** formatting (Prettier), lint (ESLint), types (tsc), tests and bundle size run in CI before a human looks.
- **Author context:** a PR description with why, how to test, and screenshots for UI.

## Measuring review health

```js run
const prs = [
  { id: 1, lines: 120, hoursToFirstReview: 2 },
  { id: 2, lines: 900, hoursToFirstReview: 30 },
  { id: 3, lines: 60, hoursToFirstReview: 1 },
  { id: 4, lines: 340, hoursToFirstReview: 6 },
  { id: 5, lines: 1500, hoursToFirstReview: 52 },
];
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
console.log(`median first review: ${median(prs.map(p => p.hoursToFirstReview))}h`);
console.log(`large PRs (>400 lines): ${prs.filter(p => p.lines > 400).map(p => p.id).join(",")}`);
```

The two slowest PRs are also the two largest. That correlation is common, and it is the argument for stacked or split PRs.

## Setting engineering standards

A lead sets standards in this order of preference:

1. **Automated and enforced** (lint rules, tsconfig strictness, CI gates, codemods). No debate per PR.
2. **Paved road** (templates, generators, a shared Webpack/Next config package, a design system). The right way is the easy way.
3. **Written guidelines** (a short CONTRIBUTING doc, ADRs) for judgment calls that cannot be automated.
4. **Review comments**, as a last resort and a signal that something above is missing.

Introduce standards like any other change: an RFC, a pilot with one team, autofix for existing violations (or a baseline that only fails new violations), and a clear owner.

## Exercise: review health report

Write `report(prs, maxLines, slaHours)` that prints:

1. `"median: <h>h"`: median of `hoursToFirstReview` (average of the two middle values for even counts)
2. `"over SLA: <n>/<total>"`: PRs whose first review took longer than `slaHours`
3. `"split candidates: <ids>"`: ids with `lines > maxLines`, comma-separated, or `none`

```js exercise id=review-report
function report(prs, maxLines, slaHours) {
  // TODO
}
report([
  { id: 11, lines: 80, hoursToFirstReview: 3 },
  { id: 12, lines: 450, hoursToFirstReview: 26 },
  { id: 13, lines: 200, hoursToFirstReview: 5 },
  { id: 14, lines: 610, hoursToFirstReview: 40 },
], 400, 24);
```

```text expect id=review-report
median: 15.5h
over SLA: 2/4
split candidates: 12,14
```

```js solution id=review-report
function report(prs, maxLines, slaHours) {
  const h = prs.map(p => p.hoursToFirstReview).sort((a, b) => a - b);
  const m = h.length >> 1;
  const median = h.length % 2 ? h[m] : (h[m - 1] + h[m]) / 2;
  console.log(`median: ${median}h`);
  console.log(`over SLA: ${prs.filter(p => p.hoursToFirstReview > slaHours).length}/${prs.length}`);
  const big = prs.filter(p => p.lines > maxLines).map(p => p.id);
  console.log(`split candidates: ${big.length ? big.join(",") : "none"}`);
}
report([
  { id: 11, lines: 80, hoursToFirstReview: 3 },
  { id: 12, lines: 450, hoursToFirstReview: 26 },
  { id: 13, lines: 200, hoursToFirstReview: 5 },
  { id: 14, lines: 610, hoursToFirstReview: 40 },
], 400, 24);
```

## Interview check

**Q: What is the purpose of code review?**
> Primarily knowledge sharing and design feedback, then catching defects and keeping consistency. Its standard should be "does this improve code health", not "is it perfect".

**Q: Reviews are slow on your team. What do you do?**
> Measure (time to first review, PR size), set a team response expectation, push for smaller or stacked PRs, automate style and checks in CI, rotate a reviewer of the day, and make reviewing visible as real work in planning.

**Q: A senior engineer leaves harsh review comments. How do you handle it?**
> Give private feedback with specific examples (SBI), explain the impact on others and on velocity, agree on comment labelling and question-style phrasing, and follow up. If it persists, it is a performance conversation.

**Q: How do you introduce a new standard (say strict TypeScript) across existing code?**
> RFC with the reasoning, pilot on one package, enable it for new code and baseline existing violations, provide codemods or autofix, track the count down over time, and make the CI gate fail only on new violations.

**Q: Why automate standards instead of documenting them?**
> Automation applies consistently, gives instant feedback, and removes personal debate from reviews. Documents are needed only for judgment calls a tool cannot check.
