---
title: Scrum theory, pillars and values
description: Empiricism, lean thinking, transparency, inspection, adaptation, and the five values.
minutes: 11
objectives:
  - Define Scrum's foundation in empiricism and lean thinking
  - Link the three pillars
  - Name the five values and show each under pressure
---

## Explain it like I'm 10

Scrum is a lightweight framework for teams to deliver value in short cycles called Sprints. It rests on empiricism, which means deciding based on what you observe, and on lean thinking. Three pillars and five values hold it up.

Think of learning to ride a bike. You do not read a manual; you try, watch what happens, and adjust. Scrum makes that "try, look, adjust" a regular habit for a team.

Tiny example: each Sprint the team shows what it built (transparency), looks at feedback (inspection), and changes the plan (adaptation).

Words to know:
- **Empiricism**: knowledge comes from experience and observation.
- **Transparency**: the work and progress are visible to everyone involved.
- **Inspection**: regularly checking the work and progress.
- **Adaptation**: changing course when inspection shows a problem.
- **Five values**: commitment, focus, openness, respect and courage.
- **Framework**: a basic structure you fill in, not a full method.

## What Scrum is

The Guide calls Scrum a lightweight framework that helps people, teams and organisations generate value through adaptive solutions for complex problems. It is purposefully incomplete: it prescribes no story points, stand-up questions or charts. It rests on **empiricism** (knowledge comes from experience and decisions from observation) and **lean thinking** (reduce waste, focus on essentials).

## Three pillars

- **Transparency**: the process and work are visible to those doing and receiving it.
- **Inspection**: artifacts and progress are checked frequently to detect problems.
- **Adaptation**: if something deviates beyond acceptable limits, adjust as soon as possible.

The chain matters: inspecting a fiction misleads you, and inspection without adaptation is pointless. So a Scrum Master's first diagnosis of a failing team is often "what can we not see?"

## Five values

**Commitment, Focus, Openness, Respect, Courage.**

| Value | Under pressure it looks like |
|---|---|
| Courage | Saying "that increment is not Done" to a VP |
| Openness | Raising a slip on day 3, not day 10 |
| Focus | Declining a side request that would sink the Sprint Goal |
| Commitment | Holding to the Sprint Goal and supporting each other, not promising every item |
| Respect | Trusting a colleague's judgement even when you would have chosen differently |

```js run
const chain = { transparent: true, inspected: true, adapted: false };
function diagnose(c) {
  if (!c.transparent) return "fix visibility first";
  if (!c.inspected) return "add inspection points";
  if (!c.adapted) return "retros produce no change: fix adaptation";
  return "empiricism working";
}
console.log(diagnose(chain));
```

## Exercise: the values

Print the five values alphabetically, comma separated.

```js exercise id=vals
const v = ["Commitment", "Focus", "Openness", "Respect", "Courage"];
// TODO: sort
console.log(v.join(", "));
```

```text expect id=vals
Commitment, Courage, Focus, Openness, Respect
```

```js solution id=vals
const v = ["Commitment", "Focus", "Openness", "Respect", "Courage"];
console.log([...v].sort().join(", "));
```

## Interview check

**Q: What are the pillars and how do they relate?**
> Transparency, inspection, adaptation. Transparency makes inspection meaningful; inspection reveals when to adapt.

**Q: Is Scrum a methodology?**
> No. It is a deliberately incomplete framework; the team adds its own practices.

**Q: Are the daily three questions required?**
> No. They were removed in 2020. Developers choose any structure that serves the Sprint Goal.

**Q: Give an example of low transparency.**
> A board showing "done" for work not meeting the Definition of Done, so stakeholders decide on a false picture.

**Q: Which value is most tested when a stakeholder pressures the team?**
> Courage, supported by focus and respect: naming the trade-off rather than quietly cutting quality.
