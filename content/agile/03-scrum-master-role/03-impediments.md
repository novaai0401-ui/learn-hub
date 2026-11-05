---
title: Impediments
description: Team blockers versus organisational ones, escalation, and ageing.
minutes: 11
objectives:
  - Distinguish a problem from an impediment
  - Run an impediment backlog with ageing
  - Escalate with a clear ask
---

## Explain it like I'm 10

An impediment is anything slowing the team down that the team cannot easily fix by itself, such as a missing access right or a slow approval. The Scrum Master helps get these removed, ideally by teaching the team to remove them on its own.

Think of a rock on a bike path. One rock you just step over. But if every rider stops for it every day, someone should move it.

Tiny example: waiting 2 days for test servers, 4 times a Sprint, wastes 8 days of one person's time. Turning that into a cost makes it easier to get the problem fixed by management.

Words to know:
- **Impediment**: a blocker beyond the team's own power to fix quickly.
- **Escalation**: taking a problem to someone with more authority.
- **Impediment backlog**: a visible list of blockers and their status.
- **Cost of delay**: the money or time lost while a problem waits.

## What counts

An impediment is anything slowing the team that it cannot resolve itself. The SM **causes the removal**, not always personally; solving everything breeds dependence.

1. Team can fix it: coach them.
2. Needs a nudge: connect them to the right person.
3. Systemic: approvals, shared environments, staffing. Take it on with data.

A good escalation has the impact, what was tried, the options, and one decision needed.

```js run
const today = 30;
const log = [
  { name: "staging env shared", opened: 2 },
  { name: "flaky test", opened: 25 },
  { name: "security review queue", opened: 10 },
];
const ranked = log.map(x => ({ ...x, age: today - x.opened })).sort((a, b) => b.age - a.age);
for (const x of ranked) console.log(`${x.age}d ${x.name}`);
```

## Exercise: cost per Sprint

Print person-days lost for 3 devs blocked 20% of a 10-day Sprint.

```js exercise id=cost
function cost(devs, pct, days) { return 0; }
console.log(cost(3, 0.2, 10).toFixed(1));
```

```text expect id=cost
6.0
```

```js solution id=cost
function cost(devs, pct, days) { return devs * pct * days; }
console.log(cost(3, 0.2, 10).toFixed(1));
```

## Interview check

**Q: Give an impediment you would not remove personally.**
> Two developers disagree on a framework. I would facilitate rather than decide.

**Q: How do you handle one outside your authority?**
> Quantify the impact, use lateral influence, and escalate with options and one ask.

**Q: Blocker versus impediment?**
> A blocker stops one item; an impediment can be a recurring system condition.

**Q: Where do impediments surface?**
> The Daily Scrum, Retrospective, flow data and one-to-ones. I also look at aged work items and waiting columns, since people often do not name what they have come to accept as normal.

**Q: The same one returns each Sprint. Now what?**
> Find the root cause and move it to the organisation's list with a sponsor and date.
