---
title: DRY and the wrong abstraction
description: Duplicated knowledge versus coincidental similarity.
minutes: 10
objectives:
  - State DRY as being about knowledge
  - Spot incidental duplication
  - Recover from a wrong abstraction
---

The basics are in [DRY, KISS, YAGNI](/learn/design-principles/03-core-principles/01-dry-kiss-yagni). This lesson is about the failures.

## What DRY really says

The Pragmatic Programmer defines DRY about **knowledge**: each fact has one authoritative home. It does not say that lines that look alike must merge. Two pieces of code
may look the same today and have different reasons to change. Merging them **couples** unrelated decisions.

```typescript run
// Identical today, different rules
const isValidUsername = (s: string) => s.length >= 3 && s.length <= 20;
const isValidCouponCode = (s: string) => s.length >= 3 && s.length <= 20;
// Next quarter marketing wants 32-char coupons. If these were merged into
// isValidShortString, the username rule would change as well, or a flag would appear.
console.log(isValidUsername("ab"), isValidCouponCode("abc"));
```

## How a wrong abstraction grows

Sandi Metz's observation: duplication is far cheaper than the wrong abstraction. The story runs: someone extracts shared code; a new case differs a bit, so a parameter appears;
another case adds a flag; after several rounds the function is a maze of conditions no one dares touch.

**Recovery:** inline the abstraction back into each caller, delete what each caller does not need, then look for the real commonality.

```typescript run
// A maze from accumulated flags...
function fmt(v: number, money: boolean, pct: boolean, round: boolean) {
  let s = round ? String(Math.round(v)) : String(v);
  if (money) s = "$" + s;
  if (pct) s = s + "%";
  return s;
}
// ...inlined into what callers actually wanted
const dollars = (v: number) => "$" + v;
const roundedPercent = (v: number) => Math.round(v) + "%";
console.log(fmt(3, true, false, false), dollars(3), fmt(2.6, false, true, true), roundedPercent(2.6));
```

**Rule of three** is a useful default: tolerate two copies, abstract at the third, when you can see the shape. Exception: real knowledge (a tax rate, a schema) gets one home at once.

Microservices add a twist: sharing a library across services couples deployments. A little duplication across a boundary is often better.

## Exercise: unmerge

`validate` has grown a `mode` parameter. Split into `isValidPin` (4 digits) and `isValidOtp` (6 digits, not all the same digit).

```typescript exercise id=unmerge
function validate(s: string, mode: "pin" | "otp") {
  if (!/^\d+$/.test(s)) return false;
  if (mode === "pin") return s.length === 4;
  return s.length === 6 && new Set(s).size > 1;
}
const isValidPin = (s: string) => validate(s, "pin"); // TODO: no shared mode function
const isValidOtp = (s: string) => validate(s, "otp");
console.log(isValidPin("1234"), isValidPin("12a4"), isValidOtp("111111"), isValidOtp("123456"), typeof validate);
```

```text expect id=unmerge
true false false true undefined
```

```typescript solution id=unmerge
const isValidPin = (s: string) => /^\d{4}$/.test(s);
const isValidOtp = (s: string) => /^\d{6}$/.test(s) && new Set(s).size > 1;
console.log(isValidPin("1234"), isValidPin("12a4"), isValidOtp("111111"), isValidOtp("123456"), typeof validate);
```

## Interview check

**Q: Is all duplication bad?**
> No. DRY targets duplicated knowledge. Coincidental similarity should stay separate.

**Q: How do you tell them apart?**
> Ask whether they change for the same reason, on the same owner's say-so.

**Q: How do you undo a wrong abstraction?**
> Inline into callers, simplify each one, then re-extract only what is really shared.

**Q: What is the rule of three?**
> Wait for three real instances, so the abstraction is based on evidence.

**Q: Why might two microservices duplicate code on purpose?**
> A shared library couples release cycles. Independent deployability is worth some duplication.
