---
title: Control flow and nesting
description: Flattening logic, naming conditions, tables instead of branches, and purity at the core.
minutes: 10
objectives:
  - Reduce nesting with early exits and named conditions
  - Replace branches with lookup data
  - Push effects to the edges
---

## Why nesting costs more than length

Each nested block adds a condition the reader must hold in memory. That is why cognitive complexity charges extra for
nesting (see the metrics lesson later). Three moves help: early return, naming a compound condition, and turning branches into data.

```typescript run
type User = { age: number; banned: boolean; country: string };

// Compound condition with a name
const canBuyAlcohol = (u: User) => !u.banned && u.age >= (u.country === "US" ? 21 : 18);

// Table rather than if/else ladder
const SHIPPING_CENTS: Record<string, number> = { IN: 500, US: 1500, DE: 1200 };
const DEFAULT_SHIPPING_CENTS = 2500;
const shippingCents = (country: string) => SHIPPING_CENTS[country] ?? DEFAULT_SHIPPING_CENTS;

console.log(canBuyAlcohol({ age: 19, banned: false, country: "US" }));
console.log(canBuyAlcohol({ age: 19, banned: false, country: "DE" }));
console.log(shippingCents("IN"), shippingCents("BR"));
```

A table is only better if the branches really are the same shape. When each branch has different logic, an `if`
chain or a `switch` with exhaustiveness checks is honest. For polymorphism versus switch, see
[the Strategy lesson](/learn/design-principles/07-behavioral-patterns/01-strategy-and-command).

## Exhaustive switches

TypeScript can prove you handled every case; a new variant then fails at compile time.

```typescript run
type Status = "paid" | "failed";
function label(s: Status): string {
  switch (s) {
    case "paid": return "Paid";
    case "failed": return "Failed";
    default: { const unreachable: never = s; return unreachable; }
  }
}
console.log(label("paid"));
```

## Functional core, imperative shell

Keep decisions pure and put I/O at the outside. Then almost all logic tests without mocks.
[Side-effect isolation](/learn/design-principles/04-functional-design/02-side-effect-isolation) covers this in depth.

## Exercise: flatten

Rewrite with guard clauses, keeping every output. The check reads the function source: no `else` may remain, and two guards plus one ternary is the target shape.

```typescript exercise id=flatten
function access(user: { active: boolean; role: string } | null) {
  if (user) {
    if (user.active) {
      if (user.role === "admin") {
        return "full";
      } else {
        return "read";
      }
    } else {
      return "inactive";
    }
  } else {
    return "anonymous";
  }
}
console.log(access(null), access({ active: false, role: "x" }), access({ active: true, role: "admin" }), access({ active: true, role: "x" }));
console.log("else left:", /\belse\b/.test(access.toString()), "| ifs:", access.toString().match(/\bif\b/g)?.length);
```

```text expect id=flatten
anonymous inactive full read
else left: false | ifs: 2
```

```typescript solution id=flatten
function access(user: { active: boolean; role: string } | null) {
  if (!user) return "anonymous";
  if (!user.active) return "inactive";
  return user.role === "admin" ? "full" : "read";
}
console.log(access(null), access({ active: false, role: "x" }), access({ active: true, role: "admin" }), access({ active: true, role: "x" }));
console.log("else left:", /\belse\b/.test(access.toString()), "| ifs:", access.toString().match(/\bif\b/g)?.length);
```

## Interview check

**Q: Do early returns violate structured programming?**
> The single-exit rule came from manual cleanup in languages without `finally` or RAII. With those, guard clauses read better.

**Q: When is a lookup table worse than a switch?**
> When branches differ in logic, need different parameters, or are few. Forced tables hide control flow.

**Q: What does `never` give you in a switch default?**
> A compile error when a union gains a member that is not handled.

**Q: What is functional core, imperative shell?**
> Pure decision logic inside, with thin I/O around it, which makes most tests fast and mock-free.

**Q: Why name a condition rather than comment it?**
> The name is checked by every reader at each use, can be tested, and can be reused. A comment can drift silently.
