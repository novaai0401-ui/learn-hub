---
title: A catalogue of test types
description: Unit to exploratory, contract, smoke, sanity, regression, acceptance, snapshot and non-functional tests.
minutes: 13
objectives:
  - Define each common test type precisely
  - Distinguish smoke, sanity and regression
  - Explain consumer-driven contracts
---

## Explain it like I'm 10

There are many kinds of tests, each answering a different question. Some check what the program does, others check how well it does it, like speed or security. This lesson is a catalogue of the common types and when each is useful.

It is like checking a new car. Does each part work? Do they work together? Does it start at all? Is it still fine after the repair? Does the buyer accept it? And how fast, safe and comfortable is it?

Tiny example: after each release you run a 2-minute smoke test: can the app open and can a user log in? If that fails, there is no point running the 30-minute regression suite. A snapshot test saves a copy of output and complains if it changes, which is handy but easy to approve without looking.

Words to know:
- Functional test: checks what the system does.
- Non-functional test: checks qualities like speed or security.
- Smoke test: a quick check that the basics work.
- Regression test: checks old features still work after a change.
- Acceptance test: checks the feature does what the customer needs.
- Snapshot test: compares output with a saved copy.
- Exploratory testing: a person investigating freely to find surprises.
- Contract test: checks two services agree on how they talk.

## Functional types

| Type | Question it answers |
|---|---|
| Unit | Does this piece of behaviour work alone? |
| Sociable / solitary unit | With real collaborators / with all of them replaced (Jay Fields' terms) |
| Integration | Do my code and this real dependency work together? |
| Component | Does this service work, with outside dependencies replaced? |
| Contract | Do consumer and provider agree on the interface? |
| End to end | Does the whole journey work through real deployed parts? |
| Acceptance | Does it meet the agreed business criteria? |
| Regression | Did a change break what worked? (A purpose, not a level) |
| Smoke | Is the build alive enough to bother testing? Broad and shallow |
| Sanity | Does this specific fix or area look right? Narrow and shallow |
| Snapshot / golden | Did output change from the recorded version? |
| Exploratory | What did nobody think to script? Human, charter-driven, timeboxed |

## Non-functional types

Performance (load, stress, soak, spike), security (SAST, DAST, dependency scan), accessibility (axe plus manual screen reader passes), compatibility, resilience (chaos), usability. See [non-functional testing](/learn/testing-fundamentals/02-test-shapes/05-non-functional).

## Consumer-driven contracts

A consumer writes tests for the data it needs against a mock provider. That produces a contract file (with Pact, a "pact"). The provider replays the file against its real implementation in its own pipeline. Neither side has to deploy together.

```typescript
// Pact JS consumer test, abridged (`Pact` is the V4 interface)
const provider = new Pact({ consumer: "web", provider: "orders" });
await provider
  .addInteraction()
  .given("order 1 exists")
  .uponReceiving("get order")
  .withRequest("GET", "/orders/1")
  .willRespondWith(200, (b) => b.jsonBody({ id: 1, total: Matchers.like(10) }))
  .executeTest(async (mock) => fetchOrder(mock.url, 1));
```

```typescript run
// A tiny contract check: the provider response must contain what the consumer reads.
const contract = { id: "number", total: "number" };
const providerV1 = { id: 1, total: 10, extra: "ok" };
const providerV2 = { id: 1, amount: 10 };
function verify(res: Record<string, unknown>): string[] {
  return Object.entries(contract)
    .filter(([k, t]) => typeof res[k] !== t)
    .map(([k]) => `missing ${k}`);
}
console.log("v1:", verify(providerV1));
console.log("v2:", verify(providerV2));
```

Adding a field does not break the consumer. Renaming one does. That is Postel-friendly tolerance, and it is why contract tests assert only what the consumer uses. [Contract testing in depth](/learn/testing-fundamentals/02-test-shapes/04-contract-testing) covers provider states, the broker and `can-i-deploy`.

## Snapshot tests: useful and dangerous

Snapshots are cheap to create and cheap to approve blindly. Reviewers wave through large diffs, so a snapshot test can become a change detector with no opinion. Keep them small, deterministic, and for outputs that are genuinely reviewed.

## Exercise: smoke gate

Write `gate` which runs critical checks in order and stops at the first failure, printing what happened.

```typescript exercise id=smoke
const checks = [
  { name: "health", ok: true }, { name: "login", ok: false }, { name: "search", ok: true },
];
function gate(cs: typeof checks): string[] {
  return []; // TODO: "name ok" lines, then "name FAILED", then "stopped"
}
console.log(gate(checks).join("\n"));
```

```text expect id=smoke
health ok
login FAILED
stopped
```

```typescript solution id=smoke
const checks = [
  { name: "health", ok: true }, { name: "login", ok: false }, { name: "search", ok: true },
];
function gate(cs: typeof checks): string[] {
  const out: string[] = [];
  for (const c of cs) {
    if (!c.ok) { out.push(`${c.name} FAILED`, "stopped"); return out; }
    out.push(`${c.name} ok`);
  }
  return out;
}
console.log(gate(checks).join("\n"));
```

## Interview check

**Q: Smoke versus sanity versus regression?**
> Smoke is a broad shallow check that the build works. Sanity is a narrow check of a change. Regression re-verifies existing behaviour broadly.

**Q: Why are contract tests better than a shared integration environment?**
> They are faster, independently deployable, and failures name the disagreement. Shared environments are slow and contended.

**Q: Do contract tests replace end-to-end tests?**
> Mostly for interface agreement, but they do not check behaviour across a whole journey, so keep a few.

**Q: What is exploratory testing, and is it unstructured?**
> Simultaneous learning, design and execution, timeboxed against a charter. It is disciplined and finds what scripts cannot.

**Q: Why do snapshots go bad?**
> Large diffs get approved without reading. They assert change, not correctness.
