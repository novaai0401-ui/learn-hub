---
title: Refactoring data and signatures
description: Parameter objects, encapsulating records, splitting phases and replacing error codes.
minutes: 10
objectives:
  - Split a function into phases
  - Encapsulate a mutable collection
  - Replace error codes
---

## Explain it like I'm 10

Some refactorings change how data flows and how functions are called, not just how they read. Splitting a job into stages, protecting lists from outside edits, and swapping error codes for real errors make code safer to use.

Think of making a sandwich. First you get everything out (stage one), then you build it (stage two). Mixing both, running back to the fridge mid-sandwich, is messier.

Tiny example: a function that reads a CSV and calculates prices at once becomes `parse(csv)` then `price(rows)`. And `getItems()` returning the real list lets anyone delete items; returning a copy keeps the owner in charge.

Words to know:
- **Split phase**: divide one task into clear stages with data passed between them.
- **Encapsulate collection**: give add and remove methods and hand out read-only copies.
- **Error code**: a special return value like -1 meaning "failed", easy to forget to check.
- **Replace error code with exception**: make failures impossible to ignore by accident.
- **Signature**: a function's name, inputs and output.

## Split phase

When a function does two different jobs in sequence, split with a data structure between them. Compilers are the model: parse, then generate.

```typescript run
// Phase 1 turns text into data. Phase 2 uses only the data.
type Parsed = { qty: number; sku: string };
const parseOrder = (line: string): Parsed => {
  const [qty, sku] = line.trim().split(/\s+/);
  return { qty: Number(qty), sku };
};
const priceOf = (p: Parsed, prices: Record<string, number>) => p.qty * prices[p.sku];
console.log(priceOf(parseOrder(" 3 pen "), { pen: 20 }));
```

## Encapsulate collection

Return a copy or read-only view, and expose named operations, so that invariants hold.

```typescript exercise id=encap
class Team {
  members: string[] = []; // TODO: make it #members; add(name) rejects duplicates; list() returns a copy
  add(name: string) { this.members.push(name); }
  list() { return this.members; }
}
const t = new Team();
t.add("a"); t.add("a"); t.add("b");
t.list().push("hacked");
console.log(t.list().join());
console.log("members" in t);
```

```text expect id=encap
a,b
false
```

```typescript solution id=encap
class Team {
  #members: string[] = [];
  add(name: string) { if (!this.#members.includes(name)) this.#members.push(name); }
  list() { return [...this.#members]; }
}
const t = new Team();
t.add("a"); t.add("a"); t.add("b");
t.list().push("hacked");
console.log(t.list().join());
console.log("members" in t);
```

## Replace error code

```typescript exercise id=codes
function withdraw(balance: number, amount: number) {
  if (amount > balance) return -1; // TODO: throw RangeError("insufficient funds") instead of -1
  return balance - amount;
}
try { console.log(withdraw(10, 3)); console.log(withdraw(1, 3)); }
catch (e) { console.log((e as Error).name, (e as Error).message); }
```

```text expect id=codes
7
RangeError insufficient funds
```

```typescript solution id=codes
function withdraw(balance: number, amount: number) {
  if (amount > balance) throw new RangeError("insufficient funds");
  return balance - amount;
}
try { console.log(withdraw(10, 3)); console.log(withdraw(1, 3)); }
catch (e) { console.log((e as Error).name, (e as Error).message); }
```

## Interview check

**Q: What is split phase?**
> Separating a job into stages joined by an intermediate data structure, so each can be understood and tested alone.

**Q: Why not return a list field directly?**
> Callers can change it and bypass invariants.

**Q: Copy or read-only view?**
> Copy is simple but costs O(n). A view is cheap but reflects later changes. `ReadonlyArray` is compile-time only.

**Q: What is wrong with sentinel `-1`?**
> It can be mistaken for a value and is easily ignored.

**Q: What does `#private` give over TS `private`?**
> Runtime enforcement. TS `private` is erased.
