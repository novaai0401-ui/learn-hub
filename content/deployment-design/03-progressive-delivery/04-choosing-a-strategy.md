---
title: Choosing a strategy
description: A decision procedure that weighs compatibility, traffic, capacity, statefulness and risk.
minutes: 10
objectives:
  - Choose a strategy from constraints, and defend it
  - Recognise when a strategy gives false comfort
---

## Explain it like I'm 10

There is no single best way to deploy. This lesson gives a step-by-step way to choose, based on questions like: can old and new versions run together, how much traffic is there, how much spare capacity do you have, does the app store data, and how bad would a failure be?

Think of choosing how to cross a river. If it is shallow, just walk (recreate). If you have a spare boat, build the new bridge beside the old one and switch (blue-green). If the water is deep and you are unsure, send one brave scout first (canary). Your choice depends on the river, the boats and how precious the cargo is.

Tiny example: an online shop with heavy traffic, versions compatible, spare capacity limited: choose a canary with automated analysis. A batch job that runs nightly and cannot have two copies at once: recreate. A payment service with high risk and spare capacity: blue-green plus canary.

Words to know:
- **Compatibility**: whether old and new versions can safely run together.
- **Capacity**: spare servers or resources available.
- **Stateful**: an app that keeps important data or sessions.
- **Risk**: how costly a failure would be.
- **Decision procedure**: an ordered set of questions leading to a choice.

Interviewers do not want the name of a strategy. They want the constraints that lead there. Ask these in order:

1. **Can two versions coexist?** If not: recreate or blue-green.
2. **Is there enough traffic to measure?** If not: canary evidence is weak.
3. **Is there capacity for a second stack?** If not: rolling.
4. **What is the cost of a bad minute?** High: canary plus flags plus automatic rollback.
5. **Are behaviours separable from binaries?** Then flags release them.
6. **Is the concern global shared fate?** Add rings by region.

```js run
const cases = { "stateful singleton": "recreate", "payments API": "canary + flags", "internal admin tool": "rolling" };
for (const [k, v] of Object.entries(cases)) console.log(k.padEnd(20), v);
```

**False comfort**: a canary without metrics, blue-green without schema compatibility, and rolling with an uncheckable rollback are all theatre. State what evidence each stage produces.

## Exercise: recommend

```js exercise id=choose
// Apply in order:
// !coexist -> "blue-green" if spareCapacity, else "recreate"
// highTraffic && highRisk -> "canary"
// spareCapacity && highRisk -> "blue-green"
// else "rolling"
function pick(c) {
  return ""; // TODO
}
const b = { coexist: true, highTraffic: true, highRisk: true, spareCapacity: true };
console.log(pick({ ...b, coexist: false }));
console.log(pick({ ...b, coexist: false, spareCapacity: false }));
console.log(pick(b));
console.log(pick({ ...b, highTraffic: false }));
console.log(pick({ ...b, highRisk: false }));
```

```text expect id=choose
blue-green
recreate
canary
blue-green
rolling
```

```js solution id=choose
function pick(c) {
  if (!c.coexist) return c.spareCapacity ? "blue-green" : "recreate";
  if (c.highTraffic && c.highRisk) return "canary";
  if (c.spareCapacity && c.highRisk) return "blue-green";
  return "rolling";
}
const b = { coexist: true, highTraffic: true, highRisk: true, spareCapacity: true };
console.log(pick({ ...b, coexist: false }));
console.log(pick({ ...b, coexist: false, spareCapacity: false }));
console.log(pick(b));
console.log(pick({ ...b, highTraffic: false }));
console.log(pick({ ...b, highRisk: false }));
```

## Interview check

**Q: Pick a strategy for a Next.js front end on a CDN.**
> Static assets are versioned and immutable, so old tabs keep working. Keep old chunks available, deploy new assets first, then switch HTML, and use flags for behaviour. Version skew between client and server is the main hazard.

**Q: For a Kafka consumer?**
> Rolling or canary by consumer group needs message-format compatibility, since rebalances and both versions touch the same topics. Use schema compatibility rules. A separate shadow group can test on a mirror topic.

**Q: For a monolith with a single database?**
> Rolling or blue-green, plus flags, and strict expand/contract because the shared schema is the coupling point.

**Q: For an ML model?**
> Shadow first to compare predictions, then canary, then A/B on business metrics.

**Q: What would make you reject canary?**
> Too little traffic, versions that cannot coexist, or no trustworthy metrics.
