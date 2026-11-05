---
title: Immutability in practice
description: Aliasing bugs, shallow versus deep freezing, language tools, and when mutation is right.
minutes: 11
objectives:
  - Show the aliasing bug immutability prevents
  - Distinguish readonly, const, freeze, and final
  - Know when local mutation is the better choice
---

## Explain it like I'm 10

Immutable means "cannot be changed after it is made". Instead of editing a value, you make a new one with the change. This prevents a nasty bug where two parts of a program share the same thing and one changes it behind the other's back.

Think of two friends sharing one notebook. If one rubs out a page, the other's homework is gone too. If each gets a photocopy and writes on their own, nobody is surprised.

Tiny example: `cart.items.push(apple)` changes the cart everyone shares. `{ ...cart, items: [...cart.items, apple] }` makes a new cart and leaves the old one as it was.

Words to know:
- **Mutation**: changing a value in place.
- **Aliasing**: two names pointing at the same thing in memory.
- **`const`**: stops a variable being reassigned, but the object inside can still change.
- **`readonly` / `Object.freeze`**: a compile-time promise versus a runtime lock against changes.
- **Immer**: a library that lets you write "editing" code but produces a new copy.
- **Mutable default argument**: a Python trap where one default list is shared across every call.

Concepts of purity are in [Immutability and pure functions](/learn/design-principles/04-functional-design/01-immutability-and-pure-functions). Here we cover the practical traps.

## The aliasing bug

```typescript run
const defaults = { retries: 3, tags: ["a"] };
const mine = { ...defaults };       // shallow copy
mine.retries = 9;
mine.tags.push("b");                // shared array!
console.log(defaults.retries, defaults.tags.join());

const frozen = Object.freeze({ inner: { n: 1 } });
frozen.inner.n = 2;                 // freeze is shallow too
console.log(frozen.inner.n);

const copy = structuredClone(defaults);
copy.tags.push("c");
console.log(defaults.tags.length, copy.tags.length);
```

## Language tools are not all the same

| Tool | Guarantees | Does not guarantee |
|---|---|---|
| TS `const` | binding not reassigned | contents |
| TS `readonly`, `as const` | compile-time only | anything at runtime |
| `Object.freeze` | runtime, shallow | nested objects |
| Java `final` | reference not reassigned | object state |
| Java `record`, `List.of` | shallow immutability | elements' state |
| Python `frozen=True`, tuple | attribute rebinding blocked | a list inside |

```python run
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Order:
    id: int
    items: tuple

a = Order(1, ("x",))
b = replace(a, items=a.items + ("y",))
print(a.items, b.items)
try:
    a.id = 2
except Exception as e:
    print(type(e).__name__)
```

Note Python's `def f(x=[])` trap: the default list is created once and shared between calls. Use `None` and create inside.

## When mutation is right

Immutable structures allocate. A local array built in a loop and never escaping is **fine**: mutation only hurts when shared. Rule: **no shared mutable state**;
local mutation is an implementation detail. Sort a copy with `toSorted` (ES2023). Immer offers mutation syntax over immutable updates and is used by Redux Toolkit.

## Exercise: fix the mutating update

`addItem` mutates its input; React would not rerender. Make it return a new cart and leave the original alone.

```typescript exercise id=immut
type Cart = { items: string[]; meta: { count: number } };
function addItem(cart: Cart, item: string): Cart {
  cart.items.push(item); // TODO: no mutation
  cart.meta.count += 1;
  return cart;
}
const before: Cart = { items: ["a"], meta: { count: 1 } };
const after = addItem(before, "b");
console.log(before.items.length, before.meta.count, after.items.length, after.meta.count, before === after);
```

```text expect id=immut
1 1 2 2 false
```

```typescript solution id=immut
type Cart = { items: string[]; meta: { count: number } };
function addItem(cart: Cart, item: string): Cart {
  return { ...cart, items: [...cart.items, item], meta: { ...cart.meta, count: cart.meta.count + 1 } };
}
const before: Cart = { items: ["a"], meta: { count: 1 } };
const after = addItem(before, "b");
console.log(before.items.length, before.meta.count, after.items.length, after.meta.count, before === after);
```

## Interview check

**Q: `const` versus `readonly` versus `Object.freeze`?**
> `const` fixes the binding, `readonly` is compile-time only, and `freeze` is runtime but shallow.

**Q: Why does immutability help concurrency?**
> Data that cannot change needs no locks and can be shared freely.

**Q: Is immutability always slower?**
> It adds allocation, but structural sharing reduces copying, and equality by reference makes change detection cheap. In tight loops, use local mutation.

**Q: Explain Python's mutable default argument bug.**
> Defaults are evaluated once at definition, so all calls share one list.

**Q: How does Immer work?**
> A Proxy draft records changes and produces a new structurally shared state.
