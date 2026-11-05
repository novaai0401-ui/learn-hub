---
title: The four Manifesto values
description: What the 2001 Manifesto actually says, and what each value does and does not mean.
minutes: 11
objectives:
  - State the four values and the sentence that frames them
  - Give a real example of each
  - Spot common misreadings
---

## Explain it like I'm 10

In 2001, a group of software people wrote the Agile Manifesto: four short statements about what matters most when building software. Each says "we value the thing on the left more than the thing on the right", not that the right side is worthless.

Think of a school project. Talking with your teammates matters more than filling in the perfect form, though the form still has a use.

Tiny example: the four values are individuals and interactions over processes and tools; working software over comprehensive documentation; customer collaboration over contract negotiation; responding to change over following a plan.

Words to know:
- **Manifesto**: a short public statement of beliefs.
- **"Over"**: means "more than", not "instead of".
- **Working software**: something real that users can use.
- **Customer collaboration**: working alongside the customer instead of only arguing terms.
- **Trade-off**: choosing which side to lean toward in a real situation.

## Context

In February 2001, seventeen practitioners met at Snowbird, Utah. They came from Scrum, XP, DSDM, Crystal, Adaptive Software Development and others, and agreed on what those methods shared. Agile is therefore a **mindset**, a set of values and principles, not a process. Scrum and Kanban are ways of acting on it.

## The values

| More valued | Over | Real example | Misreading |
|---|---|---|---|
| Individuals and interactions | Processes and tools | A five-minute talk replaces three days of ticket ping-pong | "Process is bad." |
| Working software | Comprehensive documentation | A thin working flow settles a debate a spec could not | "Never document." An API contract or ADR is still valuable |
| Customer collaboration | Contract negotiation | Vendor and client review each increment and swap scope | "Contracts do not matter." |
| Responding to change | Following a plan | A competitor launches; the backlog is reordered next Sprint | "Never plan." |

The closing idea is the most missed: there is value in the items on the right, but the items on the left are valued more. It is a preference ordering, not a rejection. An interviewer who hears "agile has no documentation" learns you have not read it.

## Weighing a trade-off

The left wins by default, but context can shift the weights: a medical device needs heavy documentation.

```js run
const decisions = [
  { name: "Write 40-page spec before prototype", left: 1, right: 5 },
  { name: "Thin slice demo, then short ADR", left: 5, right: 2 },
];
const LEFT_WEIGHT = 2; // the left counts more, but the right still counts
for (const d of decisions) {
  console.log(`${d.name}: ${d.left * LEFT_WEIGHT + d.right}`);
}
```

## Exercise: classify a statement

Write `value(s)` that maps a keyword to the value number: "people" to 1, "software" to 2, "customer" to 3, "change" to 4, otherwise 0.

```js exercise id=val
function value(s) {
  // TODO
  return 0;
}
console.log(["people","software","customer","change","gantt"].map(value).join(" "));
```

```text expect id=val
1 2 3 4 0
```

```js solution id=val
function value(s) {
  return ["people", "software", "customer", "change"].indexOf(s) + 1;
}
console.log(["people","software","customer","change","gantt"].map(value).join(" "));
```

## Interview check

**Q: Recite the four values.**
> Individuals and interactions over processes and tools; working software over comprehensive documentation; customer collaboration over contract negotiation; responding to change over following a plan.

**Q: Does agile reject documentation?**
> No. There is value on the right; the left is valued more. Write documents that earn their keep, such as API contracts, runbooks and decision records.

**Q: Is Scrum the same as agile?**
> No. Agile is a set of values and principles. Scrum is one lightweight framework that can embody them, and a team can run Scrum's events with no agility at all.

**Q: Can you have a fixed-price contract and be agile?**
> Yes, with care: fix budget and time, vary scope, and build in collaboration, such as per-increment review and swap clauses.

**Q: Your company bought Jira and says it is agile now. Which value applies?**
> Individuals and interactions over processes and tools. A tool can record agility; it cannot create it.
