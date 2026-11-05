---
title: Decision rights - RACI, DACI and disagree-and-commit
description: Making it explicit who decides, who is consulted and who is informed, so cross-team decisions converge instead of stalling.
minutes: 12
objectives:
  - Build RACI and DACI matrices and validate them
  - Explain why exactly one accountable/approver per decision matters
  - Apply disagree-and-commit and escalation paths
---

## Explain it like I'm 10

Many decisions stall because nobody knows who actually decides. Decision-rights tools like RACI and DACI make that explicit, so the right people are asked and one person makes the final call.

**Picture it:** deciding the class party theme. If everyone thinks they decide, there is endless arguing. Better: one pupil runs the process, the teacher makes the final call, a few classmates give ideas, and everyone else is told the result.

**Tiny example:** DACI for "pick a charting library": Driver is the lead engineer, Approver is the head of engineering (exactly one), Contributors are two team leads, Informed are all front-end engineers. If two Approvers are listed, the matrix is broken.

Once a decision is made, "disagree and commit" means you say your view, then fully support the result.

**Words to know:**
- **Decision rights**: who is allowed to make which decisions.
- **RACI**: Responsible, Accountable, Consulted, Informed.
- **DACI**: Driver, Approver, Contributors, Informed.
- **Accountable / Approver**: the single person who owns the final call.
- **Disagree and commit**: support a decision you argued against.
- **Escalation**: taking an unresolved decision to someone higher.

## Most stalled decisions are unclear decision rights

When a cross-team decision drags on, the cause is usually not the technical question but that **nobody knows who decides**. Two common frameworks make it explicit.

### RACI

| Letter | Role |
|---|---|
| **R**esponsible | does the work |
| **A**ccountable | owns the outcome and signs off; **exactly one** |
| **C**onsulted | gives input before the decision (two-way) |
| **I**nformed | told after the decision (one-way) |

### DACI (used by Atlassian and Intuit, among others)

| Letter | Role |
|---|---|
| **D**river | runs the process, gathers input, drives to a deadline |
| **A**pprover | makes the decision; **exactly one** |
| **C**ontributors | provide knowledge and input |
| **I**nformed | told the outcome |

DACI suits decisions (an RFC, a vendor choice); RACI suits ongoing work.

## Validating a matrix

```js run
const raci = {
  "choose MF shell framework": { platformLead: "A", feLead: "R", checkoutTL: "C", searchTL: "C", vpEng: "I" },
  "shared design tokens": { designLead: "A", feLead: "A", platformLead: "R" },
  "deprecate legacy admin": { feLead: "R", adminTL: "C" },
};
for (const [task, roles] of Object.entries(raci)) {
  const a = Object.values(roles).filter(r => r === "A").length;
  const r = Object.values(roles).filter(r => r === "R").length;
  const problems = [];
  if (a !== 1) problems.push(`${a} accountable`);
  if (r === 0) problems.push("nobody responsible");
  console.log(`${task}: ${problems.length ? problems.join(", ") : "ok"}`);
}
```

"Two accountable" means two people can each block the other: the design-tokens decision will stall. "Zero accountable" means nobody will make the call.

## Disagree and commit, and escalation

Once the approver decides:

- Contributors who disagreed **commit** fully. Raising the same objection again only makes sense if there is **new information**.
- Record the decision (ADR or decision log) with dissent noted. It respects the dissenters and helps future readers.
- If two teams' approvers conflict, escalate **jointly**, with a shared write-up of both options, to the lowest common manager. Joint escalation is a sign of maturity, not failure.

## Exercise: validate DACI

Write `validateDaci(decisions)` printing, for each decision, `name: ok` or `name: <problems>` where problems (joined by `, ` in this order) are:

- `no driver` if there is no `D`
- `<n> approvers` if the count of `A` is not exactly 1
- `no deadline` if `deadline` is missing

Each decision is `{ name, roles: { person: letter }, deadline? }`.

```js exercise id=validate-daci
function validateDaci(decisions) {
  // TODO
}
validateDaci([
  { name: "pick feature-flag vendor", roles: { fe: "D", vp: "A", sec: "C", fin: "C" }, deadline: "2026-11-15" },
  { name: "SSR for catalog", roles: { fe: "C", pm: "A", seo: "A" }, deadline: "2026-12-01" },
  { name: "drop IE11", roles: { fe: "D", pm: "C" } },
]);
```

```text expect id=validate-daci
pick feature-flag vendor: ok
SSR for catalog: no driver, 2 approvers
drop IE11: 0 approvers, no deadline
```

```js solution id=validate-daci
function validateDaci(decisions) {
  for (const d of decisions) {
    const letters = Object.values(d.roles);
    const problems = [];
    if (!letters.includes("D")) problems.push("no driver");
    const a = letters.filter(l => l === "A").length;
    if (a !== 1) problems.push(`${a} approvers`);
    if (!d.deadline) problems.push("no deadline");
    console.log(`${d.name}: ${problems.length ? problems.join(", ") : "ok"}`);
  }
}
validateDaci([
  { name: "pick feature-flag vendor", roles: { fe: "D", vp: "A", sec: "C", fin: "C" }, deadline: "2026-11-15" },
  { name: "SSR for catalog", roles: { fe: "C", pm: "A", seo: "A" }, deadline: "2026-12-01" },
  { name: "drop IE11", roles: { fe: "D", pm: "C" } },
]);
```

## Interview check

**Q: What is the difference between Responsible and Accountable in RACI?**
> Responsible people do the work (there can be several); Accountable is the single person who owns the outcome and signs off.

**Q: Why exactly one approver?**
> Multiple approvers can veto each other, so decisions stall; none means nobody decides. One approver, with contributors consulted, gives a clear decision point.

**Q: A cross-team decision has been debated for six weeks. What do you do?**
> Clarify decision rights (propose a DACI with a named approver and deadline), write a short options document, pre-wire contributors, and if approvers from two teams conflict, escalate jointly to the lowest common leader.

**Q: When is it right to reopen a decision after disagree-and-commit?**
> When there is materially new information that the decision did not consider, raised through the same channel to the approver, not by relitigating the same argument.

**Q: How do you keep "Informed" people informed?**
> A decision log or ADR published where they look (engineering channel, wiki), a short summary of the decision, reasoning and impact on them, and who to ask.
