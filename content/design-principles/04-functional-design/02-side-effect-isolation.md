---
title: Side-effect isolation and the functional core
description: Push I/O, time and randomness to the edges; keep decisions in a pure core that returns data describing what to do.
minutes: 14
objectives:
  - Structure code as functional core, imperative shell
  - Inject time and randomness so logic is deterministic
  - Return effects as data and interpret them at the edge
---

## Explain it like I'm 10

Programs must do messy things like read files, call servers, check the time and roll random numbers. The trick is to keep those at the edges and keep the decision-making in the middle pure and easy to test.

**Picture it:** a restaurant. The chef (core) decides what dish to cook from an order slip. The waiter (shell) takes orders from customers and carries plates. Testing the chef is easy: hand over a slip, see what dish they say. You do not need real customers.

**Tiny example:** "email users who have not logged in for over 7 days" is hard to test if the code reads the real clock and sends the email itself. If `now` is passed in, a test simply hands it "day 30". The core then returns a plan as plain data, like "email a@x.io with the inactive-30d template", and the shell actually sends it.

**Words to know:**
- **Functional core, imperative shell**: pure logic in the middle, effects on the outside.
- **I/O**: input and output, like network, disk or screen.
- **Non-deterministic**: may give different results each run, like time or randomness.
- **Inject**: pass a dependency in rather than reaching for it.
- **Command data**: a returned description of an effect to perform.

## Functional core, imperative shell

Gary Bernhardt's "Boundaries" talk (2012) named the pattern: a **pure core** holds every decision,
and a **thin shell** does the I/O and calls the core. The shell has few paths (integration-test it
once); the core has many paths (unit-test it exhaustively, no mocks). Hexagonal architecture
(ports and adapters) is the same idea at the service level.

```text
   ┌──────────── imperative shell ────────────┐
   │ read HTTP/DB/clock ─▶ core(data) ─▶ data │
   │          ▲                        │      │
   │          └──── perform effects ◀──┘      │
   └──────────────────────────────────────────┘
```

```typescript run
// Hidden effects: impossible to test without faking Date and the network
function sendReminderTangled(user: { email: string; lastLogin: number }, send: (to: string) => void) {
  if (Date.now() - user.lastLogin > 7 * 864e5) send(user.email);
}

// Core: pure, takes `now` as data, returns a decision (an effect description)
type Effect = { kind: "email"; to: string; template: string } | { kind: "none" };
function decideReminder(user: { email: string; lastLogin: number }, now: number): Effect {
  const days = Math.floor((now - user.lastLogin) / 864e5);
  return days > 7 ? { kind: "email", to: user.email, template: `inactive-${days}d` } : { kind: "none" };
}

// Shell: performs effects
function runShell(effects: Effect[], outbox: string[]) {
  for (const e of effects) if (e.kind === "email") outbox.push(`${e.to}:${e.template}`);
}

const NOW = 30 * 864e5;
const users = [{ email: "a@x.io", lastLogin: 0 }, { email: "b@x.io", lastLogin: 28 * 864e5 }];
const effects = users.map((u) => decideReminder(u, NOW));
console.log(effects);
const outbox: string[] = [];
runShell(effects, outbox);
console.log(outbox);
```

Redux follows the same split: reducers are the pure core; middleware (thunks, sagas, RTK Query) is
the shell. `redux-saga`'s `call(fn, arg)` returns an effect **description** that the middleware
executes, which is why sagas are testable by comparing yielded objects.

## Inject what varies non-deterministically

Clock, randomness, IDs and environment are hidden inputs. Make them parameters:

```typescript run
function mulberry32(seed: number) {   // tiny seeded PRNG for deterministic tests
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = <T,>(xs: T[], rand: () => number) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
console.log(shuffle([1, 2, 3, 4, 5], mulberry32(42)).join() === shuffle([1, 2, 3, 4, 5], mulberry32(42)).join());
```

## Exercise: extract the core of a checkout

Write pure `planCheckout(cart, stock)` returning effects: for each line, if `stock[sku] >= qty` emit
`{ kind: "reserve", sku, qty }`, else `{ kind: "notify", sku }`. If any line is short, also append
`{ kind: "abort" }` at the end. The shell (given) prints them.

```typescript exercise id=functional-core
type Effect = { kind: "reserve"; sku: string; qty: number } | { kind: "notify"; sku: string } | { kind: "abort" };

function planCheckout(cart: { sku: string; qty: number }[], stock: Record<string, number>): Effect[] {
  return []; // TODO
}

function shell(effects: Effect[]) {
  for (const e of effects) console.log(e.kind === "reserve" ? `reserve ${e.sku} x${e.qty}` : e.kind === "notify" ? `notify ${e.sku}` : "abort");
}

shell(planCheckout([{ sku: "A", qty: 2 }, { sku: "B", qty: 1 }], { A: 5, B: 1 }));
console.log("--");
shell(planCheckout([{ sku: "A", qty: 9 }, { sku: "B", qty: 1 }], { A: 5, B: 1 }));
```

```text expect id=functional-core
reserve A x2
reserve B x1
--
notify A
reserve B x1
abort
```

```typescript solution id=functional-core
type Effect = { kind: "reserve"; sku: string; qty: number } | { kind: "notify"; sku: string } | { kind: "abort" };

function planCheckout(cart: { sku: string; qty: number }[], stock: Record<string, number>): Effect[] {
  const effects: Effect[] = cart.map((l) =>
    (stock[l.sku] ?? 0) >= l.qty ? { kind: "reserve", sku: l.sku, qty: l.qty } : { kind: "notify", sku: l.sku });
  return effects.some((e) => e.kind === "notify") ? [...effects, { kind: "abort" }] : effects;
}

function shell(effects: Effect[]) {
  for (const e of effects) console.log(e.kind === "reserve" ? `reserve ${e.sku} x${e.qty}` : e.kind === "notify" ? `notify ${e.sku}` : "abort");
}

shell(planCheckout([{ sku: "A", qty: 2 }, { sku: "B", qty: 1 }], { A: 5, B: 1 }));
console.log("--");
shell(planCheckout([{ sku: "A", qty: 9 }, { sku: "B", qty: 1 }], { A: 5, B: 1 }));
```

## Interview check

**Q: What is "functional core, imperative shell"?**
> Keep all decision logic in pure functions that take data and return data (including descriptions of
> effects), and keep I/O in a thin outer layer that gathers inputs, calls the core and performs the
> resulting effects.

**Q: Why is returning effects as data useful?**
> The core can be tested by comparing plain objects, effects can be batched, logged, retried or
> reordered by the shell, and the same core can run with different shells (server, test, CLI).

**Q: Which hidden inputs most often make code non-deterministic?**
> The clock, random numbers, generated IDs, environment variables and global singletons; inject them.

**Q: How does Redux map onto this idea?**
> Reducers and selectors are the pure core; middleware (thunks, sagas, listeners, RTK Query) is the
> imperative shell. Sagas literally yield effect descriptions.

**Q: How does this relate to hexagonal architecture?**
> Hexagonal (ports and adapters) applies the same split at service scale: the domain defines ports,
> and adapters for HTTP, databases and queues sit outside and depend on it.
