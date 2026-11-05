---
title: Point of total assumption
description: The cost at which a seller on an FPIF contract takes every further unit of overrun.
minutes: 9
objectives:
  - Calculate PTA
  - Explain seller profit around PTA
---

## Explain it like I'm 10

In a fixed-price-incentive contract, there is a point where cost overruns stop being shared and the seller pays every extra dollar. This is called the point of total assumption, or PTA.

Think of sharing pizza costs with a friend. You split extra costs, until a limit. Beyond it, your friend pays all extra.

Tiny example: target cost 100, target price 110, ceiling 120, buyer share 70%. PTA is ceiling minus target price, divided by buyer share, plus target cost. That is 10 divided by 0.7, about 14.3, plus 100, giving about 114.3. Above that cost, the seller pays it all.

Words to know:
- **FPIF**: fixed price incentive fee contract.
- **Target cost and target price**: expected cost, and cost plus target profit.
- **Ceiling price**: the most the buyer will pay.
- **Share ratio**: how overruns or savings are split between buyer and seller.
- **Point of total assumption**: the cost where the seller absorbs all overruns.

## Where it comes from

An FPIF contract has a target cost, target fee, share ratio and ceiling price. Up to some cost, overruns are shared. Past that, the ceiling binds and every extra unit is the seller's. That cost is the **point of total assumption**.

**PTA = target cost + (ceiling price - target price) / buyer share**

Target price is target cost plus target fee.

Example: target cost 200, fee 20, ceiling 250, share 75/25. Target price 220. PTA = 200 + 30 / 0.75 = 240.

Check at 240: fee falls by 25% of 40, so 20 - 10 = 10. Price = 240 + 10 = 250, the ceiling. Beyond it the seller funds everything: at a cost of 260 the seller is paid 250 and loses 10.

```js run
const pta = (tc, fee, ceil, buyer) => tc + (ceil - (tc + fee)) / buyer;
console.log(pta(200, 20, 250, .75));
```

A PTA matters in practice because a seller past it is losing money on each unit, and may cut corners, claim, or walk. The buyer should watch for this.

## Exercise: seller's profit

```js exercise id=pta
const c = { tc: 200, fee: 20, ceil: 250, buyer: .75 };
// TODO print PTA, then seller profit at costs 220, 240 and 260
```
```text expect id=pta
PTA 240
220: 15
240: 10
260: -10
```
```js solution id=pta
const c = { tc: 200, fee: 20, ceil: 250, buyer: .75 };
const p = c.tc + (c.ceil - c.tc - c.fee) / c.buyer;
console.log("PTA " + p);
for (const a of [220, 240, 260]) {
  const price = Math.min(a + c.fee + (c.tc - a) * (1 - c.buyer), c.ceil);
  console.log(`${a}: ${price - a}`);
}
```

## Interview check

**Q: Does PTA apply to a CPFF contract?**
> No. It needs a fixed price ceiling.

**Q: What is the seller's profit at PTA?**
> Ceiling minus PTA; still positive if the ceiling exceeds PTA.

**Q: Your seller is past PTA. What should worry you?**
> Quality cuts, claims and default risk. Increase oversight, and look at the supplier's viability.

**Q: Which number is used in the division: buyer or seller share?**
> Buyer's, because it shows how quickly the ceiling is reached as the buyer's cost grows.

**Q: Does the ceiling cap the seller's cost?**
> No. It caps the buyer's price. The seller can still spend more, and that is its loss.
