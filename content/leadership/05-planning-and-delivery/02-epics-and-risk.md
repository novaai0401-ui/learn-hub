---
title: Breaking down epics and managing risk
description: Slicing epics into thin vertical increments, finding the critical path, and running a risk register that actually changes decisions.
minutes: 14
objectives:
  - Slice an epic vertically into independently shippable increments
  - Compute the critical path through dependent work
  - Score and rank risks by probability and impact, and pick a response
---

## Explain it like I'm 10

An epic is a big piece of work. To deliver it well you cut it into small working pieces, find which tasks hold up others, and keep a list of things that could go wrong.

**Picture it:** building a toy car. Instead of making all the wheels, then all the bodies, then all the motors, you make one tiny car that rolls, then improve it. Some steps must wait for others, like painting after the body is built; the longest chain of these is what decides when you finish. And you jot down "the glue might run out" with a plan.

**Tiny example:** tasks A (2 days) then B (3 days), and separately C (4 days); D needs both B and C. The chains are A-B-D and C-D. A plus B is 5, longer than C's 4, so A-B-D is the critical path.

**Words to know:**
- **Epic**: a large body of work made of many smaller items.
- **Vertical slice**: a small piece that works end to end for a user.
- **Dependency**: a task that must wait for another.
- **Critical path**: the longest chain of dependent tasks; it sets the finish date.
- **Risk register**: a list of risks with likelihood, impact, owner and response.
- **Exposure**: likelihood times impact.

## Vertical slices, not layers

A **horizontal** breakdown ("build the API, then the state layer, then the UI") delivers nothing usable until the end and hides integration risk. A **vertical slice** cuts through every layer for a narrow piece of behavior, so each slice can be demoed, tested and often shipped behind a flag.

Epic: "Saved payment methods in checkout"

| Slice | Delivers |
|---|---|
| 1. Show one saved card (read-only, hard-coded vault response in a flag) | end-to-end path, proves integration |
| 2. Pay with the saved card | the core value |
| 3. Save a new card after payment | growth of the feature |
| 4. Delete / set default | management |
| 5. Multiple card types, wallets | breadth |

Rules of thumb: slices of 1–3 days, the **riskiest slice first** (what are we least sure about?), and a walking skeleton (slice 1) in the first week.

## Dependencies and the critical path

The **critical path** is the longest chain of dependent tasks; it sets the earliest finish. Work off the critical path has slack. As a lead you staff and unblock the critical path first.

```js run
const tasks = {
  contract: { days: 2, deps: [] },
  vaultApi: { days: 5, deps: ["contract"] },
  uiCard: { days: 3, deps: ["contract"] },
  payFlow: { days: 4, deps: ["vaultApi", "uiCard"] },
  e2e: { days: 2, deps: ["payFlow"] },
  docs: { days: 1, deps: ["uiCard"] },
};
const finish = {}, prev = {};
function ef(t) {
  if (finish[t] !== undefined) return finish[t];
  let start = 0;
  for (const d of tasks[t].deps) if (ef(d) > start) { start = ef(d); prev[t] = d; }
  return (finish[t] = start + tasks[t].days);
}
const end = Object.keys(tasks).reduce((a, t) => (ef(t) > ef(a) ? t : a));
const path = []; for (let t = end; t; t = prev[t]) path.unshift(t);
console.log(`earliest finish: day ${ef(end)}`);
console.log(`critical path: ${path.join(" -> ")}`);
```

`uiCard` and `docs` have slack; any delay in `vaultApi` delays the launch day for day.

## Risk register

For each risk: **probability** (1–5), **impact** (1–5), **exposure** = P x I, an **owner**, and a **response**:

| Response | Meaning | Example |
|---|---|---|
| Avoid | change the plan so the risk cannot happen | drop the dependency on an unreleased API |
| Mitigate | reduce probability or impact | spike the vault integration in week 1 |
| Transfer | someone else bears it | vendor SLA, insurance |
| Accept | live with it, with a contingency | "if the a11y audit slips, we ship with known issues listed" |

A register that never changes a plan is theatre. Review the top risks weekly and **retire risks early** by doing the risky work first.

## Exercise: rank the risks

Write `rank(risks)` that computes exposure `p * i`, sorts descending (ties by name ascending), and prints `exposure name -> response`, where response is `avoid` if exposure >= 20, `mitigate` if >= 10, otherwise `accept`.

```js exercise id=risk-rank
function rank(risks) {
  // TODO
}
rank([
  { name: "vault API late", p: 4, i: 5 },
  { name: "PCI review", p: 2, i: 5 },
  { name: "design churn", p: 3, i: 3 },
  { name: "key dev leaves", p: 2, i: 4 },
  { name: "browser bug", p: 1, i: 2 },
  { name: "load spike", p: 3, i: 4 },
]);
```

```text expect id=risk-rank
20 vault API late -> avoid
12 load spike -> mitigate
10 PCI review -> mitigate
9 design churn -> accept
8 key dev leaves -> accept
2 browser bug -> accept
```

```js solution id=risk-rank
function rank(risks) {
  const rows = risks.map(r => ({ ...r, e: r.p * r.i }))
    .sort((a, b) => b.e - a.e || a.name.localeCompare(b.name));
  for (const r of rows) {
    const resp = r.e >= 20 ? "avoid" : r.e >= 10 ? "mitigate" : "accept";
    console.log(`${r.e} ${r.name} -> ${resp}`);
  }
}
rank([
  { name: "vault API late", p: 4, i: 5 },
  { name: "PCI review", p: 2, i: 5 },
  { name: "design churn", p: 3, i: 3 },
  { name: "key dev leaves", p: 2, i: 4 },
  { name: "browser bug", p: 1, i: 2 },
  { name: "load spike", p: 3, i: 4 },
]);
```

## Interview check

**Q: How do you break down a large epic?**
> Into thin vertical slices that each deliver testable behavior end to end, starting with a walking skeleton and the riskiest slice, sized at a few days each, with dependencies made explicit.

**Q: What is the critical path and why does a lead care?**
> The longest chain of dependent work; it determines the earliest completion. Delays on it delay the project one for one, so the lead staffs it with the right people, removes its blockers first, and looks for ways to parallelise it.

**Q: How do you manage risk on a project?**
> Keep a short register with probability, impact, owner and response, review it weekly, and front-load risky work so risks are retired early rather than discovered late.

**Q: Why are horizontal (layer) breakdowns risky?**
> Nothing is usable until all layers are done, integration problems surface last, and progress looks better than it is. Vertical slices expose integration issues in week one.

**Q: A dependency team will be late. What do you do?**
> Quantify the impact on the critical path, look for ways to decouple (contract-first with mocks, feature flags, reorder slices), negotiate with the other team's lead, and escalate early with options if the date is at risk.
