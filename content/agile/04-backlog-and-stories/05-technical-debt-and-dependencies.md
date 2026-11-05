---
title: Technical debt and dependencies
description: Making debt visible, funding it, and managing dependencies without a project manager.
minutes: 11
objectives:
  - Explain technical debt in business terms
  - Choose a way to fund it
  - Reduce and track dependencies
---

## Explain it like I'm 10

Technical debt is the extra work created by taking shortcuts in code, which makes future work slower until it is paid back. Dependencies are when one team's work needs something from another team first. Both quietly slow delivery and need to be made visible.

Think of borrowing pocket money. A small loan helps today, but each week you owe a bit more. Dependencies are like needing a friend to bring the ball before your game can start.

Tiny example: a messy module costs 2 extra days each Sprint. Cleaning it takes 6 days. After 3 Sprints, the clean-up has paid for itself.

Words to know:
- **Technical debt**: future cost from today's shortcuts.
- **Interest**: the ongoing slowdown caused by the debt.
- **Payback period**: how long until a fix saves more than it cost.
- **Dependency**: work that must wait for another piece of work.
- **Dependency board**: a visual map of which teams wait on which.

## Technical debt

Ward Cunningham's metaphor: shipping imperfect code is like borrowing. It can be a sensible trade, as long as you repay it, because the **interest** is slower change later. Martin Fowler's quadrant separates deliberate from inadvertent and prudent from reckless debt. Debt is not the same as bad quality: anything below the Definition of Done is simply not Done.

Who decides? The PO orders the Product Backlog and Developers own quality, so debt work needs a value argument: lead time, incident cost, or the features it unlocks. Common funding options:

- A standing share of capacity, which is simple but can become a ritual.
- Paying it down when touching the code (the boy scout rule), usually the cheapest.
- Explicit backlog items with an outcome, best for large items.

## Dependencies

Prefer removing a dependency to managing it. In order: change team boundaries or ownership, slice the work differently, decouple with a contract or a feature flag, and only then coordinate. Track what remains on a visible board with an owner and a needed-by date, and raise it at refinement rather than in the Sprint it bites. Many cross-team dependencies are evidence of a team design problem.

```js run
const stories = [
  { id: "A", team: "web", needs: ["api"] },
  { id: "B", team: "web", needs: [] },
  { id: "C", team: "web", needs: ["api", "data"] },
  { id: "D", team: "web", needs: [] },
];
const blocked = stories.filter(s => s.needs.length).length;
const counts = {};
for (const s of stories) for (const n of s.needs) counts[n] = (counts[n] || 0) + 1;
console.log(`${blocked}/${stories.length} stories depend on another team`);
console.log(Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(" "));
```

Half the stories depending on one team suggests a boundary to redraw, not a meeting to add.

## Exercise: payback

A debt item costs 12 days to fix and saves 3 days per Sprint. Print the Sprints to pay back, then whether it pays back within a 6-Sprint horizon.

```js exercise id=debt
const cost = 12, saving = 3, horizon = 6;
console.log(0, false);
```

```text expect id=debt
4 true
```

```js solution id=debt
const cost = 12, saving = 3, horizon = 6;
const p = Math.ceil(cost / saving);
console.log(p, p <= horizon);
```

## Interview check

**Q: How do you get a PO to prioritise technical debt?**
> Translate it into value: "this module adds three days to every checkout change" or "it caused two incidents". Show a payback period and let the PO order it. Quality below the DoD is not up for that negotiation.

**Q: Should a fixed percentage of each Sprint go to debt?**
> It is a reasonable start, because it stops debt being starved, but the number has no magic. I prefer paying down as we touch code, plus explicit items for large work, and reviewing whether delivery is actually getting easier.

**Q: Is technical debt always bad?**
> No. Prudent, deliberate debt can be right when learning or timing matters, provided the team records it and repays it. Reckless debt, or debt nobody knows about, is the expensive kind.

**Q: How do you handle a dependency on a team that does not use agile?**
> Agree a date and an interface early, make it visible, and reduce exposure with a mock or contract test. I would involve the PO on ordering, keep the relationship with that team personal, and escalate with data only if needed.

**Q: Your team has many cross-team dependencies. What is the root cause?**
> Usually team boundaries, architecture or component ownership. By Conway's Law these go together, so I look at feature teams or moving ownership before adding coordination meetings.
