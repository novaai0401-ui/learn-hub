---
title: Testing async and concurrent code
description: Controlling time and scheduling so races become deterministic tests.
minutes: 12
objectives:
  - Test rejected promises and retries correctly
  - Force an interleaving to reproduce a race
  - Know the stress and idempotency tools
---

## Explain it like I'm 10

Async code finishes later, and concurrent code has several things happening at once. Bugs appear when the order of events changes, called races, and they come and go at random. The fix in tests is to take control of time and order so the race happens the same way every run.

It is like two children writing on the same whiteboard. Each reads the number 5, adds 1, and writes 6. The right answer was 7, but one update was lost. In a test you make them take turns in exactly that bad order, so the bug shows every time.

Tiny example: you type "ca" then "cat" in a search box. The answer for "ca" arrives last and overwrites the answer for "cat". A test controls which reply arrives first and checks the screen shows "cat" results.

Words to know:
- Async: work that finishes later.
- Concurrency: several tasks in progress at the same time.
- Race condition: a bug that depends on which task happens first.
- Deterministic: always the same result for the same steps.
- Lost update: one change overwriting another.
- Stale response: an old reply arriving after a newer one.
- Idempotency: doing something twice has the same effect as once.

## Three rules

1. **Await the assertion.** `await expect(p).rejects.toThrow()`. Without `await` the test ends first.
2. **Control the scheduler.** Time through an injected clock or fake timers, ordering through deferred promises you resolve by hand.
3. **Wait for conditions, never durations.** `vi.waitFor` or `findBy*`, with a bound.

## Make the race deterministic

A race fails rarely because the bad interleaving is rare. Do not loop and hope: hold each operation at its interesting point with a deferred, then release in the order you want.

```typescript run
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
// Lost update: read, await something, write back.
function account(gate: () => Promise<void>) {
  let balance = 100;
  return {
    get: () => balance,
    async withdraw(n: number) { const seen = balance; await gate(); balance = seen - n; },
  };
}
const gates = [deferred<void>(), deferred<void>()];
let i = 0;
const acct = account(() => gates[i++].promise);
const a = acct.withdraw(30), b = acct.withdraw(30);  // both have read 100
gates[0].resolve(); await a;
gates[1].resolve(); await b;
console.log("balance", acct.get(), acct.get() === 40 ? "correct" : "lost update");
```

Both withdrawals read 100, so one is lost and the balance is 70. The test now fails every run, not one in a thousand.

## Stale responses in a UI

Type "a", then "ab". The "a" response arrives last and overwrites the newer result. Test it by resolving the deferreds out of order and asserting the latest wins. This one is worth knowing for front-end rounds.

## When you cannot control the scheduler

| Tool | Use |
|---|---|
| Repeat under load | `vitest --repeats`, Playwright `--repeat-each`, limited CPU |
| ThreadSanitizer, Go `-race` | Data races in native and Go code |
| jcstress | JVM concurrency outcomes |
| Awaitility | Bounded condition waits in Java |
| Two real database connections | Isolation level and locking bugs |

Fakes cannot show isolation bugs. Test `SELECT ... FOR UPDATE` or a unique constraint with two real concurrent transactions.

## Idempotency

For a retried message, assert that the state after two deliveries equals the state after one.

## Exercise: fix the lost update

Serialise withdrawals with a promise chain so the balance ends at 40.

```typescript exercise id=mutex
let balance = 100;
const tick = () => Promise.resolve();
async function withdraw(n: number) {
  const seen = balance;
  await tick();
  balance = seen - n;
}
let chain: Promise<void> = Promise.resolve();
// TODO: make safe() run withdrawals one at a time, using chain
const safe = (n: number) => withdraw(n);
await Promise.all([safe(30), safe(30)]);
console.log(balance);
```

```text expect id=mutex
40
```

```typescript solution id=mutex
let balance = 100;
const tick = () => Promise.resolve();
async function withdraw(n: number) {
  const seen = balance;
  await tick();
  balance = seen - n;
}
let chain: Promise<void> = Promise.resolve();
const safe = (n: number) => (chain = chain.then(() => withdraw(n)));
await Promise.all([safe(30), safe(30)]);
console.log(balance);
```

## Interview check

**Q: How do you test a race condition reliably?**
> Control the interleaving with deferreds or latches so the bad order happens every run, then assert the invariant.

**Q: How do you test that an async function rejects?**
> Await a rejection matcher. An unawaited one passes vacuously.

**Q: How do you test retry back-off without waiting?**
> Fake timers or an injected clock, advancing virtual time.

**Q: Can an in-memory fake reveal a transaction isolation bug?**
> No. Use the real engine with two concurrent connections.

**Q: How do you test idempotency?**
> Deliver the same message twice and assert the state equals one delivery.
