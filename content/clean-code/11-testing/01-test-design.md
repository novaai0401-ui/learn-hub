---
title: Test design
description: Behaviour over implementation, structure, test doubles and mutation testing.
minutes: 12
objectives:
  - Write tests that survive refactoring
  - Choose among test double types
  - Use mutation testing to measure strength
---

## Explain it like I'm 10

A test is a small program that checks your code does what you expect. Good tests are fast, reliable, easy to read, and fail for one clear reason. Having lots of tests is not enough; they must actually catch mistakes.

Think of a spelling quiz. If the quiz only checks that you wrote something, not that it is spelled right, you can get 100% while spelling badly. Coverage is the "wrote something" score.

Tiny example: a test runs `add(2, 2)` but checks nothing. Coverage says the line ran. Change `+` to `-` and the test still passes, so it is weak. A test asserting the result is 4 catches it.

Words to know:
- **Assertion**: the line in a test that checks a result.
- **Coverage**: how much code ran during tests, not how well it was checked.
- **Mutation testing**: making small deliberate bugs to see whether tests catch them.
- **Arrange, act, assert**: set up, do the thing, check the result.
- **Flaky test**: a test that passes or fails randomly, which destroys trust.

## What makes a test good

A test should fail only when behaviour breaks. Tests tied to private details fail during refactoring, so they punish the very thing they are meant to allow.

Structure: **arrange, act, assert**. One behaviour per test. A name that states the rule: `rejects_expired_card`. Avoid logic in tests.

| Double | Purpose |
|---|---|
| Dummy | fills a parameter |
| Stub | returns canned answers |
| Spy | records calls |
| Mock | pre-programmed expectations about calls |
| Fake | working light implementation, such as in-memory store |

Prefer fakes and real objects, and verify **state** where possible. Reserve mock interaction checks for outbound effects you care about, like "the email was sent". The Classicist and Mockist schools differ on this; over-mocking makes tests mirror implementation.

**Test pyramid** or Testing Trophy: many fast tests, fewer slow ones. The trophy stresses integration tests for UI. Details are in [testability and DI](/learn/design-principles/09-clean-code-and-refactoring/04-testability-and-di).

## Coverage is not strength

100% line coverage says lines ran, not that anything was checked. **Mutation testing** (Stryker, PIT, mutmut) changes code and sees if tests fail.

```typescript run
const isAdult = (age: number) => age >= 18;
const mutant = (age: number) => age > 18;     // >= changed to >

const weakSuite = (f: (n: number) => boolean) => f(30) === true && f(5) === false;
const strongSuite = (f: (n: number) => boolean) => weakSuite(f) && f(18) === true;

console.log("weak kills mutant:", !weakSuite(mutant));
console.log("strong kills mutant:", !strongSuite(mutant));
console.log("real passes:", strongSuite(isAdult));
```

## Exercise: tiny mutation tester

Given mutants and a suite, print the fraction killed.

```typescript exercise id=mutation
type F = (a: number, b: number) => number;
const mutants: F[] = [(a, b) => a - b, (a, b) => a * b, (a, b) => b + a];
const suite = (f: F) => f(2, 2) === 4 && f(3, 0) === 3;
function score(ms: F[], s: (f: F) => boolean): string {
  return ""; // TODO: "killed/total"
}
console.log(score(mutants, suite));
```

```text expect id=mutation
2/3
```

```typescript solution id=mutation
type F = (a: number, b: number) => number;
const mutants: F[] = [(a, b) => a - b, (a, b) => a * b, (a, b) => b + a];
const suite = (f: F) => f(2, 2) === 4 && f(3, 0) === 3;
function score(ms: F[], s: (f: F) => boolean): string {
  const killed = ms.filter((m) => !s(m)).length;
  return `${killed}/${ms.length}`;
}
console.log(score(mutants, suite));
```

`b + a` survives because it is equivalent to the original, so it is an **equivalent mutant**. `a - b` fails on `2,2`, and `a * b` fails on `3,0`.

## Interview check

**Q: Mock versus stub versus fake?**
> A stub gives canned returns, a mock verifies interactions, and a fake is a lightweight working implementation.

**Q: Why might tests break on every refactor?**
> They are coupled to implementation. Test through public behaviour.

**Q: Is 100% coverage a good target?**
> No. It is a poor target but a useful finder of untested code. Mutation score says more.

**Q: Pyramid versus trophy?**
> Pyramid favours units. Trophy favours integration for UI, as closer to user behaviour.

**Q: How do you fix a flaky test?**
> Find the source: time, order, shared state, or async. Control it; do not add sleeps or retries as a cure.
