---
title: Scrum, Kanban and flow as a lead
description: What a lead actually does in Scrum and Kanban, WIP limits, Little's law, and choosing a process that fits the team.
minutes: 14
objectives:
  - Contrast Scrum and Kanban and pick one for a given team
  - Use Little's law to reason about WIP, throughput and cycle time
  - Describe the lead's role in planning, standups and retrospectives
---

## Explain it like I'm 10

Scrum and Kanban are two common ways teams organise work. A lead's job is to help the team flow smoothly, not to run meetings for their own sake.

**Picture it:** a school canteen. Scrum is like planning a set menu every two weeks and checking how it went. Kanban is like a queue where cooks take the next order when ready, with a rule that only three dishes can be cooking at once so nothing burns. If too many dishes are started at once, every dish takes longer.

**Tiny example:** Little's law: average waiting items equals arrival rate times time spent. If 10 tickets are in progress and the team finishes 5 a week, each ticket takes about 2 weeks. Halve the work in progress and, at the same pace, tickets finish in about 1 week.

**Words to know:**
- **Scrum**: fixed-length sprints with planning, daily stand-ups, review and retrospective.
- **Kanban**: a continuous flow of work on a board, limited by WIP.
- **Sprint**: a fixed work period, often two weeks.
- **WIP limit**: a cap on how many items are in progress.
- **Little's law**: WIP equals throughput times cycle time.
- **Throughput**: items finished per unit of time.

## Scrum and Kanban in one table

| | Scrum | Kanban |
|---|---|---|
| Cadence | fixed sprints (1–4 weeks, per the Scrum Guide 2020) | continuous flow |
| Roles | Product Owner, Scrum Master, Developers | none prescribed |
| Commitment | Sprint Goal | WIP limits per column |
| Key metric | sprint goal met, velocity (team-internal) | cycle time, throughput |
| Change mid-cycle | discouraged (protect the Sprint Goal) | any time, pull when capacity frees |
| Fits | product teams building features with a roadmap | platform, support, ops, interrupt-heavy teams |

Many real teams run a hybrid ("Scrumban"): sprint cadence for planning and review, WIP limits and flow metrics for execution.

## Little's law

For a stable system (John Little, 1961):

```text
average WIP = throughput x average cycle time
=> cycle time = WIP / throughput
```

If your team finishes 5 items a week and has 20 items in progress, the average item takes 4 weeks. **To go faster, start less.** This is the single most useful argument a lead has against "let's just start the next thing too".

```js run
// Little's law: cycle time = WIP / throughput (stable system, throughput held constant)
for (const wip of [4, 8, 16]) {
  const throughputPerWeek = 4; // finishing rate barely changes with more WIP (it often drops)
  console.log(`WIP ${String(wip).padStart(2)} -> avg cycle time ${(wip / throughputPerWeek).toFixed(1)} weeks`);
}
```

The simplification: throughput is held constant. In reality more WIP usually *lowers* throughput through context switching, so cycle time gets worse faster than the formula shows.

## What the lead does

- **Planning:** make sure items are sliced and understood *before* planning (backlog refinement), surface dependencies and risks, protect capacity for debt and on-call.
- **Standup:** walk the board right to left ("what is closest to done, and what blocks it?") rather than a round of status reports.
- **Retros:** create safety, pick one or two actions with owners, and follow up next time. A retro whose actions never happen teaches the team retros are pointless.
- **Shield and connect:** absorb interruptions, route requests through the product owner, and keep the team connected to why the work matters.
- **Do not be the bottleneck:** if every PR or decision waits for you, you are reducing throughput.

## Exercise: Little's law

Write `flow(wip, throughputPerWeek)` returning cycle time in weeks rounded to 1 decimal, and `wipForTarget(targetCycleWeeks, throughputPerWeek)` returning the max WIP (floor) that hits the target. Print the four lines shown.

```js exercise id=littles-law
function flow(wip, throughputPerWeek) {
  // TODO
  return 0;
}
function wipForTarget(targetCycleWeeks, throughputPerWeek) {
  // TODO
  return 0;
}
console.log(flow(20, 5));
console.log(flow(9, 4));
console.log(wipForTarget(1.5, 5));
console.log(wipForTarget(2, 3.5));
```

```text expect id=littles-law
4
2.3
7
7
```

```js solution id=littles-law
function flow(wip, throughputPerWeek) {
  return Math.round((wip / throughputPerWeek) * 10) / 10;
}
function wipForTarget(targetCycleWeeks, throughputPerWeek) {
  return Math.floor(targetCycleWeeks * throughputPerWeek);
}
console.log(flow(20, 5));
console.log(flow(9, 4));
console.log(wipForTarget(1.5, 5));
console.log(wipForTarget(2, 3.5));
```

## Interview check

**Q: Scrum or Kanban for a platform team that handles requests from many product teams?**
> Usually Kanban: work arrives unpredictably and priorities shift, so fixed sprint commitments break. Use WIP limits, explicit classes of service (expedite vs standard) and cycle-time SLAs.

**Q: State Little's law and one practical use.**
> Average WIP = throughput x average cycle time. If cycle time is too long, reduce WIP: stop starting and start finishing.

**Q: How do you run a standup that is not a status meeting?**
> Walk the board from the right (closest to done), focus on blockers and flow, keep it to 15 minutes, and take detailed discussions offline with only the people needed.

**Q: Your retros produce the same complaints every time. What do you change?**
> Limit to one or two actions with named owners and dates, review them at the start of the next retro, vary the format, and escalate systemic issues the team cannot fix itself so they see progress.

**Q: Is velocity a good performance metric?**
> No. It is a team-internal planning aid. Used as a target or compared across teams it gets inflated and stops meaning anything.
