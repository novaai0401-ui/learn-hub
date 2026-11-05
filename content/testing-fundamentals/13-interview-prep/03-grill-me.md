---
title: Grill-me mock round
description: Chains of follow-ups which press on your first answer.
minutes: 15
objectives:
  - Defend your positions under pressure
---

## Explain it like I'm 10

This lesson is a pretend interview with a strict interviewer. You give an answer, and they push with harder follow-ups on the same topic: coverage, flakiness, TDD, BDD, doubles, contracts, strategy and race conditions.

It is like a spelling bee where each right answer earns a harder word. You learn to stay calm, give a clear first answer, then go deeper, and admit what you would need to check.

Tiny example: "Is 90 percent coverage good?" "It shows what ran, not what was checked." "So how do you know tests are good?" "Mutation testing." "What does it cost?" "Run time, so run it on changed code first." A good answer shape: short claim, reason, example, trade-off.

Words to know:
- Grill: a chain of tough follow-up questions.
- Chain: a series of questions on one topic.
- Coverage: the share of code that ran in tests.
- Flakiness: tests passing and failing at random.
- Contract: the agreed shape of messages between services.
- Answer shape: a structure for answers: claim, reason, example, trade-off.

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

## Chain 6: contracts

**Q: We have 30 services and a staging environment nobody trusts.**
> Move interface checks to contracts with `can-i-deploy`, test each service at its edges, and keep a handful of smoke journeys.

**Q: Contracts passed, production still broke.**
> Contracts prove shape, not behaviour. Check whether the provider state was realistic, whether the consumer test used the real client, and what the incident's level should have been.

**Q: A team refuses to adopt Pact.**
> Start with one painful pair and show a caught break. For a provider with an OpenAPI spec, bi-directional may be a cheaper start.

## Chain 7: strategy under pressure

**Q: Leadership wants to cut QA headcount and "let AI write the tests".**
> Generated tests help as drafts, but the code becomes the oracle. I would propose ownership, mutation on changed lines, and tracking escaped defects through the change.

**Q: Your e2e suite takes 90 minutes and blocks merges.**
> Profile, classify each test by the risk it covers, push variations down, keep a sub-ten-minute merge gate, and run the remainder nightly.

**Q: A VP asks for one number for quality.**
> I would push back gently: one number gets gamed. If forced, change failure rate, paired with deployment frequency.

## Chain 8: race conditions

**Q: A checkout test fails once in 500 runs.**
> Treat it as a possible real race. Capture traces, repeat under CPU limits, then force the interleaving with deferreds.

**Q: You cannot reproduce it.**
> Add logging around the suspect ordering, keep the test in quarantine with an owner, and check for shared state and time.

**Q: It was a real double charge.**
> Fix with idempotency keys, add a test delivering twice, and add a state transition test for `paid + pay`.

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
