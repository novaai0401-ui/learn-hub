---
title: Activities, dependencies and PERT
description: Turning work packages into a sequenced list, choosing an estimating method, and using three-point maths honestly.
minutes: 14
objectives:
  - Identify the four dependency relationships and the four dependency types
  - Choose analogous, parametric, bottom-up or three-point estimating
  - Compute PERT mean, standard deviation and a path confidence range
---

## Explain it like I'm 10

Scheduling turns work packages into activities with order and durations. Dependencies show which activities must wait for others. PERT is a way to estimate time using three guesses: best case, most likely and worst case.

Think of making breakfast. You must boil the water before making tea, but you can toast bread at the same time. For time: "best 3 minutes, usually 5, worst 13".

Tiny example: PERT expected time is best plus 4 times most likely plus worst, all divided by 6. So 3 plus 20 plus 13 is 36, divided by 6 is 6 minutes.

Words to know:
- **Activity**: a piece of work with a duration.
- **Dependency**: a link saying one activity must wait for another.
- **Finish-to-start**: the next activity starts after the first finishes; the most common type.
- **Mandatory versus discretionary**: required by nature versus chosen by preference.
- **PERT**: a three-point estimate weighted toward the most likely.
- **Standard deviation**: how spread out the estimate is, worst minus best divided by 6.

## From work package to schedule

A WBS names deliverables. The schedule needs **activities**: the actions that produce those deliverables. Decompose, sequence, estimate, then calculate. The **schedule management plan** says how; the **schedule baseline** is the approved version you measure against.

**Milestones** have zero duration. **Rolling wave planning** details near work and leaves far work coarse. **Progressive elaboration** is the general idea behind it.

## Dependencies

| Relationship | Meaning | Example |
|---|---|---|
| Finish-to-start (FS) | B cannot start until A finishes | Test after build; by far the most common |
| Start-to-start (SS) | B cannot start until A starts | Lay paint and start inspecting it |
| Finish-to-finish (FF) | B cannot finish until A finishes | Documentation ends when coding ends |
| Start-to-finish (SF) | B cannot finish until A starts | Old shift cannot end until the new shift starts; rare |

| Type | Source | Can you change it? |
|---|---|---|
| Mandatory (hard logic) | Physics, contract, law | No |
| Discretionary (soft logic) | Team preference or practice | Yes, this is what fast tracking relaxes |
| External | Outside the project, such as a permit | Influence only |
| Internal | Between project activities | Usually |

Type pairs combine: a permit is both external and mandatory. A **lead** lets a successor begin early (FS-2). A **lag** forces a wait (concrete curing, FS+3).

## Choosing an estimating method

| Method | Input | Accuracy | Effort | Use when |
|---|---|---|---|---|
| Analogous | A similar past project | Low | Low | Early, little detail |
| Parametric | Rate times quantity | Depends on the data | Low to medium | Repeatable work with a reliable rate |
| Bottom-up | Each work package | High | High | WBS is detailed |
| Three-point | Optimistic, likely, pessimistic | Exposes uncertainty | Medium | Uncertain work |
| Relative (story points, planning poker) | Comparison against reference stories | Good for a stable team | Low | Adaptive backlog |

The people doing the work should estimate. Pressure from above to shrink an estimate does not shrink the work; it only hides a risk. A padded estimate has the opposite fault, so make reserves visible instead.

## PERT, precisely

**Beta (PERT) mean** = (O + 4M + P) / 6. **Triangular mean** = (O + M + P) / 3. Beta weights the likely value; triangular is used when you distrust it. **Task SD** = (P - O) / 6.

Means add along a path. **Standard deviations do not add; variances do.** Path SD = square root of the sum of squared task SDs. This assumes the tasks are independent, which real work often violates: one bad supplier hits several tasks together. So the formula tends to understate spread.

For a roughly normal total: ±1 SD covers about 68%, ±2 SD about 95%, ±3 SD about 99.7%.

```js run
const t = [[4, 7, 16], [2, 3, 10]];
for (const [o, m, p] of t) {
  console.log(`beta ${((o + 4 * m + p) / 6).toFixed(2)}, triangular ${((o + m + p) / 3).toFixed(2)}, sd ${((p - o) / 6).toFixed(2)}`);
}
```

The first task gives 8.00 beta and 9.00 triangular: a long pessimistic tail pulls the triangular mean further from the likely value of 7.

## Exercise: path confidence

Three tasks run in series. Print the path mean, path SD and the approximate 95% range, each to 2 decimals.

```js exercise id=pert
const tasks = [[2, 4, 12], [3, 5, 7], [4, 8, 10]];
// TODO print: mean X, then sd Y, then 95% LOW to HIGH
```
```text expect id=pert
mean 17.67
sd 2.05
95% 13.56 to 21.78
```
```js solution id=pert
const tasks = [[2, 4, 12], [3, 5, 7], [4, 8, 10]];
const mean = tasks.reduce((s, [o, m, p]) => s + (o + 4 * m + p) / 6, 0);
const sd = Math.sqrt(tasks.reduce((s, [o, , p]) => s + ((p - o) / 6) ** 2, 0));
console.log("mean " + mean.toFixed(2));
console.log("sd " + sd.toFixed(2));
console.log(`95% ${(mean - 2 * sd).toFixed(2)} to ${(mean + 2 * sd).toFixed(2)}`);
```

## Exercise: classify a dependency

```js exercise id=deptype
function kind(d) {
  // law or physics -> "mandatory"; team preference -> "discretionary"; outside party -> "external"
  // an outside party imposed by law is reported as "external mandatory"
  return "";
}
console.log(kind({ law: true }));
console.log(kind({ preference: true }));
console.log(kind({ outside: true }));
console.log(kind({ outside: true, law: true }));
```
```text expect id=deptype
mandatory
discretionary
external
external mandatory
```
```js solution id=deptype
function kind(d) {
  if (d.outside) return d.law ? "external mandatory" : "external";
  return d.law ? "mandatory" : "discretionary";
}
console.log(kind({ law: true }));
console.log(kind({ preference: true }));
console.log(kind({ outside: true }));
console.log(kind({ outside: true, law: true }));
```

## Interview check

**Q: Why not simply add task standard deviations along a path?**
> Independent uncertainties partly cancel, so variances add and you take the root. Adding SDs is only right if the tasks are perfectly correlated. Reality sits between, which is why a shared cause deserves its own risk entry.

**Q: Why does PERT push a mean above the most likely value?**
> Durations are usually skewed: there is a floor on how fast work goes and little ceiling on how slow. The tail lifts the mean.

**Q: An executive tells the team to halve its estimate. What do you do?**
> Show the basis of the estimate, offer scope or resource trade-offs, and record the risk. I would not reissue a number I do not believe.

**Q: Analogous or bottom-up for a charter estimate?**
> Analogous or parametric. Bottom-up needs a WBS that does not exist yet at that stage.

**Q: Lead or lag: a two-day concrete cure?**
> Lag, since the successor must wait. A lead would overlap the work.
