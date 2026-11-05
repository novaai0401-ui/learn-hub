---
title: The five events
description: The Sprint, Planning, Daily Scrum, Review and Retrospective, with timeboxes and rules.
minutes: 14
objectives:
  - State each event's purpose, attendees and timebox
  - Know what may change during a Sprint
---

## Explain it like I'm 10

Scrum has five events. The Sprint is a fixed period, one month or less, that holds the other four: Sprint Planning, the Daily Scrum, the Sprint Review and the Sprint Retrospective. Each event is a chance to look at the work and adjust.

Think of a school term. The term is the container. On day one you plan what to learn, each morning you check in briefly, at the end you show your work to parents, and then you talk about how to study better next term.

Tiny example: in a one-month Sprint the time limits are up to 8 hours of planning, 15 minutes daily, up to 4 hours of review and up to 3 hours of retrospective. Shorter Sprints usually use shorter events.

Words to know:
- **Sprint**: a fixed-length cycle in which an Increment is made.
- **Timebox**: a maximum length for an event.
- **Sprint Planning**: deciding why, what and how for the Sprint.
- **Daily Scrum**: a 15-minute check on progress toward the Sprint Goal.
- **Sprint Review**: a working session with stakeholders to inspect the outcome and decide what comes next; not just a demo.
- **Retrospective**: improving how the team works.

## The Sprint is the container

Sprints are fixed-length, one month or less, and a new one starts immediately after the last. During a Sprint:

- No changes are made that would endanger the Sprint Goal.
- Quality does not decrease.
- The Product Backlog is refined as needed.
- Scope may be clarified and renegotiated with the Product Owner as more is learned.

Only the Product Owner can cancel a Sprint, if the Sprint Goal becomes obsolete.

Sprint Planning addresses three topics. The Product Owner proposes how the product could gain value this Sprint, the whole Scrum Team then collaborates to define the Sprint Goal, and that goal must be final before Planning ends. The Developers choose what to bring in, since they judge what they can do, and they alone plan how. The Review is the second-to-last event; the Retrospective ends the Sprint. Sprint lengths are kept consistent; shorter Sprints mean more feedback and less risk, at a higher coordination cost.

## The events

| Event | Purpose | Max for a one-month Sprint | Who |
|---|---|---|---|
| Sprint Planning | Why valuable, what can be done, how | 8 h | Scrum Team, invited advisers |
| Daily Scrum | Inspect progress to the Sprint Goal, adapt the plan | 15 min, same time and place | Developers |
| Sprint Review | Inspect the outcome and determine adaptations; a working session, not a demo | 4 h | Scrum Team and key stakeholders |
| Sprint Retrospective | Plan ways to increase quality and effectiveness | 3 h | Scrum Team |

Timeboxes are **maximums**; shorter Sprints usually use less, but the Daily Scrum stays 15 minutes. The Retrospective concludes the Sprint. There is no "Sprint 0" or hardening Sprint. Release can happen at any time: the Review is not a gate.

```js run
function timeboxes(weeks) {
  const f = weeks / 4; // proportional rule of thumb; the Guide only says "usually shorter"
  return { planning: 8 * f, review: 4 * f, retro: 3 * f, daily: "15 min" };
}
console.log(timeboxes(2));
```

## Exercise: event hours

Print the total maximum hours of Planning, Review and Retrospective for a 3-week Sprint using the proportional rule (15 h times 3/4).

```js exercise id=hours
const weeks = 3;
let hours = 0; // TODO
console.log(hours);
```

```text expect id=hours
11.25
```

```js solution id=hours
const weeks = 3;
let hours = (8 + 4 + 3) * weeks / 4;
console.log(hours);
```

## Interview check

**Q: Who must attend the Daily Scrum?**
> The Developers. The PO or Scrum Master participate as Developers only if working on Sprint Backlog items.

**Q: Who can cancel a Sprint, and when?**
> Only the Product Owner, if the Sprint Goal becomes obsolete. It is rare and costly. Done work is reviewed, the rest returns to the Product Backlog, and the team replans.

**Q: Can scope change mid-Sprint?**
> Yes, renegotiated with the PO, as long as the Sprint Goal and quality hold.

**Q: Is a Sprint Review a demo?**
> No. It is a working session that inspects the outcome and adapts what comes next.

**Q: Can you release before the Sprint Review?**
> Yes. Value can be delivered any time. The Review is not a release gate; it inspects the outcome, including what has already shipped. Delivering early gives earlier feedback.
