---
title: Refinement, slicing and ordering
description: Refinement as an activity, vertical slicing, WSJF, MoSCoW and the Kano model.
minutes: 12
objectives:
  - Refine continually
  - Slice vertically with SPIDR
  - Order items using cost of delay
---

## Explain it like I'm 10

Refinement is the ongoing work of adding detail, estimates and order to backlog items. Slicing means cutting big items into thin pieces that still deliver value. Ordering decides what comes first, often by looking at value and how costly it is to wait.

Think of a pizza. You slice it so everyone gets a full slice with crust, cheese and topping, not one person getting only crust. Good slices cut through every layer.

Tiny example: job A is worth 10 a week and takes 1 week; job B is worth 4 a week and takes 2 weeks. Doing A first keeps the total cost of waiting lower.

Words to know:
- **Refinement**: clarifying and splitting upcoming backlog items.
- **Vertical slice**: a small piece of a feature that goes through all layers and works end to end.
- **Cost of delay**: value lost each week a thing is not delivered.
- **WSJF**: "weighted shortest job first", cost of delay divided by duration.
- **Ordering**: the Product Owner's sequence of the backlog.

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
