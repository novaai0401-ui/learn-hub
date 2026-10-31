---
title: Lean thinking
description: Lean software development, seven wastes, value stream mapping and theory of constraints.
minutes: 10
objectives:
  - Recite the Poppendieck principles
  - Map wastes to software
  - Find a bottleneck in a value stream
---

## Lean

From the Toyota Production System. The Poppendiecks' seven principles: **eliminate waste, amplify learning, decide as late as possible, deliver as fast as possible, empower the team, build integrity in, see the whole.**

| Manufacturing waste | Software |
|---|---|
| Inventory | Unfinished work |
| Overproduction | Extra features |
| Extra processing | Relearning |
| Transport | Handoffs |
| Waiting | Delays |
| Motion | Task switching |
| Defects | Defects |

**Value stream mapping** shows each step with touch and wait. **Theory of Constraints** (Goldratt): improving anything other than the bottleneck does not raise throughput. **Muda** means waste, **kaizen** continuous improvement, and **gemba** going to where the work is done.

```js run
const steps = [
  { n: "code", rate: 10 }, { n: "review", rate: 4 }, { n: "test", rate: 6 }, { n: "deploy", rate: 20 },
];
const b = steps.reduce((m, s) => (s.rate < m.rate ? s : m));
console.log(`system throughput ${b.rate}/week, constrained by ${b.n}`);
```

## Exercise: VSM

Print total touch hours, wait hours and efficiency percent to 1 decimal for the steps.

```js exercise id=vsm
const s = [{ t: 4, w: 16 }, { t: 2, w: 30 }, { t: 1, w: 7 }];
console.log("");
```

```text expect id=vsm
7 53 11.7
```

```js solution id=vsm
const s = [{ t: 4, w: 16 }, { t: 2, w: 30 }, { t: 1, w: 7 }];
const t = s.reduce((a, x) => a + x.t, 0), w = s.reduce((a, x) => a + x.w, 0);
console.log(t, w, (t / (t + w) * 100).toFixed(1));
```

## Interview check

**Q: Name software wastes.**
> Partially done work, extra features, relearning, handoffs, delays, task switching, defects.

**Q: What is the Theory of Constraints?**
> A system's output is limited by its bottleneck, so work there first. Goldratt's steps: identify the constraint, exploit it, subordinate everything else to it, elevate it, repeat. Speeding up a non-bottleneck only grows a queue.

**Q: "Decide as late as possible" means what?**
> The last responsible moment, when you have the most information but before options close.

**Q: Lean and Scrum link?**
> The 2020 Guide founds Scrum on empiricism and lean thinking. Lean thinking means reducing waste and focusing on essentials, which is why events are timeboxed and WIP is kept small. Pull and short cycles are lean ideas.

**Q: How do you run a value stream map?**
> Walk a real item start to finish with those doing it, recording touch and wait, then target the largest wait.
