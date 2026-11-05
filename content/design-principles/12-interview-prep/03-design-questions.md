---
title: Design questions
description: Open-ended LLD and front-end design prompts with model outlines, plus a timed practice routine.
minutes: 18
objectives:
  - Structure an answer to an unseen LLD prompt in five steps
  - Practise front-end flavoured design prompts (undo, feature flags, form engine)
  - Self-assess with a scoring rubric
---

## Explain it like I'm 10

Open-ended design questions ask you to sketch the classes for something like undo/redo or a feature-flag library. This lesson gives model outlines and a timed way to practise.

**Picture it:** an art class where the teacher says "design a treehouse" and gives you 40 minutes. A strong pupil first asks a few questions, sketches the main parts, picks a few clever tricks, checks what happens if more friends visit, and stops on time.

**Tiny example:** undo/redo for a drawing app: each action is a command with do and undo, kept on an undo stack; undoing moves it to a redo stack. A key-value store with transactions: "begin" opens a new layer of changes, "rollback" throws that layer away, and "commit" merges it down, which also works when transactions are nested.

**Words to know:**
- **Open-ended prompt**: a design question with many acceptable answers.
- **Rubric**: how interviewers score the design.
- **Undo / redo stack**: lists of commands that can be reversed or re-applied.
- **Feature flag**: a switch that turns a feature on or off without redeploying.
- **Schema-driven form**: a form built from a data description of its fields.
- **Nested transaction**: a transaction started inside another.

## The rubric interviewers use (roughly)

| Dimension | Strong signal |
|---|---|
| Requirements | asks clarifying questions, states assumptions, scopes out explicitly |
| Modelling | clear entities and responsibilities, good names, value objects where apt |
| Interfaces | small, intention-revealing APIs; dependency directions sensible |
| Patterns | chosen for a stated force; can say what they cost |
| Extensibility | walks through likely changes, each landing in one place |
| Correctness | edge cases, concurrency, failure modes |
| Communication | diagrams, thinks aloud, adapts to hints |

## Prompt 1: undo/redo for a drawing app

> **Outline**: commands (`AddShape`, `Move`, `Recolor`) with `execute`/`undo`, or snapshots
> (memento) over immutable state with structural sharing; an invoker with two stacks; merge
> consecutive drags into one command (coalescing); bounded history; collaborative editing needs
> operational transforms or CRDTs rather than local stacks.

## Prompt 2: feature-flag client SDK

> **Outline**: `FlagClient` facade (`isEnabled(key, ctx)`), evaluation **strategies** (percentage
> rollout by hashing user ID, allowlist, attribute rules) as a **chain**, a provider **adapter**
> (LaunchDarkly, Unleash, local JSON), **observer** for live updates (`onChange`), a default value on
> failure (fail safe), caching with a TTL, React integration via context and a `useFlag` hook with
> `useSyncExternalStore`.

```typescript run
// Deterministic percentage rollout: the same user always lands in the same bucket
function fnv1a(s: string) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
type Rule = (ctx: { userId: string; country: string }) => boolean | undefined;   // undefined = no opinion, pass on

const allowlist = (ids: string[]): Rule => (c) => (ids.includes(c.userId) ? true : undefined);
const blockCountry = (cc: string): Rule => (c) => (c.country === cc ? false : undefined);
const percentage = (flag: string, pct: number): Rule => (c) => fnv1a(`${flag}:${c.userId}`) % 100 < pct;

function evaluate(rules: Rule[], ctx: { userId: string; country: string }, fallback = false) {
  for (const r of rules) { const v = r(ctx); if (v !== undefined) return v; }
  return fallback;
}

const newCheckout = [allowlist(["qa-1"]), blockCountry("XX"), percentage("new-checkout", 30)];
const users = Array.from({ length: 1000 }, (_, i) => ({ userId: `u${i}`, country: "US" }));
const enabled = users.filter((u) => evaluate(newCheckout, u)).length;
console.log("qa-1:", evaluate(newCheckout, { userId: "qa-1", country: "XX" }), "| blocked:", evaluate(newCheckout, { userId: "u1", country: "XX" }));
console.log("rollout ~30%:", enabled >= 250 && enabled <= 350, "| stable:", evaluate(newCheckout, users[7]) === evaluate(newCheckout, users[7]));
```

## Prompt 3: a schema-driven form engine

> **Outline**: a field registry (**factory** from `type` to component), validation rules as composable
> functions (**strategy**/**chain**), form state as a reducer (**state machine**: pristine, dirty,
> submitting, submitted, error), field dependencies via **observer** (show `state` when
> `country === "US"`), a **visitor** over the schema tree to render, validate and serialise, and
> controlled vs uncontrolled inputs as an API decision.

## Prompt 4: an in-memory key-value store with transactions

> **Outline**: `get/set/delete` plus `begin/commit/rollback` with nesting; a stack of change maps
> (each transaction layer records writes and tombstones for deletes); reads walk the stack top-down;
> commit merges the top layer into the one below. This is a classic coding plus design question.

## Exercise: nested transactions

Implement `KV` with `get`, `set`, `del`, `begin`, `commit` and `rollback` (nested). `rollback` or
`commit` with no open transaction returns `"NO TRANSACTION"`; otherwise they return `"OK"`.

```typescript exercise id=kv-transactions
const TOMBSTONE = Symbol("deleted");

class KV {
  private base = new Map<string, string>();
  private layers: Map<string, string | typeof TOMBSTONE>[] = [];
  get(k: string): string | null { return this.base.get(k) ?? null; }   // TODO: consult layers
  set(k: string, v: string) { this.base.set(k, v); }                   // TODO
  del(k: string) { this.base.delete(k); }                              // TODO
  begin() { /* TODO */ }
  commit(): string { return "NO TRANSACTION"; }   // TODO
  rollback(): string { return "NO TRANSACTION"; } // TODO
}

const kv = new KV();
kv.set("a", "1");
kv.begin(); kv.set("a", "2"); kv.set("b", "x");
kv.begin(); kv.del("a");
console.log(kv.get("a"), kv.get("b"));
console.log(kv.rollback(), kv.get("a"));
console.log(kv.commit(), kv.get("a"), kv.get("b"));
console.log(kv.rollback());
kv.begin(); kv.set("c", "3"); kv.rollback();
console.log(kv.get("c"), kv.get("a"));
```

```text expect id=kv-transactions
null x
OK 2
OK 2 x
NO TRANSACTION
null 2
```

```typescript solution id=kv-transactions
const TOMBSTONE = Symbol("deleted");

class KV {
  private base = new Map<string, string>();
  private layers: Map<string, string | typeof TOMBSTONE>[] = [];
  get(k: string): string | null {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      if (this.layers[i].has(k)) { const v = this.layers[i].get(k)!; return v === TOMBSTONE ? null : v; }
    }
    return this.base.get(k) ?? null;
  }
  set(k: string, v: string) { const top = this.layers.at(-1); if (top) top.set(k, v); else this.base.set(k, v); }
  del(k: string) { const top = this.layers.at(-1); if (top) top.set(k, TOMBSTONE); else this.base.delete(k); }
  begin() { this.layers.push(new Map()); }
  commit(): string {
    const top = this.layers.pop();
    if (!top) return "NO TRANSACTION";
    const below = this.layers.at(-1);
    for (const [k, v] of top) {
      if (below) below.set(k, v);
      else if (v === TOMBSTONE) this.base.delete(k);
      else this.base.set(k, v);
    }
    return "OK";
  }
  rollback(): string { return this.layers.pop() ? "OK" : "NO TRANSACTION"; }
}

const kv = new KV();
kv.set("a", "1");
kv.begin(); kv.set("a", "2"); kv.set("b", "x");
kv.begin(); kv.del("a");
console.log(kv.get("a"), kv.get("b"));
console.log(kv.rollback(), kv.get("a"));
console.log(kv.commit(), kv.get("a"), kv.get("b"));
console.log(kv.rollback());
kv.begin(); kv.set("c", "3"); kv.rollback();
console.log(kv.get("c"), kv.get("a"));
```

## Timed practice routine

```text
Pick one: library management, movie ticket booking (seat locking!), chess, splitwise,
          snake and ladder, ATM (state), logging framework (chain + strategy), pub/sub queue.
 0-5   requirements and out-of-scope list
 5-10  entity diagram (ASCII is fine)
10-20  interfaces with signatures
20-35  code the core path + one pattern with a stated force
35-45  three extension questions, concurrency, failure handling
Then score yourself on the rubric above.
```

## Interview check

**Q: How do you start an LLD question you have never seen?**
> Clarify use cases and constraints, write down in-scope and out-of-scope, then list nouns (entities)
> and verbs (operations) before any code; confirm with the interviewer before going deep.

**Q: How do you avoid double-booking seats in a ticketing design?**
> Temporary seat holds with expiry (a state per seat: available, held, booked), atomic claim via a
> conditional update or lock, and idempotent confirmation; release holds on timeout.

**Q: How do percentage rollouts stay stable for a user?**
> Hash a stable key (flag name plus user ID) into buckets 0-99 and compare with the percentage; the same
> user always gets the same bucket, and raising the percentage only adds users.

**Q: What does a good extension walkthrough look like?**
> Name a realistic change, show the single class or registration that changes, and show that existing
> tests stay valid; admit where the design would need refactoring.

**Q: How much code should you write in an LLD round?**
> Enough to show the core flow and the key abstractions compiling in your head: interfaces, the main
> classes and one or two important methods. Breadth of design and reasoning matter more than complete
> code.
