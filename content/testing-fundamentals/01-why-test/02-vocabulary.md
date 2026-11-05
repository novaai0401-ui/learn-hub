---
title: The vocabulary of testing
description: Error, fault, failure, oracle, SUT, verification, validation and the seven principles.
minutes: 11
objectives:
  - Use error, fault and failure precisely
  - Explain the test oracle problem
  - Recite and apply the seven testing principles
---

## Explain it like I'm 10

Testers use precise words so they can talk clearly. A person makes an error, which leaves a fault in the code, which may cause a failure when the program runs. This lesson defines these and other key words, and the seven well-known principles of testing.

It is like baking. You misread the recipe, that is the error. Salt ends up in the cake instead of sugar, that is the fault. Someone tastes it and pulls a face, that is the failure. If nobody ever eats the cake, the fault is there but no failure is seen.

Tiny example: you check a program that doubles numbers. You know 2 should give 4, so 4 is your oracle. The program is the thing you test. Checking it meets the written rules is verification; checking it is what users wanted is validation.

Words to know:
- Error: a human mistake.
- Fault: the wrong bit left in the code.
- Failure: the program visibly doing the wrong thing.
- Oracle: how you know what the right answer is.
- SUT: system under test, the thing being tested.
- Verification: did we build it right, by the spec?
- Validation: did we build the right thing for users?
- ISTQB: an organisation that publishes standard testing terms and principles.

## Error, fault, failure

- **Error (mistake)**: a human misunderstanding. "I thought the range was inclusive."
- **Fault (defect, bug)**: the resulting wrong code. `i <= n`.
- **Failure**: the observable wrong behaviour when that fault executes. A crash on the last row.

A fault can sit dormant for years if no input reaches it. So zero failures in testing does not mean zero faults.

```typescript run
// A fault that needs a specific input before it becomes a failure.
const isLeap = (y: number) => y % 4 === 0; // fault: ignores the century rules
console.log(2024, isLeap(2024)); // correct: the fault executes, no failure
console.log(2023, isLeap(2023)); // correct
console.log(1900, isLeap(1900)); // failure at last: 1900 was not a leap year
```

## Core terms

| Term | Meaning |
|---|---|
| SUT | System under test: whatever this test exercises |
| Test oracle | The mechanism that decides pass or fail |
| Test basis | What tests derive from: requirements, code, risk |
| Verification | Did we build the thing right (against the spec)? |
| Validation | Did we build the right thing (for the user)? |
| Regression | Something that used to work stopped working |
| Black box / white box | Derived from behaviour / from code structure |
| False positive | Test fails, code fine (a false alarm) |
| False negative | Test passes, code broken (an escaped bug) |

**The oracle problem**: how do you know the right answer without re-implementing the code? Options include hand-computed examples, a reference implementation, golden files, and **properties** ("sorting keeps the same elements"). **Metamorphic testing** compares two runs when no absolute oracle exists: for a search engine, adding a filter must never grow the result set.

## The seven principles (ISTQB)

1. Testing shows the presence of defects, not their absence.
2. Exhaustive testing is impossible.
3. Early testing saves time and money.
4. Defects cluster: a few modules hold most of them.
5. Tests wear out (the "pesticide paradox"): the same tests stop finding new bugs.
6. Testing is context dependent: a pacemaker is not a blog.
7. Absence of errors is a fallacy: a bug-free product nobody needs still fails.

## Exercise: metamorphic oracle

We have no oracle for `search`, but filtering must not add results. Print `ok` or `broken` for each pair of counts.

```typescript exercise id=meta
const search = (q: string, filter?: string) => {
  const docs = ["red shoe", "red hat", "blue shoe"];
  const hits = docs.filter((d) => d.includes(q));
  return filter ? hits.filter((d) => d.includes(filter)) : hits;
};
const broken = (q: string, filter?: string) => (filter ? ["a", "b", "c"] : ["a"]);
function check(fn: (q: string, f?: string) => string[]): string {
  return "TODO";
}
console.log(check(search));
console.log(check(broken));
```

```text expect id=meta
ok
broken
```

```typescript solution id=meta
const search = (q: string, filter?: string) => {
  const docs = ["red shoe", "red hat", "blue shoe"];
  const hits = docs.filter((d) => d.includes(q));
  return filter ? hits.filter((d) => d.includes(filter)) : hits;
};
const broken = (q: string, filter?: string) => (filter ? ["a", "b", "c"] : ["a"]);
function check(fn: (q: string, f?: string) => string[]): string {
  return fn("red", "shoe").length <= fn("red").length ? "ok" : "broken";
}
console.log(check(search));
console.log(check(broken));
```

## Interview check

**Q: Fault versus failure?**
> A fault is the defect in the code; a failure is the wrong behaviour observed when it executes under certain inputs.

**Q: What is the oracle problem?**
> Deciding the expected result without re-implementing the logic. We use examples, reference implementations, golden files, properties and metamorphic relations.

**Q: Verification versus validation?**
> Verification checks conformance to the specification. Validation checks that the specification solves the user's need.

**Q: What is the pesticide paradox?**
> Repeating the same tests stops finding new bugs, so suites need review and fresh techniques such as exploration, fuzzing or mutation.

**Q: A false positive or a false negative: which is worse?**
> A false negative lets a bug through once. Repeated false positives teach the team to ignore red, which disables the whole suite. Both matter, and flakiness is the systemic danger.
