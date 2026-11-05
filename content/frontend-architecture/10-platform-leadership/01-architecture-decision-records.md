---
title: Architecture decision records and RFCs
description: Writing ADRs that survive (context, options, decision, consequences), their lifecycle and supersession, the RFC process for cross-team decisions, and keeping a decision log consistent with a validator.
minutes: 13
objectives:
  - Write an ADR with context, considered options, decision and consequences
  - Run a lightweight RFC process for decisions that affect many teams
  - Keep an ADR log consistent (statuses, supersession links) with automation
---

## Explain it like I'm 10

An architecture decision record is a short document that writes down one important decision: the situation, the options, what was chosen and what follows from it. An RFC is a proposal shared for comments before a big cross-team decision.

**Picture it:** a family notebook on the fridge. "We chose the seaside for holiday because it was cheapest and Grandma can come. We will need to book trains early." Next year, when someone asks "why the seaside?", the answer is there. If you later decide on mountains, you write a new page that says it replaces the old one.

**Tiny example:** ADR 7: "Use Module Federation for checkout and account." Options: iframes, build-time packages, federation. Decision: federation. Consequences: shared React versions must be managed. Status: accepted. A validator checks every superseded record points to its replacement.

**Words to know:**
- **ADR**: Architecture Decision Record.
- **Context**: the situation and forces at the time.
- **Options considered**: the alternatives weighed.
- **Consequences**: what becomes easier or harder.
- **Status**: proposed, accepted, deprecated or superseded.
- **Superseded**: replaced by a later decision.
- **RFC**: Request for Comments, a proposal for review.

## Why write decisions down

Two years from now someone will ask "why are we on Module Federation and not multi-zones?". Without a record, the answer is folklore, and teams relitigate settled decisions or, worse, unknowingly break the constraints that drove them. An **Architecture Decision Record** (Michael Nygard, 2011) captures one decision, its context and consequences, in a short markdown file stored **in the repository** next to the code.

```text
docs/adr/0007-use-module-federation-for-checkout-and-account.md

# 7. Use Module Federation for checkout and account

Status: Accepted (2026-03-02)          Supersedes: ADR-0003      Deciders: FE platform, checkout, account leads

## Context
Checkout and account release weekly on different cadences and are blocked by the monthly release train.
Both are React 18 SPAs inside the shell; SEO is irrelevant behind login; p75 INP target 200 ms.

## Options considered
1. Modular monolith with CODEOWNERS and per-route chunks: lowest runtime cost; does not remove the release train.
2. Next.js multi-zones: independent deploys; full page loads between zones break the in-app cart drawer.
3. Module Federation (MF 2.0) with a remote registry: independent deploys, shared React singleton; adds runtime negotiation.

## Decision
Option 3 for checkout and account. Search stays in the shell (option 1) until it has its own team.

## Consequences
+ Independent deploys and rollback by registry flip.
- New failure modes (remote down, version skew): error boundaries, can-i-deploy gate, remote load SLO.
- Shared deps must be governed: React, router, design system as singletons; quarterly upgrade window.
Revisit if: remote count exceeds 6 per page, or INP p75 regresses above 200 ms.
```

What makes an ADR useful: it is **short** (one to two pages), records the **options rejected and why**, states **consequences including negative ones**, and has a **revisit trigger**. ADRs are immutable once accepted; a change of mind is a **new** ADR that supersedes the old one, whose status becomes "Superseded by ADR-0012".

Lifecycle: `Proposed -> Accepted | Rejected`, later `Deprecated` or `Superseded by N`. Tools: `adr-tools`, Log4brains, or plain markdown with a lint script.

## RFCs for cross-team decisions

An RFC is the discussion vehicle; the ADR records the outcome. A workable process for a front-end platform:

1. Author writes an RFC (problem, goals and non-goals, proposal, alternatives, migration, cost, open questions).
2. Review window (one to two weeks) with named reviewers from affected teams; comments in the PR.
3. Decision meeting only for unresolved points; the **decider is named in advance** (for example the FE architecture group), with disagree-and-commit.
4. Accepted RFC produces an ADR and a tracked migration plan.

Keep the bar proportional: two-way door decisions (easily reversed, such as a lint rule) do not need an RFC.

```js run
// Lint an ADR log: unique numbers, valid statuses, supersession links in both directions.
const adrs = [
  { id: 1, title: "Use React", status: "Accepted" },
  { id: 3, title: "Single SPA, no MFEs", status: "Superseded", supersededBy: 7 },
  { id: 5, title: "Use Redux for all state", status: "Superseded", supersededBy: 9 },
  { id: 7, title: "Module Federation for checkout", status: "Accepted", supersedes: [3] },
  { id: 9, title: "TanStack Query for server state", status: "Proposed", supersedes: [5] },
];
const valid = ["Proposed", "Accepted", "Rejected", "Deprecated", "Superseded"];
const byId = new Map(adrs.map(a => [a.id, a]));
const problems = [];
for (const a of adrs) {
  if (!valid.includes(a.status)) problems.push(`ADR-${a.id}: invalid status ${a.status}`);
  if (a.status === "Superseded" && !byId.has(a.supersededBy)) problems.push(`ADR-${a.id}: superseded by missing ADR`);
  for (const s of a.supersedes ?? []) {
    if (byId.get(s)?.supersededBy !== a.id) problems.push(`ADR-${a.id}: ADR-${s} does not point back`);
    if (a.status !== "Accepted") problems.push(`ADR-${a.id}: supersedes ADR-${s} but is ${a.status}; ADR-${s} should not be Superseded yet`);
  }
}
console.log(problems.length ? problems.join("\n") : "ADR log OK");
```

```js exercise id=adr-index
// Implement current(adrs): return the ids of ADRs that currently apply, sorted: status "Accepted"
// and not superseded by another ACCEPTED ADR (via supersedes lists). Superseding ADRs that are only
// "Proposed" do not retire anything.
function current(adrs) {
  // TODO
  return [];
}
console.log(current([
  { id: 1, status: "Accepted" },
  { id: 2, status: "Accepted" },
  { id: 3, status: "Accepted", supersedes: [2] },
  { id: 4, status: "Accepted" },
  { id: 5, status: "Proposed", supersedes: [4] },
  { id: 6, status: "Rejected" },
]).join(","));
```

```text expect id=adr-index
1,3,4
```

```js solution id=adr-index
function current(adrs) {
  const retired = new Set(adrs.filter(a => a.status === "Accepted").flatMap(a => a.supersedes ?? []));
  return adrs.filter(a => a.status === "Accepted" && !retired.has(a.id)).map(a => a.id).sort((a, b) => a - b);
}
console.log(current([
  { id: 1, status: "Accepted" },
  { id: 2, status: "Accepted" },
  { id: 3, status: "Accepted", supersedes: [2] },
  { id: 4, status: "Accepted" },
  { id: 5, status: "Proposed", supersedes: [4] },
  { id: 6, status: "Rejected" },
]).join(","));
```

## Interview check

**Q: What goes into an ADR?**
> Title and number, status and date, deciders, the context and constraints, the options considered with their trade-offs, the decision, and the consequences including negative ones and a revisit trigger. It should be short and live in the repo.

**Q: What do you do when a past ADR turns out wrong?**
> Do not edit history. Write a new ADR describing what changed in the context and the new decision, mark it as superseding the old one, and update the old one's status to superseded with a link.

**Q: How do you make cross-team front-end decisions without endless debate?**
> A written RFC with a fixed review window, named reviewers from affected teams, a pre-agreed decider, and disagree-and-commit. Match process weight to reversibility: one-way doors get an RFC, two-way doors get a PR.

**Q: Give an example of a front-end decision that deserves an ADR.**
> Choosing the composition model (MFEs vs modular monolith), the bundler, the state/data-fetching strategy, the design-system styling approach, the browser support policy, or the CSP model.

**Q: How do you keep ADRs from rotting?**
> Store them with the code, review them in PRs, lint the log (statuses, links), link them from READMEs and code comments where the constraint matters, and include revisit triggers that are checked in quarterly architecture reviews.
