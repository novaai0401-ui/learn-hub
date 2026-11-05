---
title: Numbers, NaN and floating point
description: Why 0.1 + 0.2 is not 0.3, safe integers, NaN detection, and the right way to compare and round money.
minutes: 12
objectives:
  - Explain IEEE-754 double precision and MAX_SAFE_INTEGER
  - Detect NaN correctly and know why isNaN is a trap
  - Round and compare floats safely
---

## Explain it like I'm 10

JavaScript stores every ordinary number in one format that is very fast but can only hold a fixed number of digits. Most numbers fit, but some fractions cannot be written exactly, so tiny rounding crumbs appear. There is also a special "not a number" value for maths that has no sensible answer.

Think of measuring with a ruler that only has a certain number of marks. One third of a centimetre falls between marks, so you write the nearest mark. Add a few of those and the crumbs show.

Example: 0.1 plus 0.2 shows as 0.30000000000000004, not 0.3. That is why shops count money in whole cents: 10 cents plus 20 cents is exactly 30 cents.

**Words to know**
- **Floating point (IEEE-754)**: the standard binary format JavaScript uses for numbers.
- **MAX_SAFE_INTEGER**: the biggest whole number that can be stored without losing exactness.
- **NaN**: "not a number", the result of maths like 0 divided by 0; it is not equal even to itself.
- **isNaN vs Number.isNaN**: the old one converts first and gets fooled; the new one does not.
- **Rounding**: choosing the nearest allowed value, for example to two decimal places.

## One number type

JavaScript `number` is a 64-bit IEEE-754 double: 53 bits of integer precision, so integers are exact only up to `Number.MAX_SAFE_INTEGER` (2^53 − 1 = 9007199254740991). Beyond that, consecutive integers collide. For larger integers use `BigInt`.

```js run
console.log(`${0.1 + 0.2}`);                         // 0.30000000000000004
console.log(`${0.1 + 0.2 === 0.3}`);                 // false
console.log(`${Number.MAX_SAFE_INTEGER}`);
console.log(`${2 ** 53 === 2 ** 53 + 1}`);           // true — precision lost
console.log(`${9007199254740993n}`);                 // BigInt keeps it exact
console.log(`${(1.005).toFixed(2)}`);                // "1.00" not "1.01" — stored value is slightly below 1.005
console.log(`${1 / 0} ${-1 / 0} ${0 / 0}`);          // Infinity -Infinity NaN
console.log(`${Number.EPSILON}`);                    // smallest gap above 1
```

Why `0.1 + 0.2 !== 0.3`: 0.1 and 0.2 cannot be represented exactly in binary (like 1/3 in decimal). Their stored approximations sum to a value whose nearest double is not the one stored for 0.3.

### Comparing floats

```js run
const nearlyEqual = (a, b, eps = Number.EPSILON) => Math.abs(a - b) < eps * Math.max(1, Math.abs(a), Math.abs(b));
console.log(`${nearlyEqual(0.1 + 0.2, 0.3)}`);

// Money: work in integer cents, never in floating dollars
const cents = 1999 + 2001;
console.log(`$${(cents / 100).toFixed(2)}`);
```

## NaN

`NaN` is the only value that is not equal to itself. That gives you three detection strategies:

```js run
const v = NaN;
console.log(`${v !== v}`);                 // true — the classic trick
console.log(`${Number.isNaN(v)}`);         // true — type-safe (ES2015)
console.log(`${Object.is(v, NaN)}`);       // true

// The trap: global isNaN coerces first
console.log(`${isNaN("hello")} ${Number.isNaN("hello")}`);   // true false
console.log(`${isNaN(undefined)} ${Number.isNaN(undefined)}`); // true false
```

NaN is *contagious*: any arithmetic with NaN yields NaN, and `Math.max(1, NaN)` is NaN. Common sources: `parseInt("abc")`, `undefined + 1`, `Math.sqrt(-1)`, `"a" * 2`, reading a missing object property and doing math with it.

## Rounding

`Math.round(-2.5)` is `-2` (rounds half toward +∞), `toFixed` returns a **string** and uses the binary value, `Math.trunc` drops the fraction, `~~x` and `x | 0` truncate to 32-bit (fast but break above 2^31).

```js run
console.log(`${Math.round(2.5)} ${Math.round(-2.5)} ${Math.round(-2.6)}`); // 3 -2 -3
console.log(`${Math.trunc(-4.7)} ${Math.floor(-4.7)} ${Math.ceil(-4.2)}`);  // -4 -5 -4
console.log(`${typeof (3.14159).toFixed(2)}`);                             // string
console.log(`${1.005 * 100}`);                                             // 100.49999999999999

// Robust rounding to 2 decimals: shift with exponent notation instead of multiplying
const round2 = (n) => Number(Math.round(Number(n + "e2")) + "e-2");
console.log(`${round2(1.005)} ${round2(2.345)} ${round2(10)}`);              // 1.01 2.35 10
```

## Number parsing & checks summary

```js run
console.log(`${Number.isInteger(5.0)} ${Number.isInteger(5.5)}`);
console.log(`${Number.isSafeInteger(2 ** 53)} ${Number.isSafeInteger(2 ** 53 - 1)}`);
console.log(`${Number.isFinite("5")} ${isFinite("5")}`);   // false true — same coercion trap
console.log(`${(255).toString(16)} ${(255).toString(2)} ${parseInt("ff", 16)}`);
console.log(`${(1234.5678).toPrecision(6)} ${(0.000001234).toExponential(2)}`);
```

## Exercise: sum of valid numbers

Given a mixed array, sum only the values that are real finite numbers — skip `NaN`, `Infinity`, strings (even numeric ones), `null`, booleans.

```js exercise id=sum-finite
function sumFinite(values) {
  // TODO
  return 0;
}

console.log(`${sumFinite([1, 2.5, NaN, "3", Infinity, null, true, -1, 0.5])}`);
console.log(`${sumFinite([])}`);
```

```text expect id=sum-finite
3
0
```

```js solution id=sum-finite
function sumFinite(values) {
  return values.reduce((acc, v) => (Number.isFinite(v) ? acc + v : acc), 0);
}

console.log(`${sumFinite([1, 2.5, NaN, "3", Infinity, null, true, -1, 0.5])}`);
console.log(`${sumFinite([])}`);
```

## Exercise: format cents

Write `formatCents(cents)` → `"$12.34"`, handling negatives as `"-$0.05"` and thousands separators via `toLocaleString("en-US")`. Work with integers only.

```js exercise id=format-cents
function formatCents(cents) {
  // TODO
  return "";
}

console.log(formatCents(1234));
console.log(formatCents(-5));
console.log(formatCents(123456789));
console.log(formatCents(0));
```

```text expect id=format-cents
$12.34
-$0.05
$1,234,567.89
$0.00
```

```js solution id=format-cents
function formatCents(cents) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  const rem = String(abs % 100).padStart(2, "0");
  return `${sign}$${dollars}.${rem}`;
}

console.log(formatCents(1234));
console.log(formatCents(-5));
console.log(formatCents(123456789));
console.log(formatCents(0));
```

## Interview check

**Q: Why does `0.1 + 0.2 !== 0.3` and how do you compare floats?**
> Binary doubles cannot represent 0.1 or 0.2 exactly; rounding errors accumulate. Compare with a tolerance (`Math.abs(a-b) < Number.EPSILON * scale`) or avoid floats for money by using integer minor units or a decimal library.

**Q: `isNaN` vs `Number.isNaN`?**
> Global `isNaN` coerces its argument first, so `isNaN("abc")` is true. `Number.isNaN` returns true only for the actual NaN value.

**Q: What is `Number.MAX_SAFE_INTEGER` and what happens past it?**
> 2^53 − 1. Beyond it, not every integer is representable: `2**53 + 1 === 2**53`. 64-bit IDs from databases must be transported as strings or BigInt.

**Q: Why is `Math.round(-2.5)` `-2`?**
> JavaScript rounds .5 toward positive infinity, not away from zero. Use `Math.sign(n) * Math.round(Math.abs(n))` for "round half away from zero".

**Q: Can you store a JavaScript number in JSON losslessly?**
> Finite numbers yes, but `NaN` and `Infinity` serialize as `null`, and `-0` becomes `0`.
