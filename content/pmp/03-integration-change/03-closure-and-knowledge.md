---
title: Closure and knowledge transfer
description: Closing a phase or project, handover, and explicit versus tacit knowledge.
minutes: 9
objectives:
  - Order closure activities
  - Handle early termination
  - Use lessons learned
---

## Explain it like I'm 10

Closing a project means finishing all work, getting formal acceptance, handing results over, releasing people and contracts, and saving lessons learned. Knowledge transfer makes sure what was learned helps future projects.

Think of the end of a school year. Hand in final work, get your report card, return library books, clean your desk, and write down what you learned for next year.

Tiny example: a project's last deliverable is accepted, but 1 supplier contract is still open. You cannot fully close until that contract is formally closed too.

Words to know:
- **Closure**: formally ending a project or phase.
- **Acceptance**: the customer agreeing the deliverables are complete.
- **Lessons learned**: knowledge gathered to improve future projects.
- **Transition**: handing results to operations or the customer.
- **Organizational process assets**: stored knowledge, templates and records.

## Closing checklist

Confirm acceptance, close procurements, transition to operations, final financials, release resources, final report, archive, update OPAs, and celebrate. A cancelled project still closes: record why and capture lessons.

**Validate readiness for transition:** support trained, documents available, and ownership agreed. Benefits often arrive after closure, so name an owner.

**Knowledge:** explicit (documented) and tacit (in heads). Tacit moves via pairing and communities of practice. Lessons should be captured throughout; agile retrospectives do this each iteration.

```js run
const list = { accepted: true, procurementsClosed: true, handover: false };
const open = Object.keys(list).filter(k => !list[k]);
console.log(open.length ? "blocked by: " + open.join(",") : "close");
```

## Exercise: closure gate

```js exercise id=gate
const c = { accepted: true, procurementsClosed: false, handover: false, lessons: true };
// TODO print number of open items, then their names joined by ", "
```
```text expect id=gate
2
procurementsClosed, handover
```
```js solution id=gate
const c = { accepted: true, procurementsClosed: false, handover: false, lessons: true };
const open = Object.keys(c).filter(k => !c[k]);
console.log(String(open.length));
console.log(open.join(", "));
```

## Going deeper: criteria and transition

Define closure criteria at the start: what counts as finished, who accepts, and what is handed to whom. For a phase, the gate decides whether to continue. For early termination, also settle contract claims and record the state of unfinished work.

A knowledge plan names critical knowledge, gathers it, and creates the setting to share it. A **lessons learned register** runs through the project; the repository is the long-term OPA. Good entries give context, what happened, the action taken, and advice. Agile teams use retrospectives, and final ones are named in the outline's closure task.

## Interview check

**Q: Project cancelled at 40%. Skip closing?**
> No. Document the state, settle contracts, reassign staff, capture lessons.

**Q: Why are end-only lessons poor?**
> People forget or leave. Capture during the work.

**Q: Who accepts deliverables?**
> The customer or sponsor, per acceptance criteria.

**Q: Explicit or tacit: a veteran's debugging instinct?**
> Tacit. Use pairing and shadowing.

**Q: Closing before contracts or after?**
> Procurement closure comes before final project closure.
