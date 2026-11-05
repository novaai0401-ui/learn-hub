---
title: Metrics and misuse
description: Goodhart, outcome versus output, Evidence-Based Management, and health.
minutes: 10
objectives:
  - Explain Goodhart's law
  - Prefer outcomes over outputs
  - Pair metrics
---

## Explain it like I'm 10

Metrics are numbers that show how a team or product is doing. Used well, they help learning. Used badly, as targets or for comparing people, they get gamed and stop showing the truth.

Think of a school measuring "pages read". If kids are rewarded for pages, someone reads huge-print books to rack up numbers. The number goes up, but reading does not improve.

Tiny example: the team met its Sprint Goal in 8 of 10 Sprints, an 80% rate. That is a useful signal to discuss, not a target to hit at any cost.

Words to know:
- **Metric**: a measured number.
- **Goodhart's law**: once a measure becomes a target, it stops being a good measure.
- **Vanity metric**: a number that looks good but does not help decisions.
- **Sprint Goal success rate**: the share of Sprints where the goal was met.
- **Metric set**: a balanced group of numbers, so one cannot be gamed alone.

## Traps

**Goodhart's law**: when a measure becomes a target, it ceases to be a good measure. Set velocity as a target and points inflate. Count deployments and changes get pointless. **Output** is what we shipped; **outcome** is what changed for a user.

Rules: measure the system not individuals, pair opposing metrics (speed with quality), let teams own them, ask what decision each number will inform.

Scrum.org's **Evidence-Based Management** has four Key Value Areas: Current Value, Unrealized Value, Ability to Innovate, Time to Market. The **SPACE** framework (Satisfaction, Performance, Activity, Communication, Efficiency) warns against single-metric productivity.

## A metric set for a Scrum team

| Area | Example | Paired with |
|---|---|---|
| Outcome | Conversion, retention, support tickets | Customer satisfaction |
| Predictability | Sprint Goal hit rate | Quality, so goals are not shrunk to look good |
| Flow | Cycle time, throughput, work item age | Defects |
| Quality | Escaped defects, change fail rate | Delivery speed |
| Team health | Survey, attrition | Throughput |

**Vanity metrics** look good but drive no decision: lines of code, tickets closed, hours logged. **Leading** measures move early and can be acted on, **lagging** ones confirm results. For each number ask: who uses it, what decision does it inform, and how could it be gamed?

**EBM** works as a loop: set a goal with intermediate steps, run small experiments, measure the Key Value Areas, and adapt. **Current Value** is what customers get today, **Unrealized Value** is the potential still available, **Ability to Innovate** is how well you can deliver new capabilities, and **Time to Market** is how fast you can learn. **SPACE** (Forsgren and others, 2021) says productivity needs several dimensions, and never one number.

```js run
const before = { v: 25, avgStory: 3 }, after = { v: 40, avgStory: 5 };
console.log(`velocity +${after.v - before.v}, stories: ${before.v / before.avgStory} -> ${after.v / after.avgStory}`);
console.log("points rose while items delivered did not: inflation");
```

Check: 8.33 items before and 8 after; the point total rose 60% while delivery fell slightly.

## Exercise: sprint goal rate

Print the percent of Sprint Goals met.

```js exercise id=sg
const g = [1, 1, 0, 1, 0, 1, 1, 1];
console.log("0%");
```

```text expect id=sg
75%
```

```js solution id=sg
const g = [1, 1, 0, 1, 0, 1, 1, 1];
console.log(`${g.reduce((a, b) => a + b) / g.length * 100}%`);
```

## Interview check

**Q: How do you measure a Scrum team?**
> By outcomes first, then Sprint Goal success, flow, quality and team health, all used by the team to improve. I would never use one number, and each speed metric gets a quality partner.

**Q: What is Goodhart's law? Give an example.**
> When a measure becomes a target it stops being a good measure. Reward velocity and stories get inflated. Reward closed tickets and work gets split into meaningless pieces. The fix is to measure for learning, not reward.

**Q: Management puts velocity across teams on one dashboard. What do you do?**
> I explain that points are a local scale, so the comparison is meaningless and invites inflation. I ask what decision they want to make, then offer outcomes, predictability, and flow and DORA trends for each team against its own past.

**Q: What is EBM?**
> Scrum.org's Evidence-Based Management: an empirical loop of goals, experiments and measurement over four Key Value Areas, namely Current Value, Unrealized Value, Ability to Innovate and Time to Market. It shifts talk from output to value.

**Q: Which metric pairs well with deployment frequency?**
> Change fail rate, or more broadly any instability measure. Frequency alone could be gamed with trivial deploys, and pairing it shows whether speed costs reliability.

**Q: Leading versus lagging indicators?**
> Lagging indicators like revenue or cycle time confirm what happened. Leading ones, such as work item age or trial sign-ups, move early enough to act on. A good set has both, because leading indicators are only useful if they predict the lagging ones.
