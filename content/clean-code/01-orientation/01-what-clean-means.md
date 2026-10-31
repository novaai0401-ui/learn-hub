---
title: What clean actually means
description: Clean code defined by cost of change rather than taste, and the economics behind it.
minutes: 10
objectives:
  - Define code quality in terms of change cost
  - Separate essential from accidental complexity
  - Explain why reading dominates writing
---

## Start from zero

A program has two audiences. The machine only needs it to be correct. People need to **understand it well
enough to change it without breaking it**. Clean code serves that second audience. So a useful definition is:

> Code is clean to the degree that a competent stranger can change it correctly, quickly, and with confidence.

Notice what the definition leaves out: short functions, no comments, or any pattern. Those are tactics. They
are good only when they lower change cost, and the last module of this track shows cases where they do not.

## Essential and accidental complexity

Fred Brooks split complexity into **essential** (the problem is hard: tax law is complicated) and **accidental**
(we made it hard: three config formats). Clean-code work removes accidental complexity and gives essential
complexity one obvious home. It cannot remove the essential part. An engineer who promises otherwise is hiding
it somewhere else.

## A small experiment

Both functions below behave the same. Time yourself: what does each do?

```typescript run
function f(a: number[], b: number) {
  let r = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] > b) { r = r + 1; } }
  return r;
}

function countOrdersAbove(orderTotals: number[], threshold: number) {
  return orderTotals.filter((total) => total > threshold).length;
}

console.log(f([5, 20, 30], 10), countOrdersAbove([5, 20, 30], 10));
```

The computer sees no difference. The saving is entirely in the reader's head, and code is read many more times
than it is written.

## Cost of change as a model

Suppose a module is edited 40 times a year and each edit costs an extra 30 minutes because it is confusing.
That is 20 hours a year. If a cleanup costs 8 hours, it pays back in about five months. The same cleanup on a
file edited once a year takes 192 months, 16 years, so in practice it never pays back. **Clean where change happens**: that one sentence separates senior
judgement from tidiness.

```python run
def payback_months(edits_per_year, minutes_saved, cleanup_hours):
    hours_saved_per_month = edits_per_year * minutes_saved / 60 / 12
    return round(cleanup_hours / hours_saved_per_month, 1)

print(payback_months(40, 30, 8))   # hot file
print(payback_months(1, 30, 8))    # cold file
```

## Exercise: rank the hot spots

Churn (edits) multiplied by pain (a complexity score) is a classic way to pick targets. Print file names by
`churn * complexity`, highest first, comma separated.

```typescript exercise id=hotspots
const files = [
  { name: "checkout.ts", churn: 40, complexity: 30 },
  { name: "legacyTax.ts", churn: 1, complexity: 90 },
  { name: "cart.ts", churn: 25, complexity: 10 },
];
// TODO: sort by churn * complexity descending
console.log(files.map((f) => f.name).join(","));
```

```text expect id=hotspots
checkout.ts,cart.ts,legacyTax.ts
```

```typescript solution id=hotspots
const files = [
  { name: "checkout.ts", churn: 40, complexity: 30 },
  { name: "legacyTax.ts", churn: 1, complexity: 90 },
  { name: "cart.ts", churn: 25, complexity: 10 },
];
const risk = (f: { churn: number; complexity: number }) => f.churn * f.complexity;
console.log([...files].sort((a, b) => risk(b) - risk(a)).map((f) => f.name).join(","));
```

## Interview check

**Q: Define clean code without listing rules.**
> Code a competent newcomer can change correctly and confidently at low cost. Rules are means to that end.

**Q: Essential versus accidental complexity?**
> Essential comes from the problem and cannot be removed, only located well. Accidental comes from our tools and choices and can be removed.

**Q: The business asks why quality work matters. What do you say?**
> It is about lead time and defect rate in the areas we change often. I show churn and incident data and target only those areas.

**Q: Is the ugliest file the best refactoring target?**
> Not necessarily. An ugly stable file costs little. Target high churn multiplied by high complexity.

**Q: Can code be clean but wrong?**
> Yes. Correctness comes first, but clean code makes wrongness easier to see and fix.
