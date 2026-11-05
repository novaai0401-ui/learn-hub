---
title: Truthiness, short-circuiting and nullish
description: The eight falsy values, how && and || return operands (not booleans), and when ?? is the right default.
minutes: 10
objectives:
  - List the falsy values and the common truthy surprises
  - Use && / || / ?? as value-selecting operators
  - Avoid the "0 is a valid value" bug with ??
---

## Explain it like I'm 10

When JavaScript needs a yes or no, it can treat any value as one. A handful of "empty-ish" values count as no; everything else counts as yes. The words "and", "or" and "or-else-if-missing" then pick one of two values instead of just saying yes or no.

Imagine a lunch line. "Or" means: take the first tray that has food on it. "And" means: only keep going if this tray has food, then take the next. "If missing" means: take the first tray unless it was never handed out at all.

Example: a player's score is 0. "score or 10" gives 10, because 0 counts as empty. "score if-missing 10" (written ??) keeps the 0, because 0 is a real score, not a missing one.

**Words to know**
- **Truthy / falsy**: values that act like yes or no in a condition; there are exactly eight falsy values.
- **Short-circuiting**: stopping early once the answer is known, without looking at the rest.
- **&& and ||**: "and" and "or"; they return one of the actual values, not just true or false.
- **?? (nullish coalescing)**: "use the right side only if the left is null or undefined".
- **Logical assignment**: shorthand like ||= that assigns only when the condition holds.

## Exactly eight falsy values

`false`, `0`, `-0`, `0n`, `""`, `null`, `undefined`, `NaN`. **Everything else is truthy** — including `"0"`, `"false"`, `[]`, `{}`, `function(){}`, `new Boolean(false)`, `-1`, `Infinity`.

```js run
const vals = [false, 0, -0, 0n, "", null, undefined, NaN, "0", "false", [], {}, -1, " "];
console.log(vals.map((v) => `${String(v) || '""'}:${v ? "T" : "F"}`).join(" "));
```

## && and || return an operand

They are **selection** operators, not boolean operators:

* `a || b` → `a` if `a` is truthy, else `b`.
* `a && b` → `a` if `a` is falsy, else `b`.

```js run
function explode() { throw new Error("never"); }
console.log(`${0 || "default"}`);       // default
console.log(`${"" || 0 || null || "x"}`); // x — first truthy, or the last value
console.log(`${1 && 2 && 3}`);          // 3 — last value if all truthy
console.log(`${1 && 0 && 3}`);          // 0 — first falsy
console.log(`${null && explode()}`);    // null — right side never evaluated (short-circuit)
```

The React idiom `{count && <Badge/>}` renders a literal `0` when `count` is 0 — because `&&` returns `0`, and React renders numbers. Use `count > 0 && …` or a ternary.

## ?? — nullish coalescing

`a ?? b` returns `b` only when `a` is `null` or `undefined`. Use it for defaults where `0`, `""` or `false` are valid values.

```js run
const config = { retries: 0, label: "", verbose: false, timeout: undefined };
console.log(`${config.retries || 3} vs ${config.retries ?? 3}`);     // 3 vs 0
console.log(`[${config.label || "untitled"}] vs [${config.label ?? "untitled"}]`); // [untitled] vs []
console.log(`${config.timeout ?? 5000}`);                            // 5000
// Mixing ?? with || or && without parentheses is a SyntaxError — the language forces clarity.
```

Pairs with optional chaining: `user?.address?.city ?? "unknown"`.

## Logical assignment (ES2021)

```js run
const opts = { retries: 0 };
opts.retries ||= 5;   // sets 5 — 0 is falsy (probably a bug)
opts.limit ??= 10;    // sets only if null/undefined
opts.limit &&= opts.limit * 2;  // assigns only if currently truthy
console.log(opts);
```

## Double negation and Boolean()

`!!x` and `Boolean(x)` are equivalent explicit conversions. `new Boolean(false)` is an object and therefore truthy — never use wrapper constructors.

## Exercise: safe defaults

`applyDefaults(input, defaults)` returns a new object where every key of `defaults` is taken from `input` unless the input value is `null`/`undefined`. `0`, `""` and `false` must be preserved from input. Extra keys from input are kept (after the default keys).

```js exercise id=apply-defaults
function applyDefaults(input, defaults) {
  // TODO
  return { ...defaults, ...input };
}

const out = applyDefaults(
  { retries: 0, name: "", debug: false, timeout: null, extra: "keep" },
  { retries: 3, name: "job", debug: true, timeout: 1000, region: "eu" }
);
console.log(out);
```

```text expect id=apply-defaults
{
  "retries": 0,
  "name": "",
  "debug": false,
  "timeout": 1000,
  "region": "eu",
  "extra": "keep"
}
```

```js solution id=apply-defaults
function applyDefaults(input, defaults) {
  const result = {};
  for (const key of Object.keys(defaults)) {
    result[key] = input[key] ?? defaults[key];
  }
  for (const key of Object.keys(input)) {
    if (!(key in result)) result[key] = input[key];
  }
  return result;
}

const out = applyDefaults(
  { retries: 0, name: "", debug: false, timeout: null, extra: "keep" },
  { retries: 3, name: "job", debug: true, timeout: 1000, region: "eu" }
);
console.log(out);
```

## Exercise: predict the selections

Fill in `predicted` by hand (reason it through, don't run the expressions first), then run to check.

```js exercise id=predict-logical
const results = [
  0 || "a",
  "" ?? "b",
  null ?? 0 ?? "c",
  "x" && "" && "y",
  [] && "arr",
  NaN || undefined || "last",
];
// TODO: write the array you predict as literals
const predicted = [];
console.log(JSON.stringify(results) === JSON.stringify(predicted) ? "correct" : `nope: ${JSON.stringify(results)}`);
```

```text expect id=predict-logical
correct
```

```js solution id=predict-logical
const results = [
  0 || "a",
  "" ?? "b",
  null ?? 0 ?? "c",
  "x" && "" && "y",
  [] && "arr",
  NaN || undefined || "last",
];
const predicted = ["a", "", 0, "", "arr", "last"];
console.log(JSON.stringify(results) === JSON.stringify(predicted) ? "correct" : `nope: ${JSON.stringify(results)}`);
```

## Interview check

**Q: What does `a || b` return — a boolean?**
> No: the value of the first truthy operand, or the last operand. Only `!` returns a boolean.

**Q: When should you use `??` instead of `||`?**
> When falsy values like `0`, `""` or `false` are legitimate inputs that must not be replaced by the default. `||` treats them as missing.

**Q: Why does `{items.length && <List/>}` sometimes render "0"?**
> `0 && x` evaluates to `0`, which React renders as text. Convert to boolean (`items.length > 0 &&`) or use a ternary.

**Q: Is `[]` truthy? `"0"`? `new Boolean(false)`?**
> All truthy. Only the eight falsy primitives are falsy; every object is truthy.

**Q: Why can't you write `a ?? b || c`?**
> The spec deliberately makes mixing `??` with `||`/`&&` without parentheses a SyntaxError, because the precedence would be ambiguous to humans.
