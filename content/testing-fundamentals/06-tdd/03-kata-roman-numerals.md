---
title: "Kata: Roman numerals, step by step"
description: Seven red-green-refactor cycles from nothing to a data-driven algorithm.
minutes: 13
objectives:
  - Walk a kata cycle by cycle
  - See duplication turn into a table
---

## Explain it like I'm 10

A kata is a small practice exercise repeated to build skill. Here you use TDD to build a function that turns normal numbers into Roman numerals, one tiny test at a time, until the code becomes a neat table-driven solution.

It is like learning a karate move by doing the same sequence again and again until it is smooth. Each step is small and checked.

Tiny example: 1 is I, 2 is II, 3 is III, 4 is IV, 5 is V, 9 is IX, 10 is X. Start with "1 gives I". Then "2 gives II" pushes you to repeat I. Later "4 gives IV" shows that some pairs act as their own symbol. In the end a table of values from 1,000 down to 1, with their symbols, does the whole job.

Words to know:
- Kata: a short exercise practised many times.
- Roman numerals: the number system using I, V, X, L, C, D and M.
- Cycle: one round of red, green and refactor.
- Data-driven: logic driven by a table of values instead of many if statements.
- Inverse: the reverse function, here Roman numerals back to numbers.

## The test list

1 → I, 2 → II, 3 → III, 4 → IV, 5 → V, 9 → IX, 10 → X, 40, 90, 400, 900, 3999.

## The cycles

**1.** `1 → "I"`. Fake: `return "I"`.

**2.** `2 → "II"`. Triangulate with an `if`.

**3.** `3 → "III"`. The third `if` is duplication, so use a loop: `"I".repeat(n)`.

**4.** `5 → "V"`, then `6 → "VI"`. Add: `if (n >= 5) { out += "V"; n -= 5; }`.

**5.** `10 → "X"`, `30 → "XXX"`: same shape in a `while`.

**6.** Refactor: the three blocks differ only in data. Extract a table of value and symbol. No test changed. That is the insight of the kata.

**7.** `4 → "IV"`, `9 → "IX"`: instead of special cases, add rows to the table.

```typescript run
function v3(n: number) { return "I".repeat(n); }
function v5(n: number) {
  let out = "";
  while (n >= 10) { out += "X"; n -= 10; }
  if (n >= 5) { out += "V"; n -= 5; }
  return out + "I".repeat(n);
}
const TABLE: [number, string][] = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
function roman(n: number) {
  let out = "";
  for (const [v, s] of TABLE) while (n >= v) { out += s; n -= v; }
  return out;
}
console.log("v3(3):", v3(3), " v5(16):", v5(16), " v5(4) wrong:", v5(4));
for (const n of [1, 4, 9, 14, 40, 90, 400, 1994, 3999]) console.log(n, roman(n));
```

The final code has no special cases. Tests pushed specifics into data. Note `v5(4)` shows how tests reveal the gap.

## Exercise: the inverse, test-driven

Implement `fromRoman`, then a round-trip check over 1 to 3999.

```typescript exercise id=roman
const TABLE: [number, string][] = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
function roman(n: number) { let o = ""; for (const [v, s] of TABLE) while (n >= v) { o += s; n -= v; } return o; }
function fromRoman(s: string): number {
  return 0; // TODO
}
console.log(fromRoman("MCMXCIV"));
let bad = 0;
for (let n = 1; n <= 3999; n++) if (fromRoman(roman(n)) !== n) bad++;
console.log("bad", bad);
```

```text expect id=roman
1994
bad 0
```

```typescript solution id=roman
const TABLE: [number, string][] = [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]];
function roman(n: number) { let o = ""; for (const [v, s] of TABLE) while (n >= v) { o += s; n -= v; } return o; }
function fromRoman(s: string): number {
  let n = 0;
  for (const [v, sym] of TABLE) while (s.startsWith(sym)) { n += v; s = s.slice(sym.length); }
  return n;
}
console.log(fromRoman("MCMXCIV"));
let bad = 0;
for (let n = 1; n <= 3999; n++) if (fromRoman(roman(n)) !== n) bad++;
console.log("bad", bad);
```

## Interview check

**Q: What does this kata teach?**
> Duplication in structure becomes data during refactoring, and special cases vanish.

**Q: Why did no test change at step 6?**
> Refactoring changes structure only; tests are the safety net.

**Q: What order should the table be in?**
> Descending, since the greedy loop depends on it. Tests catch a wrong order.

**Q: Would you test every value?**
> Examples for rules, then a round-trip property for wide coverage.

**Q: How do you stop a kata from being theatre?**
> Practise the rhythm; do not pretend you would never see the end state. On real work, adjust step size.
