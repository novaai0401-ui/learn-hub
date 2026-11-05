---
title: Contract types
description: Fixed price, cost reimbursable and time and materials contracts, who carries risk, and agile-friendly terms.
minutes: 12
objectives:
  - Match contract type to scope certainty
  - Compute fee and final price
  - Choose an agile contract form
---

## Explain it like I'm 10

Procurement is buying goods or services from outside. Contract types decide who carries the risk of cost overruns. Fixed-price contracts put more risk on the seller; cost-reimbursable ones put more on the buyer.

Think of hiring a friend to paint your fence. "I'll pay you 50 dollars for the whole fence" means they lose if it takes longer. "I'll pay for paint plus 10 dollars an hour" means you pay more if it takes longer.

Tiny example: under a cost-plus-fixed-fee deal, costs are 900 and the fee is 100, so you pay 1,000. If costs rise to 1,100, you pay 1,200; the seller's fee stays 100.

Words to know:
- **Firm fixed price**: one set price; the seller carries the risk.
- **Fixed price incentive fee**: fixed price with bonus or penalty sharing.
- **Cost plus fixed fee**: the buyer pays costs plus a set fee.
- **Time and materials**: paid by hours and materials used.
- **Agile contracts**: forms that allow changing scope, like capped time and materials.

## The risk ladder

| Type | Short | Who bears cost risk | Fits |
|---|---|---|---|
| Firm fixed price | FFP | Seller, most | Clear scope |
| Fixed price incentive fee | FPIF | Seller, with sharing up to a ceiling | Clear scope, efficiency desired |
| Fixed price with economic price adjustment | FPEPA | Seller, with index relief | Multi-year inflation exposure |
| Cost plus incentive fee | CPIF | Shared | Fair idea of cost |
| Cost plus award fee | CPAF | Buyer, mostly | Subjective performance goals |
| Cost plus fixed fee | CPFF | Buyer, most | Unclear scope |
| Time and materials | T&M | Buyer, unless capped | Staff augmentation, small urgent work |

The more defined the scope, the more a fixed price suits. Sellers paid cost-plus have little motive to save, so buyers must audit their costs.

**Share ratio** 80/20 means the buyer takes 80% and the seller 20% of any cost variance. Buyer first, always.

```js run
const cpif = (tc, fee, ac, sellerShare) => fee + (tc - ac) * sellerShare;
const f = cpif(100, 10, 90, .2);
console.log(`fee ${f}, paid ${90 + f}`);
```

Actual cost came in 10 under target, so the seller's 20% share adds 2 to the fee.

## Agile-friendly forms

- **Capacity (T&M with a not-to-exceed):** the buyer buys sprints.
- **Fixed price per story point or per increment:** scope flexes with value.
- **Graduated rates:** early delivery pays a higher rate.
- **Early exit clause:** the buyer may stop when enough value exists, sometimes paying a fee.
- **Master agreement plus statements of work:** stable legal terms, changeable work details.

## Exercise: final payment

```js exercise id=pay
function fpif({ tc, fee, ac, sellerShare, ceiling }) {
  // TODO: fee adjusted by seller share; price = ac + fee, capped at ceiling
  return 0;
}
console.log(fpif({ tc: 100, fee: 10, ac: 120, sellerShare: .3, ceiling: 125 }));
console.log(fpif({ tc: 100, fee: 10, ac: 90, sellerShare: .3, ceiling: 125 }));
console.log(fpif({ tc: 100, fee: 10, ac: 130, sellerShare: .3, ceiling: 125 }));
```
```text expect id=pay
124
103
125
```
```js solution id=pay
function fpif({ tc, fee, ac, sellerShare, ceiling }) {
  const f = fee + (tc - ac) * sellerShare;
  return Math.round(Math.min(ac + f, ceiling) * 100) / 100;
}
console.log(fpif({ tc: 100, fee: 10, ac: 120, sellerShare: .3, ceiling: 125 }));
console.log(fpif({ tc: 100, fee: 10, ac: 90, sellerShare: .3, ceiling: 125 }));
console.log(fpif({ tc: 100, fee: 10, ac: 130, sellerShare: .3, ceiling: 125 }));
```

## Interview check

**Q: Scope is vague and you need to start now. Which contract?**
> T&M with a cap, or cost-reimbursable. A fixed price would attract padding or claims.

**Q: Why not always use FFP?**
> Sellers price in risk, and vague scope produces disputes and change orders.

**Q: How does a fixed price sit with agile?**
> Fix the budget and cadence, and vary scope by priority, with exit points.

**Q: What is the main buyer risk in cost-plus?**
> No cap on cost. Audit rights and milestones limit it.

**Q: What does 70/30 mean?**
> Buyer 70%, seller 30% of cost variance.
