---
title: Kanban basics
description: Origins, Anderson's method, and the Kanban Guide's three practices.
minutes: 10
objectives:
  - Describe the core Kanban practices
  - Contrast pull with push
  - Explain SLE and policies
---

## Explain it like I'm 10

Kanban is a method for managing work by making it visible on a board and limiting how much is in progress at once. It started in Toyota's factories and was adapted for knowledge work. Instead of fixed Sprints, work flows through continuously.

Think of a cafe with only 4 cups on the counter. A new order is only started when a cup is free. That stops the barista starting 10 drinks and finishing none.

Tiny example: the "Testing" column has a limit of 3 and already holds 3 cards. A developer cannot pull a new card into Testing; they help test instead.

Words to know:
- **Kanban board**: columns showing each step of the work.
- **WIP limit**: the maximum number of items allowed in a step.
- **Pull system**: start new work only when there is capacity.
- **Flow**: smooth movement of work from start to finish.
- **Toyota Production System**: the factory approach where kanban began.

## Origins

Kanban comes from Toyota's signal cards controlling inventory. David Anderson adapted it to knowledge work; his method has six practices: visualise, limit WIP, manage flow, make policies explicit, feedback loops, improve collaboratively. **The Kanban Guide** (first published 2020, by Vacanti, Coleman and others at kanbanguides.org; current version v2025.5) reduces this to three: **defining and visualising a workflow, actively managing items in a workflow, and improving the workflow.**

Kanban starts with what you do now, no roles or timeboxes. Work is **pulled** when there is capacity, not pushed. A **Service Level Expectation** is a forecast with two parts, an elapsed time and a probability, such as "85% of items finish in 8 days or less". It comes from historical cycle times (a best guess is allowed until data exists) and is held in the Definition of Workflow. The Guide says the number of items from started to finished must be explicitly controlled and leaves the method open; a column WIP limit is the usual way.

```js run
const col = { todo: 5, doing: 3, review: 2, done: 9 };
const wip = { doing: 3, review: 2 };
for (const k of Object.keys(wip)) {
  console.log(`${k}: ${col[k]}/${wip[k]} ${col[k] >= wip[k] ? "full, do not pull" : "can pull"}`);
}
```

## Exercise: can pull

Print whether a card can move to `review` given a limit 2 and current 1 (true), and then 2 (false).

```js exercise id=pull
const canPull = (cur, lim) => false;
console.log(canPull(1, 2), canPull(2, 2));
```

```text expect id=pull
true false
```

```js solution id=pull
const canPull = (cur, lim) => cur < lim;
console.log(canPull(1, 2), canPull(2, 2));
```

## Interview check

**Q: Kanban versus Scrum?**
> Scrum has timeboxes and accountabilities; Kanban has continuous flow, explicit WIP limits and no required roles.

**Q: What is an SLE?**
> A probabilistic forecast of cycle time based on your history, such as 85% in 8 days.

**Q: What is pull?**
> Starting work only when there is capacity, signalled by the WIP limit. Push loads people until they are busy, whereas pull keeps the system below capacity so that work moves.

**Q: When is Kanban a better fit?**
> Support, ops and unpredictable arrival. Priorities there change faster than a Sprint and a Sprint Goal means little. Continuous flow also suits teams already delivering many times a day.

**Q: Why "stop starting, start finishing"?**
> Work only yields value once finished, so finishing beats starting. When capacity frees up, the first move is to help an existing item across the line, because more WIP means longer cycle times.
