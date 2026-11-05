---
title: Rapid-fire drill
description: Sixty seconds per answer.
minutes: 10
objectives:
  - Answer fast and exact
---

## Explain it like I'm 10

Rapid fire is a drill of many short questions you answer quickly. It builds instant recall of Scrum facts and quick agile maths, like forecasting from velocity.

Think of quick-fire quiz rounds on TV. No time to look things up; you just know or you don't.

Tiny example: "WIP 6, throughput 2 a week, cycle time?" Answer: 3 weeks. "Daily Scrum timebox?" Answer: 15 minutes. "Who orders the Product Backlog?" Answer: the Product Owner. Cover the answer column, say yours out loud, then check; any card you miss goes back in the pile for tomorrow.

Words to know:
- **Recall**: remembering without looking.
- **Quick maths**: simple sums used in agile, such as dividing work by velocity.
- **Timebox**: an event's maximum length.
- **Drill**: repeated practice.

Cover the answers.

| Q | A |
|---|---|
| Max team size? | Typically 10 or fewer |
| Who defines the Sprint Goal? | The whole Scrum Team |
| Daily Scrum for? | Developers |
| Who cancels? | PO |
| Accountabilities? | Developers, PO, SM |
| Pillars? | Transparency, inspection, adaptation |
| Values? | Commitment, focus, openness, respect, courage |
| Is refinement an event? | No |
| INVEST? | Independent, Negotiable, Valuable, Estimable, Small, Testable |
| Flow metrics? | WIP, throughput, cycle time, age |
| Little's Law? | CT = WIP / TP |
| DORA count? | Five |
| WSJF? | Cost of Delay / size |
| XP values? | Communication, simplicity, feedback, courage, respect |
| Sprint Planning topics? | Why, what, how |
| Who owns the Sprint Backlog? | Developers |
| Who orders the Product Backlog? | PO, accountable |
| Max Sprint length? | One month |
| Who is at the Review? | Scrum Team and key stakeholders |
| Commitment of the Increment? | Definition of Done |
| Goal obsolete? | PO may cancel |
| Burnup advantage? | Shows scope change |
| SLE parts? | Elapsed time and probability |
| Earliest warning metric? | Work item age |
| Kanban Guide practices? | Define and visualise, manage items, improve workflow |
| Theory of Constraints? | Improve the bottleneck |
| Nexus teams? | About 3 to 9 |
| LeSS teams? | 2 to 8, then LeSS Huge |
| ART size? | 50 to 125 people |
| PI length? | Usually 8 to 12 weeks |
| Goodhart? | A target stops being a good measure |
| EBM areas? | Current Value, Unrealized Value, Ability to Innovate, Time to Market |
| PSM I? | 80 questions, 60 minutes, 85% |
| CSM? | 50 questions, 60 minutes, 74% |

```js run
console.log(`Sprint Planning for 2 weeks: about ${8 / 2}h`);
```

## Exercise: quick maths

WIP 6, throughput 2 per week. Print cycle time.

```js exercise id=q
console.log(0);
```

```text expect id=q
3
```

```js solution id=q
console.log(6 / 2);
```

## Interview check

**Q: Who creates the Sprint Goal?**
> The whole Scrum Team, in Sprint Planning, after the PO proposes how the product could gain value. It must be final before Planning ends.

**Q: How long is a Daily Scrum?**
> 15 minutes, at the same time and place each working day, whatever the Sprint length. Developers may hold other conversations afterwards.

**Q: Does the SM have to attend the Retrospective?**
> Yes. The Retrospective is for the whole Scrum Team, and the SM is a member. They can hand facilitation to someone else and take part.

**Q: How many POs per product?**
> One person, not a committee. They can delegate work and represent many stakeholders, but stay accountable. Several teams on a product share that one PO.

**Q: Is a hardening Sprint allowed?**
> Scrum has no such thing. Every Sprint must give a usable, Done Increment, so a hardening Sprint shows that earlier work was not Done. Strengthen the DoD and automate.
