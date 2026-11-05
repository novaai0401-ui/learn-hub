---
title: Refactoring conditionals
description: Decompose, consolidate, polymorphism or tables, and special case objects.
minutes: 10
objectives:
  - Decompose and consolidate conditions
  - Introduce a special case object
  - Refactor a billing conditional with output locked
---

## Explain it like I'm 10

Lots of messy code is tangled if and else logic. This lesson shows moves that make conditions clearer: breaking a big condition into named parts, merging repeated ones, leaving early with guards, and sometimes replacing a big switch with separate small objects.

Think of a school's rules for who can go on a trip. "If over 8 and has a permission slip and not grounded and ..." is hard to read. Giving it a name, `canGoOnTrip(child)`, and checking the "no" cases first makes it obvious.

Tiny example: income tax with nested ifs (first 1000 at 0%, next 1000 at 10%, the rest at 20%) becomes a small table of bands. An income of 3000 still gives 100 plus 200, which is 300, and adding a band becomes a data change, not new code.

Words to know:
- **Decompose conditional**: pull each part of a complex condition into a named function.
- **Consolidate conditional**: combine checks that lead to the same result.
- **Guard clause**: an early return for a special case.
- **Replace conditional with a table or polymorphism**: a table when only the numbers differ, separate objects when the behaviour differs.
- **Special case / null object**: a stand-in object for "nothing" so callers do not need null checks.

## Moves

- **Decompose conditional**: name the test and each branch.
- **Consolidate**: several ifs with one outcome become one named test.
- **Replace nested with guards**: see the control flow lesson.
- **Replace with polymorphism or table**: when the same switch appears repeatedly.
- **Introduce special case**: replace repeated `null` checks with an object providing defaults.

```typescript run
type Customer = { name: string; plan: string };
// Before: null check at every use
const nameOf = (c: Customer | null) => (c ? c.name : "guest");
const planOf = (c: Customer | null) => (c ? c.plan : "free");

// After: a special case with the same shape
const GUEST: Customer = Object.freeze({ name: "guest", plan: "free" });
const orGuest = (c: Customer | null) => c ?? GUEST;

console.log(nameOf(null), planOf(null), orGuest(null).name, orGuest(null).plan);
```

## Exercise: tax rules (output locked)

Refactor into a data table called `BANDS`, with no `if` left in `tax`. Band edges are included in the check, because that is where such rewrites break. Rule: first 1000 at 0%, next 1000 at 10%, the rest at 20%.

```typescript exercise id=bands
function tax(income: number) {
  let t = 0;
  if (income > 2000) { t += (income - 2000) * 0.2; t += 1000 * 0.1; }
  else if (income > 1000) { t += (income - 1000) * 0.1; }
  return t;
}
console.log([500, 1500, 3000, 1000, 2000, 2500].map(tax).join(","));
console.log(typeof BANDS, /\bif\b/.test(tax.toString()));
```

```text expect id=bands
0,50,300,0,100,200
object false
```

```typescript solution id=bands
const BANDS = [
  { from: 0, rate: 0 },
  { from: 1000, rate: 0.1 },
  { from: 2000, rate: 0.2 },
];
function tax(income: number) {
  return BANDS.reduce((total, band, i) => {
    const upper = BANDS[i + 1]?.from ?? Infinity;
    const taxable = Math.max(0, Math.min(income, upper) - band.from);
    return total + taxable * band.rate;
  }, 0);
}
console.log([500, 1500, 3000, 1000, 2000, 2500].map(tax).join(","));
console.log(typeof BANDS, /\bif\b/.test(tax.toString()));
```

Check by hand: 3000 gives 1000 × 0.1 + 1000 × 0.2 = 300. Adding a band is now a data change.

## Interview check

**Q: When polymorphism and when a table?**
> Table for the same computation with different numbers. Polymorphism when behaviour differs.

**Q: What is a special case object?**
> An object with the expected interface that represents a missing or edge case, removing null checks.

**Q: Risk of special case objects?**
> They can hide errors when absence should be surfaced.

**Q: What does consolidating conditionals give?**
> A single named question, with duplicate outcomes removed.

**Q: How do you test a tax table refactor?**
> Characterise band edges, one below, on, and above, comparing old and new.
