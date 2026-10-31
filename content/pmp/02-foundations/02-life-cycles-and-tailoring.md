---
title: Predictive, adaptive and hybrid life cycles
description: How to choose a delivery approach from requirements certainty, cost of change and delivery cadence, and how to tailor.
minutes: 12
objectives:
  - Contrast predictive, iterative, incremental and agile
  - Recommend an approach from project traits
  - Explain tailoring
---

## The spectrum

| Life cycle | Requirements | Delivery | Change |
|---|---|---|---|
| Predictive | Fixed early | Once at end | Controlled via CCB |
| Iterative | Refined by repeated passes | At end, improved prototypes | Expected |
| Incremental | Stable slices | Frequent usable parts | Between increments |
| Agile | Evolve | Frequent, each iteration | Welcomed by reprioritizing |
| Hybrid | Mixed | Mixed | Per component |

Agile is iterative *and* incremental. Choosing an approach is an outline task (Process 1).

## Deciding factors

Requirement stability, innovation level, cost of late change, regulatory evidence, ability to release early, team experience, and customer availability. A building's foundation is costly to change, so plan it; its office-app interface can iterate. That is hybrid, and common: predictive hardware with agile software, or predictive governance gates over agile delivery.

**Tailoring** adapts the process, governance and artifacts to the context. It should be justified and documented, not skipped by default.

```js run
const scores = { uncertainty: 4, changeCost: 1, earlyRelease: 5 };
const adaptive = scores.uncertainty + (5 - scores.changeCost) + scores.earlyRelease;
console.log(`adaptive score ${adaptive}/15`);
```

## Exercise: recommend an approach

Sum as above, with scores 0 to 5. Rule: 11 or more is adaptive, 6 or less is predictive, otherwise hybrid.

```js exercise id=fit
function recommend({ uncertainty, changeCost, earlyRelease }) {
  // TODO
  return "?";
}
console.log(recommend({ uncertainty: 4, changeCost: 1, earlyRelease: 5 }));
console.log(recommend({ uncertainty: 1, changeCost: 5, earlyRelease: 0 }));
console.log(recommend({ uncertainty: 3, changeCost: 3, earlyRelease: 3 }));
```
```text expect id=fit
adaptive
predictive
hybrid
```
```js solution id=fit
function recommend({ uncertainty, changeCost, earlyRelease }) {
  const s = uncertainty + (5 - changeCost) + earlyRelease;
  return s >= 11 ? "adaptive" : s <= 6 ? "predictive" : "hybrid";
}
console.log(recommend({ uncertainty: 4, changeCost: 1, earlyRelease: 5 }));
console.log(recommend({ uncertainty: 1, changeCost: 5, earlyRelease: 0 }));
console.log(recommend({ uncertainty: 3, changeCost: 3, earlyRelease: 3 }));
```

## Interview check

**Q: Iterative versus incremental?**
> Iterative refines the same thing; incremental adds finished pieces. Agile does both.

**Q: Regulated medical device: can it be agile?**
> Yes for much of the work. Keep evidence and design controls as definition-of-done items, often with predictive gates. That is hybrid.

**Q: When is predictive actually better?**
> Stable requirements, high cost of change, and no value in partial delivery.

**Q: What is the risk of hybrid?**
> Mismatched cadences and duplicated governance. Define explicit integration points.

**Q: Is tailoring optional?**
> The degree varies, but every project should deliberately choose what to use and why.
