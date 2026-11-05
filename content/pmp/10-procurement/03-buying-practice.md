---
title: Make-or-buy, bids and claims
description: Make-or-buy analysis, RFP types, source selection, and contract administration.
minutes: 9
objectives:
  - Compute make-or-buy breakeven
  - Pick RFI, RFQ or RFP
  - Handle claims
---

## Explain it like I'm 10

Buying practice covers choosing whether to make something yourself or buy it, asking sellers for bids, picking the best one, and handling disagreements called claims. Clear documents and fair scoring keep it honest.

Think of getting a birthday cake. Bake it yourself or buy it? If buying, ask 3 bakeries for prices, compare taste, price and delivery, and choose. If the cake is wrong, you complain using the order slip.

Tiny example: bakery A scores 8 on quality and 6 on price; bakery B scores 6 and 9. Quality weight 60% and price 40% give A 7.2 and B 7.2. A tie means you look at another factor.

Words to know:
- **Make-or-buy analysis**: deciding to produce in-house or purchase.
- **RFP, RFQ, RFI**: requests for proposal, quotation and information.
- **Bidder conference**: a meeting where all sellers get the same information.
- **Weighted scoring**: rating options by criteria with weights.
- **Claim**: a dispute about contract terms, often settled by negotiation first.

## Practice

**Documents:** RFI (information), RFQ (price for a known thing), RFP (solution proposals). **SOW:** describes the product. **Bidder conference:** all sellers get equal information. **Source selection:** weighted criteria, not only lowest price. **Claims:** disputes over changes; negotiate first, then alternative dispute resolution, litigation last. **Termination:** for cause or convenience. A contract change needs written agreement through the procurement authority, which may not be the PM.

```js run
// Make: 10000 setup + 100/mo. Buy: 300/mo. Breakeven months:
console.log(10000 / (300 - 100));
```

## Exercise: weighted selection

```js exercise id=src
const w = { tech: .5, price: .3, past: .2 };
const v = { Alpha: { tech: 10, price: 5, past: 8 }, Beta: { tech: 7, price: 9, past: 7 } };
// TODO print each score to 2 decimals, then the winner
```
```text expect id=src
Alpha 8.10
Beta 7.60
winner Alpha
```
```js solution id=src
const w = { tech: .5, price: .3, past: .2 };
const v = { Alpha: { tech: 10, price: 5, past: 8 }, Beta: { tech: 7, price: 9, past: 7 } };
const s = Object.entries(v).map(([n, x]) => [n, Object.keys(w).reduce((t, k) => t + w[k] * x[k], 0)]);
s.forEach(([n, t]) => console.log(`${n} ${t.toFixed(2)}`));
console.log("winner " + s.sort((a, b) => b[1] - a[1])[0][0]);
```

## Going deeper: the procurement life cycle

Plan (make-or-buy, contract type, evaluation criteria), conduct (bids, negotiation, award), control (performance reviews, inspections, claims, payment), close (formal acceptance, final payment, records). The **procurement management plan** names roles; the **SOW** must be clear enough for a seller to price.

A **negotiation strategy** sets objectives, walk-away point and concessions in order, and should pick terms beyond price: risk allocation, IP, warranties and exit. Evaluate vendors with a scorecard on quality, delivery, responsiveness and compliance, and meet regularly. Sustainability and security criteria belong in bid scoring, not an afterthought. **Global sourcing** adds tariffs, currency and law. A **warranty** or **escrow** protects after go-live. The contract outranks a project plan.

In agile vendor work, involve the vendor in sprint reviews, and pay on increments accepted.

## Interview check

**Q: A vendor misses a deadline. First step?**
> Review the contract, then talk through the procurement channel, using its remedies.

**Q: Vendor asks a question before bids close?**
> Answer to all bidders equally.

**Q: Why not just take the lowest bid?**
> Low price can hide risk. Use weighted criteria.

**Q: RFQ versus RFP?**
> RFQ for a commodity at a price; RFP when the solution itself is to be proposed.

**Q: Claim unresolved by negotiation?**
> Alternative dispute resolution such as mediation, before court.
