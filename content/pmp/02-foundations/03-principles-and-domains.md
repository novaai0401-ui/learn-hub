---
title: Principles and performance domains
description: Using the six Eighth Edition principles and seven domains as decision tools, and how they relate to the older twelve.
minutes: 10
objectives:
  - Apply each principle to a situation
  - Name the seven domains
  - Explain value delivery
---

## Explain it like I'm 10

Principles are big guiding ideas about how a project manager should behave, like caring for stakeholders and focusing on value. Performance domains are areas of activity, like planning or delivery, that must work together. They guide judgment rather than being step-by-step rules.

Think of a school's values ("be kind, be curious") and its subjects (maths, art). The values guide how you act in every subject.

Tiny example: a project manager learns of a slip. The principle "lead accountably" says to tell the sponsor as soon as it is known, not to wait. And if the market moves so the benefit is gone, "focus on value" says to recommend stopping.

Words to know:
- **Principle**: a basic rule for good behaviour and decisions.
- **Performance domain**: a group of related activities needed for project success.
- **Lead accountably**: owning decisions and sharing bad news early; one of the six Eighth Edition principles.
- **Output, outcome, benefit**: what you deliver, what changes for people, and the gain that results.
- **Value**: the benefit the project creates.
- **Stakeholder**: anyone affected by or able to affect the project.

## Principles guide behaviour

Principles are not procedures. Applied:

| Principle | In practice |
|---|---|
| Holistic view | Check the ripple effect of a local decision on other teams |
| Focus on value | Ask if the benefit still justifies the work; recommend stopping if not |
| Embed quality | Build in acceptance criteria, do not inspect at the end |
| Lead accountably | Own decisions and disclose bad news early |
| Integrate sustainability | Weigh environmental, social and economic effects |
| Empowered culture | Push decisions to the people closest to the work |

The Seventh Edition's twelve (stewardship, team, stakeholders, value, systems thinking, leadership, tailoring, quality, complexity, risk, adaptability, change) were consolidated, so you may still meet them in the workplace.

**Value delivery:** outputs (deliverables) enable outcomes (changed behaviour) that yield benefits and value. Finishing outputs without outcomes is failure with a green status report.

```js run
const chain = ["output", "outcome", "benefit", "value"];
console.log(chain.join(" -> "));
```

## Exercise: match principle to scenario

```js exercise id=pr
const scenes = [
  ["The PM tells the sponsor about a slip as soon as it is known", "?"],
  ["A team adds test criteria before coding", "?"],
  ["The PM recommends cancelling since the market moved", "?"],
];
// TODO fill: accountability, quality, value
for (const [s, p] of scenes) console.log(p);
```
```text expect id=pr
accountability
quality
value
```
```js solution id=pr
const scenes = [
  ["The PM tells the sponsor about a slip as soon as it is known", "accountability"],
  ["A team adds test criteria before coding", "quality"],
  ["The PM recommends cancelling since the market moved", "value"],
];
for (const [s, p] of scenes) console.log(p);
```

## Going deeper: applying the principles

The Eighth Edition's wording here comes from secondary summaries, because the full text is paid. Treat principles as a tie-breaker in scenarios. Two plausible answers? Choose the one that protects value, is transparent, and empowers the team. Value also shapes **benefits tracking**: agree a measure, a baseline, an owner and a date, since the outline asks you to verify that a measurement system is in place.

## Interview check

**Q: Principle versus process?**
> A principle guides judgement in any setting; a process prescribes inputs and steps.

**Q: Output, outcome or benefit: a new portal goes live?**
> Output. Customers self-serving is the outcome. Fewer support costs is the benefit.

**Q: Which domain replaced cost by name in the Eighth Edition?**
> Finance, as reported by secondary sources.

**Q: How does a PM embed quality in agile?**
> Definition of done, automated tests, and acceptance criteria in each story.

**Q: A project is green but benefits are absent. Then what?**
> Raise it. Time, cost and scope success do not equal value.
