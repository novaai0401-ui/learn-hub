---
title: Lean thinking
description: Lean software development, seven wastes, value stream mapping and theory of constraints.
minutes: 10
objectives:
  - Recite the Poppendieck principles
  - Map wastes to software
  - Find a bottleneck in a value stream
---

## Explain it like I'm 10

Lean thinking is about delivering value while cutting out waste, things that use time but add no value for the customer. It came from Toyota and focuses on flow, learning, and improving step by step.

Think of a school morning. Brushing teeth adds value. Searching 10 minutes for lost shoes is waste. Putting shoes by the door every night removes it.

Tiny example: a value stream map shows a feature took 30 days, but only 3 days were real work. The rest was waiting for approval and handoffs. Fixing approvals saves more than coding faster.

Words to know:
- **Waste**: anything that does not add value, like waiting or rework.
- **Value stream map (VSM)**: a picture of every step from idea to customer, with times.
- **Kaizen**: continuous small improvement.
- **Pull**: produce only what is needed when it is needed.
- **Poppendiecks**: authors who translated lean ideas into software.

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
