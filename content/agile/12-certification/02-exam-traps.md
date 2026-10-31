---
title: Exam traps
description: Guide wordings that catch candidates, as a drill.
minutes: 8
objectives:
  - Answer tricky Guide questions precisely
---

## Traps

- "The Scrum Master must attend the Daily Scrum": false.
- "Sprint Zero exists": false.
- "Sprint length can vary by need": should be consistent; changing needs care.
- "Developers estimate" is not literal Guide text, but those doing the work size it.
- "Stories are required": false.
- "Velocity is an artifact": false, there are three artifacts.
- "Sprint Goal may be replaced by the Scrum Master": false.
- "Backlog refinement is an event": false.
- "Product Owner decides the Sprint's scope alone": false, Developers select with the PO's input.
- "The Scrum Master must ensure the Daily Scrum happens": the 2020 Guide no longer says this. The Daily Scrum belongs to the Developers.
- "Sprint Planning must take exactly 8 hours": false, that is a maximum for a one-month Sprint.
- "Every Sprint must release": false, it must yield a usable Increment.
- "The Scrum Master manages the team": false, they are accountable for its effectiveness but do not direct the work.
- "Items not Done are partly counted at the Review": false. They are not presented, and go back to the Product Backlog.
- "Refinement must use 10% of capacity": false, that wording left the Guide in 2020.
- "Burndowns are mandatory": false, the Guide cites them as examples.
- "The Guide says servant-leader": not any more. It now says true leaders who serve.

```js run
const qs = [["SM must attend Daily", false], ["Three artifacts", true], ["PO can cancel", true]];
for (const [q, a] of qs) console.log(`${q}: ${a}`);
```

## Exercise: score

Print correct count from answers versus key.

```js exercise id=sc
const key = [false, true, true, false], ans = [false, false, true, false];
console.log(0);
```

```text expect id=sc
3
```

```js solution id=sc
const key = [false, true, true, false], ans = [false, false, true, false];
console.log(key.filter((k, i) => k === ans[i]).length);
```

## Interview check

**Q: How many events does Scrum have?**
> Five: the Sprint, which contains Sprint Planning, the Daily Scrum, the Sprint Review and the Sprint Retrospective. Refinement is an activity, not an event.

**Q: Who decides how much goes in a Sprint?**
> The Developers, with the PO supplying the ordered items and the value proposal. Past performance and upcoming capacity inform that selection.

**Q: Who is responsible for sizing?**
> The Developers who will do the work. The PO may influence them by helping them understand items and select trade-offs. The Guide does not prescribe a technique.

**Q: Must a team release each Sprint?**
> No. Each Sprint must give a usable Increment, but release is a business decision. Value can be delivered at any time, including several times within a Sprint.

**Q: Can a Sprint be longer than a month?**
> No. Longer Sprints let the goal become invalid, add complexity and raise risk. If a team feels it needs longer, that is usually a sign to slice smaller.
