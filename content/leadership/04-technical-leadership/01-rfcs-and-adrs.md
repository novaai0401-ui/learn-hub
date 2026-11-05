---
title: Writing RFCs and ADRs
description: What goes in a design doc versus an architecture decision record, how to run a review, and the ADR lifecycle.
minutes: 14
objectives:
  - Write an RFC with problem, goals, non-goals, options and a recommendation
  - Record decisions as ADRs in Nygard's format and manage their status lifecycle
  - Run an RFC review that converges instead of stalling
---

## Explain it like I'm 10

Before building something big, teams write down the plan and invite comments. That document is an RFC. After a decision is made, a short note recording what was decided and why is an ADR.

**Picture it:** planning a class trip. The planning letter that says "here are three places we could go, costs and travel times, please send comments by Friday" is like an RFC. The single page pinned on the noticeboard saying "we chose the museum because it is cheapest and indoors" is like an ADR. Next year, nobody has to wonder why.

**Tiny example:** ADR 12: "Use Module Federation to compose our micro-frontends." Context: five teams, separate releases. Decision: runtime composition. Consequences: shared dependency versions must be managed. Status: accepted.

**Words to know:**
- **RFC**: Request for Comments, a design proposal opened for review.
- **ADR**: Architecture Decision Record, a short note of one decision.
- **Context / Decision / Consequences**: the three core ADR sections.
- **Status**: proposed, accepted, deprecated or superseded.
- **Superseded**: replaced by a newer decision.
- **Review**: collecting feedback and resolving open questions before deciding.

## RFC vs ADR

| | RFC / design doc | ADR |
|---|---|---|
| Purpose | propose and debate a change before doing it | record a decision that was made, and why |
| Length | 2–10 pages | about one page |
| Lifetime | active during review, then archived | permanent, immutable once accepted (superseded, not edited) |
| Audience | reviewers who will influence the decision | future engineers asking "why is it like this?" |

Many teams write an RFC and end it with one or more ADRs.

## RFC template

```text
Title / Author / Reviewers / Status / Decision deadline
1. Problem (with data)        - what hurts, for whom, how much
2. Goals and non-goals        - non-goals prevent scope creep in review
3. Context and constraints    - current architecture, SLAs, team skills, budget
4. Options considered (>= 2, including "do nothing")
     for each: description, pros, cons, cost, risk
5. Recommendation and why     - tie back to goals
6. Rollout and rollback plan  - phases, flags, migration, metrics
7. Open questions
8. Appendix: benchmarks, prototypes
```

**Non-goals** are the most underrated section. "Non-goal: replacing Redux in existing apps" saves an hour of review comments.

## Running the review

- Name the **decider** and the **decision deadline** up front.
- Pre-wire the two or three people most likely to object.
- Comments are asynchronous first; a meeting only resolves the remaining contested points.
- Distinguish **blocking** concerns from **nits**. Ask reviewers to label them.
- Close the RFC explicitly: accepted, rejected or withdrawn, with a summary of what changed.

## ADR format (Nygard, 2011)

```markdown
# ADR 012: Use Module Federation for runtime composition of micro-frontends

Status: Accepted (2025-03-04)  Supersedes: ADR 007
## Context
Twelve apps released together; coordinated releases every two weeks...
## Decision
We will compose apps at runtime with Webpack 5 Module Federation, sharing react and react-dom as singletons...
## Consequences
+ independent deploys; - runtime version skew risk, mitigated by contract tests...
```

ADRs live in the repo (for example `docs/adr/`), are numbered, and are **never rewritten** once accepted. A changed decision gets a new ADR that supersedes the old one, so history stays honest.

## ADR linter

```js run
const REQUIRED = ["title", "status", "context", "decision", "consequences"];
const STATUSES = ["proposed", "accepted", "rejected", "deprecated", "superseded"];
function lintAdr(adr) {
  const errs = REQUIRED.filter(k => !adr[k]).map(k => `missing ${k}`);
  if (adr.status && !STATUSES.includes(adr.status)) errs.push(`bad status ${adr.status}`);
  if (adr.status === "superseded" && !adr.supersededBy) errs.push("superseded without supersededBy");
  if (adr.consequences && !/[-+]|downside|risk|cost/i.test(adr.consequences)) errs.push("consequences list no downsides");
  return errs.length ? errs : ["ok"];
}
console.log(lintAdr({ title: "Use MF", status: "accepted", context: "12 apps", decision: "MF", consequences: "faster deploys" }));
console.log(lintAdr({ title: "Use Redux", status: "superseded", context: "x", decision: "y", consequences: "risk: boilerplate" }));
```

An ADR whose consequences list no downsides is a sales pitch, not a decision record.

## Exercise: ADR lifecycle

Write `transition(status, event)` implementing this state machine and returning the new status, or `"invalid"`:

```text
proposed --accept--> accepted
proposed --reject--> rejected
accepted --deprecate--> deprecated
accepted --supersede--> superseded
deprecated --supersede--> superseded
```

```js exercise id=adr-lifecycle
function transition(status, event) {
  // TODO
  return "invalid";
}
let s = "proposed";
for (const e of ["accept", "deprecate", "supersede"]) { s = transition(s, e); console.log(s); }
console.log(transition("rejected", "accept"));
console.log(transition("superseded", "deprecate"));
console.log(transition("proposed", "reject"));
```

```text expect id=adr-lifecycle
accepted
deprecated
superseded
invalid
invalid
rejected
```

```js solution id=adr-lifecycle
const T = {
  proposed: { accept: "accepted", reject: "rejected" },
  accepted: { deprecate: "deprecated", supersede: "superseded" },
  deprecated: { supersede: "superseded" },
};
function transition(status, event) {
  return T[status]?.[event] ?? "invalid";
}
let s = "proposed";
for (const e of ["accept", "deprecate", "supersede"]) { s = transition(s, e); console.log(s); }
console.log(transition("rejected", "accept"));
console.log(transition("superseded", "deprecate"));
console.log(transition("proposed", "reject"));
```

## Interview check

**Q: RFC vs ADR?**
> An RFC proposes and debates a change before it is made; an ADR is a short, permanent record of a decision and its context and consequences. RFCs are for convergence, ADRs for memory.

**Q: Why are ADRs immutable?**
> So the history of reasoning stays accurate. When a decision changes, a new ADR supersedes the old one, explaining what changed in the context. Editing old ADRs erases why things were done.

**Q: How do you stop an RFC review from dragging on for weeks?**
> Name a decider and a deadline, pre-wire likely objectors, separate blocking concerns from nits, resolve contested points in one focused meeting, and close the RFC explicitly.

**Q: Why include "do nothing" as an option?**
> It forces you to quantify the cost of the status quo. If you cannot show do-nothing is worse, the proposal has no case.

**Q: What are non-goals for?**
> To bound scope and pre-empt review comments about things you deliberately are not solving. They make the proposal smaller and easier to agree to.
