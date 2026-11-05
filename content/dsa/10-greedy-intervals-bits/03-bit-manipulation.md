---
title: Bit manipulation
description: JavaScript's 32-bit bitwise semantics, masks and common tricks, XOR identities, counting bits, power-of-two checks and bitmask subsets.
minutes: 14
objectives:
  - Explain how JavaScript bitwise operators convert numbers to 32-bit integers
  - Use masks, XOR and n & (n-1) tricks fluently
  - Solve single number, counting bits, and missing number in O(n)/O(1) space
---

## Explain it like I'm 10

Computers store numbers as rows of 0s and 1s, called bits. Bit manipulation means working directly with those bits, which allows some very fast tricks.

**Picture it:** a row of light switches, each on or off. The number 5 is three switches: on, off, on, meaning 4 + 0 + 1. You can flip, test or combine switches. XOR is a special switch rule: same gives off, different gives on; so doing XOR twice with the same number undoes it.

**Tiny example:** [4, 1, 2, 1, 2], every number twice but one. XOR them all: pairs cancel, leaving 4. Is 8 a power of two? 8 is 1000 and 7 is 0111; AND gives 0, so yes.

In JavaScript, bitwise operators work on 32-bit signed integers, so very large numbers get cut.

**Words to know:**
- **Bit**: a single 0 or 1.
- **AND, OR, XOR, NOT**: rules combining bits.
- **Shift**: move bits left or right, like multiplying or dividing by 2.
- **Mask**: a pattern of bits used to pick out certain bits.
- **Bitmask subset**: using bits to mark which items are chosen.
- **32-bit signed**: JavaScript's bitwise number format.
- **Unsigned shift (>>>)**: shifts in zeros, treating the number as non-negative.

## JavaScript specifics

JavaScript numbers are 64-bit doubles. **Bitwise operators convert to a 32-bit signed integer** (ToInt32), operate, and convert back.

- `~~x` and `x | 0` truncate toward zero, but only correctly for |x| < 2³¹.
- `>>` is an arithmetic (sign-propagating) shift. `>>>` is a logical (zero-fill) shift and yields an unsigned 32-bit result.
- `1 << 31` is `-2147483648`, and `1 << 32` is `1`, because the shift count is taken mod 32.
- For more than 32 bits, use `BigInt` (`1n << 40n`), which can't be mixed with Number in the same operation.

```js run
console.log(1 << 31, 1 << 32, (1 << 31) >>> 0);
console.log(-8 >> 1, -8 >>> 28, ~5, 2 ** 31 | 0);
console.log((5).toString(2), parseInt("1011", 2), (1n << 40n).toString());
```

## The toolkit

| Trick | Expression | Use |
|---|---|---|
| Test bit i | `(x >> i) & 1` | flags, masks |
| Set or clear bit i | `x \| (1 << i)`, `x & ~(1 << i)` | permission bitsets |
| Toggle bit i | `x ^ (1 << i)` | |
| Clear the lowest set bit | `x & (x - 1)` | popcount, power-of-two test |
| Isolate the lowest set bit | `x & -x` | Fenwick trees |
| Power of two | `x > 0 && (x & (x - 1)) === 0` | |
| XOR identities | `a ^ a = 0`, `a ^ 0 = a`, commutative | find the odd one out |

React uses bitmasks internally for fiber flags and lanes (priority sets), because combining and testing sets of flags with `|` and `&` is O(1).

## Exercise: single number family

1. `single(a)`: every element appears twice except one. XOR everything. O(n), O(1) space.
2. `missing(a)`: the numbers 0..n with one missing. XOR the indices and the values together.
3. `twoSingles(a)`: two numbers appear once and all others twice. XOR everything to get `x = p ^ q`, take the lowest set bit `x & -x`, and split the numbers into two groups by it. Return them sorted ascending.

```js exercise id=dsa-single-number
function single(a) { return 0; }
function missing(a) { return 0; }
function twoSingles(a) { return []; }
console.log(single([2, 2, 1]), single([4, 1, 2, 1, 2]), single([-7]));
console.log(missing([3, 0, 1]), missing([0, 1]), missing([9, 6, 4, 2, 3, 5, 7, 0, 1]));
console.log(JSON.stringify(twoSingles([1, 2, 1, 3, 2, 5])), JSON.stringify(twoSingles([-1, 0])));
```

```text expect id=dsa-single-number
1 4 -7
2 2 8
[3,5] [-1,0]
```

```js solution id=dsa-single-number
function single(a) { return a.reduce((x, y) => x ^ y, 0); }
function missing(a) { let x = a.length; for (let i = 0; i < a.length; i++) x ^= i ^ a[i]; return x; }
function twoSingles(a) {
  const x = a.reduce((p, q) => p ^ q, 0), bit = x & -x;
  let p = 0, q = 0;
  for (const v of a) if (v & bit) p ^= v; else q ^= v;
  return [p, q].sort((m, n) => m - n);
}
console.log(single([2, 2, 1]), single([4, 1, 2, 1, 2]), single([-7]));
console.log(missing([3, 0, 1]), missing([0, 1]), missing([9, 6, 4, 2, 3, 5, 7, 0, 1]));
console.log(JSON.stringify(twoSingles([1, 2, 1, 3, 2, 5])), JSON.stringify(twoSingles([-1, 0])));
```

## Exercise: count bits, power of two, reverse bits

1. `popcount(n)` uses Kernighan's method: loop `n &= n - 1`. That's O(number of set bits). Work on `n >>> 0`, or negatives never reach 0 correctly.
2. `countBitsUpTo(n)` returns the array for 0..n using the DP `bits[i] = bits[i >> 1] + (i & 1)`, which is O(n).
3. `reverseBits(n)` reverses 32 unsigned bits and returns an unsigned number (use `>>> 0`).

```js exercise id=dsa-count-bits
function popcount(n) { return 0; }
function countBitsUpTo(n) { return []; }
function reverseBits(n) { return 0; }
function isPow2(n) { return false; }
console.log(popcount(11), popcount(128), popcount(-1), popcount(0));
console.log(JSON.stringify(countBitsUpTo(5)));
console.log(reverseBits(43261596), reverseBits(4294967293), reverseBits(1));
console.log([1, 16, 218, 0, -16, 1024].map(isPow2).join(","));
```

```text expect id=dsa-count-bits
3 1 32 0
[0,1,1,2,1,2]
964176192 3221225471 2147483648
true,true,false,false,false,true
```

```js solution id=dsa-count-bits
function popcount(n) { let x = n >>> 0, c = 0; while (x) { x = (x & (x - 1)) >>> 0; c++; } return c; }
function countBitsUpTo(n) { const b = [0]; for (let i = 1; i <= n; i++) b[i] = b[i >> 1] + (i & 1); return b; }
function reverseBits(n) { let r = 0; for (let i = 0; i < 32; i++) { r = (r << 1) | (n & 1); n >>>= 1; } return r >>> 0; }
function isPow2(n) { return n > 0 && (n & (n - 1)) === 0; }
console.log(popcount(11), popcount(128), popcount(-1), popcount(0));
console.log(JSON.stringify(countBitsUpTo(5)));
console.log(reverseBits(43261596), reverseBits(4294967293), reverseBits(1));
console.log([1, 16, 218, 0, -16, 1024].map(isPow2).join(","));
```

## Interview check

**Q: What does `x | 0` do to 3e9 in JavaScript?**
> ToInt32 wraps modulo 2³², so 3,000,000,000 becomes −1,294,967,296. Bitwise truncation is only safe for |x| < 2³¹. Use `Math.trunc` for larger values.

**Q: Why does `x & (x − 1)` clear the lowest set bit?**
> Subtracting 1 flips the lowest set bit to 0 and every zero below it to 1. ANDing with the original keeps the higher bits and zeroes that whole low run.

**Q: Why does XOR find the single number?**
> XOR is associative and commutative, and `a ^ a = 0`. All the pairs cancel, whatever the order, leaving the unique value. O(n) time, O(1) space.

**Q: When would you use a bitmask in a front-end codebase?**
> Compact feature or permission flags (`READ | WRITE`), enum sets, and DP over subsets (n ≤ 20) such as travelling salesman `dp[mask][i]`. It is also how React's internals use lanes and flags. For readability in app code, a `Set` of strings is often better.

**Q: What does `>>>` give you that `>>` doesn't?**
> A zero-fill shift that treats the value as unsigned 32-bit. `-1 >>> 0` is 4294967295. Use it to print or compare unsigned results (hashes, reversed bits). `>>` keeps the sign bit.
