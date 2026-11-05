---
title: Crashing, fast tracking and resource optimization
description: Choosing a compression technique by cost and risk, computing the cheapest crash, and levelling versus smoothing.
minutes: 13
objectives:
  - Compare crashing and fast tracking
  - Find the cheapest crash across parallel paths
  - Separate levelling from smoothing
---

## Explain it like I'm 10

Schedule compression shortens a project without cutting scope. Crashing adds resources to critical activities, usually costing more. Fast tracking does activities in parallel, adding risk. Resource optimization adjusts the schedule so people are not overloaded.

Think of a group project due early. Crashing is getting a parent to help, which costs their time. Fast tracking is starting the poster before research is finished, which risks redoing it.

Tiny example: activity X can be shortened 1 day for 300 dollars, Y for 500. Both are critical, so crash X first because it is cheaper. But if another path becomes critical, shortening only one path stops helping.

Words to know:
- **Crashing**: adding resources to shorten critical activities.
- **Fast tracking**: overlapping activities planned in sequence.
- **Crash cost per day**: extra cost to save one day.
- **Resource levelling**: delaying work to fix overload, which may extend the end date.
- **Resource smoothing**: adjusting only within float, so the end date stays the same.

## Two ways to compress

| Technique | How | Cost | Main risk |
|---|---|---|---|
| Crashing | Add resources to critical tasks | Goes up | Coordination overhead, diminishing returns |
| Fast tracking | Overlap work done in sequence | Little direct cost | Rework |

Only compress the critical path, and only where the dependency is discretionary for fast tracking. Mandatory logic cannot be overlapped. Adding people late to complex knowledge work can lengthen it, since onboarding and communication channels grow.

**Crash slope** = (crash cost - normal cost) / (normal duration - crash duration). Buy the cheapest day on the critical path, recheck the paths, repeat. Stop when a day costs more than the delay it avoids.

```js run
const slope = (nc, cc, nd, cd) => (cc - nc) / (nd - cd);
console.log("A", slope(1000, 2000, 5, 3));
console.log("B", slope(800, 1400, 4, 3));
```

B costs 600 a day and A costs 500, so A is the cheaper day if both are critical.

## Parallel paths change the maths

Suppose Path 1 (A, B) is 20 days and Path 2 (A, C) is 19. A is shared. To get to 17, the first day comes from Path 1 alone. After that the paths tie, so you must shorten both on each further day: either the shared task once or one task on each path.

## Exercise: cheapest crash

Crash each task up to 2 days. Costs per day: A 450, B 200, C 300. Find the cheapest whole-day plan that brings both paths to 17 or less.

```js exercise id=crash
const rate = { A: 450, B: 200, C: 300 };
// Path1 = 20 - a - b, Path2 = 19 - a - c
// TODO print "A2 B1 C0 cost N" style result
```
```text expect id=crash
A2 B1 C0 cost 1100
```
```js solution id=crash
const rate = { A: 450, B: 200, C: 300 };
let best = null;
for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) for (let c = 0; c <= 2; c++) {
  if (Math.max(20 - a - b, 19 - a - c) > 17) continue;
  const cost = a * rate.A + b * rate.B + c * rate.C;
  if (!best || cost < best.cost) best = { a, b, c, cost };
}
console.log(`A${best.a} B${best.b} C${best.c} cost ${best.cost}`);
```

## Resource optimization

| Technique | Fixed thing | Effect |
|---|---|---|
| Resource levelling | Resource limits | End date may move; can change the critical path |
| Resource smoothing | End date and critical path | Stays inside float; may not remove every overload |

## Exercise: smoothing or levelling

```js exercise id=opt
function pick(s) {
  // date fixed and overload can fit within float -> "smoothing"
  // otherwise, resources are capped -> "levelling"
  // otherwise -> "no change"
  return "";
}
console.log(pick({ dateFixed: true, fitsFloat: true }));
console.log(pick({ capped: true }));
console.log(pick({ dateFixed: true, fitsFloat: false, capped: true }));
console.log(pick({}));
```
```text expect id=opt
smoothing
levelling
levelling
no change
```
```js solution id=opt
function pick(s) {
  if (s.dateFixed && s.fitsFloat) return "smoothing";
  if (s.capped) return "levelling";
  return "no change";
}
console.log(pick({ dateFixed: true, fitsFloat: true }));
console.log(pick({ capped: true }));
console.log(pick({ dateFixed: true, fitsFloat: false, capped: true }));
console.log(pick({}));
```

## Adaptive equivalents

Agile teams rarely crash. They **cut or reorder scope** inside a fixed cadence, because adding people mid-release lowers near-term velocity. In a release plan, the date is forecast from velocity, and compression means a smaller MVP or more parallel teams with their dependency cost made explicit.

## Interview check

**Q: Money is tight and the date must move in. Which technique?**
> Fast tracking first, if the logic is discretionary. Say out loud that it trades cost for rework risk.

**Q: You crashed the critical path by 3 days and the end moved 1. Why?**
> A parallel path became critical after the first day. You must now compress both.

**Q: Why might adding two engineers slow a project?**
> Ramp-up takes time from experts, and channels grow as n(n-1)/2. Tasks may also not divide.

**Q: Levelling moved the end date. Was that wrong?**
> No, it is what levelling can do. If the date is fixed, take it through change control or find more resource.

**Q: How do you decide when to stop crashing?**
> When the next day costs more than the value of finishing a day earlier, such as penalties avoided or benefits gained.
