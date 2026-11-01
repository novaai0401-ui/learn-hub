---
title: How this track fits with Clean Code
description: What is taught elsewhere, what is deepened here, and the map of the track.
minutes: 6
objectives:
  - Find related lessons elsewhere
  - Understand the build-it-yourself approach
---

## Do not repeat, deepen

The Clean Code track has a compact testing module. Read these first or alongside this track:

| Topic | Where |
|---|---|
| What makes a test readable, coverage is not strength | [Test design](/learn/clean-code/11-testing/01-test-design) |
| A short TDD loop and a small kata | [TDD in practice](/learn/clean-code/11-testing/02-tdd) |
| Seams, dependency injection for testability | [Testable code](/learn/clean-code/11-testing/03-testable-code) |
| Golden master tests on legacy code | [Characterization tests](/learn/clean-code/10-legacy-code/01-characterization-tests) |

Here we go much further: test design techniques, doubles as a taxonomy, full katas, BDD end to end, real mutation tooling, and team strategy.

## Why we build the tools

Every tool here is rebuilt in a few dozen lines: a runner, assertions, spies, a Gherkin parser, a mutation tester, a property generator with shrinking, a coverage counter, a flake detector. After that, Jest or Stryker stops being magic, and interview follow-ups like "how does a mock verify a call?" have an obvious answer.

```typescript run
const tools = ["runner", "assert", "spy", "gherkin", "mutation", "shrink", "coverage", "flake"];
console.log(`${tools.length} tools to build:`, tools.join(", "));
```

Real tools (Vitest, JUnit, pytest, Cucumber, Stryker, PIT) cannot run in this browser worker, so they appear in static fences. Text will say where a from-scratch version simplifies.

## Exercise: first test by hand

Write `check(name, got, want)` that prints `PASS name` or `FAIL name: got X want Y`.

```typescript exercise id=first
function check(name: string, got: unknown, want: unknown) {
  console.log("TODO");
}
check("sum", 1 + 2, 3);
check("bug", 2 * 2, 5);
```

```text expect id=first
PASS sum
FAIL bug: got 4 want 5
```

```typescript solution id=first
function check(name: string, got: unknown, want: unknown) {
  console.log(got === want ? `PASS ${name}` : `FAIL ${name}: got ${got} want ${want}`);
}
check("sum", 1 + 2, 3);
check("bug", 2 * 2, 5);
```

## Interview check

**Q: Why rebuild tools you will never ship?**
> It turns tool behaviour into understood mechanism, which is what lets you debug them and answer follow-ups.

**Q: What is the smallest possible test framework?**
> A function that compares actual with expected and reports. Everything else is ergonomics: discovery, isolation, reporting.

**Q: How does testing relate to clean code?**
> Testability and good design pull together: isolated logic and explicit dependencies are easier to test and to change.

**Q: Where do characterization tests fit?**
> On legacy code without specs. They pin current behaviour, including bugs, so refactoring is safe.

**Q: How do you keep a test suite from rotting?**
> Treat it as production code: review it, refactor it, delete low-value tests, and track speed and flakiness.
