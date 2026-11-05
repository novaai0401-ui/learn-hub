---
title: Prioritization with RICE and WSJF
description: Scoring a backlog with Intercom's RICE and SAFe's WSJF, what each optimises, and how a lead uses them in a debate with product.
minutes: 14
objectives:
  - Compute RICE scores and explain each factor's scale
  - Compute WSJF from cost of delay and job size
  - Explain when each framework misleads and how to use it as a conversation tool
---

## Explain it like I'm 10

There is always more to do than time allows. RICE and WSJF are scoring formulas that help a team decide what to do first, and make the reasons visible in a debate.

**Picture it:** choosing which chores to do on Saturday. Walking the dog helps the whole family, matters a lot, and takes 20 minutes. Cleaning the attic helps a little and takes all day. Scoring each chore by benefit divided by effort puts the dog walk first.

**Tiny example:** RICE: reach 500 users times impact 2 times confidence 0.8, divided by effort 4 weeks: 500 times 2 times 0.8 is 800, divided by 4 is 200. WSJF: cost of delay 12 divided by job size 3 is 4; another job with 8 divided by 1 is 8, so the small job goes first.

**Words to know:**
- **RICE**: Reach, Impact, Confidence, Effort, from Intercom.
- **WSJF**: Weighted Shortest Job First, from the SAFe framework.
- **Cost of delay**: the value lost by waiting.
- **Job size**: the effort to complete the work.
- **Backlog**: the list of work not yet started.
- **Confidence**: how sure you are about the other estimates.

## RICE (Intercom)

Created at Intercom by Sean McBride for product prioritization:

```text
RICE = (Reach x Impact x Confidence) / Effort
```

| Factor | Unit / scale |
|---|---|
| Reach | people or events per time period (for example users per quarter) |
| Impact | 3 = massive, 2 = high, 1 = medium, 0.5 = low, 0.25 = minimal |
| Confidence | 100% high, 80% medium, 50% low |
| Effort | person-months (or person-weeks; be consistent) |

Confidence is the honest part: it explicitly discounts ideas backed only by enthusiasm.

## WSJF (SAFe)

Weighted Shortest Job First, from Don Reinertsen's cost-of-delay work, as used in the Scaled Agile Framework:

```text
WSJF = Cost of Delay / Job Size
Cost of Delay = User/Business Value + Time Criticality + Risk Reduction/Opportunity Enablement
```

Each component is scored relatively (SAFe uses a modified Fibonacci scale: 1, 2, 3, 5, 8, 13, 20), with the smallest item in each column anchored at 1. WSJF favors **small, urgent** jobs and naturally rewards splitting big items. Its *Risk Reduction / Opportunity Enablement* term is where tech debt and platform work earn priority.

```js run
const items = [
  { name: "saved cards", reach: 40000, impact: 2, confidence: 0.8, effort: 3, bv: 13, tc: 8, rr: 3, size: 8 },
  { name: "a11y fixes", reach: 6000, impact: 1, confidence: 1.0, effort: 1, bv: 5, tc: 13, rr: 8, size: 3 },
  { name: "dark mode", reach: 25000, impact: 0.5, confidence: 0.5, effort: 2, bv: 3, tc: 1, rr: 1, size: 5 },
  { name: "upgrade to React 19", reach: 0, impact: 0.25, confidence: 0.8, effort: 2, bv: 1, tc: 3, rr: 13, size: 5 },
];
const rice = i => (i.reach * i.impact * i.confidence) / i.effort;
const wsjf = i => (i.bv + i.tc + i.rr) / i.size;
console.log("RICE:", items.map(i => [i.name, Math.round(rice(i))]).sort((a, b) => b[1] - a[1]));
console.log("WSJF:", items.map(i => [i.name, +wsjf(i).toFixed(2)]).sort((a, b) => b[1] - a[1]));
```

Notice the React upgrade scores zero on RICE (no user reach) but ranks well on WSJF thanks to risk reduction. **RICE is user-value oriented; WSJF captures economic urgency and enablement.** Choosing the framework partly chooses the answer, which is why a lead should know both.

## Using them well

- Use scores to **structure the debate**, not end it. When engineering and product disagree, the disagreement is usually in one factor ("you scored confidence 100% with no data").
- **Calibrate** relative scales together in the room.
- Watch for **gaming** and false precision; round, and treat close scores as ties.
- Separate **mandatory** work (security, compliance, incidents) from scored work; do not make a CVE fix compete on reach.

## Exercise: WSJF ranking

Write `wsjfRank(items)` returning names ordered by WSJF descending; ties are broken by **smaller job size first** (the "shortest job" in WSJF), then by name. Print the names joined with ` > `.

```js exercise id=wsjf-rank
function wsjfRank(items) {
  // TODO
  return [];
}
const items = [
  { name: "feature-A", bv: 8, tc: 5, rr: 2, size: 5 },
  { name: "feature-B", bv: 3, tc: 2, rr: 1, size: 2 },
  { name: "debt-C", bv: 1, tc: 2, rr: 13, size: 8 },
  { name: "fix-D", bv: 5, tc: 13, rr: 2, size: 2 },
  { name: "feature-E", bv: 13, tc: 13, rr: 5, size: 13 },
];
console.log(wsjfRank(items).join(" > "));
```

```text expect id=wsjf-rank
fix-D > feature-B > feature-A > feature-E > debt-C
```

```js solution id=wsjf-rank
function wsjfRank(items) {
  const w = i => (i.bv + i.tc + i.rr) / i.size;
  return [...items]
    .sort((a, b) => w(b) - w(a) || a.size - b.size || a.name.localeCompare(b.name))
    .map(i => i.name);
}
const items = [
  { name: "feature-A", bv: 8, tc: 5, rr: 2, size: 5 },
  { name: "feature-B", bv: 3, tc: 2, rr: 1, size: 2 },
  { name: "debt-C", bv: 1, tc: 2, rr: 13, size: 8 },
  { name: "fix-D", bv: 5, tc: 13, rr: 2, size: 2 },
  { name: "feature-E", bv: 13, tc: 13, rr: 5, size: 13 },
];
console.log(wsjfRank(items).join(" > "));
```

## Exercise: RICE score

Write `riceScore(i)` returning the RICE score rounded to the nearest integer, and throw an `Error("impact must be one of 0.25,0.5,1,2,3")` for impacts outside Intercom's scale. Print as shown.

```js exercise id=rice-score
function riceScore(i) {
  // TODO
  return 0;
}
console.log(riceScore({ reach: 40000, impact: 2, confidence: 0.8, effort: 3 }));
console.log(riceScore({ reach: 1200, impact: 0.5, confidence: 0.5, effort: 0.5 }));
try { riceScore({ reach: 10, impact: 5, confidence: 1, effort: 1 }); } catch (e) { console.log(e.message); }
```

```text expect id=rice-score
21333
600
impact must be one of 0.25,0.5,1,2,3
```

```js solution id=rice-score
const IMPACT = [0.25, 0.5, 1, 2, 3];
function riceScore(i) {
  if (!IMPACT.includes(i.impact)) throw new Error(`impact must be one of ${IMPACT.join(",")}`);
  return Math.round((i.reach * i.impact * i.confidence) / i.effort);
}
console.log(riceScore({ reach: 40000, impact: 2, confidence: 0.8, effort: 3 }));
console.log(riceScore({ reach: 1200, impact: 0.5, confidence: 0.5, effort: 0.5 }));
try { riceScore({ reach: 10, impact: 5, confidence: 1, effort: 1 }); } catch (e) { console.log(e.message); }
```

## Interview check

**Q: Explain RICE.**
> Reach x Impact x Confidence / Effort, from Intercom. Reach is people per period, impact a fixed scale from 0.25 to 3, confidence a percentage that discounts unproven ideas, effort in person-months.

**Q: Explain WSJF.**
> Cost of Delay divided by job size, where cost of delay sums business value, time criticality and risk reduction/opportunity enablement on relative scales. It prioritises small, urgent, enabling work and rewards splitting large items.

**Q: How do you get tech debt prioritised in a RICE-driven roadmap?**
> Express its impact on user-facing outcomes (incidents, speed of delivering features), use a WSJF-style risk reduction / enablement factor, or agree a fixed capacity allocation for platform work outside the scored backlog.

**Q: Product and engineering disagree on priority. How do frameworks help?**
> They make the disagreement specific: you can see it is about the confidence or effort factor, then resolve that with data or a spike, rather than arguing about the overall rank.

**Q: What is a weakness of scoring frameworks?**
> False precision and gaming: inputs are guesses, and whoever scores controls the outcome. Calibrate together, round, treat close scores as ties, and keep mandatory work out of the scoring.
