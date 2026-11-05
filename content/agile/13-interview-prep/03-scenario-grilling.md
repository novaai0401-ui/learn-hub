---
title: Scenario grilling
description: Team misses Sprints, PO changes scope, silent team, and more, with follow-ups.
minutes: 18
objectives:
  - Use diagnose, act, measure
  - Survive follow-ups
---

## Explain it like I'm 10

In scenario questions, the interviewer describes a messy real situation and asks what you would do. A good frame is to understand first, then decide what to try, then say how you would measure whether it worked.

Think of a doctor. They do not prescribe medicine the moment you walk in; they ask questions, examine you, then suggest a treatment and a check-up date.

Tiny example: "The team misses its Sprint Goal often." Good answer: look at the data, such as goal hit rate over the last 6 Sprints, talk to the team in a retrospective, try one change, then watch whether the rate improves.

Words to know:
- **Scenario**: a realistic problem to solve.
- **Frame**: a repeatable way to structure your answer.
- **Hit rate**: how often a target was met.
- **Trend**: the direction a number moves over time.

## The frame

Diagnose before prescribing; act with the team; measure; set a review. Never start with "I would tell them".

### The team misses Sprints

Diagnose: is there a clear goal? How often planned items carry over? Look for over-forecasting, big stories, unplanned work, dependencies, WIP. Act: forecast at the mean of past results, slice to under 3 days, limit WIP, make unplanned work visible. Measure: Sprint Goal hit rate. *Follow-up: "the manager wants you to make them commit harder."* Show the data; pressure only produces hidden shortcuts.

### The PO changes scope mid-Sprint

First: does it endanger the Sprint Goal? If not, negotiate a swap. If so and the goal is obsolete, the PO may cancel. Understand the cause: fire drills, stakeholder pressure, or poor planning. Suggest shorter Sprints or a capacity buffer for urgent work. *Follow-up: "the CEO asked for it."* Make the trade-off visible to the PO; it remains their call but it has a cost.

### The silent team

Assume nothing. One-to-ones. Is there a dominant person or a manager in the room? Silent writing, pairs, round robin, rotating facilitation, and show raised issues being acted on. *Follow-up: "still silent after a month."* Look to the system: blame, layoffs, or a culture you can name to leadership.

### Others

- **Developer skips Daily Scrum**: ask why; maybe it has no value. *Follow-up: "it is your best engineer."* Same rules. Ask the team what it wants, since they own the event.
- **A manager attends the Retrospective and nobody talks**: speak with the manager first, explain the effect on safety, and offer a summary of agreed improvements.
- **The PO is two people**: identify who has final say; a committee gives the team conflicting orders.
- **A new Scrum Master replaces you mid-programme**: hand over the impediment list and working agreement, not your habits.
- **Team has no testers**: Developers include testing; build skills.
- **Production incident in the Sprint**: fix it; the Sprint Goal may suffer; talk openly.
- **Two teams blame each other**: joint root cause, shared goal.

```js run
function missed(s) {
  const c = [];
  if (!s.goal) c.push("no clear Sprint Goal");
  if (s.planned > s.avg * 1.1) c.push("over-forecasting");
  if (s.unplannedPct > 20) c.push("unplanned work");
  return c.join(", ") || "look deeper";
}
console.log(missed({ goal: false, planned: 40, avg: 30, unplannedPct: 25 }));
```

## Exercise: hit rate trend

Print "improving" if the last three Sprint Goal hits exceed the first three, else "flat".

```js exercise id=tr
const h = [0, 1, 0, 1, 1, 1];
console.log("");
```

```text expect id=tr
improving
```

```js solution id=tr
const h = [0, 1, 0, 1, 1, 1];
const sum = a => a.reduce((x, y) => x + y, 0);
console.log(sum(h.slice(-3)) > sum(h.slice(0, 3)) ? "improving" : "flat");
```

## Interview check

**Q: The team hits its goal but customers are unhappy. What now?**
> That is output without outcome. I would bring real users into Reviews, coach the PO towards outcome-based goals, and add a customer measure so the team sees the gap.

**Q: A developer says Scrum is micro-management. Respond.**
> I ask what makes it feel that way. Usually the stand-up has become reporting to someone. Give it back to the Developers: they own the plan and who does what.

**Q: Your VP wants 20% more velocity.**
> I ask what outcome they want, explain that points inflate on demand, and offer flow work instead: lower WIP, less waiting, and a forecast they can trust.

**Q: Two Sprints are left and the release is at risk.**
> Show the forecast range now, not later. Negotiate scope with the PO early, order by value, and protect the DoD. A late surprise is the real failure.

**Q: What if the team rejects your idea?**
> Fine, they self-manage. I would check they understood it, perhaps propose a small experiment, and otherwise let it go. If the idea protects something essential to Scrum, I would explain the consequence.
