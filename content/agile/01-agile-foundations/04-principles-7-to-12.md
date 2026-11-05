---
title: Principles 7 to 12
description: Working software as progress, sustainable pace, technical excellence, simplicity, self-organizing teams, and reflection.
minutes: 12
objectives:
  - Explain principles 7 to 12 with examples
  - Use principles 8 and 9 to argue against crunch
---

## Explain it like I'm 10

The last six principles say working software is the main measure of progress, teams should work at a pace they can keep up forever, keep attention on technical quality, keep things simple, let teams organise themselves, and regularly reflect and improve.

Think of a long hike. Sprinting the first hour leaves you exhausted by lunch. Walking at a steady pace, checking your boots, and stopping to plan the route gets you further.

Tiny example: a team works 60-hour weeks for a month. The next month, bugs and tiredness slow them so much that they lose more than they gained. Shortcuts in code act the same way: each one slows later work a little.

Words to know:
- **Sustainable pace**: a speed the team can keep indefinitely.
- **Technical excellence**: good design and code quality that keep change cheap.
- **Simplicity**: "maximizing the amount of work not done".
- **Self-organizing team**: the team decides how to do its work.
- **Technical debt**: shortcuts that make future work slower.

## The rest

7. **Working software is the primary measure of progress.** "90% done" says nothing. Example: a status report replaced by "these three flows run in production."
8. **Sustainable development.** Sponsors, developers and users should be able to keep a constant pace indefinitely. Example: a team declines planned overtime, since tired people add defects.
9. **Continuous attention to technical excellence and good design enhances agility.** Example: test automation and refactoring are why you can change quickly later.
10. **Simplicity, maximizing the amount of work not done, is essential.** Example: drop a configurable rules engine when three hard-coded rules cover all customers.
11. **The best architectures, requirements and designs emerge from self-organizing teams.** Example: the team picks the service boundary and owns the consequence. (Scrum 2020 says **self-managing**: they decide internally who does what, when and how.)
12. **At regular intervals the team reflects and tunes its behaviour.** Example: a retrospective yields one change that is tried and checked next Sprint.

## Overtime has a repayment

```js run
// Crunch: +30% output for 3 sprints, then 3 sprints at 60% paying back defects.
const base = 30, sprints = 6;
const steady = base * sprints;
const crunch = 3 * base * 1.3 + 3 * base * 0.6;
console.log(`steady ${steady}, crunch ${crunch.toFixed(1)}`);
```

The numbers are illustrative, not measured. The debt from crunch appears later and is rarely attributed to it.

## Exercise: tech debt drag

A team delivers 30 points in Sprint 1, and each later Sprint loses 2 points to debt. Print total points over 5 Sprints (30+28+26+24+22).

```js exercise id=drag
let total = 0;
// TODO
console.log(total);
```

```text expect id=drag
130
```

```js solution id=drag
let total = 0;
for (let s = 0; s < 5; s++) total += 30 - 2 * s;
console.log(total);
```

## Interview check

**Q: Why is "percent complete" a poor measure?**
> Principle 7. The last 10% hides integration and quality risk. Only working, Done software shows progress.

**Q: Explain principle 10 to a developer who loves abstractions.**
> The cheapest code is code not written. Build what is needed now, keep it easy to change, and abstract when a real second case appears.

**Q: Self-organizing versus self-managing?**
> The Manifesto says self-organizing. Scrum 2020 uses self-managing: the team decides who does what, when and how.

**Q: Management demands weekends to hit a date. What do you say?**
> Show the forecast, offer scope options, and name the cost: defects and attrition. Principle 8 is an economic argument.

**Q: Why is principle 12 central?**
> Without inspecting how you work, every other principle decays; it keeps the others alive.
