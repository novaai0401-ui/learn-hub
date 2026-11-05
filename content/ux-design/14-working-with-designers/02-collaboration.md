---
title: Collaboration and critique
description: Pairing, disagreement, giving feedback and technical pushback.
minutes: 11
objectives:
  - Run a design critique
  - Disagree on evidence
  - Offer trade-offs in place of "no"
---

## Explain it like I'm 10

Designers and developers work best as partners, not as a hand-over line. This lesson covers working side by side, handling disagreements, giving useful feedback in critiques, and pushing back on technical grounds politely and with options.

It is like two friends building a treehouse. One draws the plan, one knows which branches can hold weight. They talk often. If a plan will not work, the builder says "this branch is too thin, but we could build it here instead".

Tiny example: a design asks for a heavy blur effect on every card. A developer explains it would make scrolling slow on cheaper phones, shows a quick test, and suggests a lighter shadow that looks similar. In critique, you say "the price is hard to find" rather than "I do not like it".

Words to know:
- Collaboration: working together toward a shared goal.
- Pairing: two people working on the same thing at the same time.
- Critique: a structured review of design work.
- Feedback: comments on work, ideally specific and kind.
- Technical pushback: raising engineering concerns with alternatives.
- Trade-off: gaining one thing by giving up some of another.

## Working model

Triad: PM, designer, engineering lead shape work together. Hold kick-offs with engineering, weekly design reviews, and pair on tricky interaction.

**Critique** rules: state the goal first, feedback ties to goal, and ask before advising. Liz Lerman's Critical Response Process offers a structure: statements of meaning, then the maker asks questions, responders ask neutral questions, and opinions come last, with permission. Avoid "I don't like". Say "This hides the main action, which conflicts with the goal."

**Saying no**: replace "impossible" with options, cost and risk.

```text
Option A  Exactly as designed: 3 weeks, custom virtualised grid.
Option B  System table + column pin: 4 days, loses drag reorder.
Option C  Ship B, measure, then decide on drag.
```

**Disagreement** ladder: align on the goal, name the assumption, find cheap evidence, disagree and commit. Designers own the experience call, engineers own feasibility, and both own the outcome.

**Design maturity and ROI.** NN/g's six-stage UX maturity model runs from absent to user-driven; a lead should say where the team sits and the next step. **DesignOps** and **ResearchOps** scale the work through tooling, recruiting, consent and repositories. Argue ROI with your own numbers: support contacts avoided, rework saved, conversion lifted, and engineering hours not spent building the wrong thing.

```js run
const options = [["A", 15, 10], ["B", 4, 7], ["C", 6, 9]];
for (const [n, days, value] of options) console.log(n, (value / days).toFixed(2));
```

## Exercise

```js exercise id=rice
// RICE = reach*impact*confidence/effort. Return names sorted descending.
const items = [["Skeletons", 1000, 1, 0.8, 2], ["Dark mode", 500, 1, 1, 5], ["Fix errors", 800, 2, 0.9, 3]];
function rice(it) {
  return [];
}
console.log(rice(items).join(" > "));
```

```text expect id=rice
Fix errors > Skeletons > Dark mode
```

```js solution id=rice
const items = [["Skeletons", 1000, 1, 0.8, 2], ["Dark mode", 500, 1, 1, 5], ["Fix errors", 800, 2, 0.9, 3]];
function rice(it) {
  const s = ([, r, i, c, e]) => (r * i * c) / e;
  return [...it].sort((a, b) => s(b) - s(a)).map(x => x[0]);
}
console.log(rice(items).join(" > "));
```

## Interview check

**Q: The design isn't feasible in the time.**

> Find the intent, give options with costs, and agree on a slice.

**Q: How do you give feedback on a design?**

> Tie to goals and users, ask questions, and separate opinion from evidence.

**Q: Designer and PM disagree. Your role?**

> Bring data, frame the trade-off, and help get a cheap test.

**Q: How do you build UX culture in engineering?**

> Have engineers watch user sessions, and include UX in the definition of done.

**Q: When do you override a designer?**

> On accessibility or legal failures, and even then, by talking first.

