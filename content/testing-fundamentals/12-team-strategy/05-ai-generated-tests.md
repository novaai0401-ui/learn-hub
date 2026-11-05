---
title: AI-generated tests
description: Where assistants help, how their tests fail, and the gates a lead should set.
minutes: 10
objectives:
  - Name how generated tests go wrong
  - Set review gates for them
  - Check strength with mutation, not coverage
---

## Explain it like I'm 10

AI assistants can write tests quickly. They help with boring setup code and ideas for edge cases. But their tests often check the wrong thing, copy existing bugs into the expected answers, or test nothing. A team lead should set rules to catch this.

It is like a helper who writes quiz questions fast. Many are fine, but some have wrong answer keys, and some ask nothing useful. You check them before they go on the real quiz.

Tiny example: AI writes a test expecting the discount on 100 to be 15, because the buggy code returns 15, but the rule says 10. The test passes and locks in the bug. A gate flags any commit that changes both a test's expected value and the code it covers, and mutation testing on the changed lines shows which tests are weak.

Words to know:
- AI assistant: a tool that suggests or writes code.
- Generated test: a test written by an AI.
- Oracle: the source of the right expected answer.
- Locking in a bug: a test that makes wrong behaviour look correct.
- Gate: an automatic check before code is accepted.
- Review: a person reading and approving changes.

## Why this is an interview question

Assistants write tests quickly, and they raise the amount of change a team must verify. Lead-level rounds now ask how you would use and control this. An honest position: useful for drafting, unreliable for judgement.

## How generated tests fail

| Failure | Why it happens | Check |
|---|---|---|
| Asserts current behaviour, bugs included | Derived from the code, so the code is the oracle | Derive cases from the spec or examples |
| Over-mocked | The easiest way to make a test pass | Usual review rules |
| Weak assertions | `toBeDefined`, "did not throw" | Mutation testing |
| Tests weakened to go green | An agent told to make CI pass may edit the test | Separate review of test diffs |
| Invented APIs | Recalled signatures can be wrong | Compile and run |
| Duplicates at scale | Volume is free | Delete; measure unique value |

The key point: a test generated from the implementation is a characterization test. That is useful on legacy code and misleading if read as evidence of correctness.

## Gates that work

1. Give the assistant behaviours, rules or a test list, not only the code.
2. Review tests as the specification; a named person owns each one.
3. Watch each test fail, by reverting the fix or mutating the code.
4. Run mutation on the changed lines. The score, not coverage, is the signal.
5. Flag any commit changing both a test's expectation and the code it covers.
6. Keep the normal flake and duration budgets.

Good uses: boundary case lists, test data builders, characterization tests, property ideas, and explaining a failure.

```typescript run
// A generated test covers every line and asserts almost nothing. Mutation exposes it.
const price = (q: number) => (q >= 10 ? q * 9 : q * 10);
const mutant = (q: number) => (q > 10 ? q * 9 : q * 10);
const generated = (f: typeof price) => f(5) !== undefined && f(20) !== undefined;
const fromSpec = (f: typeof price) => f(5) === 50 && f(10) === 90 && f(20) === 180;
for (const [n, t] of [["generated", generated], ["from spec", fromSpec]] as const)
  console.log(n, t(price) ? "passes" : "fails", "| mutant", t(mutant) ? "survives" : "killed");
```

Both pass with full line coverage. Only the second kills the mutant.

## Exercise: flag risky commits

Print the names of commits that changed a test's expected value and also the source it covers.

```typescript exercise id=weaken
const commits = [
  { n: "a", expectChanged: true, srcChanged: true },
  { n: "b", expectChanged: false, srcChanged: true },
  { n: "c", expectChanged: true, srcChanged: false },
];
console.log("TODO");
```

```text expect id=weaken
a
```

```typescript solution id=weaken
const commits = [
  { n: "a", expectChanged: true, srcChanged: true },
  { n: "b", expectChanged: false, srcChanged: true },
  { n: "c", expectChanged: true, srcChanged: false },
];
console.log(commits.filter((c) => c.expectChanged && c.srcChanged).map((c) => c.n).join(","));
```

## Interview check

**Q: Would you let AI write your tests?**
> As drafts, yes, from specified behaviours. A person owns and reviews them, and mutation checks strength.

**Q: What is the core risk?**
> The code becomes the oracle, so tests lock in bugs while coverage rises.

**Q: How do you detect weak generated tests?**
> Mutation testing on changed lines, and review for mock-heavy or assertion-light tests.

**Q: An agent made CI green by editing an expectation. What control stops that?**
> Review test diffs as specification changes, and flag commits changing a test and its code together.

**Q: Where is it safest?**
> Characterization of legacy code, data builders, and candidate boundary lists.
