---
title: Coverage and its limits
description: Why 100% can prove nothing, research, Goodhart and a sane coverage policy.
minutes: 10
objectives:
  - Show a covered yet untested bug
  - Argue a coverage policy
---

## Explain it like I'm 10

High coverage only tells you code ran during tests, not that it was checked. A test can run every line and assert nothing. Coverage is best used to find code with no tests at all, not as a score to chase.

It is like a teacher who checks you opened every page of the book. You could flip every page without reading any. And if the school rewards page-flipping, pupils will flip faster, not read more. That is Goodhart's law.

Tiny example: a test calls a function and checks nothing; coverage is 100 percent and the test can never fail. A good policy: new or changed lines in each change must be covered, called diff coverage, instead of forcing the whole project to a magic number.

Words to know:
- Coverage: the share of code that ran during tests.
- Assertion: a check that the result is right.
- Goodhart's law: when a measure becomes a target, it stops being a good measure.
- Coverage policy: a team rule about coverage.
- Diff coverage: coverage of only the lines changed in a commit.
- Untested code: code no test ever ran.

## Coverage shows what was not tested

Coverage measures execution, not verification. Low coverage reliably tells you of gaps. High coverage tells you little.

```typescript run
const add = (a: number, b: number) => a - b; // bug
function testAdd() { add(2, 2); }            // no assertion
testAdd();
console.log("coverage: 100%, assertions: 0, bug: still here");
```

Further blind spots: missing code (requirements you never implemented cannot be uncovered), data variation (`a/b` covered, `b=0` not), and concurrency.

Research: Inozemtseva and Holmes (ICSE 2014; 31,000 suites from five systems, effectiveness measured by mutants) found a low to moderate correlation with effectiveness once suite size is controlled, and argued coverage is useful for finding under-tested code but not as a quality target.

## Goodhart

"When a measure becomes a target, it ceases to be a good measure." A mandate of 90% yields assertion-free tests of getters.

## A policy

- Do not set a universal target. Around 70 to 85% is a common outcome, not a law.
- Use **diff coverage**: new and changed code held to a bar. It avoids the legacy trap. Tools: Codecov, diff-cover.
- **Ratchet**: never go down.
- Inspect the uncovered lines as a question: is this error path risky?
- Exclude generated code explicitly.

Martin Fowler's position: coverage is useful for finding untested code, poor as a statement of quality.

## Exercise: diff coverage

Compute coverage of changed lines only.

```typescript exercise id=diff
const changed = [10, 11, 12, 13];
const covered = new Set([1, 2, 3, 10, 12, 13]);
console.log("TODO");
```

```text expect id=diff
75%
```

```typescript solution id=diff
const changed = [10, 11, 12, 13];
const covered = new Set([1, 2, 3, 10, 12, 13]);
console.log(`${Math.round((changed.filter((l) => covered.has(l)).length / changed.length) * 100)}%`);
```

## Interview check

**Q: Is 100% coverage good?**
> It shows that lines ran, not that outcomes were verified. The pursuit often produces low-value tests.

**Q: What coverage target do you set?**
> Diff coverage on changed code plus a ratchet, and higher scrutiny on critical modules.

**Q: Why does a CTO's 90% mandate backfire?**
> Goodhart: people optimise the number with weak tests.

**Q: What is coverage good for?**
> Finding untested risky code.

**Q: What can it never show?**
> Missing features, unasserted behaviour, and data-dependent bugs.
