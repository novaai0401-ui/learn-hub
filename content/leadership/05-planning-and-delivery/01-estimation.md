---
title: Estimation with ranges and PERT
description: Why single-point estimates fail, three-point PERT estimates and their uncertainty, summing tasks correctly, and communicating a forecast.
minutes: 15
objectives:
  - Compute PERT expected time and standard deviation from optimistic, likely and pessimistic estimates
  - Combine task estimates into a project range with the right variance maths
  - Communicate estimates as ranges with confidence, and re-forecast as you learn
---

## Explain it like I'm 10

Estimating is guessing how long work will take. A single number is almost always wrong, so good leads give a range and say how confident they are.

**Picture it:** asking how long the walk to school takes. "15 minutes" sounds exact, but with traffic lights and a dog to pat it could be 10 or 25. Saying "usually 15, between 10 and 25" is more honest, and helps others plan.

**Tiny example:** PERT uses three guesses: best case 2 days, likely 4, worst 12. The expected value is (2 + 4 times 4 + 12) divided by 6, which is 30 divided by 6, so 5 days. Notice it is more than the "likely" 4, because bad surprises are bigger than good ones.

When adding tasks, add their expected values, but the uncertainty does not add simply; it grows more slowly.

**Words to know:**
- **Single-point estimate**: one number with no range.
- **Three-point estimate**: optimistic, most likely and pessimistic values.
- **PERT**: a formula that weights the likely value four times.
- **Standard deviation**: a measure of spread; for PERT, roughly worst minus best, divided by 6.
- **Forecast**: a dated prediction with stated confidence.

## Why single numbers fail

Software tasks have **right-skewed** durations: things can go a little faster than expected, but a lot slower (an unknown API quirk, a review cycle, an incident). A single number is almost always read as a commitment and usually missed. McConnell's **cone of uncertainty** (*Software Estimation*, 2006) describes how early-phase estimates can be off by roughly 4x in either direction, narrowing as requirements and design firm up.

## Three-point (PERT) estimates

Ask for three numbers per task:

- **O**ptimistic: everything goes right
- **M**ost likely
- **P**essimistic: realistic bad case (not the apocalypse)

PERT (from the US Navy's Polaris programme, 1950s) uses a beta-distribution approximation:

```text
expected  E  = (O + 4M + P) / 6
std dev   SD = (P - O) / 6
```

For a project of independent tasks, **expected times add, and variances (SD squared) add**, so the project SD is the square root of the sum of variances, which is smaller than the sum of SDs. That is why a project is relatively more predictable than its tasks. (Simplification: tasks are rarely fully independent; shared risks like "the API team is late" hit many tasks at once, so real uncertainty is larger.)

```js run
const tasks = [
  { name: "design tokens", o: 2, m: 3, p: 6 },
  { name: "component library", o: 5, m: 8, p: 15 },
  { name: "migrate checkout", o: 4, m: 6, p: 14 },
  { name: "a11y audit fixes", o: 1, m: 2, p: 5 },
];
let e = 0, v = 0;
for (const t of tasks) {
  const te = (t.o + 4 * t.m + t.p) / 6, sd = (t.p - t.o) / 6;
  e += te; v += sd * sd;
  console.log(`${t.name.padEnd(18)} E=${te.toFixed(1)} SD=${sd.toFixed(1)}`);
}
const sd = Math.sqrt(v);
console.log(`project E=${e.toFixed(1)} days, SD=${sd.toFixed(1)}`);
console.log(`~84% confidence (E+1SD): ${(e + sd).toFixed(1)} days; ~98% (E+2SD): ${(e + 2 * sd).toFixed(1)} days`);
```

The percentages assume the total is roughly normal (central limit theorem over several tasks). With few tasks, treat them as rough.

## Other techniques you should be able to discuss

- **Relative sizing / story points** with planning poker: useful for team conversation, harmful when converted into productivity targets or compared across teams.
- **Reference-class forecasting:** "the last three similar migrations took 6, 9 and 11 weeks."
- **Throughput forecasting / Monte Carlo:** sample historical weekly throughput to forecast when N items finish; works well with Kanban data and avoids estimating each item.
- **#NoEstimates:** slice work into similarly small items and count them. It works when slicing is disciplined.

## Communicating

- Give **ranges with confidence**: "6 to 9 weeks, 80% confident; I'll narrow it after the spike in week 2."
- State **assumptions** ("assuming the payments API is ready by week 3").
- **Re-forecast** on a cadence, and surface slips the moment you know, not at the deadline.
- Separate **estimate** (what we think) from **commitment** (what we promise) from **target** (what the business wants). Mixing them is the root of most estimation conflict.

## Exercise: PERT summary

Write `pert(tasks)` returning `{ expected, sd, p84, p98 }` for the project, each rounded to one decimal (as numbers), using the formulas above.

```js exercise id=pert-summary
function pert(tasks) {
  // TODO
  return { expected: 0, sd: 0, p84: 0, p98: 0 };
}
console.log(pert([
  { o: 2, m: 5, p: 14 },
  { o: 1, m: 4, p: 7 },
  { o: 0, m: 3, p: 12 },
]));
```

```text expect id=pert-summary
{
  "expected": 14,
  "sd": 3,
  "p84": 17,
  "p98": 20
}
```

```js solution id=pert-summary
function pert(tasks) {
  let e = 0, v = 0;
  for (const t of tasks) {
    e += (t.o + 4 * t.m + t.p) / 6;
    v += ((t.p - t.o) / 6) ** 2;
  }
  const sd = Math.sqrt(v);
  const r = x => Math.round(x * 10) / 10;
  return { expected: r(e), sd: r(sd), p84: r(e + sd), p98: r(e + 2 * sd) };
}
console.log(pert([
  { o: 2, m: 5, p: 14 },
  { o: 1, m: 4, p: 7 },
  { o: 0, m: 3, p: 12 },
]));
```

## Interview check

**Q: Why give estimates as ranges?**
> Durations are uncertain and right-skewed; a single number hides that and is heard as a commitment. A range with a confidence level and assumptions communicates real risk and invites the right conversations about scope.

**Q: What is the PERT formula?**
> Expected = (O + 4M + P) / 6, standard deviation = (P - O) / 6. For independent tasks, expected values and variances add.

**Q: Why is the project SD smaller than the sum of task SDs?**
> Because independent errors partially cancel: variances add, so SD grows with the square root. In practice correlated risks reduce that benefit, so add explicit buffers for shared risks.

**Q: Leadership wants a date for a project you barely understand. What do you do?**
> Give a wide range with explicit assumptions, propose a short discovery or spike to narrow it, and commit to a date for the better estimate. Do not invent precision.

**Q: What is wrong with comparing story-point velocity between teams?**
> Points are a team-relative scale. Comparing or targeting them causes point inflation and gaming (Goodhart's law) and says nothing about value delivered.
