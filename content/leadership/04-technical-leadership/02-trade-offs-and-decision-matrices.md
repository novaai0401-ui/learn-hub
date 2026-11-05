---
title: Trade-offs and decision matrices
description: Making architecture choices explicit with weighted criteria, testing how sensitive the answer is, and communicating the trade-off to different audiences.
minutes: 14
objectives:
  - Build a weighted decision matrix for architecture options
  - Run a sensitivity check to see whether the winner is robust
  - Communicate a trade-off in terms each audience cares about
---

## Explain it like I'm 10

Almost every technical choice has pros and cons. A decision matrix makes the choice visible: list the options, list what matters, give each thing a weight, score, and add up.

**Picture it:** picking a pet. You care about cost (very important), cuddliness (quite important) and noise (a little). A dog scores high on cuddles but costs more; a fish is cheap and quiet but not cuddly. Multiply each score by how much it matters and add up.

**Tiny example:** weights cost 3, cuddles 2, noise 1. Dog scores 2, 5, 2: total 6 + 10 + 2 = 18. Fish scores 5, 1, 5: total 15 + 2 + 5 = 22. Fish wins. If changing one weight a little flips the winner, the decision is fragile and worth discussing.

**Words to know:**
- **Trade-off**: gaining one quality by giving up another.
- **Criteria**: the things you care about when deciding.
- **Weight**: how much a criterion matters.
- **Weighted score**: each score times its weight, summed.
- **Sensitivity check**: testing whether small weight changes flip the answer.
- **Audience**: who you explain the choice to, such as engineers or executives.

## Every answer is "it depends", so say on what

Interviewers (and executives) distrust a recommendation with no downsides. A senior engineer names the trade-off explicitly: "We gain X, we pay Y, and we accept that because Z matters more right now."

Common front-end trade-offs:

| Choice | Gain | Pay |
|---|---|---|
| SSR (Next.js) vs CSR | faster first paint, SEO | server cost, complexity, hydration bugs |
| Micro-frontends vs modular monolith | team autonomy, independent deploys | runtime integration, duplicated deps, UX consistency |
| Redux vs server-state cache (React Query) | explicit global state, devtools | boilerplate; server state duplicated in client |
| Monorepo vs polyrepo | atomic changes, shared tooling | build tooling cost, ownership boundaries |

## Weighted decision matrix

1. Agree the **criteria** and their **weights** *before* scoring options (otherwise people tune weights to their favorite).
2. Score each option 1–5 per criterion.
3. Weighted total = sum of weight x score.
4. Check **sensitivity**: if a small weight change flips the winner, the decision is close and you should say so.

```js run
const criteria = { teamAutonomy: 0.3, perf: 0.25, complexity: 0.25, hiring: 0.2 };
const options = {
  "modular monolith": { teamAutonomy: 2, perf: 4, complexity: 5, hiring: 4 },
  "module federation": { teamAutonomy: 5, perf: 3, complexity: 2, hiring: 3 },
  "iframes": { teamAutonomy: 5, perf: 1, complexity: 3, hiring: 2 },
};
function score(opt, w) {
  return Object.entries(w).reduce((s, [c, wt]) => s + wt * opt[c], 0);
}
const ranked = Object.entries(options)
  .map(([name, o]) => [name, +score(o, criteria).toFixed(2)])
  .sort((a, b) => b[1] - a[1]);
console.log(ranked);
```

The modular monolith wins narrowly. That is a real insight: with these weights, micro-frontends are not justified unless team autonomy matters more.

## Exercise: sensitivity check

Write `winnerWith(options, weights)` returning the name of the option with the highest weighted score (ties: first in insertion order). Then for each criterion, increase its weight by `0.2` (without renormalizing) and print `criterion+0.2 -> winner`. Finally print `robust` if the winner never changed from the baseline, else `sensitive`.

```js exercise id=sensitivity
function winnerWith(options, weights) {
  // TODO
  return "";
}
const criteria = { teamAutonomy: 0.3, perf: 0.25, complexity: 0.25, hiring: 0.2 };
const options = {
  "modular monolith": { teamAutonomy: 2, perf: 4, complexity: 5, hiring: 4 },
  "module federation": { teamAutonomy: 5, perf: 3, complexity: 2, hiring: 3 },
  "iframes": { teamAutonomy: 5, perf: 1, complexity: 3, hiring: 2 },
};
// TODO: print baseline, each bump, and robust/sensitive
```

```text expect id=sensitivity
baseline -> modular monolith
teamAutonomy+0.2 -> module federation
perf+0.2 -> modular monolith
complexity+0.2 -> modular monolith
hiring+0.2 -> modular monolith
sensitive
```

```js solution id=sensitivity
function winnerWith(options, weights) {
  let best = null, bestScore = -Infinity;
  for (const [name, o] of Object.entries(options)) {
    const s = Object.entries(weights).reduce((acc, [c, w]) => acc + w * o[c], 0);
    if (s > bestScore + 1e-9) { best = name; bestScore = s; }
  }
  return best;
}
const criteria = { teamAutonomy: 0.3, perf: 0.25, complexity: 0.25, hiring: 0.2 };
const options = {
  "modular monolith": { teamAutonomy: 2, perf: 4, complexity: 5, hiring: 4 },
  "module federation": { teamAutonomy: 5, perf: 3, complexity: 2, hiring: 3 },
  "iframes": { teamAutonomy: 5, perf: 1, complexity: 3, hiring: 2 },
};
const base = winnerWith(options, criteria);
console.log(`baseline -> ${base}`);
let changed = false;
for (const c of Object.keys(criteria)) {
  const w = winnerWith(options, { ...criteria, [c]: criteria[c] + 0.2 });
  if (w !== base) changed = true;
  console.log(`${c}+0.2 -> ${w}`);
}
console.log(changed ? "sensitive" : "robust");
```

Check by hand: baseline monolith 0.6+1+1.25+0.8 = 3.65, federation 1.5+0.75+0.5+0.6 = 3.35. Bumping autonomy by 0.2 adds 0.4 to the monolith but 1.0 to federation: 4.05 vs 4.35, so the winner flips. A 0.2 shift in one weight is well inside the noise of how people pick weights, so this decision is close and should be presented as such. (Also beware exact ties: compare scores with a small tolerance, and report "too close to call" when totals are within a margin.)

## Communicating the trade-off

Same decision, three audiences:

- **Engineers:** "Module Federation gives independent deploys; we pay with runtime version skew, mitigated by singleton shared deps and contract tests."
- **Product:** "Teams can ship checkout changes without waiting for the search release, roughly halving lead time; the first quarter costs about 20% of two teams' capacity."
- **Executives:** "Recommendation: move to independent deploys. Cost: one quarter of partial capacity. Benefit: features reach customers ~2x faster. Risk: low, staged rollout with rollback."

## Interview check

**Q: Why fix criteria and weights before scoring options?**
> To avoid motivated reasoning: if weights are chosen after scoring, people adjust them until their preferred option wins. Agreeing them first makes the matrix a shared lens rather than a justification.

**Q: What does a sensitivity check tell you?**
> Whether the decision is robust. If a small change to one weight flips the winner, the options are effectively equivalent on the stated criteria and you should decide on other grounds (reversibility, team preference) and say so.

**Q: When are micro-frontends the wrong choice?**
> With few teams, one deploy cadence, or a product needing tight UX consistency; the runtime integration, duplicated dependencies and operational complexity cost more than the autonomy gained. A modular monolith with clear ownership is often better.

**Q: How do you explain a technical trade-off to an executive?**
> Recommendation first, then cost, benefit and risk in business terms (time, money, customer impact), with one sentence on the alternative you rejected. Details available on request.

**Q: What is a weakness of decision matrices?**
> They give false precision: scores are subjective and criteria can be correlated or missing. Use them to structure discussion and expose disagreements, not as an oracle.
