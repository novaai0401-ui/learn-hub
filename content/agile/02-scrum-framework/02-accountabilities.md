---
title: The three accountabilities
description: Developers, Product Owner and Scrum Master, and exactly who owns what.
minutes: 12
objectives:
  - State what each accountability owns
  - Answer the "who decides" questions correctly
---

## Explain it like I'm 10

A Scrum Team has three accountabilities: the Product Owner, who decides what is most valuable to build next; the Developers, who build it and decide how; and the Scrum Master, who helps everyone use Scrum well and removes obstacles.

Think of a school play. The director chooses which scenes matter most, the actors and stage crew work out how to perform them, and a coach helps everyone rehearse well and clears problems like a missing costume.

Tiny example: a manager asks the Developers to add a feature mid-Sprint. The Product Owner decides whether it goes in the Product Backlog and how it is ordered; the Developers decide how to do the work they have planned.

Words to know:
- **Accountability**: what someone is answerable for; Scrum uses this word instead of "role" since 2020.
- **Product Owner**: maximizes product value and orders the Product Backlog.
- **Developers**: everyone who creates the Increment, not only coders.
- **Scrum Master**: accountable for the team's effectiveness with Scrum.
- **Self-managing**: the team decides who does what, when and how.

## The Scrum Team

One Scrum Master, one Product Owner and Developers. Typically 10 or fewer people, with no sub-teams or hierarchies. It is cross-functional and self-managing. The whole Scrum Team is accountable for creating a valuable, useful Increment every Sprint. The 2020 Guide says **accountabilities**, not roles, and **Developers**, not "Development Team".

| Accountable | For |
|---|---|
| **Developers** | Creating the Sprint Backlog, instilling quality through the Definition of Done, adapting the plan daily, holding each other accountable |
| **Product Owner** | Maximizing product value; developing and communicating the Product Goal, creating and ordering items, keeping the backlog transparent. May delegate the work, stays accountable. One person, not a committee |
| **Scrum Master** | Establishing Scrum as defined, and the Scrum Team's effectiveness. "True leaders who serve" |

"Developers" includes anyone who creates the Increment: testers, designers, analysts. Those wanting to change the Product Backlog convince the Product Owner.

```js run
const owner = {
  "order the Product Backlog": "Product Owner",
  "Sprint Backlog plan": "Developers",
  "team effectiveness": "Scrum Master",
  "cancel a Sprint": "Product Owner",
};
for (const [k, v] of Object.entries(owner)) console.log(`${k}: ${v}`);
```

## Exercise: who decides

Complete the map.

```js exercise id=who
const who = { sprintBacklogPlan: "?", productGoal: "?", teamEffectiveness: "?" };
console.log(who.sprintBacklogPlan, "|", who.productGoal, "|", who.teamEffectiveness);
```

```text expect id=who
Developers | Product Owner | Scrum Master
```

```js solution id=who
const who = { sprintBacklogPlan: "Developers", productGoal: "Product Owner", teamEffectiveness: "Scrum Master" };
console.log(who.sprintBacklogPlan, "|", who.productGoal, "|", who.teamEffectiveness);
```

## Interview check

**Q: Can the PO and Scrum Master be the same person?**
> The Guide does not forbid it, but the focuses conflict: value push versus process and team health. I would advise against it.

**Q: Can a Scrum Master serve several teams?**
> Yes. Effectiveness is the test, not a headcount rule. The Guide sets no rule, so ask whether both teams get what they need. Two is often workable, while more usually turns the role into event facilitation.

**Q: Who assigns tasks?**
> Nobody outside the Developers. They self-manage. The Scrum Master and PO do not, and neither does a manager. If people wait to be assigned, I coach pulling work towards the Sprint Goal.

**Q: Is a Product Owner committee allowed?**
> No. The PO is one person, who may represent many stakeholders and delegate work.

**Q: Why did 2020 drop "Development Team"?**
> To end the idea of a team inside the team and the us-and-them with the PO. One Scrum Team, one goal.
