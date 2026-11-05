---
title: TDD versus BDD versus ATDD
description: Levels, audiences, how they nest, and specification by example.
minutes: 9
objectives:
  - Contrast the three clearly
  - Show how they nest
---

## Explain it like I'm 10

TDD, BDD and ATDD are related ways of letting tests or examples lead development. TDD works at the code level for developers. BDD focuses on shared understanding of behaviour with the whole team. ATDD writes acceptance tests with the customer before building. They fit inside each other.

It is like a building project. ATDD is the owner and builder agreeing "the house passes if it has three bedrooms and stays dry". BDD is everyone discussing examples in plain words. TDD is each builder checking every brick as they lay it.

Tiny example: the acceptance test "a member gets 10 percent off" is agreed with the business. Developers then use TDD to write small tests for the discount function inside it.

Words to know:
- TDD: test-driven development, tests before code at the code level.
- BDD: behaviour-driven development, shared examples of behaviour.
- ATDD: acceptance test-driven development, acceptance tests agreed before building.
- Acceptance test: a test of whether a feature meets the customer's need.
- Specification by example: describing requirements with concrete examples.
- Audience: who reads and uses the tests.

## The comparison

| | TDD | ATDD | BDD |
|---|---|---|---|
| Question | Is the code built right? | Does it meet acceptance criteria? | Do we agree what the behaviour should be? |
| Driver | Developer | Whole team, criteria first | Whole team, examples first |
| Language | Code | Often tables or tests | Ubiquitous domain language |
| Level | Unit behaviour | System | Usually system; the idea scales down |
| Tools | xUnit | FitNesse, Robot Framework | Cucumber, SpecFlow's successors, pytest-bdd |
| Finds | Logic faults | Missing criteria | Misunderstanding |

ATDD and BDD overlap heavily. Gojko Adzic's **Specification by Example** (2011) is an umbrella for them. A fair summary: BDD is ATDD plus a focus on language and discovery. Do not fight over labels in an interview.

## They nest

```text
Discovery: example mapping
  -> Failing scenario (outer loop)
       -> Red, green, refactor (inner loop), many times
  -> Scenario passes
  -> Living documentation
```

```typescript run
// The double loop as a trace.
let inner = 0;
const units = ["validate card", "charge", "write receipt"];
console.log("RED  scenario: pay by card");
for (const u of units) { inner++; console.log(`  red > green > refactor: ${u}`); }
console.log(`GREEN scenario after ${inner} inner cycles`);
```

## Exercise: level match

Print the practice for each failure type: `logic` to `tdd`, `misunderstood requirement` to `bdd`, `missing acceptance` to `atdd`.

```typescript exercise id=match
const m: Record<string, string> = {};
console.log(["logic", "misunderstood requirement", "missing acceptance"].map((k) => m[k] ?? "TODO").join(" "));
```

```text expect id=match
tdd bdd atdd
```

```typescript solution id=match
const m: Record<string, string> = { logic: "tdd", "misunderstood requirement": "bdd", "missing acceptance": "atdd" };
console.log(["logic", "misunderstood requirement", "missing acceptance"].map((k) => m[k] ?? "TODO").join(" "));
```

## Interview check

**Q: TDD versus BDD in one sentence?**
> TDD helps developers design code through tests; BDD helps a team agree on behaviour through examples.

**Q: ATDD versus BDD?**
> Close relatives; BDD stresses language and discovery. Specification by Example unifies them.

**Q: Do you use both TDD and BDD?**
> Yes, as a double loop.

**Q: Can BDD be used without Gherkin?**
> Yes. `describe`/`it` names and example tables can carry it. The conversation is what counts.

**Q: Which bugs does each prevent?**
> TDD: logic faults. BDD: building the wrong thing.
