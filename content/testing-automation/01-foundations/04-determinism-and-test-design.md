---
title: Determinism and test design
description: Arrange-act-assert, isolation, the sources of nondeterminism, and test case design techniques.
minutes: 12
objectives:
  - Name the sources of nondeterminism
  - Write tests with arrange, act and assert
  - Use boundary values, equivalence classes and property checks
---

## Explain it like I'm 10

A good test gives the same result every time. Tests follow a simple shape: set up, do one thing, check the result. They must not depend on the clock, random numbers, the network or other tests. And careful test design picks the inputs most likely to show bugs.

It is like a science experiment. Measure the same way each time, change one thing, and do not let a draught from the window spoil the result.

Tiny example: a discount applies to orders of 100 or more. Testing 99, 100 and 101 catches a bug where someone wrote "more than 100". A test that checks "today is Monday" passes only on Mondays, so you set a fixed fake date instead.

Words to know:
- Deterministic: same result every run.
- Nondeterminism: results that change by themselves, like with time or randomness.
- Arrange, act, assert: set up, do, check.
- Isolation: tests not affecting each other.
- Boundary value: an input right at the edge of a rule.
- Equivalence class: a group of inputs that should behave the same.

## Structure

**Arrange, act, assert** (Given, When, Then). One behaviour per test, and a name that reads as a specification:
`rejects an expired coupon`, not `test3`. A failing name should tell you what broke before you open the file.

Keep tests **DAMP** (descriptive and meaningful phrases) rather than strictly DRY. Repetition that keeps a test readable on
its own is fine; a helper that hides the interesting value is not.

## Sources of nondeterminism

| Source | Symptom | Control |
|---|---|---|
| Time | Fails at midnight, on month ends, in other time zones | Fake clock, fixed `TZ` |
| Randomness | Fails rarely | Seed, or inject the generator |
| Order | Fails only after another test | Isolate state, shuffle in CI |
| Concurrency | Fails under load | Await conditions, not durations |
| Network | Timeouts | Mock, or hermetic environments |
| Shared data | Fails when run in parallel | Unique data per test |
| Environment | Fails only in CI | Containers, pinned browsers and versions |

## Test case design

**Equivalence partitioning**: split inputs into classes that behave alike, and test one from each.
**Boundary value analysis**: bugs live at edges, so test just below, on and just above.
**Property-based testing** (fast-check, Hypothesis, jqwik): state an invariant and let the tool search for counterexamples.

```ts run
// A seeded linear congruential generator: same seed, same sequence.
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648);
}
const buggySort = (a: number[]) => [...a].sort(); // default sort compares strings!
const isSorted = (a: number[]) => a.every((v, i) => i === 0 || a[i - 1] <= v);

const next = rng(42);
let found: number[] | null = null;
let runs = 0;
for (; runs < 1000 && !found; runs++) {
  const input = Array.from({ length: 1 + (next() % 4) }, () => next() % 100);
  if (!isSorted(buggySort(input))) found = input;
}
console.log(found ? "counterexample found" : "no counterexample");
console.log(isSorted(buggySort([10, 9])));
```

Real fast-check also **shrinks** a failure down to a small example such as `[10, 9]`.

## Exercise: boundary values

`canRent(age)` should allow ages 18 to 65 inclusive, but it has an off-by-one bug. Print the result for each boundary value
in the list, then fix the function so that the output matches.

```ts exercise id=bva
const canRent = (age: number) => age > 18 && age <= 65; // BUG
for (const a of [17, 18, 65, 66]) console.log(a, canRent(a));
```

```text expect id=bva
17 false
18 true
65 true
66 false
```

```ts solution id=bva
const canRent = (age: number) => age >= 18 && age <= 65;
for (const a of [17, 18, 65, 66]) console.log(a, canRent(a));
```

## Interview check

**Q: What makes a test hermetic?**
> It depends on nothing outside its own controlled environment: no shared database, no real network, no wall clock. The same inputs always give the same result.

**Q: DRY or DAMP in tests?**
> DAMP. A test is read when it fails, often by someone new, so it should show its data. Share setup through factories and fixtures with clear names, but keep the values that matter in the test.

**Q: What is a property-based test?**
> You assert an invariant over generated inputs instead of fixed examples, such as "decode(encode(x)) equals x". The tool searches for a counterexample and shrinks it. Always log the seed so a failure can be replayed.

**Q: How do you find order-dependent tests?**
> Run in random order (`--sequence.shuffle` in Vitest, `--randomize` in Jest), and bisect by running pairs. Then remove the shared state rather than pinning the order.

**Q: Why set a fixed time zone in CI?**
> `Date` formatting depends on `TZ`, so tests that pass in one place fail in another. Set `TZ=UTC` and add explicit tests for the zones you care about.
