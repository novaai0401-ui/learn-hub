---
title: What tests actually buy
description: Tests as feedback, change safety and executable knowledge, with their honest limits.
minutes: 12
objectives:
  - State the economic case for tests
  - Explain why tests cannot prove correctness
  - Say when not to write a test
---

## Explain it like I'm 10

A test is a small program that checks another program does what it should. Tests give you quick feedback, let you change code without fear, and record how the code is meant to behave. But they cannot prove there are no bugs; they only check the cases you tried.

It is like a smoke alarm in a kitchen. It cannot cook for you and it will not catch every problem, but it warns you quickly when something burns. A fault found while cooking is cheap to fix; one found after the guests arrive is not.

Tiny example: a function adds VAT. A test checks that 100 becomes 118. If someone later breaks it, the test fails in seconds instead of a customer finding it a month later. A test for a one-off script that will be deleted tomorrow may not be worth writing.

Words to know:
- Test: code that runs other code and checks the result.
- Feedback: information telling you whether a change worked.
- Defect: a mistake in the program, also called a bug.
- Regression: something that used to work breaking after a change.
- Sampling: tests check some inputs, never all of them.
- Expected value: the benefit of a test weighed by how likely it is to matter.

## Start from zero

A test is a program that runs another program and compares what happened with what should have happened. That is all. Everything else in this track (pyramids, mocks, Gherkin) is about choosing *which* comparisons are worth paying for.

Tests buy four things:

| Benefit | What it means in practice |
|---|---|
| Change safety | You can refactor or upgrade a dependency and learn within minutes what broke |
| Fast feedback | The defect is found by the author, while the context is still in their head |
| Executable knowledge | A test records a decision and, unlike a wiki, fails when it goes stale |
| Design pressure | Code that is painful to test is usually too coupled |

Note what is absent: "proves the code is correct". Dijkstra's point stands: testing can show bugs are present, never that they are absent. A function of two 32-bit integers has 2^64 inputs. So all testing is **sampling**, and the craft is in choosing the sample.

## The arithmetic of sampling

```typescript run
// How long to test add(a, b) exhaustively, at one billion checks per second?
const inputs = 2 ** 64;
const perSecond = 1e9;
const years = inputs / perSecond / (3600 * 24 * 365);
console.log(`8-bit pairs: ${2 ** 16} checks`);
console.log(`32-bit pairs: about ${Math.round(years)} years`);
```

Run it and the conclusion is unavoidable: you need a *theory* of where bugs live (boundaries, state changes, integration points). That theory is what Module 4 teaches.

## The cost of a late defect

You will hear "a bug costs 100 times more in production". Be careful in an interview. The figure descends from Boehm's cost-of-change curve, and later reviewers such as Laurent Bossavit have challenged how solid the original data is. The defensible claim is qualitative: the later a defect is found, the more people, context-switching and customer harm it involves. Do not quote a multiplier as fact.

## When a test is not worth writing

A test has a price: writing time, run time, and every future change that must touch it. It is not worth it when:

- The code is a throwaway spike.
- It only repeats the implementation (asserting a constant equals itself).
- It tests the framework, not your logic.
- A type checker already rules the failure out.

Vladimir Khorikov's framing is useful: a test is valuable when it combines protection against regressions, resistance to refactoring, and fast feedback at low maintenance cost.

## Exercise: rank by expected value

A test's rough worth is `probability of bug × cost of bug ÷ cost of test`. Print the names, highest value first.

```typescript exercise id=rank
const items = [
  { name: "getter", p: 0.01, impact: 1, cost: 1 },
  { name: "payment rounding", p: 0.2, impact: 100, cost: 4 },
  { name: "css colour", p: 0.1, impact: 1, cost: 8 },
  { name: "login redirect", p: 0.1, impact: 50, cost: 2 },
];
// TODO: sort by p * impact / cost, descending, and print each name
console.log(items.map((i) => i.name).join("\n"));
```

```text expect id=rank
payment rounding
login redirect
css colour
getter
```

```typescript solution id=rank
const items = [
  { name: "getter", p: 0.01, impact: 1, cost: 1 },
  { name: "payment rounding", p: 0.2, impact: 100, cost: 4 },
  { name: "css colour", p: 0.1, impact: 1, cost: 8 },
  { name: "login redirect", p: 0.1, impact: 50, cost: 2 },
];
const worth = (i: { p: number; impact: number; cost: number }) => (i.p * i.impact) / i.cost;
console.log([...items].sort((a, b) => worth(b) - worth(a)).map((i) => i.name).join("\n"));
```

## Interview check

**Q: Why do we test?**
> To get fast, repeatable feedback that lets us change software safely. It reduces risk; it does not prove correctness.

**Q: Can testing prove a program correct?**
> No. It samples an effectively infinite input space. Formal methods can prove properties against a specification, but even they rely on the specification being right.

**Q: Someone quotes "bugs cost 100x more in production". Your response?**
> The direction is right but the multiplier is weakly sourced. I would argue from concrete cost: incident time, customers affected, and rework.

**Q: When would you not write a test?**
> For throwaway code, trivial pass-throughs, framework behaviour, or anything the compiler already guarantees.

**Q: What makes one test more valuable than another?**
> It catches real regressions, survives refactoring, runs fast, and is cheap to maintain. Those qualities trade against one another, so you choose per risk.
