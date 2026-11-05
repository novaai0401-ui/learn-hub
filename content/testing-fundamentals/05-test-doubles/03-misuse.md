---
title: Misusing test doubles
description: Over-mocking, mocking what you do not own, tautological tests and the signs of mock abuse.
minutes: 10
objectives:
  - Recognise over-mocking
  - Explain "don't mock what you don't own"
  - Replace mock-heavy tests
---

## Explain it like I'm 10

Test doubles are useful, but used badly they make tests that pass while the real program is broken. This lesson lists the common mistakes, like replacing too much, faking libraries you do not own, and tests that only check the fake against itself.

It is like practising a fire drill with a pretend fire alarm that you also wired to always ring. The drill goes perfectly, but you never learn whether the real alarm works.

Tiny example: a test fakes the database to return a user, then checks the code returned that same user. It passes. In real life the query has a typo and crashes. The test only proved the fake returns what you told it to, called a tautological test. Counting how many doubles each test uses can flag over-mocking.

Words to know:
- Over-mocking: replacing so many parts that nothing real is tested.
- Mock what you own: only fake your own interfaces, not outside libraries.
- Tautological test: a test that can only pass because it repeats its own setup.
- Brittle test: one that breaks when harmless details change.
- Adapter: your own thin wrapper around an outside library.
- Mock ratio: the share of collaborators replaced by doubles.

## The classic failure: tests pass, production breaks

```typescript run
// Real API changed to return cents, the mock still returns dollars.
const realRate = async () => ({ cents: 1250 });
const mockRate = async () => ({ dollars: 12.5 }); // stale
async function price(get: () => Promise<any>) { return get().then((r) => r.dollars * 2); }
console.log("unit test with mock:", await price(mockRate));
console.log("production:", String(await price(realRate)));
```

A mock encodes your *belief* about a dependency. When the belief is wrong, the test proves nothing.

## Catalogue of misuse

| Smell | Consequence | Better |
|---|---|---|
| Mock everything | Test mirrors implementation; refactors break it | Use real objects inside the boundary |
| Mock the SUT | You tested the mock | Do not |
| Mock a value object | Pointless setup | Construct the real one |
| Mock third-party types | Encodes guesses about their API | Wrap it with your own adapter; test that with an integration test |
| Mock returns mock returns mock | Train wreck, Demeter violation | Redesign |
| `verify` every call | Over-specification | Verify only required outcomes |
| Stubbing then asserting the stub | Tautology | Assert real behaviour |
| Shared mock in `beforeAll` | Order dependence | Fresh per test |

**"Don't mock what you don't own"** comes from Freeman and Pryce. Write a thin adapter in your domain's language, mock *that* in unit tests, and integration-test the adapter against the real service or a container or a recorded fake (WireMock, MSW).

## The tautological test

```typescript run
const repo = { find: (_id: number) => ({ name: "Ann" }) };
const service = { getName: (id: number) => repo.find(id).name };
// Passes forever, whatever business rule you add or break in repo.
console.log(service.getName(1) === "Ann" ? "PASS (proves almost nothing)" : "FAIL");
```

## A diagnostic metric

Count mock setup lines against assertion lines. If setup dwarfs the test, the SUT has too many collaborators or the test is at the wrong level.

## Exercise: mock ratio lint

Print test names where mock calls exceed three, or where there is no assertion.

```typescript exercise id=lint
const src: Record<string, string> = {
  good: "const x = make(); expect(x).toBe(1);",
  heavy: "mock(a); mock(b); mock(c); mock(d); expect(r).toBe(1);",
  empty: "mock(a); run();",
};
console.log("TODO");
```

```text expect id=lint
heavy
empty
```

```typescript solution id=lint
const src: Record<string, string> = {
  good: "const x = make(); expect(x).toBe(1);",
  heavy: "mock(a); mock(b); mock(c); mock(d); expect(r).toBe(1);",
  empty: "mock(a); run();",
};
for (const [name, body] of Object.entries(src)) {
  const mocks = (body.match(/mock\(/g) ?? []).length;
  if (mocks > 3 || !body.includes("expect(")) console.log(name);
}
```

## Interview check

**Q: What is wrong with mocking everything?**
> Tests couple to call structure, break on refactor, and miss integration faults. They verify your assumptions rather than behaviour.

**Q: Explain "don't mock what you don't own".**
> You cannot be sure of third-party behaviour and cannot change its API. Wrap it, mock the wrapper, integration-test the wrapper.

**Q: A test with 40 lines of mocks?**
> A design signal: too many collaborators. Split responsibilities or test at a higher level.

**Q: How do you keep mocks honest?**
> Typed doubles, contract tests, autospec, recorded responses and some real integration tests.

**Q: Should you mock the database?**
> For domain logic, a fake or pure code is fine. For queries, test against the real engine in a container, since SQL behaviour is the risk.
