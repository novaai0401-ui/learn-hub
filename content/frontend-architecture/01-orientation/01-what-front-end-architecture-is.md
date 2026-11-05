---
title: What front-end architecture is
description: The decisions a senior or lead front-end engineer owns, the forces behind them, and how interviewers probe them.
minutes: 10
objectives:
  - Name the decision areas of a front-end platform (build, composition, state, performance, quality, security, delivery)
  - Explain why architecture is about trade-offs under team and organisational constraints
  - Score options against weighted criteria instead of arguing from taste
---

## Explain it like I'm 10

Front-end architecture is the set of big decisions about how a website's code is organised, built, shipped and kept fast as more people work on it. A senior engineer owns those decisions and has to explain the trade-offs.

**Picture it:** planning a town rather than building one house. One house just needs walls and a roof. A town needs roads, water pipes, rules about where shops go, and room to grow, so that hundreds of builders can work without getting in each other's way.

**Tiny example:** one developer can keep a small app in one folder. With 8 teams, you must decide: one app or several, one shared button library or many, how to release safely. Each choice gains something and costs something; making that explicit is the job.

**Words to know:**
- **Architecture**: the high-level structure and the decisions behind it.
- **Trade-off**: gaining one quality by giving up another.
- **Forces**: pressures such as speed, team size, reliability and cost.
- **Constraint**: a fixed limit, like a deadline or browser support.
- **Non-functional requirement**: a quality like performance or accessibility, not a feature.

## The job at senior level

A mid-level engineer is asked "how do I build this component?". A senior or lead is asked "how should twelve teams build, ship and run this product for five years?". Front-end architecture is the set of decisions that are **expensive to change later**:

| Area | Typical decisions | Lesson module |
|---|---|---|
| Build | Webpack vs Vite vs Turbopack, transpile targets, code splitting, caching | 02, 03 |
| Composition | monolith, modular monolith, micro-frontends, Module Federation, multi-zones | 04 |
| Code organisation | monorepo vs polyrepo, package boundaries, versioning | 05 |
| UI consistency | design system, tokens, accessibility, i18n | 06 |
| Performance | Core Web Vitals budgets, caching, images, service workers | 07 |
| Runtime and data | rendering model, server vs client state, offline | 08 |
| Quality and ops | test strategy, observability, CSP, supply chain | 09 |
| Leadership | ADRs, migrations, developer experience metrics | 10 |

Conway's law applies hard here: **the architecture you choose mirrors team boundaries**. Micro-frontends, for example, are primarily an organisational tool (independent deploys per team), not a performance tool.

## Forces you are balancing

- **Team autonomy vs consistency.** Independent teams move faster, but users see one product.
- **Runtime cost vs build-time coupling.** Integrating at build time is cheap at runtime and couples releases; integrating at runtime decouples releases and costs bytes and failure modes.
- **Developer experience vs user experience.** A 200 ms dev server reload matters, but a 4 s LCP matters more.
- **Reversibility.** Prefer decisions you can undo. Write the hard-to-undo ones down (ADRs, module 10).

## Make trade-offs explicit

Interviewers listen for a structured comparison. A weighted decision matrix forces you to state the criteria, their weights and your scores.

```js run
// Weighted decision matrix: score 1-5 per criterion, weights sum to 1.
const weights = { autonomy: 0.35, perf: 0.25, simplicity: 0.25, consistency: 0.15 };
const options = {
  "modular monolith":   { autonomy: 2, perf: 5, simplicity: 5, consistency: 5 },
  "module federation":  { autonomy: 5, perf: 3, simplicity: 2, consistency: 3 },
  "iframes":            { autonomy: 5, perf: 2, simplicity: 3, consistency: 1 },
};
const score = o => Object.entries(weights).reduce((s, [k, w]) => s + w * o[k], 0);
const ranked = Object.entries(options)
  .map(([name, o]) => [name, Math.round(score(o) * 100) / 100])
  .sort((a, b) => b[1] - a[1]);
for (const [name, s] of ranked) console.log(`${name.padEnd(18)} ${s.toFixed(2)}`);
```

Change `autonomy` to 0.6 (and reduce others) and Module Federation wins. That is the point: **the answer depends on the weights, and the weights come from the organisation**. State them out loud in an interview.

```js exercise id=matrix
// Implement pick(weights, options): return the name of the highest-scoring option.
// Break ties alphabetically (the earlier name wins).
function pick(weights, options) {
  // TODO
  return "";
}
const w = { cost: 0.5, speed: 0.5 };
console.log(pick(w, { b: { cost: 4, speed: 2 }, a: { cost: 2, speed: 4 }, c: { cost: 1, speed: 1 } }));
console.log(pick(w, { x: { cost: 5, speed: 1 }, y: { cost: 1, speed: 4 } }));
```

```text expect id=matrix
a
x
```

```js solution id=matrix
function pick(weights, options) {
  const score = o => Object.entries(weights).reduce((s, [k, wt]) => s + wt * o[k], 0);
  return Object.keys(options)
    .sort()
    .reduce((best, name) => (best === null || score(options[name]) > score(options[best]) ? name : best), null);
}
const w = { cost: 0.5, speed: 0.5 };
console.log(pick(w, { b: { cost: 4, speed: 2 }, a: { cost: 2, speed: 4 }, c: { cost: 1, speed: 1 } }));
console.log(pick(w, { x: { cost: 5, speed: 1 }, y: { cost: 1, speed: 4 } }));
```

## Interview check

**Q: What distinguishes an architectural decision from an ordinary one?**
> Cost of reversal. Choosing a bundler, a composition model, a state strategy or a package layout affects every team for years and is expensive to undo. Those decisions deserve explicit criteria, an ADR and a migration path.

**Q: How does Conway's law show up in front-end platforms?**
> The deployable units follow team boundaries. If one team owns checkout and another owns search, independent deploys push you toward separately built units (packages, MFEs, zones). Fighting the org chart with a monolith leads to release trains and merge queues; mirroring it too eagerly leads to duplicated runtime and inconsistent UX.

**Q: An interviewer asks "Webpack or Vite?" How do you start?**
> Ask about constraints first: existing config and plugins, framework (Next.js picks for you), Module Federation needs, legacy browser targets, team size and CI times. Then compare on explicit criteria rather than popularity.

**Q: Give a trade-off between runtime and build-time integration.**
> Build-time (packages pinned in package.json) gives one optimised bundle, deduped dependencies and type checking, but any change needs the host to rebuild and redeploy. Runtime integration (Module Federation, server includes) lets teams deploy alone but adds network requests, version negotiation and partial failure handling.

**Q: What are the main forces you balance as a front-end lead?**
> Team autonomy vs product consistency, user performance vs developer convenience, flexibility vs simplicity, and reversibility. Making the weights explicit (and owned by the organisation) turns opinion fights into decisions.
