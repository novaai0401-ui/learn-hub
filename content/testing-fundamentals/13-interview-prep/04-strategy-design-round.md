---
title: Strategy design round
description: Whole-system test strategy questions with worked answers.
minutes: 18
objectives:
  - Structure a strategy design answer
  - Work through two systems
---

## Explain it like I'm 10

This lesson practises the "design a test strategy" interview question for whole systems. It gives a framework, then works through four scenarios: a payments platform with many services, an old system with slow manual testing, a quick first product, and a large React app built by many teams.

It is like a chef being asked to plan menus for four events: a wedding, a school canteen, a pop-up stall, and a festival with many kitchens. The same cooking skills apply, but each plan is different.

Tiny example: for payments, a ledger rule must always hold: all the postings of one payment add up to zero, so no money appears from nowhere or vanishes. A property test checks this over thousands of random transactions. For the six-week product, you test the main money path well and accept fewer tests elsewhere.

Words to know:
- Test strategy: the overall plan for testing a system.
- Framework: a repeatable structure for answering.
- Microservices: a system made of many small services.
- Monolith: one big application.
- MVP: minimum viable product, the simplest version worth releasing.
- Micro-frontend: a web page built from parts owned by different teams.
- Ledger property: a rule that postings must always net to zero.

## Framework

1. **Clarify**: domain, team, release cadence, regulation, current pain.
2. **Risks**: rank by likelihood and impact.
3. **Shape**: levels and proportions, justified.
4. **Practices**: discovery, design techniques, data, environments.
5. **Pipeline**: gates and duration budgets.
6. **Production**: canary, synthetic, SLOs.
7. **Metrics and evolution**.

## Scenario 1: payments platform, 40 microservices, 6 teams

Risks: money loss, double charge, partner outage, compliance.

- Domain logic: unit plus **property** tests (ledger balances always sum to zero), mutation on the ledger core.
- Each service: honeycomb with Testcontainers.
- Between services: Pact in CI, `can-i-deploy`.
- Idempotency and retries: state transition tests and fault injection.
- Few E2E journeys in staging; partner sandbox nightly.
- BDD: example mapping for fee rules with finance; scenarios published as compliance evidence.
- Production: canary, synthetic transactions on test accounts, reconciliation jobs.
- Metrics: change failure rate, reconciliation mismatches, recovery time.

## Scenario 2: legacy monolith, manual regression takes two weeks

Stabilise, then improve.

1. Risk map from incidents and churn.
2. Characterization tests on hot paths.
3. Smoke suite in CI, first gate.
4. Automate top manual cases by value at the API level.
5. Seams; TDD for new code; diff coverage.
6. Reduce regression window; report monthly.

No rewrite, no big-bang coverage mandate.

## Scenario 3: MVP in six weeks

Critical journey E2E, types, unit tests on money logic, error monitoring, feature flags. Accept debt explicitly and write down what you skipped.

## Scenario 4: React product with a micro-frontend shell, 8 teams

Risks: integration between remotes, shared dependency versions, slow global E2E, regressions in the design system.

- Static base: strict types and lint on every remote.
- Each remote: trophy, with Testing Library and MSW; contract tests against its backend.
- Shell: a test per remote that loads the real build in a stub shell, and a version-compatibility check on shared packages.
- Design system: visual regression and axe on its stories.
- Global E2E: five journeys at most, run after deploy.
- Production: RUM, error budgets per remote, and a fast rollback of one remote.

Likely follow-ups: who owns the shared E2E suite (a rota, or the journey's team, never a separate QA silo); how to test server rendering (assert server HTML, then a hydration test for mismatches).

## Whiteboard checks

For any scenario, be ready to give: the budget per stage in minutes, who is paged when a gate breaks, what you would not test and why, and how you will know in six months that the strategy worked.

```typescript run
type Sys = { regulated: boolean; services: number; logicHeavy: boolean };
const recommend = (s: Sys) => [
  s.services > 5 ? "contracts + honeycomb" : "pyramid or trophy",
  s.logicHeavy ? "property + mutation on core" : "integration focus",
  s.regulated ? "independent review + audit trail" : "lightweight evidence",
];
console.log(recommend({ regulated: true, services: 40, logicHeavy: true }));
```

## Exercise: ledger property

A key payments property: postings net to zero. Print `balanced` or the imbalance.

```typescript exercise id=ledger
const tx = [{ acct: "cash", amt: -100 }, { acct: "merchant", amt: 97 }, { acct: "fees", amt: 2 }];
console.log("TODO");
```

```text expect id=ledger
imbalance -1
```

```typescript solution id=ledger
const tx = [{ acct: "cash", amt: -100 }, { acct: "merchant", amt: 97 }, { acct: "fees", amt: 2 }];
const net = tx.reduce((s, t) => s + t.amt, 0);
console.log(net === 0 ? "balanced" : `imbalance ${net}`);
```

## Interview check

**Q: What do you ask first?**
> The domain's risks, cadence, team structure, and what hurts today.

**Q: How do you justify the shape?**
> From architecture and escaped defects.

**Q: How do you handle a shared staging environment?**
> Minimise reliance: contracts, ephemeral environments, and clear ownership.

**Q: What do you do in the first 30 days as test lead?**
> Listen, baseline metrics, fix pipeline pain, agree a one-page strategy.

**Q: How do you sell quality investment?**
> In terms of incident cost and lead time, with a small pilot and measured results.
