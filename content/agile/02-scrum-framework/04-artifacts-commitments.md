---
title: Artifacts and commitments
description: Product Backlog, Sprint Backlog, Increment, their commitments, and what 2020 changed.
minutes: 12
objectives:
  - Pair each artifact with its commitment
  - Define the Increment and Done
  - Summarize the 2020 changes
---

## Explain it like I'm 10

Scrum has three artifacts, the things that make the work visible, and each comes with a commitment that gives it a clear target. The Product Backlog has the Product Goal, the Sprint Backlog has the Sprint Goal, and the Increment has the Definition of Done.

Think of a holiday. The big wish list of places is the Product Backlog, with "see the coast" as the goal. Today's plan is the Sprint Backlog, with "reach the lighthouse" as today's goal. A finished day trip is the Increment, and "done" means everyone got back safe and saw it.

Tiny example: 5 items were worked on, but only 3 meet the Definition of Done. Only those 3 are part of the Increment; the other 2 go back to the Product Backlog.

Words to know:
- **Artifact**: something that shows the work or value.
- **Product Goal**: the long-term target for the product.
- **Sprint Goal**: the single objective for this Sprint.
- **Increment**: a usable step toward the Product Goal.
- **Definition of Done**: the quality bar an item must meet to count.
- **2020 Scrum Guide**: the version that added these commitments.

## The pairs

| Artifact | Commitment | Job |
|---|---|---|
| Product Backlog | **Product Goal** | The long-term objective; fulfilled or abandoned before the next |
| Sprint Backlog | **Sprint Goal** | The single objective of the Sprint, set in Planning |
| Increment | **Definition of Done** | The formal quality description |

- The **Sprint Backlog** is the Sprint Goal (why), selected items (what) and a plan (how). Developers own it.
- An **Increment** is a concrete stepping stone to the Product Goal. It adds to all earlier Increments, is thoroughly verified so they all work together, and must be usable. Several can be created in a Sprint; their sum is presented at the Review, but an Increment may be delivered before then.
- Developers must conform to the DoD. It is what turns a backlog item into an Increment.
- An item not meeting the DoD **cannot be released or presented at the Sprint Review**; it returns to the Product Backlog.
- An organisational DoD is a minimum; otherwise the Scrum Team creates one. Teams on one product share one DoD.

## What 2020 changed

Shorter and less prescriptive; Product Goal added; each artifact gained a commitment; one team, no separate Development Team; self-managing replaced self-organizing; "Why" added as a Planning topic; accountabilities replaced roles; the three Daily Scrum questions dropped.

```js run
const increment = { tested: true, reviewed: true, documented: false };
const dod = ["tested", "reviewed", "documented"];
console.log(dod.every(k => increment[k]) ? "Increment" : "back to Product Backlog");
```

## Exercise: done filter

Print the ids of items satisfying all checks.

```js exercise id=dod
const items = [
  { id: "A", checks: { tests: true, review: true } },
  { id: "B", checks: { tests: true, review: false } },
  { id: "C", checks: { tests: true, review: true } },
];
// TODO
console.log("");
```

```text expect id=dod
A,C
```

```js solution id=dod
const items = [
  { id: "A", checks: { tests: true, review: true } },
  { id: "B", checks: { tests: true, review: false } },
  { id: "C", checks: { tests: true, review: true } },
];
console.log(items.filter(i => Object.values(i.checks).every(Boolean)).map(i => i.id).join(","));
```

## Interview check

**Q: What is the commitment for each artifact?**
> Product Backlog: Product Goal. Sprint Backlog: Sprint Goal. Increment: Definition of Done.

**Q: Who owns the Sprint Backlog?**
> The Developers. They create and update it throughout the Sprint as a real-time plan. The PO cannot add to it directly; scope changes are negotiated.

**Q: Can a team create more than one Increment per Sprint?**
> Yes, and each can be released before the Review. The sum is inspected at the Review. Teams practising continuous delivery create many.

**Q: What happens to unfinished work at Sprint end?**
> It returns to the Product Backlog; it does not carry over automatically. The PO reorders it against everything else. Partial credit does not exist, and frequent carry-over is a signal to plan less or slice smaller.

**Q: How many Product Goals at a time?**
> One. The team must fulfil or abandon one before taking on the next. This protects focus; it sits in the Product Backlog.
