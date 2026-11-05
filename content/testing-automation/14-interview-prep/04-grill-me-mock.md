---
title: Grill-me mock round
description: A chained interview with escalating follow-ups.
minutes: 20
objectives:
  - Hold up under layered follow-ups
---

## Explain it like I'm 10

This lesson is a pretend interview with a strict interviewer who keeps asking harder follow-ups. You practise defending your answers and going deeper, not just reciting definitions.

It is like a spelling bee where every right answer earns a harder word. You learn to stay calm, explain your reasoning, and say what you would check when you are not sure.

Tiny example: "Why not test everything end-to-end?" "Too slow and flaky." "How slow?" "100 tests at 10 seconds each is over 16 minutes, compared with 1 second for 100 unit tests." "So where would you put a checkout test?" "One end-to-end happy path, the rules lower down."

Words to know:
- Mock round: a practice interview.
- Follow-up: a harder question building on your answer.
- End-to-end test: testing the whole app through a browser.
- Unit test: testing one small piece of code alone.
- Test level: which size of test you choose.
- Runtime: how long tests take to run.

Answer each aloud, then read on. The interviewer keeps pushing on the same point.

**"You added retries to CI. Good idea?"**
> In small numbers, with flakes tracked.

**"Retries hide a real race users hit. Now what?"**
> That's why retry-passes are reported as flaky and triaged. A flake is a bug until shown otherwise.

**"What's your budget for flakes?"**
> Per-suite, such as under 1% of runs needing a retry. Above it, feature work stops for that team's top offenders. The number is agreed with the team.

**"Your RTL test is green but production is broken. How?"**
> jsdom has no layout, so a CSS overlay can block a click. Or the MSW handler has drifted from the API. Add a browser test or a contract test, depending on the cause.

**"So why not all E2E?"**
> Cost and determinism. Compute the runtime, and show the flake rate at that scale.

**"Your MSW mock says 200 with `name`; the API now says `fullName`. Who catches it?"**
> Types generated from the OpenAPI spec, or Pact on the boundary. Otherwise only a real-backend smoke test.

**"How does Pact differ from sharing an OpenAPI file?"**
> OpenAPI describes the provider's full API. Pact records what consumers actually use, verified by replay against real provider code.

**"Your Playwright suite takes 40 minutes. Fix it."**
> Measure by test. Remove UI setup with API and `storageState`. Push tests down a level. Shard by duration. Run a subset on PRs, and the rest nightly.

**"Sharding made reports useless."**
> Blob reporter, then `merge-reports` in a final job, with `!cancelled()`.

**"What's the risk in `--only-changed`?"**
> Misses non-code and indirect changes. Keep full runs on main.

```ts run
const followUps = ["cause?", "cost?", "metric?", "who owns it?", "when not?"];
console.log(followUps.join(" -> "));
```

## Exercise: runtime by level

Moving 200 E2E tests of 20 s down to 0.2 s component tests leaves 40 E2E. On 8 parallel runners, print the old and new wall seconds (E2E only; old is `240*20/8`), then the saved percentage rounded.

```ts exercise id=grill
// TODO
```

```text expect id=grill
600
100
83
```

```ts solution id=grill
const oldWall = (240 * 20) / 8;
const newWall = (40 * 20) / 8;
console.log(oldWall);
console.log(newWall);
console.log(Math.round((1 - newWall / oldWall) * 100));
```

## Interview check

**Q: How do you stay calm under escalating questions?**
> State assumptions, reason aloud, and admit limits.

**Q: What's the trap in "all tests should be E2E"?**
> Cost and flakiness compound with scale.

**Q: What's the trap in "100% coverage"?**
> It rewards execution rather than assertion.

**Q: What's the trap in "we mock everything"?**
> Mocks encode assumptions, and contract drift stays hidden.

**Q: What should close a good answer?**
> A metric that would show whether the decision worked.
