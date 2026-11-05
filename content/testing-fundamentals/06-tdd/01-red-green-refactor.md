---
title: Red, green, refactor in detail
description: Why each step exists, the three laws, test lists and baby steps.
minutes: 11
objectives:
  - Explain the purpose of each phase
  - Keep a test list
  - Avoid the common misreadings of TDD
---

## Explain it like I'm 10

Test-driven development means writing a failing test first, then the smallest code to make it pass, then tidying up. Red, green, refactor, then repeat. It is mainly a way to design code in small safe steps, with tests as a bonus.

It is like building a Lego model one brick at a time. First decide the next small thing it must do, see it is missing, add one brick, then straighten everything before the next brick.

Tiny example: list of tests to write: empty string gives 0, "5" gives 5, "1,2" gives 3. Red: the test "empty gives 0" fails because no function exists. Green: write a function that returns 0. Refactor: nothing to tidy yet. Next test: "5" gives 5.

Words to know:
- TDD: test-driven development, writing tests before code.
- Red: the new test fails.
- Green: the code now makes it pass.
- Refactor: improving the code's structure without changing what it does.
- Test list: a running list of tests you plan to write.
- Baby steps: very small changes between test runs.
- Three laws of TDD: write no code without a failing test, and only enough of each to move on.

## TDD is design and feedback, then testing

The short version is in [TDD in practice](/learn/clean-code/11-testing/02-tdd). Here is why each phase exists.

- **List**: Kent Beck's canonical TDD starts by writing a list of behaviours you expect. It is a design act.
- **Red**: write one test, *watch it fail*, and check it fails for the right reason. A test never seen failing may be broken.
- **Green**: make it pass, any way you can, quickly. Sins are allowed, since the point is to reach safety.
- **Refactor**: remove duplication and improve names, with the safety net. Skip this and you get a passing mess. This phase is where the design happens.

Beck's claim: duplication between test and code is the signal which drives generalisation.

Uncle Bob's **three laws** make the cycle very tight: write no production code without a failing test; write only enough test to fail; write only enough code to pass. This is one strict style, and Beck's own practice is less mechanical.

## One cycle, traced

```typescript run
type Case = { name: string; run: (f: (s: string) => boolean) => boolean };
const cases: Case[] = [
  { name: "empty is not valid", run: (f) => f("") === false },
  { name: "contains @", run: (f) => f("a@b") === true },
  { name: "no @ fails", run: (f) => f("ab") === false },
];
const report = (label: string, f: (s: string) => boolean, n: number) => {
  const bad = cases.slice(0, n).filter((c) => !c.run(f)).map((c) => c.name);
  console.log(`${label}: ${bad.length ? "RED " + bad.join() : "GREEN"}`);
};
const v0 = (_s: string) => true;                // nothing real yet
report("cycle 1 before", v0, 1);
const v1 = (_s: string) => false;               // fake it
report("cycle 1 after ", v1, 1);
report("cycle 2 before", v1, 2);
const v2 = (s: string) => s.length > 0;         // too simple, on purpose
report("cycle 2 after ", v2, 2);
report("cycle 3 before", v2, 3);
const v3 = (s: string) => s.includes("@");      // generalised
report("cycle 3 after ", v3, 3);
```

Each new test forces a more general implementation. That is the rhythm: *as tests get more specific, code gets more generic.*

## Common misreadings

- "Write all tests first." No: one at a time.
- "TDD means unit tests of every method." No: test behaviours; Beck's unit is the test, isolated from others.
- "Never spike." Spikes are fine; then delete and drive it properly.
- "100% coverage is the goal." High coverage is a by-product.
- "Refactor later." Later never arrives.

## The bug-fix cycle

Reproduce with a failing test, fix, keep the test. This is the cheapest TDD habit to adopt.

## Exercise: next simplest test

Implement `isPalindrome` so cycles go green, ignoring case.

```typescript exercise id=pal
function isPalindrome(s: string): boolean {
  return true; // fake it: now generalise
}
const tests: [string, boolean][] = [["", true], ["a", true], ["ab", false], ["Aba", true]];
console.log(tests.map(([s, w]) => isPalindrome(s) === w).join(" "));
```

```text expect id=pal
true true true true
```

```typescript solution id=pal
function isPalindrome(s: string): boolean {
  const t = s.toLowerCase();
  return t === [...t].reverse().join("");
}
const tests: [string, boolean][] = [["", true], ["a", true], ["ab", false], ["Aba", true]];
console.log(tests.map(([s, w]) => isPalindrome(s) === w).join(" "));
```

## Interview check

**Q: Why must you see the test fail?**
> It proves the test can detect the absence of the behaviour, and that it fails for the expected reason.

**Q: What is the most skipped phase?**
> Refactor. Without it TDD produces passing, tangled code.

**Q: What is a test list?**
> A running list of behaviours to drive, an initial design that you amend as you learn.

**Q: Does TDD replace design?**
> No. It gives local feedback; you still think about architecture.

**Q: What are the three laws?**
> No production code without a failing test, only enough test to fail, only enough code to pass.
