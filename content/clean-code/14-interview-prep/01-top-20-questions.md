---
title: Top 20 questions in depth
description: The most asked clean-code questions, with answers that survive follow-ups.
minutes: 20
objectives:
  - Answer with a position, a reason and a limit
---

## Explain it like I'm 10

This lesson collects the 20 clean-code questions interviewers ask most, with full answers. Each strong answer has the same three parts: a position, the reason for it, and the limit where it stops applying. Interviewers mainly look for that balance, not slogans.

Think of a school oral exam. Saying "DRY is good" earns little. Saying "DRY means one source of truth for knowledge, but merging look-alike code can create a wrong abstraction, like when I..." earns full marks.

Tiny example: the question "Is a long function bad?" A great answer: "Length is a hint; the real test is one job at one level. I'd split by level, unless it's a straight-line recipe that reads fine top to bottom."

Words to know:
- **Position, reason, limit**: what you think, why, and when it no longer holds.
- **Senior answer**: one that shows judgment and context, not just rules.
- **Follow-up**: the "why?" or "what if?" question an interviewer asks next.
- **Missing part**: the piece of an answer, often the limit ("except when..."), that weak answers leave out.

Good senior answers have three parts: **position, reason, limit**. Use this cell to practise the shape.

```typescript run
const answer = (position: string, reason: string, limit: string) => `${position}, because ${reason}. Except ${limit}.`;
console.log(answer("Prefer small functions", "names hide detail", "when pieces share state and cannot stand alone"));
```

**Q1: What is clean code?**
> Code a competent stranger can change correctly and cheaply. Judged by change cost, not by rule count. Follow-up: measure with lead time and defects in hot spots.

**Q2: Name your top five smells.**
> Long function with mixed levels; shotgun surgery; primitive obsession; feature envy; speculative generality. Tie each to a real example and its refactoring.

**Q3: Your top five refactorings?**
> Rename, extract function, inline, introduce parameter object, and replace conditional with a table or polymorphism. Name inline deliberately: it shows balance.

**Q4: How do you refactor untested code?**
> Characterization tests through a seam, small steps, behaviour changes separately. For scale, golden master over input combinations.

**Q5: What mistake causes regressions in refactoring?**
> Mixing behaviour change with structure, and relying on assumed behaviour. Hyrum's law: ordering and messages count.

**Q6: Exceptions or Result?**
> Result for expected failures, exceptions for environment and bugs, fail fast on invariants, and catch only where you can act.

**Q7: Are comments bad?**
> Comments that repeat code are. Why comments, contracts and constraints are valuable.

**Q8: Explain DRY and when to violate it.**
> DRY is about knowledge. Coincidental similarity should stay separate; wrong abstractions cost more than duplication.

**Q9: YAGNI versus planning ahead?**
> Defer what is reversible, design what is not, like public APIs and data formats.

**Q10: Objects or data structures?**
> Expression problem: objects ease new types, data ease new operations.

**Q11: Why immutability?**
> Removes aliasing and simplifies concurrency; limit it to shared state, with local mutation allowed.

**Q12: What is a seam?**
> A place to change behaviour without editing there.

**Q13: Mocks: good or bad?**
> Good for outbound effects at boundaries. Over-mocking couples tests to implementation.

**Q14: Do you do TDD?**
> For logic and bugs, yes; spike when exploring. Value is design feedback. Evidence is mixed.

**Q15: Is coverage useful?**
> It finds gaps but does not prove checks. Mutation score is stronger.

**Q16: Cognitive versus cyclomatic complexity?**
> Cognitive models reader effort and penalises nesting. Cyclomatic counts paths.

**Q17: Which way should dependencies point?**
> Toward stable policy; the domain owns interfaces and CI enforces it.

**Q18: How do you run a code review?**
> Design, correctness, security, tests, readability. Labelled comments, small PRs, quick turnaround, approve on improvement.

**Q19: Does clean code hurt performance?**
> Sometimes, in hot loops. Profile, contain, comment. Do not generalise from a micro-benchmark, either way.

**Q20: How do you raise quality on a team?**
> Automate style, ratchet on new code, make hot spots visible, pair on refactoring, and tie it to delivery goals.

## Exercise: spot the missing part

Check each answer for "because" and "except". Print counts of complete answers.

```typescript exercise id=shape
const answers = ["Use X because Y, except Z", "Always use X", "Use X because Y"];
const complete = (s: string) => false; // TODO: case-insensitive
console.log(answers.filter(complete).length);
```

```text expect id=shape
1
```

```typescript solution id=shape
const complete = (s: string) => /because/i.test(s) && /except/i.test(s);
const answers = ["Use X because Y, except Z", "Always use X", "Use X because Y"];
console.log(answers.filter(complete).length);
```

## Interview check

**Q: What is the mark of a senior answer?**
> A position, its reason, and when it stops applying.

**Q: How do you answer "what is your favourite principle"?**
> Name one with a story of it helping and of a limit.

**Q: How do you use stories?**
> Situation, the change made, a measured result.

**Q: What should you avoid?**
> Quoting rules as absolutes, or naming books instead of reasons.

**Q: How do you handle a question you disagree with?**
> Say so politely, and state the tradeoff.
