---
title: Micro-frontends, why and when not
description: The organisational problem micro-frontends solve, their real costs, the modular-monolith alternative, and a decision checklist you can defend in an interview.
minutes: 13
objectives:
  - State the problem micro-frontends solve (independent delivery by autonomous teams) and the problems they do not solve
  - List their costs (runtime weight, consistency, operational complexity, testing)
  - Decide between a modular monolith and micro-frontends with explicit criteria
---

## Explain it like I'm 10

Micro-frontends split one website into pieces that different teams build and release separately. They solve a team-organisation problem, but they add real costs, so they are not always the right choice.

**Picture it:** a school fair where each class runs its own stall. Classes can set up and change their stall without asking the others. But someone must plan the layout, make sure the signs look alike, and stop two stalls both selling the same sweets. For a small fair with two classes, one shared stall is easier.

**Tiny example:** ten teams on one shop site keep blocking each other's releases. Splitting checkout, search and account into separately deployed parts lets each team ship daily. A three-person team doing the same would just add overhead; a well-organised single app, a modular monolith, is better there.

**Words to know:**
- **Micro-frontend (MFE)**: a part of the UI owned and deployed by one team.
- **Independent deployment**: releasing one part without releasing the others.
- **Modular monolith**: one app with strict internal module boundaries.
- **Overhead**: extra work and complexity a choice brings.
- **Autonomy**: a team's freedom to decide and ship on its own.

## What they are

A micro-frontend (MFE) is a slice of a web UI that **one team owns end to end**, builds and deploys **independently**, and that is composed with other slices into one product. The analogy is microservices, applied to the UI, usually split **vertically by business domain** (search, product page, checkout, account) rather than horizontally by technical layer.

The defining property is **independent deployment**. If every slice must release together, you have a distributed monolith with extra steps.

## What they solve

- **Coordination cost**: with many teams in one codebase, merge queues, shared release trains and "who broke main" grow faster than the team count.
- **Autonomy**: each team picks its release cadence, and (within limits) upgrades its own dependencies.
- **Incremental migration**: wrap a legacy AngularJS or jQuery app and replace it slice by slice (strangler fig, module 10).
- **Blast radius**: a failing slice can be isolated with an error boundary and a fallback.

## What they cost

- **Bytes and CPU**: each MFE ships its own code; shared dependencies need careful negotiation or users download React twice.
- **UX consistency**: multiple teams styling and routing independently drift apart without a strong design system.
- **Operational complexity**: N pipelines, N deploy targets, a composition layer, version compatibility, observability per slice.
- **Testing**: integration bugs appear only when slices meet at runtime, in production-like environments.
- **Cross-cutting changes** (a new auth flow, a design refresh) need coordination across every team.

## When not to

- One or two teams. The coordination problem does not exist yet.
- The product is one tightly integrated workflow where every screen shares lots of state.
- You want "better performance". MFEs are rarely faster than a well-split monolith.
- The real problem is a slow CI or a messy codebase. A **modular monolith** (monorepo, enforced module boundaries with Nx tags or ESLint import rules, code-split routes, CODEOWNERS) fixes that with one deploy.

```js run
// Rough model: coordination cost in a single deployable grows with pairs of teams;
// MFEs add a fixed platform cost plus a per-team runtime/ops cost.
const monolith = teams => (teams * (teams - 1)) / 2;       // pairwise coordination
const mfe = teams => 12 + 2 * teams;                         // platform + per-slice overhead
for (const t of [2, 4, 6, 8, 12]) {
  const m = monolith(t), f = mfe(t);
  console.log(`${String(t).padStart(2)} teams: monolith ${String(m).padStart(3)}  mfe ${String(f).padStart(3)}  -> ${m > f ? "MFE" : "monolith"}`);
}
```

The constants are invented; the shape is the argument. Below a crossover, the platform cost dominates. A modular monolith also reduces the pairwise term (clear ownership), which pushes the crossover further out.

```js exercise id=mfe-decision
// Implement recommend(org). Rules (in order):
// 1. teams < 3                                   -> "modular monolith"
// 2. needs independent deploys === false         -> "modular monolith"
// 3. legacyMigration === true                    -> "micro-frontends (strangler)"
// 4. sharedStateHeavy === true                   -> "modular monolith"
// 5. otherwise                                   -> "micro-frontends"
function recommend(org) {
  // TODO
  return "";
}
console.log(recommend({ teams: 2, independentDeploys: true }));
console.log(recommend({ teams: 8, independentDeploys: true, legacyMigration: true }));
console.log(recommend({ teams: 8, independentDeploys: true, sharedStateHeavy: true }));
console.log(recommend({ teams: 10, independentDeploys: false }));
console.log(recommend({ teams: 10, independentDeploys: true }));
```

```text expect id=mfe-decision
modular monolith
micro-frontends (strangler)
modular monolith
modular monolith
micro-frontends
```

```js solution id=mfe-decision
function recommend(org) {
  if (org.teams < 3) return "modular monolith";
  if (org.independentDeploys === false) return "modular monolith";
  if (org.legacyMigration) return "micro-frontends (strangler)";
  if (org.sharedStateHeavy) return "modular monolith";
  return "micro-frontends";
}
console.log(recommend({ teams: 2, independentDeploys: true }));
console.log(recommend({ teams: 8, independentDeploys: true, legacyMigration: true }));
console.log(recommend({ teams: 8, independentDeploys: true, sharedStateHeavy: true }));
console.log(recommend({ teams: 10, independentDeploys: false }));
console.log(recommend({ teams: 10, independentDeploys: true }));
```

## Interview check

**Q: What problem do micro-frontends solve?**
> Organisational scaling: letting autonomous teams own a business domain end to end and release it independently, without a shared release train. They also enable incremental migration away from legacy frameworks.

**Q: When would you advise against micro-frontends?**
> Few teams, a tightly coupled workflow with heavy shared state, no real need for independent deploys, or when the pain is actually slow CI or poor module boundaries. A modular monolith with enforced boundaries, code splitting and CODEOWNERS solves those with one deploy.

**Q: Vertical or horizontal split?**
> Vertical by business domain (each team owns a route or page region with its own data needs) so that most changes stay within one team. Horizontal splits (a "header team", a "forms team") make every feature touch several teams.

**Q: Do micro-frontends improve performance?**
> Usually not. They add runtime composition, duplicated or negotiated dependencies and more requests. With careful sharing, route-level loading and server composition they can be close to a monolith, but performance is a cost to manage, not a benefit.

**Q: What is a distributed monolith in the front-end?**
> Separately built MFEs that still must be deployed together because of shared mutable state, strict version locks or synchronous coupling. You pay the MFE costs without getting independent delivery.
