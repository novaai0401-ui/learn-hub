---
title: The testing pyramid as pipeline stages
description: Unit, integration, contract, e2e and visual tests mapped to pipeline stages, fail-fast ordering, and coverage gates that actually mean something.
minutes: 13
objectives:
  - Map each test layer to a pipeline stage and environment
  - Order checks to minimise expected time to feedback
  - Choose meaningful quality gates
---

## Explain it like I'm 10

Not all tests are equal. Small, fast tests check one piece; big, slow tests check the whole app like a user would. The testing pyramid says to have many small tests and few big ones, and a pipeline runs the fast ones first so you learn about problems quickly.

Think of checking a bike before a race. First you squeeze each brake and spin each wheel (unit tests, seconds). Then you check the chain and gears work together (integration). Finally you ride once around the track (end-to-end, minutes). If a brake fails the first check, you do not bother riding the track.

Tiny example: 800 unit tests run in 40 seconds, 60 integration tests in 3 minutes, 10 end-to-end tests in 8 minutes. Running units first means most mistakes are caught in under a minute. A quality gate fails the build if coverage on changed code drops below 80 percent.

Words to know:
- **Unit test**: tests one small piece in isolation.
- **Integration test**: tests several pieces working together.
- **Contract test**: checks two services agree on their interface.
- **End-to-end (e2e) test**: tests the whole system like a user.
- **Visual test**: compares screenshots of the UI.
- **Fail-fast**: run quick checks first and stop at the first failure.
- **Quality gate**: a rule that blocks the pipeline, such as minimum coverage.

## Layers and where they run

| Layer | Example tools (FE / BE) | Needs | Typical time | Pipeline place |
|---|---|---|---|---|
| Static | ESLint, `tsc --noEmit`, Prettier, Checkstyle, SpotBugs | Source only | seconds | PR, first |
| Unit | Jest/Vitest + Testing Library; JUnit 5 + Mockito | Source only | seconds-minutes | PR |
| Integration | MSW-backed component tests; Spring `@SpringBootTest` + Testcontainers | Containers | minutes | PR |
| Contract | Pact (consumer tests on FE, provider verification on BE) | Broker | minutes | PR on both sides |
| E2E | Playwright, Cypress | Deployed app | minutes-tens | PR smoke on preview env; full post-merge |
| Visual regression | Playwright `toHaveScreenshot`, Chromatic, Percy | Storybook or deployed app | minutes | PR for changed components |
| Performance | Lighthouse CI, k6, Gatling | Deployed app | minutes | Post-merge / staging gate |

The **pyramid** says: many fast, isolated tests at the bottom, few slow end-to-end tests at the top. The "testing trophy" (Kent C. Dodds) for front ends puts most weight on integration-style component tests. Both agree on the anti-pattern: the **ice-cream cone**, mostly manual and e2e tests, slow and flaky.

## Fail-fast ordering

If checks run sequentially, order them to minimise **expected time to first failure**. Classic scheduling result: sort by `duration / failureProbability` ascending (cheap, likely-to-fail checks first). In a DAG you usually run cheap checks in parallel and gate expensive ones behind them.

```js run
const checks = [
  { name: "e2e", minutes: 12, pFail: 0.10 },
  { name: "lint", minutes: 0.5, pFail: 0.08 },
  { name: "unit", minutes: 3, pFail: 0.12 },
  { name: "typecheck", minutes: 1, pFail: 0.05 },
];
function expectedTime(order) {
  let t = 0, pAllPassedSoFar = 1;
  for (const c of order) { t += pAllPassedSoFar * c.minutes; pAllPassedSoFar *= 1 - c.pFail; }
  return t.toFixed(2);
}
const naive = checks;
const smart = [...checks].sort((a, b) => a.minutes / a.pFail - b.minutes / b.pFail);
console.log("naive:", naive.map(c => c.name).join(" > "), expectedTime(naive), "min");
console.log("smart:", smart.map(c => c.name).join(" > "), expectedTime(smart), "min");
```

Simplification: assumes independent failures and that you stop at the first failure.

## Quality gates

- **Coverage on changed lines** (diff coverage) is more useful than a global percentage, which teams game with trivial tests.
- **Zero new critical vulnerabilities**, not zero vulnerabilities (you cannot fix the world in one PR).
- **Bundle size budget** for the front end (`size-limit`, Next.js build output), Lighthouse performance score thresholds.
- Mutation testing (Stryker, PIT) tells you if tests assert anything; run it nightly, it is slow.

## Exercise: evaluate quality gates

`evaluateGates(report, gates)` returns an array of failure strings in gate order, or `["all gates passed"]`. Gates: `diffCoverageMin` (fail `diff coverage 72% < 80%`), `maxNewCritical` (fail `2 new critical vulns > 0`), `bundleKbMax` (fail `bundle 260kB > 250kB`).

```js exercise id=quality-gates
function evaluateGates(report, gates) {
  // TODO
  return ["all gates passed"];
}
const gates = { diffCoverageMin: 80, maxNewCritical: 0, bundleKbMax: 250 };
console.log(evaluateGates({ diffCoverage: 91, newCritical: 0, bundleKb: 240 }, gates));
console.log(evaluateGates({ diffCoverage: 72, newCritical: 2, bundleKb: 260 }, gates));
```

```text expect id=quality-gates
[
  "all gates passed"
]
[
  "diff coverage 72% < 80%",
  "2 new critical vulns > 0",
  "bundle 260kB > 250kB"
]
```

```js solution id=quality-gates
function evaluateGates(report, gates) {
  const f = [];
  if (report.diffCoverage < gates.diffCoverageMin) f.push(`diff coverage ${report.diffCoverage}% < ${gates.diffCoverageMin}%`);
  if (report.newCritical > gates.maxNewCritical) f.push(`${report.newCritical} new critical vulns > ${gates.maxNewCritical}`);
  if (report.bundleKb > gates.bundleKbMax) f.push(`bundle ${report.bundleKb}kB > ${gates.bundleKbMax}kB`);
  return f.length ? f : ["all gates passed"];
}
const gates = { diffCoverageMin: 80, maxNewCritical: 0, bundleKbMax: 250 };
console.log(evaluateGates({ diffCoverage: 91, newCritical: 0, bundleKb: 240 }, gates));
console.log(evaluateGates({ diffCoverage: 72, newCritical: 2, bundleKb: 260 }, gates));
```

## Interview check

**Q: Explain the testing pyramid and its main anti-pattern.**
> Many fast isolated tests at the base, fewer integration tests, very few e2e tests. The ice-cream cone (mostly e2e and manual) is slow, flaky and gives poor failure localisation.

**Q: Where would you run full Playwright e2e for a Next.js app?**
> A small smoke subset on the PR against an ephemeral preview deployment; the full suite post-merge against staging, gating promotion to production. Shard it to keep wall time down.

**Q: Why is global coverage a weak gate?**
> It is easy to game and penalises legacy code. Diff coverage on changed lines plus review of assertions, and occasional mutation testing, measure test value better.

**Q: How do you order checks?**
> Run cheap, high-failure-rate checks first and in parallel; gate expensive checks behind them. Sequentially, sort by duration divided by failure probability.

**Q: Integration tests for a Spring Boot service in CI need a database. How?**
> Testcontainers spins up a real Postgres in Docker for the test JVM; in Kubernetes-based CI you need Docker-in-Docker, a remote Docker host or Testcontainers Cloud, since pods usually cannot run Docker directly.
