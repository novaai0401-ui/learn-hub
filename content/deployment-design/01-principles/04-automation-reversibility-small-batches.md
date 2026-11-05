---
title: Automation, reversibility and small batches
description: The maths of batch size, one-way versus two-way doors, and why automating the path makes it safer rather than merely faster.
minutes: 12
objectives:
  - Quantify how batch size affects failure and diagnosis
  - Classify changes as reversible or one-way
  - Explain progressive delivery as the combination of these principles
---

## Explain it like I'm 10

Three habits make deploying safer: ship small changes often, make the path a machine instead of a manual checklist, and prefer changes you can undo. This lesson shows why each one lowers risk.

Think of carrying eggs up stairs. Carrying 2 at a time, if you trip you lose 2 and immediately know why. Carrying 60 in one tray, a trip is a disaster and you cannot tell which step made you slip. Some doors close behind you (one-way doors, like deleting data) and some swing both ways (two-way doors, like a flag you can turn off).

Tiny example: team A ships 1 big release a month with 50 changes; when it breaks, they must search 50 changes. Team B ships 10 times a day with 1 or 2 changes each; when one breaks, the culprit is obvious and rolling back is tiny.

Words to know:
- **Batch size**: how many changes go out together.
- **Automation**: machines doing the deploy steps the same way every time.
- **Reversibility**: how easily a change can be undone.
- **One-way / two-way door**: a decision hard to undo / easy to undo.
- **Progressive delivery**: releasing to a growing share of users with checks between steps.

## Small batches

Suppose each change independently has probability `p` of being bad. A batch of `n` fails with `1 - (1 - p)^n`. Worse, once it fails you must find the culprit, which costs about `log2(n)` steps by bisection, and every author has lost context.

```js run
const pFail = (p, n) => 1 - (1 - p) ** n;
for (const n of [1, 5, 20, 100]) console.log(n, pFail(0.01, n).toFixed(4));
```

Twenty deploys of one change have the same total risk as one deploy of twenty, but each failure is small, obvious and cheap to undo. That is why DORA data finds speed and stability rising together, and why "freeze and bundle" often makes things worse: the code keeps accumulating and the first deploy after the freeze is the riskiest of the year.

## Automation

Humans are inconsistent under stress at 03:00. Automating a path gives repeatability and an audit trail, and it makes the path get exercised daily, so it works during an incident. A rule of thumb: **the emergency path must be the normal path**. A separate hotfix procedure that runs twice a year is a procedure you do not have.

## Reversibility

Jeff Bezos's framing works here: **two-way doors** can be walked back, **one-way doors** cannot. Most code is two-way. Dropping a column, sending emails, charging cards, publishing a public API and bumping a data format are one-way. Design rule: turn a one-way door into a sequence of two-way doors, then keep the final irreversible step small, late and well-rehearsed. Expand/contract in module 4 does exactly this.

## Progressive delivery

Progressive delivery (the term comes from RedMonk's James Governor, 2018) combines all of it: small exposure first, automated gates, and automatic reversal. Each later module is a variation on that loop:

```text
change -> expose a little -> measure -> widen or undo -> repeat
```

## Exercise: diagnosis cost

```js exercise id=bisect
// Steps to isolate one bad change among n by bisection: ceil(log2(n)).
// A batch of 1 needs 0 steps.
function bisectSteps(n) {
  return -1; // TODO
}
console.log([1, 2, 20, 100].map(bisectSteps).join(" "));
```

```text expect id=bisect
0 1 5 7
```

```js solution id=bisect
function bisectSteps(n) {
  return Math.ceil(Math.log2(n));
}
console.log([1, 2, 20, 100].map(bisectSteps).join(" "));
```

## Exercise: door classifier

```js exercise id=door
// A change is "one-way" if any of its effects is in IRREVERSIBLE, else "two-way".
const IRREVERSIBLE = ["drop-column", "send-email", "charge-card", "public-api-removal"];
function door(effects) {
  return "two-way"; // TODO
}
console.log(door(["add-column"]));
console.log(door(["add-column", "send-email"]));
```

```text expect id=door
two-way
one-way
```

```js solution id=door
const IRREVERSIBLE = ["drop-column", "send-email", "charge-card", "public-api-removal"];
function door(effects) {
  return effects.some(e => IRREVERSIBLE.includes(e)) ? "one-way" : "two-way";
}
console.log(door(["add-column"]));
console.log(door(["add-column", "send-email"]));
```

## Interview check

**Q: Leadership wants fewer deploys after an outage. Your response?**
> Fewer deploys means larger batches, so risk per deploy rises and diagnosis gets harder. Propose better gates and smaller exposure, and show change fail rate and recovery time data.

**Q: Are code freezes ever justified?**
> For a bounded window with a real external risk, such as peak retail, yes, with an exception path. Keep merging to trunk and deploying to staging, and expect the first deploy afterwards to need extra care.

**Q: What is a one-way door in deployment?**
> A change that cannot be undone by redeploying, such as data destruction or an external side effect. Split it, delay it and gate it.

**Q: What should not be automated?**
> Judgement calls with little repetition, or a destructive action without a guard. Automate the execution, and keep a human approval where the cost of error is high, such as a database drop.

**Q: Define progressive delivery.**
> Continuous delivery with controlled exposure: release to small audiences, measure automatically, then widen or reverse.
