---
title: Kanban with Scrum
description: The Kanban Guide for Scrum Teams, Scrumban, and flow at the Daily Scrum.
minutes: 9
objectives:
  - Add flow to Scrum without breaking it
  - Decide when to move to pure Kanban
---

## Explain it like I'm 10

Scrum and Kanban can be combined. A Scrum team can use Kanban ideas, like a board with WIP limits and flow metrics, inside its Sprints. The Sprint rhythm stays, but work flows more smoothly.

Think of a school term with weekly lessons (Scrum's rhythm), where you also follow a rule of only working on 2 homework tasks at once (Kanban's limit).

Tiny example: the team finishes about 6 items a week and the Sprint is 2 weeks, so it forecasts about 12 items for the Sprint, using throughput instead of story points.

Words to know:
- **Kanban Guide for Scrum Teams**: an official guide on adding flow to Scrum.
- **Throughput forecasting**: predicting from counts of finished items.
- **Service level expectation**: how long most items should take, such as 85% within 5 days.
- **Flow-based Sprint Planning**: planning using flow data.

## Combining

The **Kanban Guide for Scrum Teams** by Scrum.org keeps Scrum intact and adds flow: WIP limits, explicit workflow, and four flow metrics used inside the events. Planning uses throughput to forecast. The Daily Scrum looks at age. The Retrospective tunes workflow. The Sprint stays. **Scrumban** generally means adopting Kanban's pull while keeping some Scrum cadence.

```js run
const cards = [{ n: "A", age: 9 }, { n: "B", age: 2 }, { n: "C", age: 6 }];
const sle = 8;
for (const c of cards.sort((x, y) => y.age - x.age)) {
  console.log(`${c.n} age ${c.age}${c.age > sle ? " over SLE: swarm" : ""}`);
}
```

## Exercise: Sprint forecast

Throughput per Sprint [8, 10, 9]. Print how many items to plan with the floor of the mean.

```js exercise id=fc
const t = [8, 10, 9];
console.log(0);
```

```text expect id=fc
9
```

```js solution id=fc
const t = [8, 10, 9];
console.log(Math.floor(t.reduce((a, b) => a + b) / t.length));
```

## Interview check

**Q: Can Scrum teams use Kanban?**
> Yes. The Kanban Guide for Scrum Teams shows how to keep every Scrum rule and add flow.

**Q: What changes at Daily Scrum?**
> Walk the board right to left and focus on oldest items. The conversation moves from people to work: which item is closest to finishing, and which is ageing past the SLE. It remains the Developers' event, focused on the Sprint Goal.

**Q: When would you drop Sprints?**
> When arrival is unpredictable and the Sprint Goal is meaningless, such as on support.

**Q: Does Kanban need estimates?**
> No. Throughput and cycle time can replace them. You do need items of reasonably consistent size, or at least a stable distribution, so refinement still matters. Monte Carlo on throughput then answers when.

**Q: Kanban has no retrospective. Is that a problem?**
> The Kanban Guide lacks a mandated event, but improving the workflow is a core practice, so use a regular cadence.
