---
title: Business case and project selection
description: NPV, payback, BCR and how opportunity cost and sunk cost affect decisions.
minutes: 12
objectives:
  - Compute NPV, payback and BCR
  - Choose between projects
  - Ignore sunk cost
---

## Explain it like I'm 10

A business case explains why a project is worth doing: costs, benefits and risks. Organisations compare projects with money measures to pick the best ones. Once chosen, a project charter officially starts the project.

Think of asking your parents for a new bike. You explain why (getting to school faster), what it costs, and how you will pay some back. That is your business case.

Tiny example: project A costs 100 and returns 30 a year, so it pays back in about 3.3 years. Project B costs 100 and returns 50 a year, paying back in 2 years. B looks better on payback.

Words to know:
- **Business case**: the reasons for doing a project.
- **NPV**: net present value, today's value of future cash minus cost; higher is better.
- **IRR**: internal rate of return, the yearly return rate the project earns.
- **Payback period**: how long until money spent is earned back.
- **Benefit-cost ratio**: benefits divided by costs.
- **Project charter**: the document that authorises the project and names the project manager.

## Selection measures

- **Present value:** PV = FV / (1 + r)^n.
- **NPV:** sum of discounted cash flows less investment. Choose the highest NPV, not the shortest duration. The number of years is already built in.
- **Payback:** time to recover the investment; ignores later cash and usually discounting.
- **BCR:** benefits / costs; above 1 is favourable.
- **IRR:** the rate at which NPV is zero; higher is better.
- **Opportunity cost:** the value of the best option not chosen.
- **Sunk cost:** already spent, irrelevant to future decisions.

```js run
const npv = (rate, flows) => flows.reduce((s, c, t) => s + c / (1 + rate) ** t, 0);
console.log(npv(0.1, [-1000, 500, 500, 500]).toFixed(2));
```

Check by hand: 454.55 + 413.22 + 375.66 = 1243.43, less 1000 = 243.43.

## Exercise: rank projects

Print the name with the highest NPV at 10%, then the payback years of each (undiscounted, first year cumulative reaches zero).

```js exercise id=sel
const P = { A: [-1000, 500, 500, 500], B: [-1000, 100, 400, 1200] };
// TODO
```
```text expect id=sel
best NPV: B
A payback: 2
B payback: 3
```
```js solution id=sel
const P = { A: [-1000, 500, 500, 500], B: [-1000, 100, 400, 1200] };
const npv = (r, f) => f.reduce((s, c, t) => s + c / (1 + r) ** t, 0);
const best = Object.keys(P).sort((a, b) => npv(.1, P[b]) - npv(.1, P[a]))[0];
console.log("best NPV: " + best);
for (const k in P) {
  let c = 0, y = -1;
  P[k].some((v, t) => { c += v; if (c >= 0) { y = t; return true; } });
  console.log(`${k} payback: ${y}`);
}
```

## The charter

The **business case** justifies; the **benefits plan** says when and how benefits are measured; the **charter**, issued by the sponsor, authorizes the project and the PM. In agile, a lean charter or vision plays the same part.

## Interview check

**Q: Project A has NPV 100 over 3 years, B has NPV 90 over 1 year. Which?**
> A, on the exam. NPV already accounts for time. In practice you might annualize or weigh capital constraints.

**Q: Spent 2M of 3M and the case has collapsed?**
> Ignore the 2M. Compare only future cost against future benefit.

**Q: Opportunity cost of choosing NPV 100 over 80?**
> 80, the value of the best forgone option.

**Q: Why is payback alone weak?**
> It ignores cash after payback and hides later risk.

**Q: Who owns the business case?**
> Typically the sponsor. The PM keeps checking that it holds.
