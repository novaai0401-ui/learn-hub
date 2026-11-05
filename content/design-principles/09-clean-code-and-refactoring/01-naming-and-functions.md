---
title: Clean code - naming and functions
description: Names that reveal intent, functions that do one thing at one level of abstraction, and argument lists that do not lie.
minutes: 13
objectives:
  - Apply intention-revealing, searchable, pronounceable names
  - Keep functions small and at one level of abstraction
  - Remove flag arguments, output arguments and hidden side effects
---

## Explain it like I'm 10

Clean code is code that people can read and change easily. Two big parts of that are good names and small, focused functions.

**Picture it:** labelled jars in a kitchen. "Sugar" is helpful. "Stuff2" is not. And a recipe step that says "make dinner" is too big; "boil water", "add pasta" are clear steps.

**Tiny example:** `function d(x)` tells you nothing; `function daysUntilDue(invoice)` does. A function with lots of nested ifs can often use guard clauses: check the bad cases first and leave early, so the main path reads straight down. A function with a true/false argument, like `render(true)`, is unclear; two well-named functions are better.

**Words to know:**
- **Intention-revealing name**: a name that says what something is for.
- **Level of abstraction**: how detailed a step is; one function should stay at one level.
- **Guard clause**: an early return for invalid or special cases.
- **Flag argument**: a boolean parameter that switches behaviour.
- **Side effect**: a change outside the function, which should be clear from its name.

## Naming

Phil Karlton's line: "There are only two hard things in Computer Science: cache invalidation and
naming things." Rules that survive scrutiny (Clean Code, ch. 2, and common review practice):

| Rule | Bad | Better |
|---|---|---|
| Reveal intent | `d`, `list1`, `data` | `elapsedDays`, `overdueInvoices` |
| Avoid disinformation | `accountList` that is a `Map` | `accountsById` |
| Make distinctions meaningful | `getUser`, `getUserData`, `getUserInfo` | one name, or ones that say how they differ |
| Booleans read as predicates | `open`, `flag` | `isOpen`, `hasAccess`, `canEdit` |
| Functions are verbs, classes nouns | `user.data()` | `user.loadProfile()`; `InvoiceRenderer` |
| Scope length rule | `i` in a 3-line loop is fine | longer scope deserves a longer, searchable name |
| Units in names | `timeout = 30` | `timeoutMs = 30_000` |
| Consistent vocabulary | `fetch`/`get`/`retrieve` mixed | one verb per concept across the codebase |

## Functions

- **Small, and do one thing.** One test: you cannot extract another function with a name that is not
  just a restatement of the code.
- **One level of abstraction per function** (the stepdown rule): high-level steps read like prose;
  details live in the helpers they call.
- **Few arguments.** Three or more positional arguments are a smell; group into an object (a
  parameter object is also a refactoring in Fowler's catalogue).
- **No flag arguments** (`render(true)`): split into two functions.
- **No hidden side effects**: `checkPassword()` that also initialises the session lies about its
  name.
- **Command-query separation** (Bertrand Meyer): a function either changes state or returns a value,
  not both. `set()` returning a boolean "did it exist" mixes the two.

```typescript run
// Before: mixed levels, magic numbers, a flag argument, a vague name
function proc(o: { items: { p: number; q: number }[]; c: string }, f: boolean) {
  let t = 0;
  for (const i of o.items) t += i.p * i.q;
  if (o.c === "DE") t = t * 1.19; else t = t * 1.07;
  if (f) t = t - t * 0.1;
  return Math.round(t * 100) / 100;
}

// After: stepdown rule, named concepts, no flag
const VAT: Record<string, number> = { DE: 0.19 };
const DEFAULT_VAT = 0.07;
const LOYALTY_DISCOUNT = 0.1;

type Order = { items: { unitPrice: number; quantity: number }[]; country: string };

function orderTotal(order: Order) { return roundCents(withVat(subtotal(order), order.country)); }
function loyalOrderTotal(order: Order) { return roundCents(withVat(subtotal(order), order.country) * (1 - LOYALTY_DISCOUNT)); }

function subtotal(o: Order) { return o.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0); }
function withVat(amount: number, country: string) { return amount * (1 + (VAT[country] ?? DEFAULT_VAT)); }
function roundCents(n: number) { return Math.round(n * 100) / 100; }

const order: Order = { items: [{ unitPrice: 10, quantity: 3 }], country: "DE" };
console.log(proc({ items: [{ p: 10, q: 3 }], c: "DE" }, true), loyalOrderTotal(order), orderTotal(order));
```

Comments: explain **why** (a business rule, a workaround with a ticket link), never restate *what*.
A comment that describes a block is a hint to extract a function with that name.

## Exercise: guard clauses

Rewrite `shippingLabel` with guard clauses (early returns) so there is no nesting deeper than one
level. Behaviour must stay identical.

```typescript exercise id=guard-clauses
type Parcel = { address?: string; weightKg: number; paid: boolean };

function shippingLabel(p: Parcel): string {
  if (p.paid) {
    if (p.address) {
      if (p.weightKg <= 30) {
        return `LABEL ${p.address} ${p.weightKg}kg`;
      } else {
        return "error: too heavy";
      }
    } else {
      return "error: no address";
    }
  } else {
    return "error: unpaid";
  }
}
// TODO: rewrite above with guard clauses

console.log(shippingLabel({ address: "1 Main St", weightKg: 2, paid: true }));
console.log(shippingLabel({ weightKg: 2, paid: true }));
console.log(shippingLabel({ address: "x", weightKg: 40, paid: true }));
console.log(shippingLabel({ address: "x", weightKg: 1, paid: false }));
console.log(shippingLabel.toString().includes("else") ? "still nested" : "flat");
```

```text expect id=guard-clauses
LABEL 1 Main St 2kg
error: no address
error: too heavy
error: unpaid
flat
```

```typescript solution id=guard-clauses
type Parcel = { address?: string; weightKg: number; paid: boolean };

function shippingLabel(p: Parcel): string {
  if (!p.paid) return "error: unpaid";
  if (!p.address) return "error: no address";
  if (p.weightKg > 30) return "error: too heavy";
  return `LABEL ${p.address} ${p.weightKg}kg`;
}

console.log(shippingLabel({ address: "1 Main St", weightKg: 2, paid: true }));
console.log(shippingLabel({ weightKg: 2, paid: true }));
console.log(shippingLabel({ address: "x", weightKg: 40, paid: true }));
console.log(shippingLabel({ address: "x", weightKg: 1, paid: false }));
console.log(shippingLabel.toString().includes("else") ? "still nested" : "flat");
```

## Interview check

**Q: What makes a good name?**
> It reveals intent and units, is consistent with the codebase's vocabulary, is searchable when its
> scope is large, reads as a predicate for booleans, and does not mislead about the type or behaviour.

**Q: What is the stepdown rule?**
> Each function stays at one level of abstraction and reads top-down: high-level steps call helpers
> one level lower, so code reads like a narrative.

**Q: What is command-query separation?**
> A method should either perform an action (command, returns nothing) or answer a question (query, no
> side effects), not both. It makes calls safe to repeat and reason about.

**Q: When is a comment justified?**
> To explain why: business rules, non-obvious constraints, workarounds with references, public API
> docs. Comments restating the code rot; extract a well-named function instead.

**Q: Why are guard clauses preferred over nested conditionals?**
> They handle edge cases first and leave the happy path unindented, reducing cognitive load and the
> chance of mismatched else branches (Fowler: "Replace Nested Conditional with Guard Clauses").
