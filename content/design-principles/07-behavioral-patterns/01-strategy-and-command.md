---
title: Strategy and command
description: Strategy swaps an algorithm behind one interface; command turns a request into an object you can queue, log and undo.
minutes: 14
objectives:
  - Replace conditionals with injected strategies
  - Build a command stack with undo and redo
  - Explain how Redux actions relate to the command pattern
---

## Explain it like I'm 10

Behavioural patterns are about how objects work together. Strategy lets you swap one way of doing something for another. Command wraps a request into an object so it can be saved, queued or undone.

**Picture it:** strategy: getting to school by bike, bus or walking; the goal is the same, the method swaps. Command: a restaurant order slip. Once the order is written down, it can wait in a queue, be handed to any cook, be counted at the end of the night, or be cancelled.

**Tiny example:** a checkout accepts a payment strategy: card, bank or crypto, each with the same `fee(amount)`, so it can pick the cheapest. Sorting a product list by price, rating or name is the same idea. In a drawing app, "draw line" is a command object with `do` and `undo`; a list of them gives you undo history, and a macro is a command that runs several commands.

**Words to know:**
- **Behavioural pattern**: a pattern about communication between objects.
- **Strategy**: interchangeable algorithms behind one interface.
- **Command**: a request turned into an object.
- **Invoker**: the thing that runs commands.
- **Undo stack**: a list of executed commands that can be reversed.
- **Macro command**: a command made of other commands.

## Strategy

Intent: define a family of algorithms, encapsulate each, and make them interchangeable. The
**context** holds a strategy and delegates; the client chooses which.

```typescript run
type Item = { name: string; price: number; rating: number };
type SortStrategy = (a: Item, b: Item) => number;

const byPrice: SortStrategy = (a, b) => a.price - b.price;
const byRating: SortStrategy = (a, b) => b.rating - a.rating;
const byName: SortStrategy = (a, b) => a.name.localeCompare(b.name);

class ProductList {
  constructor(private items: Item[], private strategy: SortStrategy = byName) {}
  setStrategy(s: SortStrategy) { this.strategy = s; }
  view() { return [...this.items].sort(this.strategy).map((i) => i.name).join(","); }
}

const list = new ProductList([
  { name: "mouse", price: 25, rating: 4.1 }, { name: "keyboard", price: 80, rating: 4.7 }, { name: "cable", price: 5, rating: 3.9 },
]);
console.log(list.view());
list.setStrategy(byPrice); console.log(list.view());
list.setStrategy(byRating); console.log(list.view());
```

In TypeScript a strategy is usually just a function (`Array.prototype.sort(compareFn)` is the
canonical example). Use an interface/class when the strategy has several related methods or its own
configuration (a `PaymentStrategy` with `authorize`, `capture`, `refund`). Passport.js
authentication strategies and webpack's `optimization.splitChunks` heuristics are real examples.

## Command

Intent: encapsulate a request as an object, so you can **parameterise, queue, log, and undo** it.
Roles: command (`execute`/`undo`), receiver (does the work), invoker (triggers and keeps history).

```typescript run
interface Command { execute(): void; undo(): void; label: string }

class TextDoc { text = ""; }   // receiver

const insert = (doc: TextDoc, s: string): Command => ({
  label: `insert "${s}"`,
  execute() { doc.text += s; },
  undo() { doc.text = doc.text.slice(0, -s.length); },
});
const upper = (doc: TextDoc): Command => {
  let before = "";
  return { label: "upper", execute() { before = doc.text; doc.text = doc.text.toUpperCase(); }, undo() { doc.text = before; } };
};

class Editor {   // invoker
  private done: Command[] = [];
  private undone: Command[] = [];
  run(c: Command) { c.execute(); this.done.push(c); this.undone = []; }   // new action clears redo
  undo() { const c = this.done.pop(); if (c) { c.undo(); this.undone.push(c); } }
  redo() { const c = this.undone.pop(); if (c) { c.execute(); this.done.push(c); } }
  history() { return this.done.map((c) => c.label); }
}

const doc = new TextDoc(), ed = new Editor();
ed.run(insert(doc, "hello")); ed.run(insert(doc, " world")); ed.run(upper(doc));
console.log(doc.text);
ed.undo(); console.log(doc.text);
ed.undo(); console.log(doc.text);
ed.redo(); console.log(doc.text, ed.history());
```

**Redux actions** are command-like: serialisable objects describing intent, dispatched to an
invoker (the store), loggable and replayable (time-travel debugging). Undo in Redux is usually done
via state snapshots (memento) rather than inverse operations. CQRS "commands" and job queues are the
distributed versions.

## Exercise: payment strategies

Implement `card` (fee 2.9% + 0.30), `bank` (flat 1.00) and `crypto` (1% with a minimum of 2.00)
as strategies with `fee(amount)`. `checkout` prints the cheapest method for each amount; fees
rounded to 2 decimals.

```typescript exercise id=payment-strategy
interface PaymentStrategy { name: string; fee(amount: number): number }

const card: PaymentStrategy = { name: "card", fee: () => 0 };   // TODO
const bank: PaymentStrategy = { name: "bank", fee: () => 0 };   // TODO
const crypto: PaymentStrategy = { name: "crypto", fee: () => 0 }; // TODO

function cheapest(amount: number, methods: PaymentStrategy[]) {
  const r = (n: number) => Math.round(n * 100) / 100;
  const best = methods.reduce((a, b) => (r(b.fee(amount)) < r(a.fee(amount)) ? b : a));
  return `${amount}: ${best.name} ${r(best.fee(amount)).toFixed(2)}`;
}

for (const amt of [10, 100, 500]) console.log(cheapest(amt, [card, bank, crypto]));
```

```text expect id=payment-strategy
10: card 0.59
100: bank 1.00
500: bank 1.00
```

```typescript solution id=payment-strategy
interface PaymentStrategy { name: string; fee(amount: number): number }

const card: PaymentStrategy = { name: "card", fee: (a) => a * 0.029 + 0.3 };
const bank: PaymentStrategy = { name: "bank", fee: () => 1 };
const crypto: PaymentStrategy = { name: "crypto", fee: (a) => Math.max(2, a * 0.01) };

function cheapest(amount: number, methods: PaymentStrategy[]) {
  const r = (n: number) => Math.round(n * 100) / 100;
  const best = methods.reduce((a, b) => (r(b.fee(amount)) < r(a.fee(amount)) ? b : a));
  return `${amount}: ${best.name} ${r(best.fee(amount)).toFixed(2)}`;
}

for (const amt of [10, 100, 500]) console.log(cheapest(amt, [card, bank, crypto]));
```

## Exercise: macro command

Write `macro(...commands)` returning a single command that executes all in order and undoes them in
**reverse** order. Use the counter receiver below.

```typescript exercise id=macro-command
interface Command { execute(): void; undo(): void }
const counter = { value: 0, log: [] as string[] };
const add = (n: number): Command => ({ execute() { counter.value += n; counter.log.push(`+${n}`); }, undo() { counter.value -= n; counter.log.push(`-${n}`); } });

function macro(...cmds: Command[]): Command {
  return { execute() {}, undo() {} }; // TODO
}

const m = macro(add(1), add(10), add(100));
m.execute();
console.log(counter.value);
m.undo();
console.log(counter.value, counter.log.join(" "));
```

```text expect id=macro-command
111
0 +1 +10 +100 -100 -10 -1
```

```typescript solution id=macro-command
interface Command { execute(): void; undo(): void }
const counter = { value: 0, log: [] as string[] };
const add = (n: number): Command => ({ execute() { counter.value += n; counter.log.push(`+${n}`); }, undo() { counter.value -= n; counter.log.push(`-${n}`); } });

function macro(...cmds: Command[]): Command {
  return {
    execute() { for (const c of cmds) c.execute(); },
    undo() { for (const c of [...cmds].reverse()) c.undo(); },
  };
}

const m = macro(add(1), add(10), add(100));
m.execute();
console.log(counter.value);
m.undo();
console.log(counter.value, counter.log.join(" "));
```

## Interview check

**Q: What problem does strategy solve?**
> It replaces conditionals that select an algorithm with interchangeable objects or functions behind
> one interface, so new algorithms are added without editing the context (OCP).

**Q: In TypeScript, when is a strategy class better than a function?**
> When the strategy has several cohesive operations, its own configuration or state, or needs a name
> and metadata for registration; otherwise a function is simpler.

**Q: What does the command pattern enable?**
> Requests as objects: queueing, scheduling, logging, retrying, macro recording, and undo/redo via
> `undo()` or stored inverse state.

**Q: Why does a new command clear the redo stack?**
> Redo commands were computed against a state that no longer exists after a new action; replaying them
> would produce inconsistent results.

**Q: Are Redux actions commands?**
> Conceptually close: serialisable descriptions of intent dispatched to an invoker, loggable and
> replayable. Unlike GoF commands they carry no `execute`; reducers interpret them.
