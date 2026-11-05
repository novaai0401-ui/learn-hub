---
title: Names that reveal intent
description: Choosing names by scope, intent, and vocabulary, and spotting the names that lie.
minutes: 12
objectives:
  - Scale name length with scope
  - Remove noise words and encodings
  - Name booleans, units and collections so misuse is visible
---

## Explain it like I'm 10

A name is a tiny label that tells the reader what something is for. Good names let people understand code without opening every function, and bad names make them guess, and guesses cause bugs.

Imagine labelling jars in a pantry. A jar marked "stuff" is useless. A jar marked "sugar" works. A jar marked "salt" that holds sugar is the worst, because it makes you confidently wrong.

Tiny example: `let t = 30;` tells you nothing. `let timeoutSeconds = 30;` tells you what it is and its unit, so nobody passes 30 milliseconds by mistake.

Words to know:
- **Intent**: what the thing is for, not just what type it is.
- **Misleading name**: a name that says something false, which is worse than a vague one.
- **Unit in a name**: putting "Seconds" or "Cents" in the name so the measure is clear.
- **Rename refactoring**: changing a name everywhere it is used, without changing behaviour.
- **Linter**: a tool that reads code and flags problems automatically.

## Why names matter most

A name is the only documentation guaranteed to appear at every use site. Comments stay at the definition; the
name travels. The test for a name: **can a reader guess what is at the end of it without jumping there?**

## Rules with reasons

| Practice | Reason | Weak | Better |
|---|---|---|---|
| Length grows with scope | a loop `i` is seen at once; an export is seen far away | `export const cfg` | `export const retryPolicy` |
| Put units in names | stops a whole class of bugs | `timeout = 30` | `timeoutSeconds = 30` |
| Booleans read as predicates | `if (x)` should read as English | `flag`, `status` | `isExpired`, `hasStock` |
| Drop noise | `Manager`, `Data`, `Info`, `Helper` say nothing | `UserDataManager` | `UserDirectory` |
| One word per concept | `fetch`, `get`, `load` for one idea forces the reader to look for differences | mix | choose one |
| Different words for different ideas | `add` for both append and sum misleads | `add` | `append`, `sum` |
| Avoid negatives | double negation taxes the reader | `isNotDisabled` | `isEnabled` |
| Use domain words | shared language with the business | `process(x)` | `settleInvoice(invoice)` |

The hardest case is the **name that lies**: `getUser()` that also creates a user. A lying name is worse than a vague one,
because readers stop checking. If a name is hard to write, the thing often does too much. Treat naming difficulty as
design feedback.

## Before and after

```typescript run
// Before
function chk(d: number, t: number) { return Date.UTC(2026, 0, 1) - d > t * 86400000; }

// After: the constant, the unit, and the question all have names
const MS_PER_DAY = 86_400_000;
const NOW = Date.UTC(2026, 0, 1);
function isOlderThanDays(createdAtMs: number, maxAgeDays: number) {
  return NOW - createdAtMs > maxAgeDays * MS_PER_DAY;
}

const created = Date.UTC(2025, 11, 1);
console.log(chk(created, 30), isOlderThanDays(created, 30));
console.log(chk(created, 31), isOlderThanDays(created, 31));
```

December has 31 days, so the age is exactly 31 days: older than 30, not older than 31.

## Exercise: rename without changing behaviour

Rename everything so a reader understands the function: it totals the price of in-stock items. Keep the output. The
last lines check the new function name and that the one-letter names, including the fields `p` and `s`, are gone.

```typescript exercise id=rename
function calc(l: { p: number; s: boolean }[]) {
  let t = 0;
  for (const x of l) if (x.s) t += x.p;
  return t;
}
const sumInStockPrices = calc; // TODO: rename calc itself, remove this alias, and rename the fields below too
console.log(sumInStockPrices([{ p: 5, s: true }, { p: 7, s: false }, { p: 2, s: true }]));
console.log(sumInStockPrices.name);
console.log("cryptic names left:", /\b(l|t|x|p|s)\b/.test(sumInStockPrices.toString()));
```

```text expect id=rename
7
sumInStockPrices
cryptic names left: false
```

```typescript solution id=rename
type Item = { price: number; inStock: boolean };
function sumInStockPrices(items: Item[]) {
  return items.filter((item) => item.inStock).reduce((total, item) => total + item.price, 0);
}
console.log(sumInStockPrices([{ price: 5, inStock: true }, { price: 7, inStock: false }, { price: 2, inStock: true }]));
console.log(sumInStockPrices.name);
console.log("cryptic names left:", /\b(l|t|x|p|s)\b/.test(sumInStockPrices.toString()));
```

## Exercise: a name linter

Report identifiers that are noise-named: flag any name that ends in `Manager`, `Helper`, `Data` or `Info`, or that is
one character long and not `i`, `j` or `k`.

```typescript exercise id=noise
function isNoisy(name: string): boolean {
  return false; // TODO
}
const names = ["UserManager", "i", "x", "invoice", "orderData", "retryPolicy", "StringHelper"];
console.log(names.filter(isNoisy).join(","));
```

```text expect id=noise
UserManager,x,orderData,StringHelper
```

```typescript solution id=noise
function isNoisy(name: string): boolean {
  if (name.length === 1) return !["i", "j", "k"].includes(name);
  return /(Manager|Helper|Data|Info)$/.test(name);
}
const names = ["UserManager", "i", "x", "invoice", "orderData", "retryPolicy", "StringHelper"];
console.log(names.filter(isNoisy).join(","));
```

## Interview check

**Q: When is a one-letter name fine?**
> In a very small scope with a conventional meaning, such as a loop index or a tiny lambda parameter.

**Q: What is worse than a vague name?**
> A misleading one, because the reader trusts it and stops looking.

**Q: Why put units in names when a type could carry them?**
> Prefer a type where affordable. Where a raw number remains, the unit in the name is the cheapest defence. The Mars Climate Orbiter failure is the classic unit mismatch.

**Q: You cannot find a good name. What does that tell you?**
> Often the code does two things or the concept is unclear. Split it or talk to a domain expert.

**Q: How do you rename across a large public API?**
> Add the new name, deprecate the old as an alias, migrate callers, then remove after a published window. Inside a repo, use an IDE rename in one commit by itself.
