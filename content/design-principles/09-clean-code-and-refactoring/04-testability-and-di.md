---
title: Testability, seams and test doubles
description: Design for testing by injecting time, I/O and randomness; know dummies, stubs, spies, mocks and fakes, and when mocking becomes a smell.
minutes: 14
objectives:
  - Identify what makes code hard to test and add seams
  - Hand-write stubs, spies and fakes without a framework
  - Avoid over-mocking and testing implementation details
---

## Explain it like I'm 10

Testable code is code you can check automatically without real servers, real clocks or luck. You get there by passing in time, data access and randomness so tests can supply their own.

**Picture it:** a practice fire drill uses a pretend alarm, not a real fire. To test a smoke detector, you use test spray, not a real blaze. The places where you can swap in pretend parts are called seams.

**Tiny example:** a job that emails "We miss you" to users inactive for 30 days. If it reads the real clock, a real database and a real mailer, the test is slow and its answer changes every day. If all three are passed in, the test hands it a fixed date, a stub list of two users and a spy mailer, then checks that exactly those two emails were "sent".

Test doubles come in kinds: a dummy just fills a slot, a stub returns set answers, a spy records calls, a mock checks it was called the right way, and a fake is a simple working version, like an in-memory database.

**Words to know:**
- **Seam**: a place where behaviour can be swapped without editing code.
- **Test double**: any stand-in used in tests.
- **Dummy / stub / spy / mock / fake**: the five kinds named above.
- **Test pyramid**: many fast unit tests, fewer integration tests, few end-to-end tests.
- **Over-mocking**: tests so tied to internals that they break on harmless changes.

## What makes code hard to test

- `new` of collaborators inside methods (no seam)
- hidden inputs: `Date.now()`, `Math.random()`, environment variables, globals, singletons
- I/O mixed into logic (fetch, DB, filesystem)
- huge functions with many paths
- static/module-level state that persists between tests

Every fix is the same move: **make the dependency explicit** (DIP plus DI) or push the effect to the
edge (functional core).

## Test doubles (Gerard Meszaros, xUnit Test Patterns)

| Double | Purpose |
|---|---|
| Dummy | Fills a parameter; never used |
| Stub | Returns canned answers (state verification) |
| Spy | A stub that also records calls for later assertions |
| Mock | Pre-programmed with expectations; verifies interactions (behaviour verification) |
| Fake | A working, simplified implementation (in-memory repository, fake clock) |

```typescript run
interface Mailer { send(to: string, body: string): Promise<void> }
interface Clock { now(): Date }
interface UserRepo { findInactiveSince(d: Date): Promise<{ email: string }[]> }

class ReengagementJob {
  constructor(private repo: UserRepo, private mailer: Mailer, private clock: Clock) {}
  async run() {
    const cutoff = new Date(this.clock.now().getTime() - 30 * 864e5);
    const users = await this.repo.findInactiveSince(cutoff);
    for (const u of users) await this.mailer.send(u.email, "We miss you");
    return users.length;
  }
}

// Fake clock, stub repo, spy mailer: no framework needed
const fixedClock: Clock = { now: () => new Date("2024-03-31T00:00:00Z") };
let askedFor = "";
const stubRepo: UserRepo = { async findInactiveSince(d) { askedFor = d.toISOString().slice(0, 10); return [{ email: "a@x.io" }, { email: "b@x.io" }]; } };
const sent: string[] = [];
const spyMailer: Mailer = { async send(to) { sent.push(to); } };

const n = await new ReengagementJob(stubRepo, spyMailer, fixedClock).run();
console.log(n, askedFor, sent);
```

## The test pyramid and its critics

The classic pyramid (Mike Cohn): many unit tests, fewer integration, few end-to-end. Kent C. Dodds'
"testing trophy" for front ends weights **integration tests** most (render a component with real
children and a fake network, assert on what the user sees), with static analysis (TypeScript,
ESLint) as the base. React Testing Library's guiding principle: "The more your tests resemble the way
your software is used, the more confidence they can give you." MSW intercepts at the network layer, a
fake at the boundary rather than mocks of your own modules.

## When mocking is a smell

- You mock **types you don't own** (axios, fetch) directly: wrap them in your adapter and fake that.
- Tests assert call order and internal method calls: they break on every refactor (testing
  implementation, not behaviour).
- You need `jest.mock` of five modules to test one function: the function has too many dependencies.
- "Mockist" vs "classicist" (Fowler, "Mocks Aren't Stubs"): classicists prefer real objects and fakes,
  verifying state; mockists verify interactions. Most senior teams use mocks sparingly at
  architectural boundaries.

## Exercise: write a fake repository

Implement `InMemoryTodoRepo` satisfying `TodoRepo` (`add` assigns incremental ids starting at 1,
`byStatus(done)` filters, `markDone(id)` returns `false` for unknown ids). Then test `completeAll`.

```typescript exercise id=fake-repo
type Todo = { id: number; title: string; done: boolean };
interface TodoRepo { add(title: string): Todo; byStatus(done: boolean): Todo[]; markDone(id: number): boolean }

class InMemoryTodoRepo implements TodoRepo {
  // TODO
  add(title: string): Todo { return { id: 0, title, done: false }; }
  byStatus(done: boolean): Todo[] { return []; }
  markDone(id: number): boolean { return false; }
}

function completeAll(repo: TodoRepo) {
  const open = repo.byStatus(false);
  for (const t of open) repo.markDone(t.id);
  return open.length;
}

const repo = new InMemoryTodoRepo();
repo.add("a"); repo.add("b"); const c = repo.add("c");
repo.markDone(c.id);
console.log(c.id, repo.byStatus(false).length, repo.markDone(99));
console.log(completeAll(repo), repo.byStatus(true).map((t) => t.title).join());
```

```text expect id=fake-repo
3 2 false
2 a,b,c
```

```typescript solution id=fake-repo
type Todo = { id: number; title: string; done: boolean };
interface TodoRepo { add(title: string): Todo; byStatus(done: boolean): Todo[]; markDone(id: number): boolean }

class InMemoryTodoRepo implements TodoRepo {
  private rows = new Map<number, Todo>();
  private nextId = 1;
  add(title: string): Todo { const t = { id: this.nextId++, title, done: false }; this.rows.set(t.id, t); return { ...t }; }
  byStatus(done: boolean): Todo[] { return [...this.rows.values()].filter((t) => t.done === done).map((t) => ({ ...t })); }
  markDone(id: number): boolean { const t = this.rows.get(id); if (!t) return false; t.done = true; return true; }
}

function completeAll(repo: TodoRepo) {
  const open = repo.byStatus(false);
  for (const t of open) repo.markDone(t.id);
  return open.length;
}

const repo = new InMemoryTodoRepo();
repo.add("a"); repo.add("b"); const c = repo.add("c");
repo.markDone(c.id);
console.log(c.id, repo.byStatus(false).length, repo.markDone(99));
console.log(completeAll(repo), repo.byStatus(true).map((t) => t.title).join());
```

## Interview check

**Q: Stub vs mock vs fake vs spy?**
> A stub returns canned data; a spy also records calls; a mock carries expectations and verifies
> interactions; a fake is a lightweight working implementation (in-memory DB, fake clock).

**Q: What is a seam?**
> Feathers' term for a place where you can change behaviour without editing the code there: an injected
> dependency, a function parameter, a module boundary or a configuration point.

**Q: Why should you not mock types you do not own?**
> Your mock encodes assumptions about a third-party API that may be wrong or change. Wrap the library in
> your own adapter, fake the adapter in unit tests and cover the adapter with integration tests.

**Q: How do you test code that depends on the current time?**
> Inject a clock (or `now` parameter) and pass a fixed one in tests; fake timers
> (`vi.useFakeTimers`, `jest.useFakeTimers`) for timer-driven code.

**Q: What is the testing trophy and why do front-end teams like it?**
> Kent C. Dodds' model weighting integration tests most, on a base of static analysis: component tests
> with real children and a faked network give the best confidence per cost and survive refactors.
