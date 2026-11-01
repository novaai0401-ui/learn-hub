---
title: Grill-me mock round
description: Chains of follow-ups which press on your first answer.
minutes: 15
objectives:
  - Defend your positions under pressure
---

## Chain 1: coverage

**Q: Our coverage is 95%, yet we keep having incidents. Why?**
> Coverage shows execution. Perhaps assertions are weak, incidents arise in integration or config, or scenarios are absent.

**Q: How would you prove assertions are weak?**
> Run mutation testing on the failing modules and analyse survivors, then map the last ten incidents to the level that should have caught them.

**Q: Mutation testing takes nine hours.**
> Limit to diff and critical modules, per-test coverage, incremental, nightly.

**Q: Survivors are mostly equivalent.**
> Then the suite is fine there; ignore or filter those operators, and focus on integration.

## Chain 2: flakiness

**Q: 5% of builds fail randomly. Just add retries?**
> Not as the fix. Retries hide real races and raise cost.

**Q: But the release is tomorrow.**
> A short-term retry, recorded as flaky with an owner and deadline, is acceptable, with a clear expiry.

**Q: How do you know it is not a product bug?**
> Reproduce under stress and read traces. Concurrency flakes are often real races.

## Chain 3: TDD

**Q: You claim TDD helps design. Prove it.**
> I cannot prove it generally; evidence is mixed. I can show local feedback: painful tests reveal coupling.

**Q: So why bother?**
> Quick feedback, safer refactoring, fewer debugging sessions in my experience. I choose it where it fits.

**Q: A teammate writes tests after. Problem?**
> Not inherently. I check that tests can fail and describe behaviour.

## Chain 4: BDD

**Q: We have 4000 Cucumber scenarios and the PO has never read one.**
> It is a costly regression suite. Keep top journeys, move variations down, and start example mapping for new stories.

**Q: QA says deleting them is risky.**
> Measure: which scenarios failed uniquely in the last year? Mutation analysis or coverage comparison gives evidence.

## Chain 5: doubles

**Q: Mock the database in unit tests?**
> For domain logic, yes via a repository port or fake. Queries need a real engine.

**Q: The fake passed, production failed on a unique index.**
> Fake drifted. Share contract tests between fake and real.

```typescript run
const chain = ["claim", "evidence", "trade-off", "what I would do"];
console.log("Answer shape:", chain.join(" -> "));
```

## Exercise: answer shape

Check an answer includes a trade-off word.

```typescript exercise id=shape
const a = ["Always mock", "Mock at boundaries, but it can hide drift"];
console.log(a.map(() => "TODO").join(" "));
```

```text expect id=shape
dogma nuanced
```

```typescript solution id=shape
const a = ["Always mock", "Mock at boundaries, but it can hide drift"];
console.log(a.map((s) => (/\bbut\b|however|depends/i.test(s) ? "nuanced" : "dogma")).join(" "));
```

## Interview check

**Q: What do you do when you do not know an answer?**
> Say so, reason from principles, and describe how you would find out.

**Q: How do you recover from a poor first answer?**
> Correct it openly: "On reflection, I would refine that".

**Q: Why does the interviewer keep pushing?**
> To find the limit of your understanding, not to catch you out.

**Q: Should you cite research?**
> Yes, if accurately, with caveats.

**Q: Should you accept a false premise?**
> No. Politely question it, then answer.
