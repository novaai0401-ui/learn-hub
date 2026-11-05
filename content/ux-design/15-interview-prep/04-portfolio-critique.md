---
title: Portfolio and critique rounds
description: Presenting your UX work as an engineer, and critiquing a live product.
minutes: 15
objectives:
  - Structure a case study
  - Run an app critique out loud
---

## Explain it like I'm 10

In a portfolio round, you present UX work you did as an engineer: the problem, your role, choices, and results. In a critique round, you review a live product out loud and suggest improvements with reasons.

It is like show-and-tell at school, then being a fair judge at a science fair. First you explain your own project clearly. Then you look at someone else's and say what works, what does not, and why, kindly and with evidence.

Tiny example: portfolio, "Checkout errors were high. I added inline validation and kept typed data. Errors dropped from 18 to 7 percent." Critique, "The search button has low contrast, so people may miss it; I would raise it to at least 4.5 to 1."

Words to know:
- Portfolio: a collection of your past work.
- Case study: a story of one project from problem to result.
- Critique: a structured review of a design.
- Impact: the measurable result of your work.
- Heuristic: a rule of thumb used to judge usability.
- Evidence: data or observation backing a claim.

## Portfolio round

Sessions commonly last 30 to 60 minutes. Pick two projects showing different strengths. Structure:

1. Context, users, your exact role.
2. Problem with evidence.
3. Options and why you chose.
4. Constraints and trade-offs.
5. Outcome with numbers.
6. What you would change.

Expect "which parts were you directly responsible for?" and "how did you validate this?". Say "I" for your work and "we" for the team. Show failure honestly.

## Critique round

You get an app. Framework:

1. **Who and what job** is this for? State assumption.
2. **Goal of this screen.**
3. **Walk the flow**, naming heuristics.
4. **Rate**: hierarchy, IA, feedback, accessibility, performance, states.
5. **Top three fixes** by impact and effort.
6. **Metric** for each.

Praise first, with a reason. Avoid "I would make it blue". A lead adds what designers may not: keyboard, states, latency, feasibility.

```js run
const fixes = [["Error recovery", 8, 2], ["Rename nav", 5, 1], ["Redesign feed", 9, 13]];
for (const [n, imp, eff] of fixes.sort((a, b) => b[1] / b[2] - a[1] / a[2])) console.log(n, (imp / eff).toFixed(1));
```

## Exercise

```js exercise id=top3
// Pick top N fixes by impact/effort.
function top(fixes, n) {
  return [];
}
console.log(top([["a", 8, 2], ["b", 5, 1], ["c", 9, 13], ["d", 3, 3]], 2).join(","));
```

```text expect id=top3
b,a
```

```js solution id=top3
function top(fixes, n) {
  return [...fixes].sort((x, y) => y[1] / y[2] - x[1] / x[2]).slice(0, n).map(x => x[0]);
}
console.log(top([["a", 8, 2], ["b", 5, 1], ["c", 9, 13], ["d", 3, 3]], 2).join(","));
```

## Interview check

**Q: Critique an app you use daily.**

> State user and goal, what works and why, top issues mapped to heuristics, fixes, and metrics.

**Q: I had no metrics for my project.**

> Use proxies: support volume, time saved, adoption, and say what you'd measure now.

**Q: How much process do you show?**

> Enough to explain decisions. Show the fork in the road.

**Q: What if the panel knows the product's designer?**

> Stay respectful, and acknowledge unseen constraints.

**Q: Why present a failure?**

> It shows judgement and learning.

