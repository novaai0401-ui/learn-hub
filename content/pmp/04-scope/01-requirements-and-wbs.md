---
title: Requirements and the WBS
description: Collecting requirements, the scope statement, 100% rule, work packages and the agile equivalent.
minutes: 11
objectives:
  - Build a WBS honoring the 100% rule
  - Use a traceability matrix
  - Map WBS to backlog
---

## Explain it like I'm 10

Requirements are what stakeholders need the project to deliver. The work breakdown structure, or WBS, breaks the total work into smaller, manageable pieces. Together they define the project's scope.

Think of planning a picnic. Requirements: food for 6, shade, games. The WBS breaks it into food (sandwiches, drinks), place (blanket, umbrella) and fun (ball, cards).

Tiny example: if the whole project is 100% of the work, the pieces under it must add to exactly 100%, no more and no less. Sandwiches 40%, drinks 20%, place 20% and fun 20% make 100.

Words to know:
- **Requirement**: a condition or feature the project must meet.
- **Scope**: all the work needed, and only that work.
- **WBS**: a hierarchy breaking work into deliverables.
- **Work package**: the lowest level of the WBS.
- **100% rule**: the children of each element add up to all of its work.
- **Requirements traceability matrix**: a table linking each requirement to its source and deliverable.

## From need to work

Requirements come from interviews, workshops, prototypes and observation. The **requirements traceability matrix** links each to its source, test and deliverable, showing nothing is orphaned.

**Scope statement:** deliverables, acceptance criteria, exclusions. **WBS:** a deliverable-oriented hierarchy. **Work package:** the lowest level, estimated and owned. **WBS dictionary:** details each element. Together these form the **scope baseline**.

**100% rule:** children sum to all of the parent, nothing more. **Agile:** epics, features and stories; the product backlog is the living scope, and refinement is the decomposition.

```js run
const wbs = { name: "Site", kids: [{ name: "Design", h: 40 }, { name: "Build", kids: [{ name: "API", h: 80 }, { name: "UI", h: 60 }] }] };
const sum = n => n.kids ? n.kids.reduce((s, k) => s + sum(k), 0) : n.h;
console.log(sum(wbs));
```

## Exercise: 100% rule check

Return parents whose declared total differs from the children sum.

```js exercise id=wbs
const t = { name: "P", total: 100, kids: [
  { name: "A", total: 40, kids: [{ name: "a1", total: 30 }, { name: "a2", total: 15 }] },
  { name: "B", total: 60 } ] };
function bad(n, out = []) {
  // TODO
  return out;
}
console.log(bad(t).join(",") || "ok");
```
```text expect id=wbs
A
```
```js solution id=wbs
const t = { name: "P", total: 100, kids: [
  { name: "A", total: 40, kids: [{ name: "a1", total: 30 }, { name: "a2", total: 15 }] },
  { name: "B", total: 60 } ] };
function bad(n, out = []) {
  if (n.kids) {
    if (n.kids.reduce((s, k) => s + k.total, 0) !== n.total) out.push(n.name);
    n.kids.forEach(k => bad(k, out));
  }
  return out;
}
console.log(bad(t).join(",") || "ok");
```

## Going deeper: requirements in practice

Classify requirements: business, stakeholder, solution (functional and non-functional), transition, compliance. Non-functional items such as performance, accessibility, and sustainability data are the ones forgotten. Prioritize with stakeholders, since unranked lists have no trade-off built in. Facilitation tools include JAD workshops, focus groups, affinity diagrams and prototypes. **Product scope** describes features; **project scope** describes work. Control accounts sit above work packages for measurement. The planning package is a holding place for work not yet detailed.

A good user story follows INVEST: independent, negotiable, valuable, estimable, small, testable. Acceptance criteria define its boundaries.

## Interview check

**Q: Why deliverable-oriented rather than activity-oriented?**
> It defines outcomes and prevents missed or extra scope. Activities come later.

**Q: How deep should a WBS go?**
> Until estimable and assignable with reasonable confidence; use rolling wave for later work.

**Q: What makes exclusions valuable?**
> They prevent later disputes.

**Q: What is the RTM's purpose?**
> Linking requirements to source and test, so every one is built and verified.

**Q: Agile equivalent of a work package?**
> Roughly a story, but it is emergent, not baselined up front.
