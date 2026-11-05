---
title: Trophy, honeycomb and choosing a shape
description: Why front ends and microservices bend the pyramid, and how to choose by architecture.
minutes: 11
objectives:
  - Describe the testing trophy
  - Describe the Spotify honeycomb
  - Choose a shape by where bugs live
---

## Explain it like I'm 10

The pyramid is not the only shape. The testing trophy, common for front ends, puts most weight on tests that check several parts together. The honeycomb, used for microservices, puts most weight on testing each service on its own at its edges, with its own real database, and keeps tests that need other teams' services rare. The right shape depends on how your system is built.

It is like choosing shoes. Running shoes, hiking boots and slippers are all shoes, but the best one depends on where you are walking.

Tiny example: a web page is mostly buttons and forms joined together, so testing a whole form with a pretend server catches more bugs than testing each tiny function. For a system of 20 small services, you start one service with a real database, call its API, and check the answers. Agreement between services is checked with contract tests instead of running them all together.

Words to know:
- Testing trophy: a shape that favours integration tests, with static checks at the base.
- Honeycomb: a shape for microservices that favours integration tests of each service at its edges.
- Integrated test: a test that passes or fails depending on another system, kept rare in the honeycomb.
- Microservice: a small, separate service that does one job.
- Static analysis: checks that read code without running it, like type checking.
- Architecture: how a system's parts are arranged.
- Integration test: a test of several parts working together.

## The testing trophy

Kent C. Dodds proposed the trophy for front-end work, with four layers: **static** at the base (TypeScript, ESLint), then **unit**, a big **integration** band, and a small **end-to-end** cap. His guiding idea: the more your tests resemble the way your software is used, the more confidence they give. In a component app, rendering a form and clicking through it (React Testing Library plus a fake network with MSW) catches what isolated hook tests miss.

## The honeycomb

Spotify's 2018 microservices post has three zones:

- **Integrated tests** (few, ideally none): pass or fail based on *another system's* correctness. Warning signs: starting other services locally, shared environments, your change breaking other teams' tests.
- **Integration tests** (the core): your service in isolation, verified at its edges. Start a real database, seed it, call the API.
- **Implementation detail tests** (few): only for naturally isolated, internally complex code, such as a log parser.

Note the terminology trap: *integration* and *integrated* mean different things here. Those tests survive internal refactors, at the cost of being slower and less precise on failure.

Between services, replace integrated tests with **contract tests** (Pact, covered in [contract testing in depth](/learn/testing-fundamentals/02-test-shapes/04-contract-testing)).

## All three agree

They disagree on proportions, not on principles:

1. Tests near how the software is used give more confidence.
2. Keep the slow, cross-team tests rare.
3. Put tests where bugs actually occur.

| System | Likely shape | Why |
|---|---|---|
| Domain-rich monolith, pricing engine | Pyramid | Logic is the risk |
| React product UI | Trophy | Wiring and user interaction are the risk |
| CRUD microservice | Honeycomb | Edges are the risk; little logic |
| Data pipeline | Data checks plus integration | Bad data is the risk |
| Compiler or parser | Mostly unit, golden files, property tests | Pure logic |

```typescript run
// Derive a shape from where your escaped bugs came from last quarter.
const escaped: Record<string, number> = { logic: 4, integration: 19, config: 6, ui: 3 };
const total = Object.values(escaped).reduce((a, b) => a + b, 0);
for (const [k, v] of Object.entries(escaped).sort((a, b) => b[1] - a[1]))
  console.log(k.padEnd(12), `${Math.round((v / total) * 100)}%`);
```

## Exercise: recommend a shape

Print the shape: `pyramid` when logic is the largest category, `honeycomb` when integration is, `trophy` when ui is.

```typescript exercise id=shape
function shape(bugs: { logic: number; integration: number; ui: number }): string {
  return "pyramid"; // TODO
}
console.log(shape({ logic: 9, integration: 2, ui: 1 }));
console.log(shape({ logic: 1, integration: 7, ui: 2 }));
console.log(shape({ logic: 1, integration: 2, ui: 8 }));
```

```text expect id=shape
pyramid
honeycomb
trophy
```

```typescript solution id=shape
function shape(bugs: { logic: number; integration: number; ui: number }): string {
  const max = Math.max(bugs.logic, bugs.integration, bugs.ui);
  if (bugs.logic === max) return "pyramid";
  return bugs.integration === max ? "honeycomb" : "trophy";
}
console.log(shape({ logic: 9, integration: 2, ui: 1 }));
console.log(shape({ logic: 1, integration: 7, ui: 2 }));
console.log(shape({ logic: 1, integration: 2, ui: 8 }));
```

## Interview check

**Q: Pyramid, trophy or honeycomb?**
> It depends on where the risk is. Logic-heavy systems favour a pyramid, UIs a trophy, thin microservices a honeycomb. I check escaped defects, not preference.

**Q: What does the trophy add at its base?**
> Static analysis. Types and lint eliminate whole bug classes cheaply.

**Q: Integration versus integrated test in the honeycomb?**
> Integration verifies my service at its edges with my own dependencies. Integrated depends on another team's system being correct.

**Q: How do you get cross-service confidence without integrated tests?**
> Contract tests, plus a few smoke tests and production monitoring.

**Q: Downside of integration-heavy suites?**
> They are slower and failures are less precise. Parallelisation and keeping logic in pure units offset this.
