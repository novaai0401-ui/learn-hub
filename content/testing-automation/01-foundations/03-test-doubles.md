---
title: Test doubles - stubs, spies, mocks and fakes
description: The vocabulary, a spy built from scratch, and where mocking goes wrong.
minutes: 13
objectives:
  - Distinguish dummy, stub, spy, mock and fake
  - Build a spy with call recording
  - Mock only at boundaries you own or cannot control
---

## Explain it like I'm 10

A test double is a stand-in for a real part of your app during a test, like a pretend payment service. Stubs return set answers, spies record calls, mocks check calls were made as expected, and fakes are simple working copies. Used too much, they make tests that pass while the real app is broken.

It is like a stunt double in a film. They stand in for the star in risky scenes. But if every scene uses a double, you never see whether the real star can act.

Tiny example: a spy wraps sendEmail. The code calls it once with "welcome". The spy records one call with "welcome", so the test can check it. But if you mock every part of your own code, the test only proves your code calls your mocks. For your own parts, a fake, like a little in-memory list of users, is usually better.

Words to know:
- Test double: any stand-in used in a test.
- Stub: returns prepared answers.
- Spy: records how it was called.
- Mock: a double with expectations that are checked.
- Fake: a light working version, like an in-memory store.
- Over-mocking: replacing so much that the test no longer tests real code.

## The vocabulary (Gerard Meszaros)

| Double | What it does | Assert on |
|---|---|---|
| Dummy | Fills a parameter, never used | Nothing |
| Stub | Returns canned answers | The result of the code under test |
| Spy | Records calls, may call through | The calls, afterwards |
| Mock | Pre-programmed with expectations | Verified interactions |
| Fake | Working lightweight version, such as an in-memory repo | State |

In everyday speech `vi.fn()`, `jest.fn()` and Mockito's `mock()` are all called "mocks", yet they are used as stubs or spies.
Knowing the difference matters when an interviewer asks about state verification versus interaction verification.

## A spy from scratch

```ts run
function fn<A extends unknown[], R>(impl?: (...a: A) => R) {
  const spy = (...args: A) => {
    spy.mock.calls.push(args);
    return impl?.(...args);
  };
  spy.mock = { calls: [] as A[] };
  return spy;
}
const send = fn((to: string) => `sent to ${to}`);
console.log(send("ada"));
send("lin");
console.log(send.mock.calls.length);
console.log(JSON.stringify(send.mock.calls));
```

The real thing:

```ts
import { vi, expect, test } from "vitest";

test("notifies once", () => {
  const send = vi.fn().mockResolvedValue({ ok: true });
  // ...
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("ada@example.com");
});
```

## Where mocking goes wrong

Mock too much and the test only proves that your code calls your mock. The classic failure is a green suite and a broken
product, because a dependency changed and the mock did not.

Rules that hold up:

* **Mock at boundaries** you do not control: network, clock, randomness, payment gateways.
* **Prefer fakes to interaction mocks** for your own collaborators. A fake keeps working through refactors.
* **Assert outcomes**, and use `toHaveBeenCalledWith` only when the call *is* the behaviour (an email is sent).
* **Do not mock what you do not own** directly. Wrap it in a thin adapter, mock the adapter, and integration-test the adapter.

Dependency injection makes all of this easy, because the seam is a parameter, not a module-mocking trick.

```ts run
type Repo = { save(u: string): void; all(): string[] };
const fakeRepo = (): Repo => {
  const rows: string[] = [];
  return { save: (u) => void rows.push(u), all: () => [...rows] };
};
function register(repo: Repo, name: string) {
  if (repo.all().includes(name)) throw new Error("duplicate");
  repo.save(name);
}
const repo = fakeRepo();
register(repo, "ada");
try { register(repo, "ada"); } catch (e) { console.log((e as Error).message); }
console.log(repo.all());
```

## Exercise: fix the failing test

The stub is shared between tests, so the second test sees the first test's calls and fails. Create a fresh spy inside each
test (the function `check` runs a test body) so both print PASS.

```ts exercise id=leak
const calls: string[] = [];
const spy = (x: string) => void calls.push(x);

function check(name: string, ok: boolean) { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); }

spy("one");
check("first", calls.length === 1);
spy("two");
check("second", calls.length === 1);
```

```text expect id=leak
PASS first
PASS second
```

```ts solution id=leak
function makeSpy() {
  const calls: string[] = [];
  return { calls, spy: (x: string) => void calls.push(x) };
}
function check(name: string, ok: boolean) { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); }

const a = makeSpy();
a.spy("one");
check("first", a.calls.length === 1);
const b = makeSpy();
b.spy("two");
check("second", b.calls.length === 1);
```

## Interview check

**Q: Stub versus mock?**
> A stub supplies indirect inputs, and you assert on the result. A mock verifies indirect outputs: the interaction is the assertion. A stub supports state verification, a mock supports behaviour verification.

**Q: When is a fake better than a mock?**
> When the collaborator is your own and has semantics, such as a repository or a queue. A fake survives refactors and lets you assert on state. The risk is drift from the real thing, so run one shared contract test against both.

**Q: Why not mock everything for speed?**
> You lose fidelity. Tests encode your assumptions about collaborators, so they stay green when those assumptions break. They also pin the internal call structure, so refactoring breaks them.

**Q: What does "don't mock what you don't own" mean?**
> Your mock of a third-party API is a guess. Write a thin adapter in your own terms, mock that, and cover the adapter with a small integration test or contract test.

**Q: How do you test code that uses the current time?**
> Inject a clock, or use fake timers such as `vi.useFakeTimers` and `vi.setSystemTime`. Never assert on real time.
