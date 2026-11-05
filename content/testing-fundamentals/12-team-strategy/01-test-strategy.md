---
title: Writing a test strategy
description: Risk-based planning, quadrants, ownership and the sections of a strategy document.
minutes: 12
objectives:
  - Write a one-page strategy
  - Use risk to allocate effort
  - Use the agile testing quadrants
---

## Explain it like I'm 10

A test strategy is a team's overall plan for testing: what matters most, what kinds of testing to do, who owns what, and what to automate. It starts from risk, so the most likely and most harmful problems get the most attention.

It is like planning safety for a school trip. You think about what could go wrong and how bad it would be: losing a child is worse than a late bus. You spend most effort on the worst risks, decide who watches what, and which checks a machine can do, like a head-count app.

Tiny example: payments are high risk, so they get many automated tests plus reviews. A rarely used settings page gets a few. Automating a 30-minute manual check that runs weekly pays back after a few weeks if it takes 2 hours to build.

Words to know:
- Test strategy: the overall approach to testing for a product.
- Test plan: the detailed plan for one release or project.
- Risk-based testing: focusing effort where risk is highest.
- Agile testing quadrants: four groups of testing by purpose and audience.
- Ownership: who is responsible for which tests.
- ROI: return on investment, benefit compared with cost.

## Strategy versus plan

A **strategy** is the durable approach: how we manage quality risk. A **plan** is specifics for a release. Keep the strategy to a page or two.

Sections: goals, risks, test levels and who owns them, environments, data, tools, CI gates, non-functional, release criteria, metrics, review cadence.

## Risk-based testing

Risk = likelihood × impact. Likelihood: change rate, complexity, defect history. Impact: money, safety, trust, legal. Focus effort on the top.

```typescript run
const areas = [
  { name: "payments", likely: 3, impact: 5 }, { name: "search", likely: 4, impact: 3 },
  { name: "profile", likely: 2, impact: 2 }, { name: "footer", likely: 1, impact: 1 },
];
const level = (r: number) => (r >= 12 ? "deep: unit, contract, e2e, mutation" : r >= 6 ? "normal: unit, integration" : "light: smoke");
for (const a of [...areas].sort((x, y) => y.likely * y.impact - x.likely * x.impact))
  console.log(a.name.padEnd(10), a.likely * a.impact, level(a.likely * a.impact));
```

## Agile testing quadrants (Marick, Crispin and Gregory)

| | Business-facing | Technology-facing |
|---|---|---|
| Guide development | Q2: examples, BDD | Q1: unit, component |
| Critique product | Q3: exploratory, usability, UAT | Q4: performance, security |

## Ownership

"Quality is everyone's job" often becomes no one's. Developers own tests of their code. QA engineers act as quality coaches: risk analysis, exploratory work, tooling. A "you build it, you test it" model suits modern delivery; separate test teams introduce handoffs. Regulated industries keep independent verification.

## Automation or manual

Automate repeatable, high-frequency checks; humans do exploration and judgement. ROI ≈ (runs × manual time saved − maintenance) ÷ build cost.

## Exercise: automation ROI

Print `automate` if savings over a year exceed cost, otherwise `manual`.

```typescript exercise id=roi
function decide(runsPerYear: number, manualHours: number, buildHours: number, maintPerYear: number): string {
  return "TODO";
}
console.log(decide(50, 2, 40, 20));
console.log(decide(2, 1, 40, 5));
```

```text expect id=roi
automate
manual
```

```typescript solution id=roi
function decide(runsPerYear: number, manualHours: number, buildHours: number, maintPerYear: number): string {
  return runsPerYear * manualHours > buildHours + maintPerYear ? "automate" : "manual";
}
console.log(decide(50, 2, 40, 20));
console.log(decide(2, 1, 40, 5));
```

## Interview check

**Q: Strategy versus plan?**
> Strategy is the long-lived approach. A plan applies it to a release.

**Q: How do you allocate limited test effort?**
> By risk: likelihood times impact, informed by defect and change data.

**Q: What are the testing quadrants?**
> Tests guiding development or critiquing the product, business- or technology-facing.

**Q: Who owns quality?**
> The team. Developers own automated tests; QA specialists coach and explore.

**Q: What should never be automated?**
> Exploration and one-off checks where judgement matters.
