---
title: Leading a front-end platform migration
description: How to answer "tell me about a migration you led" for a move to Next.js or micro-frontends, with strangler-fig rollout, gates and rollback.
minutes: 14
objectives:
  - Structure a migration answer around why, sequencing, gates, people and outcome
  - Explain strangler-fig, route-by-route migration with an edge router
  - Define objective promote / hold / rollback gates per route
---

## Explain it like I'm 10

Many front-end leads are asked about moving a big app to a new platform, such as Next.js or micro-frontends. The safe way is to move a piece at a time, checking each step and being ready to go back.

**Picture it:** replacing the planks of a bridge while people still walk on it. You swap one plank, check it holds, then the next. If a new plank creaks, you put the old one back. A strangler fig is a plant that slowly grows around a tree until it replaces it; migrations borrow that name.

**Tiny example:** route 1 (the about page) moves to the new platform for 5 percent of users. Error rate stays below the gate, so it goes to 50 percent, then 100 percent. Route 2 shows slower loading at 5 percent, so it rolls back while the team fixes it.

**Words to know:**
- **Migration**: moving from an old system to a new one.
- **Strangler fig pattern**: replacing a system piece by piece behind the same entrance.
- **Micro-frontend**: a part of a web app built and deployed by its own team.
- **Gate**: a check, like error rate or speed, that must pass before rolling further.
- **Rollback**: switching back to the old version.
- **Canary**: sending a small share of users to the new version first.

## What the interviewer is scoring

"Tell me about a migration you led" is the most common lead-level front-end question. Interviewers check five things. Weak answers cover only the second.

| Signal | Weak answer | Strong answer |
|---|---|---|
| **Why** | "Next.js is modern" | a measured problem: "SEO pages at 4.2 s LCP, 3 teams blocked on one release train" |
| **Approach** | "we rewrote it" | incremental strangler fig, smallest safe slice first, no big-bang cutover |
| **Gates** | "we tested it" | objective metrics per slice (errors, LCP, conversion) with an agreed rollback rule |
| **People** | absent | RFC, champions per team, migration guide, office hours, a sunset date for the old path |
| **Outcome** | "it went well" | numbers, plus what you would change, plus how the old system was actually deleted |

## Model-answer structure

1. **Context and cost of doing nothing (20 s).** "A CRA single-page app, 1.4 MB JS, product pages not indexed well, every team released together every two weeks."
2. **Options and decision (30 s).** Options were a big-bang rewrite, Next.js incrementally, or Module Federation micro-frontends. Say why one won, for example: "Our pain was SSR/SEO and release coupling, not team count, so Next.js with route ownership beat federation." Point to the RFC/ADR.
3. **Sequencing (60 s).** An edge or reverse proxy (CDN rules, Nginx, Next.js `rewrites` fallback to the legacy app) routes each path to old or new. Move low-traffic, low-risk routes first (about, help), then high-value read pages (product, search), and leave checkout and auth last. Shared pieces (header, auth session, analytics, design tokens) must work in both worlds before the first route moves.
4. **Gates and rollback (30 s).** Each route goes to a percentage of traffic (canary or a feature flag at the edge) and is compared with the legacy baseline. Promote, hold or roll back by rule, not by opinion.
5. **People and adoption (30 s).** "I wrote the RFC, paired with one engineer per team on their first route, ran office hours, and tracked progress on a dashboard per team."
6. **Result and reflection (30 s).** "11 months, 100% of routes, p75 LCP 4.2 s to 2.1 s, release train removed. I would have funded the shared-auth work earlier; it was on the critical path for three months."

## Micro-frontend specifics interviewers probe

- **Composition:** build-time packages, runtime Module Federation, server/edge composition, or iframes. Know the trade-offs: independence against version skew and performance.
- **Shared dependencies:** singleton React, pinned versions, and a policy for upgrading React across N teams.
- **Contracts:** routing ownership, events between apps, and no shared global store (it brings back coupling).
- **Org fit:** micro-frontends solve a team-scaling problem (Conway's law). With one or two teams they are usually overhead, and saying so is a senior signal.

## Simulation: route gates

```js run
const baseline = { errPct: 0.4, lcpMs: 3200 };
const canary = [
  { path: "/help", errPct: 0.38, lcpMs: 1900 },
  { path: "/product", errPct: 0.9, lcpMs: 2100 },
];
for (const r of canary) {
  const errDelta = +(r.errPct - baseline.errPct).toFixed(2);
  const lcpDelta = r.lcpMs - baseline.lcpMs;
  console.log(`${r.path}: errDelta=${errDelta} lcpDelta=${lcpDelta}`);
}
```

## Exercise: migration gate

Write `gate(r)` using the error-rate delta (percentage points) and LCP delta (ms) against legacy:

- `"promote"` if `errDelta <= 0.1` **and** `lcpDelta <= 0`
- `"rollback"` if `errDelta > 0.5`
- otherwise `"hold"`

Print `path: decision` for each route, then `migrated traffic: N%`, the sum of `traffic` over promoted routes.

```js exercise id=migration-gate
function gate(r) {
  // TODO
  return "hold";
}
const routes = [
  { path: "/about", traffic: 2, errDelta: 0, lcpDelta: -200 },
  { path: "/search", traffic: 30, errDelta: 0.3, lcpDelta: -100 },
  { path: "/product", traffic: 50, errDelta: 0.05, lcpDelta: -300 },
  { path: "/checkout", traffic: 18, errDelta: 0.8, lcpDelta: 50 },
];
let migrated = 0;
for (const r of routes) {
  const d = gate(r);
  if (d === "promote") migrated += r.traffic;
  console.log(`${r.path}: ${d}`);
}
console.log(`migrated traffic: ${migrated}%`);
```

```text expect id=migration-gate
/about: promote
/search: hold
/product: promote
/checkout: rollback
migrated traffic: 52%
```

```js solution id=migration-gate
function gate(r) {
  if (r.errDelta <= 0.1 && r.lcpDelta <= 0) return "promote";
  if (r.errDelta > 0.5) return "rollback";
  return "hold";
}
const routes = [
  { path: "/about", traffic: 2, errDelta: 0, lcpDelta: -200 },
  { path: "/search", traffic: 30, errDelta: 0.3, lcpDelta: -100 },
  { path: "/product", traffic: 50, errDelta: 0.05, lcpDelta: -300 },
  { path: "/checkout", traffic: 18, errDelta: 0.8, lcpDelta: 50 },
];
let migrated = 0;
for (const r of routes) {
  const d = gate(r);
  if (d === "promote") migrated += r.traffic;
  console.log(`${r.path}: ${d}`);
}
console.log(`migrated traffic: ${migrated}%`);
```

## Interview check

**Q: Why not a big-bang rewrite?**
> It delays all value to the end, freezes features or forks the codebase, and turns every unknown into a launch-day risk. Strangler fig delivers value per route, keeps rollback cheap, and lets you learn from early slices. A rewrite is defensible only when the old system cannot run beside the new one.

**Q: How do you choose the first route?**
> Low traffic, low business risk, but representative: it should exercise the shared header, auth and analytics, so the hard integration problems appear early while the stakes are low.

**Q: How do you stop a migration stalling at 80%?**
> Publish a sunset date for the legacy path, track per-team progress openly, fund the long tail explicitly (often the platform team does the last routes), and delete the old build once traffic hits zero. Two half-systems cost more than either one.

**Q: When would you advise against micro-frontends?**
> When there are few teams, when they share a release cadence anyway, or when the pain is performance or SEO rather than team coupling. Micro-frontends trade runtime cost and version skew for team autonomy. Pay for that trade only if autonomy is the bottleneck.

**Q: What did you measure to declare success?**
> The metrics from the original problem statement (LCP/INP, SEO indexing, lead time and release independence), plus guard metrics (error rate, conversion). Also: the legacy app was decommissioned, not just made unused.
