---
title: Why scaling is hard, and Nexus
description: Dependencies are the problem. Nexus adds the least.
minutes: 11
objectives:
  - Explain why to reduce dependencies before scaling
  - Describe Nexus
---

## Explain it like I'm 10

Scaling means using agile across many teams working on one product. It is hard because communication paths grow very fast as people are added. The first step is often to reduce the need to scale. Nexus is one framework that extends Scrum to 3 to 9 teams.

Think of passing notes in class. With 3 kids there are 3 pairs. With 10 kids there are 45 pairs. Adding people adds many more conversations.

Tiny example: communication paths are n times (n minus 1), divided by 2. For 5 people, that is 10; for 50 people, 1,225.

Words to know:
- **Scaling**: coordinating several agile teams on one product.
- **Descaling**: simplifying the product or organisation so fewer teams need to coordinate.
- **Nexus**: a Scrum.org framework for 3 to 9 Scrum teams.
- **Nexus Integration Team**: the group making sure all teams' work combines.
- **Integrated Increment**: the combined work of all teams.

## First, descale

Communication paths grow as n(n-1)/2. Most scaling pain is dependency pain. Before picking a framework, try feature teams, modular architecture and fewer products. Conway's Law says systems mirror organisation communication structures, so team design is architecture design.

## Nexus

By Ken Schwaber and Scrum.org, for roughly 3 to 9 Scrum Teams sharing one Product Goal, one Product Backlog and one Product Owner. Nexus is Scrum with an extra integration focus, so each Scrum rule still applies.

**Accountability added.** The **Nexus Integration Team** is the Product Owner, a Scrum Master and integration team members. It is accountable for producing at least one integrated Increment each Sprint. Its members usually also work on Scrum Teams, and the Scrum Teams still do the integration work; the NIT coaches, surfaces problems and removes blockers rather than integrating for them.

| Event | What Nexus does |
|---|---|
| Cross-team refinement | Identifies dependencies and which team will likely do what; added, because it matters so much at scale |
| Nexus Sprint Planning | Representatives align; each team then plans, and the Nexus Sprint Goal is set |
| Nexus Daily Scrum | Representatives inspect integration and dependencies, feeding each team's own Daily Scrum |
| Nexus Sprint Review | Replaces individual team Reviews, inspecting the integrated Increment |
| Nexus Sprint Retrospective | Combines team retrospectives with cross-team improvement |

**Artifacts and commitments.** Product Backlog with the Product Goal; Nexus Sprint Backlog with the Nexus Sprint Goal; Integrated Increment with the Definition of Done.

The weakness: it assumes one product and enough engineering skill to integrate continuously. Without CI, the Sprint Review shows a pile of parts.

```js run
for (const n of [5, 10, 50]) console.log(`${n} people: ${n * (n - 1) / 2} paths`);
```

## Exercise: paths

Print the paths in one team of 9, then in the same 9 people split into 3 teams of 3, where the only link between teams is one representative from each (3 paths inside each team, plus 3 between representatives: 12).

```js exercise id=paths
const p = n => 0;
console.log(p(9), 3 * p(3) + p(3));
```

```text expect id=paths
36 12
```

```js solution id=paths
const p = n => n * (n - 1) / 2;
console.log(p(9), 3 * p(3) + p(3));
```

## Interview check

**Q: How do you approach scaling?**
> I first ask what problem we are solving, then try to avoid scaling: fewer dependencies, feature teams, a clearer product. If several teams truly share one product, I pick the lightest framework that fixes the observed problem and treat it as an experiment.

**Q: What does the Nexus Integration Team do?**
> It is accountable for at least one integrated Increment each Sprint. It does not do the integration for the teams: it coaches, raises cross-team issues and clears the way.

**Q: How many teams does Nexus target, and what happens beyond that?**
> Roughly three to nine. Past that, I would question whether it is really one product, or look at splitting it. The limit exists because integration overhead grows quickly with teams.

**Q: What is Conway's Law and why does it matter here?**
> Systems tend to mirror the communication structure of the organisation that builds them. So a component-team structure produces component seams, and if you want a different architecture you may need to change the teams too.

**Q: Feature versus component teams?**
> Feature teams deliver end-to-end customer value, so they reduce handoffs and queues. Component teams hold deep expertise but make every feature a multi-team dependency. I lean to feature teams and protect depth through communities of practice, keeping a component team where the specialism truly requires it.
