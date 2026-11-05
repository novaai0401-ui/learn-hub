---
title: Design rounds - frameworks and strategy
description: Two design questions with structured answers.
minutes: 20
objectives:
  - Structure a test architecture answer
  - Size the system and defend trade-offs
---

## Explain it like I'm 10

This lesson practises two design interview questions with structured answers: planning end-to-end testing for a web platform made of parts owned by many teams, and testing a checkout that uses Stripe for payments and an outside fraud-check service.

It is like planning safety checks for a big shopping centre run by many shop owners, and for a till that phones a bank and a security company. You decide what each owner tests, what the centre tests, and how to test without calling the real bank every time.

Tiny example: for the checkout, unit tests cover price rules, contract tests cover the fraud service's messages, mocked browser tests cover declined cards, and one nightly end-to-end test buys an item using Stripe's test mode. A sizing helper works out how many machines, called shards, you need: 300 tests of 12 seconds, finishing in 10 minutes with 2 workers each, needs 3 shards.

Words to know:
- Design round: an interview where you plan a system.
- Micro-frontend: a web app built from parts owned by different teams.
- Stripe: a payment service.
- Test mode: a provider's safe sandbox with fake money.
- Third-party API: a service run by another company.
- Contract test: checking two services agree on their messages.

## Round 1: design E2E for a micro-frontend platform

*Twelve teams, independent deploys, shell plus remotes, Next.js and React, 3000 E2E tests that take 2 hours and fail 20% of runs.*

**Clarify:** what deploys independently, what are the release gates, what breaks in production today?

**Target shape**
1. Each remote owns unit and component tests, plus its own mocked-boundary Playwright tests in its pipeline.
2. Contract tests at boundaries: Pact for APIs, plus a contract for shell-to-remote props and events, with version checks for shared dependencies.
3. A small platform journey suite (about 50) against composed staging, after each deploy.
4. Synthetic checks in production.

**Infrastructure:** a shared `@org/test-kit` with fixtures, auth, data clients and lint rules. Sharded by duration. Central results store and flake dashboard.

**Migration:** tag each of the 3000 by value and duplication, delete duplicates, move the rest down, and report weekly.

**Measure:** PR feedback under 10 minutes, flake under 1%, escaped defects trend.

## Round 2: test a checkout with Stripe and a third-party fraud API

Unit: price, tax and rounding, property tests on money. Integration: API with Testcontainers and stubs at the boundary. Contract: with the internal order service. E2E: happy path with Stripe test mode in staging, nightly, because it depends on a third party. Mocked Playwright for declines, 3-D Secure, and timeouts. Idempotency: replay webhook tests. Load: k6 at peak arrival rate. Monitoring: synthetic on a test card, alerts on payment success rate.

## Sizing helper

```ts run
function plan(tests: number, secs: number, targetMins: number, workers: number) {
  const shards = Math.ceil((tests * secs) / (targetMins * 60 * workers));
  return { shards, machineMinutes: Math.ceil((tests * secs) / 60 / workers) };
}
console.log(plan(300, 12, 10, 2));
```

Check: 300 × 12 = 3600 s, and each shard does 1200 s of work in 10 minutes with 2 workers, so 3 shards.

## Exercise: choose levels

For each behaviour, print the level: `third-party` gives `contract+synthetic`, `ui-state` gives `component`, `money` gives `unit`, `journey` gives `e2e`.

```ts exercise id=levels
const items = [["declined card message", "ui-state"], ["tax rounding", "money"], ["guest checkout", "journey"], ["fraud API", "third-party"]];
// TODO print "name: level"
```

```text expect id=levels
declined card message: component
tax rounding: unit
guest checkout: e2e
fraud API: contract+synthetic
```

```ts solution id=levels
const items = [["declined card message", "ui-state"], ["tax rounding", "money"], ["guest checkout", "journey"], ["fraud API", "third-party"]];
const map: Record<string, string> = { "third-party": "contract+synthetic", "ui-state": "component", money: "unit", journey: "e2e" };
for (const [n, k] of items) console.log(`${n}: ${map[k]}`);
```

## Interview check

**Q: How do you start a design answer?**
> Clarify risk, scale, ownership and current pain before naming a tool.

**Q: How do you test independently deployed micro-frontends?**
> Each remote tests alone with mocked boundaries, contracts cover integration, and only a thin composed suite runs after deploys.

**Q: How do you prevent shared-dependency breakage?**
> Version checks in CI, contract tests for shell-to-remote interfaces, and a canary per remote.

**Q: How would you reduce 3000 E2E tests?**
> Classify by the risk each covers, delete duplicates, and move to lower levels. Use coverage and defect history as evidence.

**Q: Which metrics do you report upwards?**
> Lead time, escaped defects, flake rate, CI cost.
