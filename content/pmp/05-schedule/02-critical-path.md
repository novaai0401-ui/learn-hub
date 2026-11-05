---
title: Critical path method
description: Forward and backward passes, total and free float, near-critical paths and what the method hides.
minutes: 15
objectives:
  - Run a forward and backward pass by hand and in code
  - Separate total float from free float
  - Reason about near-critical paths and merge points
---

## Explain it like I'm 10

The critical path is the longest chain of dependent activities through a project. It sets the shortest possible project duration. Any delay on it delays the whole project. Float shows how much other activities can slip.

Think of getting ready for school. Showering (10 minutes) then dressing (5) takes 15. Breakfast in parallel takes 8. The shower-and-dress chain is critical; breakfast has 7 minutes of slack.

Tiny example: path A-B takes 12 days, path A-C takes 9. The project takes 12 days. C can slip 3 days without delaying the end.

Words to know:
- **Critical path**: the longest path, with zero total float.
- **Forward pass**: calculating earliest starts and finishes.
- **Backward pass**: calculating latest starts and finishes.
- **Total float**: how long an activity can slip without delaying the project.
- **Free float**: how long it can slip without delaying the next activity.

## The two passes

Using a day-zero convention, an activity runs from ES to EF = ES + duration.

- **Forward pass:** ES = the largest EF of its predecessors. It gives the earliest finish of the project.
- **Backward pass:** LF = the smallest LS of its successors, starting from the project finish. LS = LF - duration.
- **Total float** = LS - ES (equally LF - EF): delay allowed without moving the project end.
- **Free float** = smallest ES of successors - own EF: delay allowed without moving any successor's early start.

Some textbooks start day 1, so ES = 1 and EF = ES + duration - 1. Float comes out the same. Pick one convention and stay with it.

The **critical path** is the longest path; it has zero total float when the plan ends on its calculated date. Negative float means the imposed date is already impossible.

## A worked network

| Activity | Duration | Predecessors |
|---|---|---|
| A | 3 | none |
| B | 4 | A |
| C | 2 | A |
| D | 5 | B |
| E | 6 | B, C |
| F | 2 | D, E |

Forward: A 0-3, B 3-7, C 3-5, D 7-12, E 7-13 (B finishes later than C), F 13-15. Backward from 15: F LS 13, D LF 13 so LS 8, E LF 13 so LS 7, B LF is the smaller of 8 and 7, so 7 and LS 3, C LF 7 so LS 5, A LF 3 and LS 0.

```js run
const net = { A: [3, []], B: [4, ["A"]], C: [2, ["A"]], D: [5, ["B"]], E: [6, ["B", "C"]], F: [2, ["D", "E"]] };
function cpm(n) {
  const ids = Object.keys(n), es = {}, ef = {}, ls = {}, lf = {};
  for (const i of ids) { es[i] = Math.max(0, ...n[i][1].map(p => ef[p])); ef[i] = es[i] + n[i][0]; }
  const end = Math.max(...ids.map(i => ef[i]));
  const succ = i => ids.filter(j => n[j][1].includes(i));
  for (const i of [...ids].reverse()) {
    lf[i] = Math.min(end, ...succ(i).map(s => ls[s]));
    ls[i] = lf[i] - n[i][0];
  }
  return ids.map(i => {
    const free = Math.min(end, ...succ(i).map(s => es[s])) - ef[i];
    return `${i} ES${es[i]} EF${ef[i]} LS${ls[i]} LF${lf[i]} total ${ls[i] - es[i]} free ${free}`;
  });
}
cpm(net).forEach(l => console.log(l));
```

A, B, E and F have zero total float, so the path is 15 days long. D has 1 and C has 2. (The cell relies on activities being listed in dependency order.)

## Free is not total

Total float is shared along a chain; free float belongs to one activity. If B and C run in series off the critical path with 2 days of float, B has total 2 and free 0: any B delay eats C's start, though the end date is safe. If someone upstream spends the float, the person downstream discovers there is none. That is why float ownership should be discussed, not assumed.

## What senior people add

- **Near-critical paths** matter. A path 1 day shorter becomes critical after a 2-day gain elsewhere.
- **Merge bias:** where parallel paths join, the chance that all arrive on time is lower than for any one. A single date from CPM is optimistic, and simulation shows it.
- **Resource constraints** can make a different sequence the true driver. A critical path adjusted for resources is sometimes called the critical chain, which also places buffers at path ends.
- **Agile:** a fixed-length iteration replaces the network for team work, but cross-team and supplier dependencies in hybrid work still need path logic.

## Exercise: total versus free float

Print each activity with total and free float, then the critical path joined by `-`.

```js exercise id=cpm
const n = { A: [2, []], B: [3, ["A"]], C: [1, ["B"]], D: [6, ["A"]], E: [2, ["C", "D"]] };
// TODO lines like "B total 2 free 0", then "critical A-D-E"
```
```text expect id=cpm
A total 0 free 0
B total 2 free 0
C total 2 free 2
D total 0 free 0
E total 0 free 0
critical A-D-E
```
```js solution id=cpm
const n = { A: [2, []], B: [3, ["A"]], C: [1, ["B"]], D: [6, ["A"]], E: [2, ["C", "D"]] };
const ids = Object.keys(n), es = {}, ef = {}, ls = {}, lf = {};
for (const i of ids) { es[i] = Math.max(0, ...n[i][1].map(p => ef[p])); ef[i] = es[i] + n[i][0]; }
const end = Math.max(...ids.map(i => ef[i]));
const succ = i => ids.filter(j => n[j][1].includes(i));
for (const i of [...ids].reverse()) { lf[i] = Math.min(end, ...succ(i).map(s => ls[s])); ls[i] = lf[i] - n[i][0]; }
const crit = [];
for (const i of ids) {
  const tot = ls[i] - es[i], free = Math.min(end, ...succ(i).map(s => es[s])) - ef[i];
  console.log(`${i} total ${tot} free ${free}`);
  if (tot === 0) crit.push(i);
}
console.log("critical " + crit.join("-"));
```

## Interview check

**Q: Can a project have two critical paths?**
> Yes, when two paths tie for longest. Risk is higher, since a slip on either moves the end, and crashing must shorten both.

**Q: Is the critical path the most important work?**
> No. It is the longest-duration chain. A vital low-duration task can have float, and it may still carry the highest business risk.

**Q: A task on the critical path finishes 2 days early. Does the project gain 2 days?**
> Only up to the gap with the next-longest path. Another path may take over.

**Q: What does negative float tell a sponsor?**
> The committed date cannot be met by the current logic, so something must change: scope, logic, resources or the date.

**Q: Who owns float?**
> The schedule, unless the contract says otherwise. In construction claims this gets decided in the contract, so read it.
