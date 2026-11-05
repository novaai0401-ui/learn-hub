---
title: Working with product and design
description: The engineering lead's role in the product trio, involving engineering early, negotiating scope, and keeping status communication honest.
minutes: 13
objectives:
  - Describe the product trio and what each role owns
  - Bring engineering into discovery to shape solutions, not just estimate them
  - Report status honestly with a RAG model and a path to green
---

## Explain it like I'm 10

An engineering lead works closely with a product manager and a designer. The three together, called the trio, decide what to build and how. Good partnership means involving engineering early and being honest about progress.

**Picture it:** planning a school play. The director decides the story (product), the costume maker decides the look (design), and the stage builder works out what can really be built (engineering). If the builder only hears the plan the night before, the flying dragon will not happen.

**Tiny example:** a status update says "Amber: the payment provider's test account is late. Path to green: we build against a mock this week and switch on Monday if access arrives by Friday."

**Words to know:**
- **Product trio**: product manager, designer and engineering lead working together.
- **Product manager**: decides what to build and why.
- **Scope negotiation**: agreeing what is in or out to fit time and effort.
- **RAG status**: Red, Amber, Green signal for project health.
- **Path to green**: the concrete plan to get a project back on track.
- **Watermelon status**: green outside, red inside; a dishonest report.

## The trio

Modern product teams are often led by a **trio**: product manager, designer and engineering lead (Marty Cagan's *Inspired* and Teresa Torres's *Continuous Discovery Habits* both use this model).

| Role | Owns | Risk they address |
|---|---|---|
| Product | why and what: problem, value, viability | value, business viability |
| Design | how it works for users | usability |
| Engineering lead | how it is built, feasibility, quality, cost | feasibility, operability |

The lead's most valuable contribution is **early**: in discovery, engineering often finds a cheaper way to reach the same outcome ("we can get 80% of this with the existing search index"). Leads who only show up at estimation time become order-takers.

## Habits that build a strong partnership

- **Attend discovery** (user interviews, design critiques) regularly, not just planning.
- **Offer options, not obstacles:** "That is 6 weeks; here is a 2-week version that tests the hypothesis."
- **Make technical constraints visible early:** accessibility, performance budgets, SEO, security reviews.
- **Agree on definition of done** with design: responsive states, empty/error/loading states, a11y.
- **Share the why of tech work:** frame platform and debt work in terms of product outcomes.
- **Disagree in private, align in public.**

## Honest status: RAG with a path to green

Status colors fail when **amber means "I'm worried but don't want to say red"** and stays amber until it is suddenly red. Make the color a function of facts:

```js run
function rag(p) {
  const slackDays = p.daysToDeadline - p.forecastDaysRemaining;
  if (slackDays < 0 && !p.recoveryPlan) return "RED";
  if (slackDays < 0 || p.openBlockers > 0 || slackDays < p.forecastDaysRemaining * 0.1) return "AMBER";
  return "GREEN";
}
const projects = [
  { name: "saved cards", daysToDeadline: 30, forecastDaysRemaining: 20, openBlockers: 0 },
  { name: "consent banner", daysToDeadline: 10, forecastDaysRemaining: 14, openBlockers: 1, recoveryPlan: "cut theming" },
  { name: "search v2", daysToDeadline: 12, forecastDaysRemaining: 20, openBlockers: 2 },
  { name: "a11y", daysToDeadline: 21, forecastDaysRemaining: 20, openBlockers: 0 },
];
for (const p of projects) console.log(`${rag(p).padEnd(6)} ${p.name}`);
```

Every non-green status needs a **path to green**: what you are doing, what you need, and by when you will know.

## Exercise: status line

Write `statusLine(p)` returning `"<RAG> <name>: <forecast>d left vs <deadline>d to deadline"`, plus `" | path to green: <recoveryPlan>"` if the status is not GREEN and a plan exists, or `" | NEED: recovery plan"` if not GREEN and there is none. Use the `rag` rules from the run cell.

```js exercise id=status-line
function rag(p) {
  const slackDays = p.daysToDeadline - p.forecastDaysRemaining;
  if (slackDays < 0 && !p.recoveryPlan) return "RED";
  if (slackDays < 0 || p.openBlockers > 0 || slackDays < p.forecastDaysRemaining * 0.1) return "AMBER";
  return "GREEN";
}
function statusLine(p) {
  // TODO
  return "";
}
console.log(statusLine({ name: "saved cards", daysToDeadline: 30, forecastDaysRemaining: 20, openBlockers: 0 }));
console.log(statusLine({ name: "consent banner", daysToDeadline: 10, forecastDaysRemaining: 14, openBlockers: 1, recoveryPlan: "cut theming" }));
console.log(statusLine({ name: "search v2", daysToDeadline: 12, forecastDaysRemaining: 20, openBlockers: 2 }));
```

```text expect id=status-line
GREEN saved cards: 20d left vs 30d to deadline
AMBER consent banner: 14d left vs 10d to deadline | path to green: cut theming
RED search v2: 20d left vs 12d to deadline | NEED: recovery plan
```

```js solution id=status-line
function rag(p) {
  const slackDays = p.daysToDeadline - p.forecastDaysRemaining;
  if (slackDays < 0 && !p.recoveryPlan) return "RED";
  if (slackDays < 0 || p.openBlockers > 0 || slackDays < p.forecastDaysRemaining * 0.1) return "AMBER";
  return "GREEN";
}
function statusLine(p) {
  const s = rag(p);
  let line = `${s} ${p.name}: ${p.forecastDaysRemaining}d left vs ${p.daysToDeadline}d to deadline`;
  if (s !== "GREEN") line += p.recoveryPlan ? ` | path to green: ${p.recoveryPlan}` : " | NEED: recovery plan";
  return line;
}
console.log(statusLine({ name: "saved cards", daysToDeadline: 30, forecastDaysRemaining: 20, openBlockers: 0 }));
console.log(statusLine({ name: "consent banner", daysToDeadline: 10, forecastDaysRemaining: 14, openBlockers: 1, recoveryPlan: "cut theming" }));
console.log(statusLine({ name: "search v2", daysToDeadline: 12, forecastDaysRemaining: 20, openBlockers: 2 }));
```

## Interview check

**Q: What does the engineering lead bring to the product trio?**
> Feasibility, cost and quality expertise, and above all alternative solutions during discovery: engineering often sees cheaper ways to reach the outcome. Joining only at estimation turns the lead into an order-taker.

**Q: Product wants a feature you think is a bad idea. What do you do?**
> Understand the problem and evidence behind it, share your concerns with data, offer a cheaper experiment to test the hypothesis, and accept that product owns the final product call while you own the engineering risks you have stated.

**Q: How do you report a project that is slipping?**
> Early and factually: the forecast versus the deadline, the cause, the options (cut scope, move date, add specific help) and a recommendation, with a date when you will know more. Every non-green status needs a path to green.

**Q: What is a "watermelon" project?**
> Green on the outside, red inside: status reports look fine while the project is failing. It is caused by status based on feelings or fear; fix it with fact-based status rules and a culture where red is safe to report early.

**Q: How do you make sure design and engineering agree on what "done" means?**
> Agree a shared definition of done up front: all interaction states (loading, empty, error), responsive breakpoints, accessibility requirements and performance budgets, reviewed together in design critique before build.
