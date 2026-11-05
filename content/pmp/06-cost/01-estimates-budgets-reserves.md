---
title: Estimates, budgets and reserves
description: Accuracy ranges, the budget stack, contingency versus management reserve, and funding.
minutes: 12
objectives:
  - Build a budget from work packages to total
  - Decide which reserve pays for what
  - Classify cost types
---

## Explain it like I'm 10

Cost estimates guess what work will cost. They start rough and get more accurate as details become known. The budget stacks up estimates plus reserves for risks. Reserves are money held for uncertainty.

Think of planning a party budget. Food 50, decorations 20. Add 10 for things you know might happen, like extra guests. The parents keep 15 more for surprises nobody predicted.

Tiny example: work costs 1,000 plus a contingency reserve of 100 gives a cost baseline of 1,100. Add a management reserve of 50 and the total budget is 1,150.

Words to know:
- **Rough order of magnitude**: a very early estimate, about -25% to +75% accurate.
- **Definitive estimate**: a detailed estimate, about -5% to +10%.
- **Contingency reserve**: money for known risks, inside the cost baseline.
- **Management reserve**: money for unknown risks, outside the baseline.
- **Cost baseline**: the approved, time-phased budget excluding management reserve.
- **Direct and indirect costs**: costs for this project versus shared costs.

## Estimate maturity

| Class | Typical range | When |
|---|---|---|
| Rough order of magnitude | -25% to +75% | Initiating |
| Budgetary | Narrower, varies by source | Early planning |
| Definitive | -5% to +10% | Detailed WBS |

Publish a range, with its assumptions. Single numbers given early become commitments. Ranges vary by organization, so treat these as conventions.

## The budget stack

1. Activity estimates roll up to **work package** costs.
2. Add control accounts.
3. Add **contingency reserve** for identified risks: known-unknowns. Together this makes the **cost baseline**, which is the PMB's cost side.
4. Add **management reserve** for unidentified problems: unknown-unknowns. Now you have the **project budget**.

| | Contingency | Management reserve |
|---|---|---|
| Covers | Identified risks | Unforeseen work in scope |
| In cost baseline? | Yes | No |
| Who controls | Usually PM, per plan | Management or sponsor |
| Used by | Executing a response | A change request that moves funds into the baseline |

Management reserve is not earned-value data, and it does not fund gold plating or new scope.

**Funding limit reconciliation** checks planned spending against when cash is released. A cost baseline is a time-phased S-curve, and may need levelling to fit funding tranches.

## Cost types

Direct (the team's wages) or indirect (shared office); fixed (licence) or variable (per unit). **Sunk** is spent. **Depreciation** spreads an asset's cost; straight-line is even, accelerated is front-loaded. **Life-cycle costing** includes operations, and for hardware or sustainable design it can reverse a decision that looks cheap at purchase.

```js run
const packages = [120, 80, 150, 50];
const work = packages.reduce((a, b) => a + b);
console.log(`Work ${work}, 10% contingency ${work * .1}`);
```

## Exercise: build the budget

Work packages 300 and 200. Contingency 10% of work. Management reserve 5% of cost baseline.

```js exercise id=stack
const wp = [300, 200];
// TODO print cost baseline, then project budget, both to 1 decimal
```
```text expect id=stack
baseline 550.0
budget 577.5
```
```js solution id=stack
const wp = [300, 200];
const work = wp.reduce((a, b) => a + b);
const baseline = work * 1.1;
console.log("baseline " + baseline.toFixed(1));
console.log("budget " + (baseline * 1.05).toFixed(1));
```

## Exercise: which reserve?

```js exercise id=res
function fund(e) {
  // identified risk -> "contingency"; unforeseen in-scope -> "management reserve"
  // new scope -> "change request for new funds"
  return "";
}
["identified", "unforeseen", "newScope"].forEach(k => console.log(fund({ [k]: true })));
```
```text expect id=res
contingency
management reserve
change request for new funds
```
```js solution id=res
function fund(e) {
  if (e.identified) return "contingency";
  if (e.unforeseen) return "management reserve";
  return "change request for new funds";
}
["identified", "unforeseen", "newScope"].forEach(k => console.log(fund({ [k]: true })));
```

## Interview check

**Q: Does using management reserve change the cost baseline?**
> Yes. Released funds enter it through change control.

**Q: Why is EV unaffected by management reserve?**
> BAC excludes it. It is not planned work.

**Q: Your contingency is 12%. How did you set it?**
> Ideally from quantified risk, such as summed EMV or a simulation percentile, not a flat habit. Say which.

**Q: How do you budget an agile team?**
> Fund a stable team for a time period: team cost times sprints. Scope is the variable, tracked through value and burnup.

**Q: Who authorizes spending beyond the budget?**
> The governance body or sponsor, through a change request. A PM has no authority to exceed it.
