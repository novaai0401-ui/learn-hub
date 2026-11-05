---
title: WIP limits and Little's Law
description: The law, its assumptions, queues, and why utilisation near 100% is ruinous.
minutes: 12
objectives:
  - Apply Little's Law
  - Know its assumptions
  - See utilisation's effect on wait
---

## Explain it like I'm 10

Little's Law links three numbers: average time to finish equals the amount of work in progress divided by how fast work finishes. It shows why limiting work in progress makes things finish faster. It also explains why keeping everyone 100% busy makes waits huge.

Think of a water slide. If 20 kids are in the queue and 4 go down each minute, each kid waits about 5 minutes. Let fewer kids into the queue and each waits less.

Tiny example: 20 items in progress, 4 finished per week, so about 5 weeks each. Halve it to 10 items with the same 4 a week, and it drops to about 2.5 weeks.

Words to know:
- **Little's Law**: average cycle time equals average WIP divided by average throughput.
- **Stable system**: arrivals roughly match departures and work does not pile up.
- **Utilization**: how busy people are; near 100%, waiting time explodes.
- **Context switching**: losing time by jumping between tasks.

Where the picture stops working: the law is about long-run averages, not a promise for any single item.

## The law

**Average cycle time = average WIP / average throughput.** With 20 items and 4 finishing a week, the average item takes 5 weeks. Halve WIP while throughput holds and cycle time halves. It is about **long-run averages of a stable system**: arrivals roughly match departures, all started work finishes, and age does not grow. It is not a forecast of a single item. Multi-tasking also costs context switching (Weinberg's rule of thumb: each extra project takes away a chunk of capacity).

```js run
for (const wip of [20, 10, 5]) console.log(`WIP ${wip}, throughput 4/wk -> ${wip / 4} wk`);
// M/M/1 queue: wait grows as rho/(1-rho)
for (const u of [0.5, 0.8, 0.9, 0.95, 0.99]) {
  console.log(`utilisation ${u}: wait x${(u / (1 - u)).toFixed(1)} of service time`);
}
```

The queueing curve is why a 100% busy team is a slow team. Slack is not waste.

## Exercise: Little

Print the cycle time for WIP 12, throughput 3 per week; then the WIP needed for 2 weeks at the same throughput.

```js exercise id=ll
const wip = 12, tp = 3;
console.log(0, 0);
```

```text expect id=ll
4 6
```

```js solution id=ll
const wip = 12, tp = 3;
console.log(wip / tp, 2 * tp);
```

## Exercise: throughput

20 items in 5 weeks with WIP 8. Print throughput per week and implied cycle time.

```js exercise id=tp
console.log(0, 0);
```

```text expect id=tp
4 2
```

```js solution id=tp
const t = 20 / 5;
console.log(t, 8 / t);
```

## Interview check

**Q: State Little's Law.**
> L = λW: average WIP equals throughput times average cycle time. Rearranged, cycle time = WIP / throughput. It holds for long-run averages, whatever the distribution, so it explains a system rather than predicting a single item.

**Q: What assumptions?**
> A stable system with consistent units, conserved flow, and no growing age. If arrivals outpace departures, or items get abandoned or sit ageing, the arithmetic no longer describes the system. Use the same time unit and item definition for all three numbers.

**Q: Why not just add people?**
> Brooks's law: adding to a late project makes it later in the short term, and a bottleneck elsewhere absorbs them.

**Q: How do you choose a WIP limit?**
> Start near team size or a bit lower, and adjust until flow improves. Pain on the limit is the signal.

**Q: Why not 100% utilisation?**
> Wait time grows sharply near full utilisation, so there is no room for variability.
