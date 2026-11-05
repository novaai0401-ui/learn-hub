---
title: Coverage and mutation testing
description: Statement, branch and function coverage, V8 versus Istanbul, and a mini mutation tester.
minutes: 12
objectives:
  - Read coverage metrics and their limits
  - Compare V8 and Istanbul coverage
  - Explain mutation score and run a small mutation test
---

## Explain it like I'm 10

Coverage measures how much of your code ran during tests. It shows gaps, but running a line is not the same as checking it. Mutation testing goes further: it adds tiny bugs and checks whether your tests notice.

It is like a teacher ticking every page you turned in a book. You could turn every page without reading. A better check is a surprise question on page 30.

Tiny example: "if price over 100, discount". A test with price 150 runs every line, 100 percent line coverage, but only one of two branches. A mutant changes "over 100" to "100 or over". If no test uses exactly 100, the mutant survives.

Words to know:
- Coverage: share of code run by tests.
- Statement or line coverage: lines that ran.
- Branch coverage: each side of each decision taken.
- Function coverage: functions that were called.
- V8 and Istanbul: two ways tools measure coverage.
- Mutant: code with a small deliberate bug.
- Killed mutant: one that a test caught.
- Equivalent mutant: a change that behaves exactly the same.

## What coverage measures

| Metric | Question |
|---|---|
| Statement / line | Did this run? |
| Branch | Did both sides of each `if` run? |
| Function | Was it called? |

**V8 coverage** uses the engine's built-in counters and needs no instrumentation. **Istanbul** rewrites code to add counters, and is
slower but works in any runtime. Vitest remaps V8 results using the AST, so accuracy is now close to Istanbul.

```ts
// vitest.config.ts
coverage: {
  provider: "v8",
  include: ["src/**"],
  thresholds: { lines: 80, branches: 75 },
}
```

In this track's lab, `npm run test:coverage` reported 100% lines and 94.11% branches. The uncovered branch is real: the
`prev ?? []` fallback. Reading that gap is the point, not the number. And note that a ratchet ("coverage may not drop on changed
lines") beats a global target.

## Coverage is not quality

Coverage says a line *ran*, not that anything *checked* it. Delete every `expect` and coverage is unchanged. **Mutation
testing** measures assertions: change the code a little (a **mutant**), run the tests, and see whether they fail. A
failure means the mutant was **killed**. A surviving mutant shows a behaviour no test pins down.

`mutation score = killed / (total - equivalent)`. An equivalent mutant behaves identically, so it can never be killed.

Real tools: **Stryker** (`npx stryker run`, JS/TS), **PIT** (Java), **mutmut** (Python). They are slow, so run them on changed files
or nightly.

```ts run
const source = (a: number, b: number) => (a >= b ? a : b); // max
const mutants: [string, (a: number, b: number) => number][] = [
  ["a > b", (a, b) => (a > b ? a : b)],
  ["a <= b", (a, b) => (a <= b ? a : b)],
  ["return a", (a) => a],
];
const weakTests: [number, number, number][] = [[1, 1, 1]];
const score = (tests: typeof weakTests) => {
  let killed = 0;
  for (const [name, m] of mutants) {
    const dead = tests.some(([a, b, want]) => m(a, b) !== want);
    if (dead) killed++;
    console.log(`${name}: ${dead ? "killed" : "SURVIVED"}`);
  }
  console.log(`score ${killed}/${mutants.length}`);
};
console.log(source(1, 1) === 1); // 100% line coverage of a single-line function
score(weakTests);
```

The `a > b` mutant is equivalent for `max` (equal values give the same answer), so it will survive any test.

## Exercise: kill the mutants

The tests above are too weak. Provide a list of test cases that kills the two non-equivalent mutants. Print `2/2`.

```ts exercise id=kill
const mutants: ((a: number, b: number) => number)[] = [(a, b) => (a <= b ? a : b), (a) => a];
const tests: [number, number, number][] = [[1, 1, 1]]; // TODO: improve
const killed = mutants.filter((m) => tests.some(([a, b, w]) => m(a, b) !== w)).length;
console.log(`${killed}/${mutants.length}`);
```

```text expect id=kill
2/2
```

```ts solution id=kill
const mutants: ((a: number, b: number) => number)[] = [(a, b) => (a <= b ? a : b), (a) => a];
const tests: [number, number, number][] = [[1, 2, 2], [3, 1, 3]];
const killed = mutants.filter((m) => tests.some(([a, b, w]) => m(a, b) !== w)).length;
console.log(`${killed}/${mutants.length}`);
```

## Interview check

**Q: Line versus branch coverage?**
> One-line ternaries are fully line-covered with one path. Branch coverage needs both. It is the more honest of the two, though neither shows that behaviour is asserted.

**Q: What is mutation testing, and why isn't it everywhere?**
> It injects small faults and checks that tests fail, which measures assertion quality. It needs many test runs, so teams limit it to critical modules or changed code.

**Q: What is an equivalent mutant?**
> A change with no observable effect. It cannot be killed, it lowers the score, and it has to be excluded by hand.

**Q: How would you use coverage in a team?**
> As a diff check: new or changed lines should be covered, with a floor to prevent decay. Review uncovered lines and never chase a global 100.

**Q: V8 or Istanbul?**
> V8 by default: faster, no instrumentation. Istanbul if you need a non-V8 runtime such as Firefox or WebKit.
