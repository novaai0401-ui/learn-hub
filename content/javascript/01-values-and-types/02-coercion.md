---
title: Type coercion
description: ToPrimitive, ToNumber, ToString and ToBoolean — the four abstract operations behind every "wat" in JavaScript.
minutes: 14
objectives:
  - Walk through the ToPrimitive algorithm (valueOf / toString / Symbol.toPrimitive)
  - Predict the result of + and - on mixed operands
  - Explain the famous [] + {} and [] == ![] results from the spec, not from memory
---

## Explain it like I'm 10

Sometimes you ask JavaScript to combine two values of different kinds, like adding a word to a number. Instead of refusing, it quietly converts one of them first. That quiet conversion is called coercion, and it follows fixed rules, so the results are predictable once you know the rules.

Picture a shop that only takes coins. You hand over a paper note, and the shopkeeper swaps it for coins before taking payment. You never asked for the swap, it just happened.

Example: "5" plus 1 gives "51" (the number became text and was glued on), but "5" minus 1 gives 4 (minus only works on numbers, so the text became a number).

Where the picture stops working: the shopkeeper always gives fair change, but JavaScript's swaps can surprise you, so the lesson teaches the exact rules.

**Words to know**
- **Coercion**: automatic conversion of a value from one type to another.
- **ToPrimitive**: the rule that turns an object into a simple value, using valueOf or toString.
- **ToNumber / ToString / ToBoolean**: the rules for converting a value into a number, text, or true/false.
- **Symbol.toPrimitive**: a special method you can add to your own object to control how it converts.

## Coercion is deterministic

Every "weird" JavaScript result follows a small set of **abstract operations** from the spec. Learn four and the trivia becomes derivable:

| Operation | Rules worth knowing |
|---|---|
| `ToBoolean` | Exactly 8 falsy values: `false, 0, -0, 0n, "", null, undefined, NaN`. Everything else is truthy, including `[]`, `{}`, `"0"`, `"false"`. |
| `ToNumber` | `"" → 0`, `"  12  " → 12`, `"12px" → NaN`, `null → 0`, `undefined → NaN`, `true → 1`, `[] → 0` (via `""`), `[5] → 5`, `{} → NaN`. |
| `ToString` | `null → "null"`, `[1,[2,3]] → "1,2,3"` (join), `{} → "[object Object]"`, `-0 → "0"`. |
| `ToPrimitive(hint)` | For objects: with hint `"number"` call `valueOf()` then `toString()`; with hint `"string"` the reverse; `Symbol.toPrimitive` overrides both. `Date` defaults to hint `"string"`; everything else defaults to `"number"`. |

```js run
// ToNumber in action: unary + is the cleanest way to invoke it
for (const v of ["", " 12 ", "12px", null, undefined, true, [], [5], [1, 2], {}, "0x1f", "1e3"]) {
  console.log(`${JSON.stringify(v) ?? "undefined"} -> ${+v}`);
}
```

## The + operator

`a + b`: apply `ToPrimitive` (default hint) to both. If **either** result is a string → concatenate (`ToString` both). Otherwise → numeric addition (`ToNumber` both). Every other arithmetic operator (`-`, `*`, `/`, `%`, `**`) is numeric only.

```js run
console.log(`${1 + "2"}`);        // "12"  string wins
console.log(`${1 - "2"}`);        // -1    minus is numeric only
console.log(`${"3" * "4"}`);      // 12
console.log(`${true + true}`);    // 2
console.log(`${[] + []}`);        // ""    both become ""
console.log(`${[] + {}}`);        // "[object Object]"
console.log(`${[1, 2] + [3]}`);   // "1,23"
console.log(`${1 + null}`);       // 1
console.log(`${1 + undefined}`);  // NaN
console.log(`${"5" - - "2"}`);    // 7  ("5" - (-"2"))
```

> Interview trap: `{} + []` typed at a REPL prints `0` because `{}` is parsed as an empty **block**, leaving `+[]` → `0`. Inside an expression (`({} + [])`) it is `"[object Object]"`.

## Controlling coercion of your own objects

```js run
const money = {
  amount: 42,
  valueOf() { return this.amount; },
  toString() { return `$${this.amount}`; },
};
console.log(`${money + 1}`);        // 43 — default hint tries valueOf first
console.log(`${money}`);            // $42 — template literal uses hint "string"
console.log(`${money > 40}`);       // true — relational operators use hint "number"

const temp = {
  [Symbol.toPrimitive](hint) {
    return hint === "string" ? "hot" : 100;
  },
};
console.log(`${temp * 2} ${String(temp)} ${temp + ""}`); // 200 hot 100
```

## Explicit beats implicit

Senior code converts on purpose: `Number(x)`, `String(x)`, `Boolean(x)`, `parseInt(x, 10)`, `!!x`. Know the differences:

```js run
console.log(`${Number("12px")} vs ${parseInt("12px", 10)}`);  // NaN vs 12
console.log(`${Number("")} vs ${parseInt("", 10)}`);          // 0 vs NaN
console.log(`${Number(null)} vs ${Number(undefined)}`);       // 0 vs NaN
console.log(`${parseFloat("3.14abc")} ${parseInt("08")}`);    // 3.14 8
console.log(`${String([1, [2, 3]])} | ${String({})} | ${String(Symbol("x"))}`);
```

## Exercise: implement toNumberLoosely

Write a function that mirrors the engine's `ToNumber` for the cases below **without** using `+v`, `Number(v)` or `parseFloat` on the original value — switch on `typeof` and recurse for arrays via `ToString`. (You may use `Number()` on a *string* you built yourself.)

```js exercise id=to-number
function toNumber(v) {
  // TODO: handle null, undefined, boolean, number, string, array (via join), plain object (NaN)
  return 0;
}

for (const v of [null, undefined, true, false, 7, "  8 ", "", "x", [], [3], [1, 2], {}]) {
  console.log(`${toNumber(v)}`);
}
```

```text expect id=to-number
0
NaN
1
0
7
8
0
NaN
0
3
NaN
NaN
```

```js solution id=to-number
function toNumber(v) {
  if (v === null) return 0;
  if (v === undefined) return NaN;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const t = v.trim();
    return t === "" ? 0 : Number(t);
  }
  if (Array.isArray(v)) return toNumber(v.join(","));
  return NaN; // plain object → "[object Object]" → NaN
}

for (const v of [null, undefined, true, false, 7, "  8 ", "", "x", [], [3], [1, 2], {}]) {
  console.log(`${toNumber(v)}`);
}
```

## Exercise: a Vector that coerces

Make `Vector` so that `v1 + v2` concatenates readable strings while `v1 * 2` uses the vector's magnitude. (Hint: `Symbol.toPrimitive` with hint `"default"` vs `"number"`.)

```js exercise id=vector-coerce
class Vector {
  constructor(x, y) { this.x = x; this.y = y; }
  // TODO: add [Symbol.toPrimitive](hint)
}

const a = new Vector(3, 4);
const b = new Vector(0, 1);
console.log(`${a + b}`);   // (3,4)(0,1)
console.log(`${a * 2}`);   // 10
console.log(`${a}`);       // (3,4)
```

```text expect id=vector-coerce
(3,4)(0,1)
10
(3,4)
```

```js solution id=vector-coerce
class Vector {
  constructor(x, y) { this.x = x; this.y = y; }
  [Symbol.toPrimitive](hint) {
    if (hint === "number") return Math.hypot(this.x, this.y);
    return `(${this.x},${this.y})`; // "string" and "default"
  }
}

const a = new Vector(3, 4);
const b = new Vector(0, 1);
console.log(`${a + b}`);
console.log(`${a * 2}`);
console.log(`${a}`);
```

## Interview check

**Q: Why is `[] + {}` `"[object Object]"` but `[] - {}` `NaN`?**
> `+` calls ToPrimitive on both; `[]` → `""`, `{}` → `"[object Object]"`; one is a string so it concatenates. `-` is numeric only: `""` → 0, `"[object Object]"` → NaN, 0 − NaN = NaN.

**Q: Order of `valueOf` and `toString` during coercion?**
> Depends on the hint. Hint `number` (arithmetic, relational): `valueOf` then `toString`. Hint `string` (template literal, `String()`, property keys): `toString` then `valueOf`. Hint `default` (`+`, `==`) behaves like `number` except for `Date`, which behaves like `string`. A result that is still an object is skipped; if both return objects → TypeError.

**Q: `parseInt` vs `Number`?**
> `parseInt` parses a leading integer prefix and ignores the rest (`"12px"` → 12), accepts a radix, returns NaN for empty. `Number` converts the whole string strictly (`"12px"` → NaN, `""` → 0, understands `"0x1f"`, `"1e3"`, `Infinity`).

**Q: Why does `"b" + "a" + +"a" + "a"` produce `"baNaNa"`?**
> `+"a"` is unary plus → NaN; concatenating `"ba" + NaN + "a"` gives `"baNaNa"`.

**Q: How would you make an object safe from accidental coercion?**
> Define `[Symbol.toPrimitive]` that throws, or return a clear representation. The Temporal API throws on implicit coercion to avoid silent bugs.
