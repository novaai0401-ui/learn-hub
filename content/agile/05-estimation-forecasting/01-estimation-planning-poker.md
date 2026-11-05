---
title: Estimation and planning poker
description: Relative sizing, Fibonacci, the wisdom of independent estimates, and a simulation.
minutes: 12
objectives:
  - Explain relative estimation and points
  - Simulate planning poker
  - Avoid anchoring
---

## Explain it like I'm 10

Estimation means guessing how big a piece of work is. Agile teams usually compare items to each other rather than counting hours, because people are better at "this is twice that" than at exact times. Planning poker is a game for estimating together.

Think of guessing how heavy boxes are. You might not know a box is 7 kilograms, but you can tell it's about twice as heavy as another.

Tiny example: everyone shows a card at once: 3, 5, 5, 13. The person with 13 explains a hidden risk, everyone re-votes, and they settle on 8.

Words to know:
- **Relative estimation**: sizing items by comparison.
- **Story points**: a unit for relative size, effort and uncertainty.
- **Planning poker**: everyone reveals estimates at once, then discusses differences.
- **Fibonacci-like scale**: 1, 2, 3, 5, 8, 13, with growing gaps for growing uncertainty.
- **Anchoring**: being swayed by the first number heard, which revealing at once avoids.

## Why relative

People are poor at absolute estimates and better at comparison. A **story point** combines effort, complexity and uncertainty relative to a reference story. The modified Fibonacci scale (1, 2, 3, 5, 8, 13, 20, 40) has gaps growing with uncertainty. Scrum does not require any of this; #NoEstimates teams use counts of items.

**Planning Poker** (from Grenning, popularised by Cohn): all reveal simultaneously, highest and lowest explain, re-vote. The simultaneous reveal defeats **anchoring**. Developers estimate, since they do the work. Other techniques: T-shirt sizes, affinity mapping, bucket system.

## Simulation

Each estimator sees the true size plus noise. Averaging independent estimates cancels noise; anchoring does not. A seeded generator keeps the output reproducible.

```js run
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }
const fib = [1, 2, 3, 5, 8, 13, 20];
const snap = x => fib.reduce((b, f) => (Math.abs(f - x) < Math.abs(b - x) ? f : b));
function round(trueSize, n, r, anchor) {
  const est = [];
  for (let i = 0; i < n; i++) {
    const noise = trueSize * (0.5 + r());
    est.push(snap(anchor ? 0.8 * anchor + 0.2 * noise : noise));
  }
  return est;
}
const r = rng(42);
console.log("independent:", round(8, 5, r).join(" "));
console.log("anchored at 3:", round(8, 5, r, 3).join(" "));
```

The anchored votes cluster low, giving false agreement.

## Exercise: converge

Given votes, print "discuss" if the highest and lowest differ by more than one Fibonacci step, else the highest. For 3,5,5 the gap is one step: 5. For 2,5,8: discuss.

```js exercise id=poker
const fib = [1, 2, 3, 5, 8, 13];
function poker(v) { return "?"; }
console.log(poker([3, 5, 5]), poker([2, 5, 8]));
```

```text expect id=poker
5 discuss
```

```js solution id=poker
const fib = [1, 2, 3, 5, 8, 13];
function poker(v) {
  const hi = Math.max(...v), lo = Math.min(...v);
  return fib.indexOf(hi) - fib.indexOf(lo) > 1 ? "discuss" : hi;
}
console.log(poker([3, 5, 5]), poker([2, 5, 8]));
```

## Interview check

**Q: Why use story points over hours?**
> Points are relative, resist false precision, stay stable as skill grows, and they separate size from availability.

**Q: Who estimates?**
> The Developers. The PO clarifies. The SM facilitates. The Guide says those doing the work are responsible for sizing. Managers or the PO estimating for them removes ownership and accuracy.

**Q: How do you stop anchoring?**
> Hide votes until the simultaneous reveal; have the senior person speak last.

**Q: Why Fibonacci?**
> Gaps reflect growing uncertainty and stop debates over 7 versus 8. Any widening scale works. Large numbers should push you to split the item rather than argue precision.

**Q: Can you compare points between teams?**
> No. Each team's scale is local. Normalising them encourages inflation. To compare across teams, use outcomes or cycle time, and even then consider context.
