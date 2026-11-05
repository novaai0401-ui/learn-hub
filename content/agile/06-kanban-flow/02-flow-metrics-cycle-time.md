---
title: Flow metrics and cycle time
description: WIP, throughput, cycle time, work item age, flow efficiency and percentiles.
minutes: 11
objectives:
  - Compute the four flow metrics
  - Calculate flow efficiency
  - Use percentiles, not averages
---

## Explain it like I'm 10

Flow metrics measure how work moves through a system. The main four are how much is in progress, how long items take, how many finish, and how long current items have been waiting. They help find slow spots.

Think of a school lunch line. How many kids are in line, how long each kid waits, how many get food per minute, and who has been standing there forever.

Tiny example: a task took 10 days from start to finish, but people only actively worked on it for 2. Its flow efficiency is 2 out of 10, so 20%. The rest was waiting.

Words to know:
- **WIP**: work in progress, started but not finished.
- **Cycle time**: time from start to finish for one item.
- **Throughput**: how many items finish per period.
- **Work item age**: how long an unfinished item has been in progress.
- **Flow efficiency**: active work time divided by total time.

## The four

The Kanban Guide's mandatory four: **WIP** (items started, not finished), **Throughput** (items finished per unit time), **Work Item Age** (time since started, for items still in progress), **Cycle Time** (elapsed started to finished; teams may rename it, for example Flow Time). **Lead time** usually means from request to delivery. Work item age is the earliest per-item warning: it speaks up before an item becomes a bad cycle time, while cycle time is only known afterwards.

**Flow efficiency** = active time / total elapsed. Typical knowledge work is low: most of the elapsed time is waiting.

This lesson counts days inclusively, so started and finished the same day is 1 day. That is a common convention, not a rule of the Guide; state which one you use.

```js run
const items = [{ s: 1, e: 3 }, { s: 2, e: 9 }, { s: 3, e: 4 }, { s: 5, e: 20 }, { s: 6, e: 8 }];
const ct = items.map(i => i.e - i.s + 1).sort((a, b) => a - b);
console.log("cycle times", ct.join(","));
const avg = ct.reduce((a, b) => a + b) / ct.length;
console.log("mean", avg, "median", ct[Math.floor(ct.length / 2)], "max", ct.at(-1));
```

The mean is pulled up by the single 16-day outlier; use percentiles on a scatterplot, as cycle times are right-skewed.

## Exercise: flow efficiency

Touch time 2 days out of 10 elapsed. Print as a percent.

```js exercise id=fe
const active = 2, total = 10;
console.log("0%");
```

```text expect id=fe
20%
```

```js solution id=fe
const active = 2, total = 10;
console.log(`${active / total * 100}%`);
```

## Exercise: aged items

Print the ids of in-progress items older than the SLE of 8 days at day 20, with start days given (inclusive age: 20 - s + 1).

```js exercise id=age
const wip = [{ id: "a", s: 18 }, { id: "b", s: 10 }, { id: "c", s: 13 }];
console.log("");
```

```text expect id=age
b
```

```js solution id=age
const wip = [{ id: "a", s: 18 }, { id: "b", s: 10 }, { id: "c", s: 13 }];
console.log(wip.filter(i => 20 - i.s + 1 > 8).map(i => i.id).join(","));
```

Check: b is 11, c is exactly 8, not over.

## Interview check

**Q: Lead time versus cycle time?**
> Lead time starts at the customer request; cycle time at work start. Definitions vary, so say yours.

**Q: Why percentiles?**
> Cycle times are skewed; the mean hides tail risk. "85% within 8 days" tells a customer far more than an average of 6.4 days, which most items do not resemble.

**Q: Which metric warns earliest?**
> Work item age. Throughput and cycle time tell you only after items finish. Compare the age with your SLE and act on items approaching it, usually at the Daily Scrum.

**Q: What does a cumulative flow diagram show?**
> Bands for each state over time; band width is WIP and a widening band is a bottleneck.

**Q: Flow efficiency of 15%. What now?**
> Attack wait states: reviews, handoffs, approvals. Faster coding hardly matters.
