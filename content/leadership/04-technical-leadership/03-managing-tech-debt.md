---
title: Managing technical debt
description: Fowler's debt quadrant, measuring the interest you pay, and getting debt paydown funded without a "stop the world" rewrite.
minutes: 14
objectives:
  - Classify debt with Fowler's reckless/prudent x deliberate/inadvertent quadrant
  - Prioritise debt by the interest it charges, not by how ugly it is
  - Negotiate a sustainable paydown budget with product
---

## Explain it like I'm 10

Technical debt is the extra work you pay later because of shortcuts or outdated choices today. Like money debt, the problem is not the debt itself but the interest you keep paying on it.

**Picture it:** you stuff toys under your bed instead of putting them away. It saves time today. But every morning you spend five minutes digging for your shoes. Those daily five minutes are the interest. Tidying once might take an hour, and it pays back in two weeks.

**Tiny example:** a slow test suite wastes 10 minutes per engineer per day across 8 engineers: 80 minutes a day. Fixing it takes 3 days. It pays back in under a month, which is an easy case to make to managers.

Martin Fowler sorts debt by whether it was deliberate or accidental and whether it was careful or reckless.

**Words to know:**
- **Technical debt**: future cost created by present shortcuts or aging code.
- **Interest**: the ongoing time lost because of the debt.
- **Principal**: the one-off effort to fix it.
- **Debt quadrant**: Fowler's grid of deliberate or inadvertent, reckless or prudent.
- **Payback period**: how long until the fix saves more than it cost.
- **Rewrite**: replacing a system from scratch, usually riskier than steady fixing.

## Debt is a metaphor about interest

Ward Cunningham's original metaphor (1992): shipping imperfect code is like borrowing; it is fine if you pay it back, but every day you do not, you pay **interest** as slower changes and more bugs. The useful question is never "is this code bad?" but "**how much interest are we paying, and where?**"

## Fowler's technical debt quadrant

Martin Fowler (2009) split debt on two axes:

```text
                 Reckless                         Prudent
            +-------------------------------+-------------------------------+
Deliberate  | "We don't have time for       | "We must ship now and deal    |
            |  design."                     |  with consequences."          |
            +-------------------------------+-------------------------------+
Inadvertent | "What's layering?"            | "Now we know how we should    |
            |                               |  have done it."               |
            +-------------------------------+-------------------------------+
```

- **Prudent deliberate** is a legitimate business decision, if it is recorded and scheduled.
- **Prudent inadvertent** is unavoidable: you learn as you build.
- **Reckless** debt (either kind) is a skills or culture problem, solved with mentoring, review and standards, not with a cleanup sprint.

```js run
function quadrant(d) {
  const axis1 = d.knewBetterAtTheTime ? "deliberate" : "inadvertent";
  const axis2 = d.consciousTradeoff || d.learnedLater ? "prudent" : "reckless";
  return `${axis2}-${axis1}`;
}
const items = [
  { name: "skip SSR for launch, ticket filed", knewBetterAtTheTime: true, consciousTradeoff: true },
  { name: "copy-pasted 6 forms, no time", knewBetterAtTheTime: true, consciousTradeoff: false },
  { name: "global store before we knew the domain", knewBetterAtTheTime: false, learnedLater: true },
  { name: "business logic in JSX by a new hire", knewBetterAtTheTime: false, learnedLater: false },
];
for (const i of items) console.log(`${quadrant(i).padEnd(22)} ${i.name}`);
```

## Prioritising by interest

Rank debt items by **interest x frequency / cost**:

- **interest:** extra hours (or incidents) each time someone touches it
- **frequency:** how often it is touched (git churn is a good proxy: hot files)
- **cost:** effort to fix

Debt in code nobody touches costs nothing; leave it. Debt in the checkout module that 10 engineers edit weekly is expensive. Tools like code-churn x complexity hotspot analysis (Adam Tornhill, *Your Code as a Crime Scene*) make this visible.

## Getting it funded

- **Tie it to outcomes product cares about:** "Each checkout change takes ~2 extra days because of the duplicated forms. Fixing it (8 days) pays back in about a month."
- **Standing budget:** many teams reserve ~15–20% of capacity for debt and platform work, rather than fighting for each item.
- **Pay as you go:** the boy-scout rule (leave code better than you found it) for small items; dedicated projects only for big ones.
- **Avoid the big rewrite** unless the old system genuinely cannot evolve. Rewrites carry the second-system effect and freeze feature work; prefer strangler-fig incremental replacement.

## Exercise: rank debt by payback

For each debt item `{ name, hoursPerTouch, touchesPerMonth, fixHours }` compute monthly interest (`hoursPerTouch * touchesPerMonth`) and payback months (`fixHours / interest`, rounded to 1 decimal). Print items sorted by payback ascending as `name: <interest>h/month, payback <months> months`. Items with zero interest go last and print `payback never`.

```js exercise id=debt-payback
function rank(items) {
  // TODO
}
rank([
  { name: "duplicated checkout forms", hoursPerTouch: 3, touchesPerMonth: 12, fixHours: 64 },
  { name: "legacy admin jQuery", hoursPerTouch: 6, touchesPerMonth: 0, fixHours: 200 },
  { name: "untyped API client", hoursPerTouch: 1, touchesPerMonth: 40, fixHours: 30 },
  { name: "flaky e2e suite", hoursPerTouch: 0.5, touchesPerMonth: 60, fixHours: 45 },
]);
```

```text expect id=debt-payback
untyped API client: 40h/month, payback 0.8 months
flaky e2e suite: 30h/month, payback 1.5 months
duplicated checkout forms: 36h/month, payback 1.8 months
legacy admin jQuery: 0h/month, payback never
```

```js solution id=debt-payback
function rank(items) {
  const rows = items.map(i => {
    const interest = i.hoursPerTouch * i.touchesPerMonth;
    return { ...i, interest, payback: interest ? i.fixHours / interest : Infinity };
  }).sort((a, b) => a.payback - b.payback);
  for (const r of rows) {
    const p = r.payback === Infinity ? "payback never" : `payback ${r.payback.toFixed(1)} months`;
    console.log(`${r.name}: ${r.interest}h/month, ${p}`);
  }
}
rank([
  { name: "duplicated checkout forms", hoursPerTouch: 3, touchesPerMonth: 12, fixHours: 64 },
  { name: "legacy admin jQuery", hoursPerTouch: 6, touchesPerMonth: 0, fixHours: 200 },
  { name: "untyped API client", hoursPerTouch: 1, touchesPerMonth: 40, fixHours: 30 },
  { name: "flaky e2e suite", hoursPerTouch: 0.5, touchesPerMonth: 60, fixHours: 45 },
]);
```

The legacy jQuery admin is the ugliest code and the last priority. That is the point.

## Interview check

**Q: How do you decide which tech debt to pay down?**
> By the interest it charges: how much it slows down or breaks work, multiplied by how often that code is touched, against the cost to fix. Hotspots (high churn plus high complexity) first; ugly but stable code last.

**Q: Explain Fowler's tech debt quadrant.**
> Two axes: deliberate vs inadvertent, and reckless vs prudent. Prudent-deliberate is a conscious, recorded trade-off; prudent-inadvertent is learning; reckless debt signals skills or culture gaps and is fixed with standards and mentoring.

**Q: How do you get product to fund debt work?**
> Translate it into delivery speed, incidents or customer impact with a payback estimate, and agree a standing capacity allocation (often 15–20%) so it is not renegotiated item by item.

**Q: When is a full rewrite justified?**
> Rarely: when the platform is end-of-life or cannot meet a hard requirement and incremental change is more expensive. Even then, prefer incremental strangler-fig replacement with continuous delivery of value.

**Q: Is all tech debt bad?**
> No. Deliberate, prudent debt taken to hit a market window can be the right business call, as long as it is recorded (ticket, ADR) and paid back before the interest compounds.
