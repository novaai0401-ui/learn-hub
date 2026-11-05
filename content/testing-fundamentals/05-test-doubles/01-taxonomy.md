---
title: The five test doubles
description: "Meszaros's taxonomy: dummy, fake, stub, spy and mock, with state versus behaviour verification."
minutes: 11
objectives:
  - Define the five doubles
  - Separate state and behaviour verification
  - Map tool APIs onto the taxonomy
---

## Explain it like I'm 10

A test double is a stand-in for a real part of the system during a test, like using a pretend payment service. There are five kinds, named by Gerard Meszaros: dummy, stub, spy, mock and fake. Each does a slightly different job.

It is like a film set. A dummy is a cardboard person who just stands there. A stub actor says one fixed line. A spy remembers everything said to them. A mock knows exactly what should be said and complains if it is wrong. A fake is a cheaper real-working version, like a toy kitchen that actually heats.

Tiny example: testing a shop's checkout, a stub card service always says "approved"; a spy also records it was charged 50; a fake keeps balances in a simple list instead of a bank.

Words to know:
- Test double: anything that stands in for a real part in a test.
- Dummy: passed in but never used.
- Stub: returns prepared answers.
- Spy: records how it was called.
- Mock: has expectations and fails if they are not met.
- Fake: a simple working version, like an in-memory database.
- State verification: checking results after the action.
- Behaviour verification: checking which calls were made.

## Why doubles exist

A dependency may be slow, non-deterministic, costly, or hard to put into an error state. A **test double** (Gerard Meszaros's term from *xUnit Test Patterns*, after stunt doubles) stands in for it.

| Double | Purpose | Verifies? |
|---|---|---|
| Dummy | Fills a parameter, never used | No |
| Stub | Returns canned answers (indirect *input*) | No |
| Spy | Records calls, asserted afterwards (indirect *output*) | By you, after |
| Mock | Pre-programmed with expectations, fails on mismatch | Itself |
| Fake | A working light implementation (in-memory repo) | No |

"Mock" in everyday speech covers them all, and `jest.fn()` can act as stub or spy. Know the precise meaning anyway.

```typescript run
interface Mailer { send(to: string, body: string): void }
interface Clock { now(): number }
class Reminders {
  constructor(private mail: Mailer, private clock: Clock) {}
  run(due: { who: string; at: number }[]) {
    for (const d of due) if (d.at <= this.clock.now()) this.mail.send(d.who, "reminder");
  }
}
const stubClock: Clock = { now: () => 100 };            // stub: feeds input
const sent: string[] = [];
const spyMailer: Mailer = { send: (to) => { sent.push(to); } }; // spy: records output
new Reminders(spyMailer, stubClock).run([{ who: "a", at: 50 }, { who: "b", at: 200 }]);
console.log(sent);
```

## State versus behaviour verification

**State verification** asserts results after acting: `repo.find(1).status == "paid"`. **Behaviour verification** asserts interactions: `gateway.charge` was called once. Fowler's "Mocks Aren't Stubs" draws this line. State survives refactoring better. Use behaviour verification when the interaction *is* the outcome, like sending an email.

Rule of thumb (Khorikov): stub incoming queries, and mock outgoing commands to systems you do not own. Never assert on stubs.

## Fakes must stay honest

An in-memory repo can drift from the real database: no unique constraints, no transactions. Run the *same* contract test suite against both.

```typescript run
interface Repo { add(k: string): void; has(k: string): boolean }
class FakeRepo implements Repo {
  private s = new Set<string>();
  add(k: string) { if (this.s.has(k)) throw new Error("unique"); this.s.add(k); }
  has(k: string) { return this.s.has(k); }
}
function contract(make: () => Repo) {
  const r = make(); r.add("x");
  let dup = false; try { r.add("x"); } catch { dup = true; }
  console.log("has:", r.has("x"), "rejects duplicates:", dup);
}
contract(() => new FakeRepo()); // the same call would run against the real repo
```

## Exercise: name the double

Print the type for each description.

```typescript exercise id=which
const list = [
  { d: "returns a fixed exchange rate", t: "" },
  { d: "in-memory SQL-like store", t: "" },
  { d: "records calls for later assertion", t: "" },
  { d: "fails itself on an unexpected call", t: "" },
  { d: "unused null parameter", t: "" },
];
console.log(list.map((x) => x.t || "TODO").join(" "));
```

```text expect id=which
stub fake spy mock dummy
```

```typescript solution id=which
const list = [
  { d: "returns a fixed exchange rate", t: "stub" },
  { d: "in-memory SQL-like store", t: "fake" },
  { d: "records calls for later assertion", t: "spy" },
  { d: "fails itself on an unexpected call", t: "mock" },
  { d: "unused null parameter", t: "dummy" },
];
console.log(list.map((x) => x.t || "TODO").join(" "));
```

## Interview check

**Q: Mock versus stub?**
> A stub supplies input and is not asserted on. A mock holds expectations about calls and verifies them.

**Q: Spy versus mock?**
> A spy records and you assert after, following AAA. A classic mock sets expectations up front. Mechanically they are similar.

**Q: When is a fake better than a mock?**
> When many tests need realistic behaviour, such as a repository. It avoids scripting and reduces implementation coupling.

**Q: When is behaviour verification right?**
> For outgoing side effects across a boundary you do not own, where the call is the requirement.

**Q: Risk of fakes?**
> Drift. Share contract tests between fake and real.
