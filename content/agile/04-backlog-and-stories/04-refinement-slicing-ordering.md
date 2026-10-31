---
title: Refinement, slicing and ordering
description: Refinement as an activity, vertical slicing, WSJF, MoSCoW and the Kano model.
minutes: 12
objectives:
  - Refine continually
  - Slice vertically with SPIDR
  - Order items using cost of delay
---

## Refinement

Breaking down items and adding detail. It is an ongoing activity, not a Scrum event. The older Guide's "no more than 10% of capacity" is gone from 2020, though many teams keep it as a rule of thumb. The backlog should be **DEEP**: Detailed appropriately, Estimated, Emergent, Prioritized.

## Slicing

Vertical slices cross all layers and deliver something usable. Horizontal ones (all the database, then all the API) deliver nothing until the end. Mike Cohn's **SPIDR**: Spike, Paths, Interfaces, Data, Rules. Example: "pay" becomes "pay with one card type"; then add cards, then wallets.

## Ordering

Scrum says **ordered**, not prioritized. Value, risk, dependencies and learning all count.

- **MoSCoW**: Must, Should, Could, Won't (this time).
- **Kano**: basic, performance, delighters.
- **WSJF** (from Reinertsen, used in SAFe): Cost of Delay divided by job size. Do the highest first. SAFe estimates Cost of Delay in relative points as user and business value plus time criticality plus risk reduction or opportunity enablement.

```js run
const items = [
  { n: "A", cod: 10, size: 10 },
  { n: "B", cod: 8, size: 2 },
  { n: "C", cod: 3, size: 1 },
];
const ranked = [...items].sort((a, b) => b.cod / b.size - a.cod / a.size);
console.log(ranked.map(i => `${i.n}=${(i.cod / i.size).toFixed(1)}`).join(" "));
```

Note that B beats the big-value A: short jobs first reduce the total cost of delay.

## Exercise: total delay cost

Jobs take 2 and 8 weeks, costing 8 and 10 per week of delay until done. Compute cost for order [B, A]: B done at 2 (8×2=16), A at 10 (10×10=100). Print total.

```js exercise id=cod
function total(order) { return 0; }
console.log(total([{ d: 2, c: 8 }, { d: 8, c: 10 }]));
```

```text expect id=cod
116
```

```js solution id=cod
function total(order) {
  let t = 0, sum = 0;
  for (const j of order) { t += j.d; sum += t * j.c; }
  return sum;
}
console.log(total([{ d: 2, c: 8 }, { d: 8, c: 10 }]));
```

## Interview check

**Q: Is refinement a Scrum event?**
> No, it is an ongoing activity, owned jointly, with the PO accountable for the backlog.

**Q: Why is the backlog "ordered" not "prioritized"?**
> Order allows for risk and dependencies, and gives one unambiguous sequence rather than many "high" items.

**Q: What is WSJF?**
> Cost of Delay over job size. It favours short, valuable jobs. It is sensitive to estimates, so it works best for coarse ordering. It can also starve large valuable work, so check the result with judgement.

**Q: How do you slice a large story?**
> Vertically, by workflow path, data, rule or interface, and ship the simplest usable path first.

**Q: How much should be ready ahead?**
> Roughly two Sprints' worth, so Planning is smooth, without detailing what may change.
