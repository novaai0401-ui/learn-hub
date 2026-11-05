---
title: Burndown and burnup
description: Reading both, why burnup shows scope change, and spotting patterns.
minutes: 10
objectives:
  - Compute an ideal burndown line
  - Read scope change from a burnup
---

## Explain it like I'm 10

Burndown and burnup charts show progress over time. A burndown starts with all the work and goes down toward zero. A burnup shows work done going up toward a total, and also shows if the total itself changes.

Think of eating a bag of 20 sweets. A burndown counts sweets left: 20, 15, 10. A burnup counts sweets eaten: 0, 5, 10. If someone adds 5 more sweets to the bag, the burnup's top line rises so you can see it.

Tiny example: you planned to finish 40 points in 10 days, so 4 per day. On day 5 the ideal line says 20 left, but 28 remain. You are 8 points above the line, about 2 days' worth of ideal progress.

Words to know:
- **Burndown chart**: remaining work over time.
- **Burnup chart**: completed work and total scope over time.
- **Ideal line**: the straight line of perfect, even progress.
- **Scope change**: work added or removed, which a burnup shows clearly.

## Charts

A **Sprint burndown** plots remaining work per day against an ideal straight line. A **release burnup** plots completed work with a separate scope line. Burnup is better when scope changes, since a burndown hides a scope increase as lost progress. Neither is required. The 2020 Guide names burn-downs, burn-ups and cumulative flows only as examples of practices for forecasting progress, and adds that they do not replace empiricism: what has already happened is what counts for forward-looking decisions.

Patterns: flat then cliff (late testing or batch updating), upward step (scope added), always under the ideal (over-estimated or pre-done).

```js run
const total = 40, days = 10;
const actual = [40, 40, 38, 36, 36, 30, 26, 20, 10, 4, 0];
for (let d = 0; d <= days; d++) {
  const ideal = total - (total / days) * d;
  const bar = "#".repeat(actual[d] / 2);
  console.log(`d${String(d).padStart(2, "0")} ideal ${String(ideal).padStart(2)} ${bar}`);
}
```

## Exercise: days behind

With the ideal rate of 4 per day from 40, print how many points above ideal the team is on day 5 given remaining 30.

```js exercise id=behind
const remaining = 30, day = 5;
console.log(0);
```

```text expect id=behind
10
```

```js solution id=behind
const remaining = 30, day = 5;
console.log(remaining - (40 - 4 * day));
```

## Exercise: burnup finish

Scope 100, done 40, velocity 15. How many more Sprints? Then scope grows to 115. Print both.

```js exercise id=burnup
const done = 40, v = 15;
console.log(0, 0);
```

```text expect id=burnup
4 5
```

```js solution id=burnup
const done = 40, v = 15;
console.log(Math.ceil((100 - done) / v), Math.ceil((115 - done) / v));
```

## Interview check

**Q: Burndown versus burnup?**
> Burndown shows remaining work; burnup separates completed from scope, so scope creep is visible.

**Q: The burndown is flat until day 8 then drops. Meaning?**
> Work is batched: mini-waterfall, late testing, or updating late. Ask, look at WIP and slice smaller.

**Q: Is a burndown required?**
> No. The Guide mentions it only as one example of a forecasting practice. Developers must be able to see progress toward the Sprint Goal, and any honest method does that, including a board.

**Q: Should the SM update it?**
> No. The Developers own their tracking. If the SM does it, the data stops being the team's own tool. I would coach them to update it, and ask what is stopping them.

**Q: What do you not read from a burndown?**
> Value. It shows work consumed, not outcomes. A perfect burndown can come with an unhappy customer or poor quality, so pair it with outcomes and the DoD.
