---
title: Working with the PO and management
description: The SM-PO partnership, stakeholders, and coaching leaders.
minutes: 11
objectives:
  - Coach a Product Owner
  - Handle managers who reach into the team
  - Shield without isolating
---

## Explain it like I'm 10

A Scrum Master helps the Product Owner manage the backlog well and helps managers support the team instead of micromanaging it. Good relationships here protect the team's focus and make sure the right things get built.

Think of a school trip. The teacher (Product Owner) decides where to go; the head teacher (management) approves money and time. A good helper makes sure the plan is clear and that nobody keeps changing the bus route mid-journey.

Tiny example: the backlog has 120 points of work, and the team does about 30 points a Sprint. So the Scrum Master can show management it will take about 4 Sprints, which helps set realistic expectations.

Words to know:
- **Product Backlog management**: keeping the list of work clear and ordered.
- **Stakeholder**: someone with interest in the product, like a manager or user.
- **Micromanagement**: controlling every small detail of the team's work.
- **Forecast**: a likely range, not a promise.

## With the PO

Partners. Help the PO write outcome-based goals, keep about two Sprints of ready work, and say no with data. If absent, make the cost visible and agree a delegate. Traps: a proxy with no authority; a ticket manager; a PO who assigns work.

## With management

Managers move from directing work to building the system: hiring, growth, removing barriers. Offer concrete asks: stay out of the Sprint, attend Reviews, fund tooling. Think **filter**, not shield: stakeholders reach the team through the PO and the Review; isolation stops customer learning. If asked to compare teams, explain that points are not comparable.

```js run
function tradeoff(backlog, velocity, sprintsLeft, extra) {
  const capacity = velocity * sprintsLeft, need = backlog + extra;
  return need <= capacity ? "fits" : `over by ${need - capacity} pts: drop scope or move date`;
}
console.log(tradeoff(100, 25, 4, 0));
console.log(tradeoff(100, 25, 4, 30));
```

## Exercise: sprints needed

Print Sprints required for 101 points at velocity 25.

```js exercise id=need
const need = 101, v = 25;
console.log(0);
```

```text expect id=need
5
```

```js solution id=need
const need = 101, v = 25;
console.log(Math.ceil(need / v));
```

## Interview check

**Q: Your PO is rarely available. What do you do?**
> Understand why, quantify the wait, agree slots or a delegate; if it persists, raise it with the sponsor.

**Q: A manager asks developers for daily status.**
> Understand the need, redirect to the board, Review and forecast. I ask what decision the status supports. Usually a shared board or a brief weekly forecast solves it, and the interruptions stop without a fight.

**Q: PO and developers disagree on tech debt. Who decides?**
> The PO orders the backlog; Developers own quality. Express debt in value terms; quality below the DoD is not negotiable.

**Q: A stakeholder goes directly to a developer.**
> A quick question is fine; new work goes through the PO. I coach both sides.

**Q: How do you coach a leader?**
> Start with their goals, show data, and give specific behaviours. I ask permission, stay curious rather than correct them, and agree one experiment, such as attending a Review and asking about outcomes.
