---
title: Ambiguity, deadlines and hard technical decisions
description: Creating structure from vague goals, delivering under a fixed date by cutting scope deliberately, and telling a hard-decision story with reversibility in mind.
minutes: 15
objectives:
  - Turn an ambiguous goal into a framed problem with explicit assumptions
  - Cut scope with MoSCoW to fit a fixed deadline
  - Classify decisions as one-way or two-way doors and decide accordingly
---

## Explain it like I'm 10

Three common questions: what you do when the goal is vague, how you deliver when the date cannot move, and how you make a hard technical choice.

**Picture it:** a teacher says "make something nice for the school fair" and nothing else. You ask what "nice" means, who it is for, and how much money there is. If the fair is on Saturday no matter what, you decide early which parts to drop rather than rushing all of them badly. And some choices, like painting the stall, are easy to change; others, like cutting the wood, are not, so you spend more care on those.

**Tiny example:** launch date fixed in six weeks, eight features asked for. You rank them, ship the top five, and tell everyone on day one that three will follow later.

**Words to know:**
- **Ambiguity**: unclear goals, owners or requirements.
- **Scope**: the set of features or work you commit to.
- **Scope cut**: deliberately dropping or delaying work to hit a date.
- **One-way door**: a decision that is hard or impossible to undo.
- **Two-way door**: a decision you can cheaply reverse.
- **Reversibility**: how easy it is to undo a decision.

## Handling ambiguity

"Tell me about a time requirements were unclear" scores whether you **create structure** instead of waiting for it. The moves:

1. **Restate the goal** as an outcome ("reduce checkout abandonment on mobile"), not a feature.
2. **List assumptions and unknowns**, and which unknowns would change the plan.
3. **Reduce the riskiest unknown first**: a spike, a user interview, a data pull.
4. **Propose a plan with checkpoints**, and share it so others can correct it.
5. **Decide what "done" means** and get agreement.

## Delivering under a deadline

Fixed date, fixed team: the only real variable is **scope** (and, carefully, quality risk you consciously accept). Adding people late usually slows things down (Brooks's law: "adding manpower to a late software project makes it later", *The Mythical Man-Month*, 1975).

MoSCoW gives a vocabulary for the scope conversation: **Must** have (launch fails without it), **Should** have, **Could** have, **Won't** have (this time).

```js run
function fitScope(items, capacity) {
  const order = { must: 0, should: 1, could: 2 };
  const sorted = items.filter(i => i.p !== "wont")
    .sort((a, b) => order[a.p] - order[b.p] || b.value / b.days - a.value / a.days);
  let used = 0; const inScope = [], cut = [];
  for (const i of sorted) {
    if (used + i.days <= capacity) { inScope.push(i.name); used += i.days; }
    else cut.push(i.name);
  }
  return { inScope, cut, used, capacity, mustsFit: sorted.filter(i => i.p === "must").every(i => inScope.includes(i.name)) };
}
console.log(fitScope([
  { name: "pay-by-card", p: "must", days: 8, value: 10 },
  { name: "address-autocomplete", p: "should", days: 4, value: 6 },
  { name: "apple-pay", p: "should", days: 5, value: 5 },
  { name: "gift-wrap", p: "could", days: 2, value: 1 },
  { name: "dark-mode", p: "wont", days: 3, value: 1 },
], 15));
```

If `mustsFit` is false you do not have a scope problem, you have a **date problem**: escalate early with options (move the date, add a specific expert, reduce the definition of "must").

### Outline: delivering under deadline

> Regulatory change meant our consent banner had to be compliant across six markets in five weeks. I listed requirements with legal, classified them MoSCoW, and found the musts took ~70% of capacity. I cut the custom animation and per-market theming to a follow-up, got product to sign off in writing, and set up a daily 10-minute risk check. We shipped two days early; the shoulds shipped three weeks later. I protected the team from weekend work by cutting scope early rather than late.

## Hard technical decisions

Amazon's distinction (Bezos, 2015 shareholder letter): **one-way doors** are hard or impossible to reverse and deserve slow, careful decisions; **two-way doors** can be reversed cheaply and should be made fast by individuals or small groups. A strong hard-decision story shows you **classified** the decision, gathered the right amount of input for its reversibility, and documented it (an ADR).

| Decision | Door | Approach |
|---|---|---|
| Choosing a state library inside one app | two-way | try, measure, decide in days |
| Moving all apps to a new rendering framework (CSR to Next.js SSR) | one-way-ish | RFC, prototypes, staged rollout |
| Public API contract other companies consume | one-way | review, versioning plan, long deprecation |

## Exercise: classify the door

Write `door(d)` for `d = { reversalCostDays, teamsAffected, external }`. Return `"one-way"` if `external` is true or `reversalCostDays > 20` or `teamsAffected > 3`; otherwise `"two-way"`. Then print, for each decision, `name: door, <advice>` where advice is `"RFC + review"` for one-way and `"decide this week"` for two-way.

```js exercise id=door-type
function door(d) {
  // TODO
  return "two-way";
}
const decisions = [
  ["zustand-in-search", { reversalCostDays: 3, teamsAffected: 1, external: false }],
  ["ssr-everywhere", { reversalCostDays: 60, teamsAffected: 8, external: false }],
  ["partner-api-v2", { reversalCostDays: 5, teamsAffected: 1, external: true }],
  ["shared-eslint", { reversalCostDays: 2, teamsAffected: 4, external: false }],
];
for (const [name, d] of decisions) {
  const t = door(d);
  console.log(`${name}: ${t}, ${t === "one-way" ? "RFC + review" : "decide this week"}`);
}
```

```text expect id=door-type
zustand-in-search: two-way, decide this week
ssr-everywhere: one-way, RFC + review
partner-api-v2: one-way, RFC + review
shared-eslint: one-way, RFC + review
```

```js solution id=door-type
function door(d) {
  return d.external || d.reversalCostDays > 20 || d.teamsAffected > 3 ? "one-way" : "two-way";
}
const decisions = [
  ["zustand-in-search", { reversalCostDays: 3, teamsAffected: 1, external: false }],
  ["ssr-everywhere", { reversalCostDays: 60, teamsAffected: 8, external: false }],
  ["partner-api-v2", { reversalCostDays: 5, teamsAffected: 1, external: true }],
  ["shared-eslint", { reversalCostDays: 2, teamsAffected: 4, external: false }],
];
for (const [name, d] of decisions) {
  const t = door(d);
  console.log(`${name}: ${t}, ${t === "one-way" ? "RFC + review" : "decide this week"}`);
}
```

The `shared-eslint` case shows the heuristic's limit: a lint rule is technically cheap to revert, but touching four teams makes it a coordination decision. Real classification is judgment; the tool just forces the questions.

## Interview check

**Q: Requirements are vague and the PM is unavailable. What do you do?**
> Write down the outcome you think is wanted, your assumptions and the riskiest unknowns, start on work that is valuable under any interpretation, and send the written assumptions to the PM and stakeholders so silence becomes a decision you can point to.

**Q: The deadline is fixed and you are behind. Options?**
> Cut scope (MoSCoW with the product owner), reduce the definition of done for non-critical parts with explicit follow-ups, remove blockers, and only add people if they are already familiar with the code. Escalate early with options if the musts do not fit.

**Q: What is Brooks's law?**
> "Adding manpower to a late software project makes it later" (Fred Brooks, 1975): ramp-up cost and communication overhead outweigh extra capacity in the short term.

**Q: One-way vs two-way door decisions?**
> One-way doors are costly or impossible to reverse and need deliberate, well-reviewed decisions. Two-way doors are reversible and should be made quickly, close to the work. Treating two-way doors like one-way doors is a common cause of slowness.

**Q: Describe the hardest technical decision you made. What must it include?**
> The options, the criteria and their weights, what made it hard (uncertainty, stakeholder conflict, irreversibility), how you got input, what you decided and documented, and how it turned out, including what you would change.
