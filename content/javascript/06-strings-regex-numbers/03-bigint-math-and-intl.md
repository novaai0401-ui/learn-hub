---
title: BigInt, money math and Intl
description: Safe integers, BigInt rules, avoiding float errors with money, rounding correctly and locale-aware formatting.
minutes: 11
objectives:
  - Know when Number loses precision and when to reach for BigInt
  - Handle money and rounding without float surprises
  - Format numbers, currencies, dates and plurals with Intl
---

## Explain it like I'm 10

Normal JavaScript numbers lose exactness once whole numbers get huge, and they make small errors with fractions. BigInt is a separate kind of number for exact whole numbers of any size. For money, the safe habit is to count in the smallest unit, like cents. Intl is the built-in tool for showing numbers, prices and dates the way people in each country expect.

Think of a calculator with a limited screen. Past a certain length it starts guessing the last digits. BigInt is a calculator with an endless paper roll.

Example: split a $10 bill (1000 cents) between 3 friends: 334, 333 and 333 cents, which add back up to exactly 1000, so nothing is lost. Intl's US-dollar formatter then shows 1234.5 as "$1,234.50".

**Words to know**
- **Safe integer**: a whole number small enough to be stored exactly (up to 2^53 minus 1).
- **BigInt**: an exact whole-number type written with an n, like 10n; it cannot mix directly with normal numbers.
- **Minor units**: the smallest money unit, like cents or paise.
- **Intl**: built-in formatting for numbers, currencies, dates and plurals by locale.
- **Locale**: a language and region setting, like en-US.

## Beyond 2^53

`Number` is an IEEE-754 double: integers are exact only up to `Number.MAX_SAFE_INTEGER` (2^53 − 1). Above that, distinct integers collide. This bites with 64-bit IDs from APIs (Twitter's snowflake IDs are why APIs send `id_str`).

```js run
const max = Number.MAX_SAFE_INTEGER;
console.log(`${max} ${max + 1 === max + 2} ${Number.isSafeInteger(max + 1)}`);
console.log(JSON.parse('{"id": 9007199254740993}').id);    // silently rounded
const big = 9007199254740993n;
console.log(`${big + 1n} ${typeof big} ${2n ** 64n}`);
try { console.log(big + 1); } catch (e) { console.log(`${e.name}: cannot mix`); }
console.log(`${7n / 2n} ${1n == 1} ${1n === 1}`);           // integer division; loose equal works
```

BigInt: no mixing with Number in arithmetic, no `Math.*`, division truncates, `JSON.stringify` throws on it (add a `toJSON` or replacer).

## Money: use integer minor units

`0.1 + 0.2 !== 0.3` because those decimals are not representable in binary. Store cents as integers (or BigInt), convert only for display.

```js run
console.log(`${0.1 + 0.2} ${(0.1 * 3).toFixed(2)} ${1.005.toFixed(2)}`); // 1.005 is really 1.00499...
const cents = [1999, 1, 500];
const total = cents.reduce((a, b) => a + b, 0);
console.log((total / 100).toFixed(2));
console.log(`${Math.round(-2.5)} ${Math.round(2.5)} ${Math.trunc(-2.7)} ${Math.floor(-2.7)}`);
```

## Intl

`Intl` gives locale-correct formatting without libraries. Always pass explicit locales and options for reproducible output.

```js run
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
console.log(usd.format(1234.5));
console.log(new Intl.NumberFormat("en-US", { notation: "compact" }).format(1500000));
console.log(new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 }).format(0.1234));
const pr = new Intl.PluralRules("en-US", { type: "ordinal" });
const suffix = { one: "st", two: "nd", few: "rd", other: "th" };
console.log([1, 2, 3, 4, 11, 22].map(n => n + suffix[pr.select(n)]).join(" "));
const d = new Date(Date.UTC(2024, 0, 15, 12));
console.log(new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(d));
```

> Construct `Intl.*Format` objects once and reuse them: creation is expensive, formatting is cheap.

## Exercise: split a bill

Write `split(totalCents, n)` that divides an integer amount into `n` integer parts that differ by at most 1 cent and sum exactly to the total (larger parts first). Then format each with the given `usd` formatter.

```js exercise id=split-bill
function split(totalCents, n) {
  // TODO
  return [];
}
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const parts = split(1000, 3);
console.log(parts.map(c => usd.format(c / 100)).join(" | "));
console.log(parts.reduce((a, b) => a + b, 0));
```

```text expect id=split-bill
$3.34 | $3.33 | $3.33
1000
```

```js solution id=split-bill
function split(totalCents, n) {
  const base = Math.floor(totalCents / n);
  const rem = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const parts = split(1000, 3);
console.log(parts.map(c => usd.format(c / 100)).join(" | "));
console.log(parts.reduce((a, b) => a + b, 0));
```

## Exercise: BigInt factorial

Write `factorial(n)` returning a BigInt, and print `factorial(25)` as a string plus whether `Number(factorial(25))` is a safe integer.

```js exercise id=bigint-factorial
function factorial(n) {
  // TODO
  return 1n;
}
const f = factorial(25);
console.log(f.toString());
console.log(Number.isSafeInteger(Number(f)));
```

```text expect id=bigint-factorial
15511210043330985984000000
false
```

```js solution id=bigint-factorial
function factorial(n) {
  let r = 1n;
  for (let i = 2n; i <= BigInt(n); i++) r *= i;
  return r;
}
const f = factorial(25);
console.log(f.toString());
console.log(Number.isSafeInteger(Number(f)));
```

## Interview check

**Q: Why is `0.1 + 0.2 !== 0.3` and how do you compare floats?**
> Binary floating point cannot represent 0.1 exactly. Compare with a tolerance: `Math.abs(a - b) < Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b))`, or avoid floats with integer units.

**Q: How do you handle 64-bit IDs from an API?**
> Have the API send them as strings; `JSON.parse` would round them. If you must parse, use a reviver with the source text (`JSON.parse` with `context.source` in newer engines) or a library, then BigInt.

**Q: When do you use BigInt?**
> Exact integers beyond 2^53: IDs, cryptography, high-precision counters. Not for money with decimals (use integer minor units or a decimal library) and not in hot numeric loops (slower).

**Q: Why prefer `Intl` over hand-rolled formatting?**
> It handles separators, currency placement, plural rules, calendars and time zones per locale, and ships in the engine (zero bundle cost).
