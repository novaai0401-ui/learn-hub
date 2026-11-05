---
title: Equality — ==, === and Object.is
description: The loose-equality algorithm step by step, when == is actually acceptable, and the two cases where === is not strict enough.
minutes: 12
objectives:
  - Execute the Abstract Equality algorithm by hand
  - Explain the two differences between === and Object.is
  - Choose the right equality for null checks, NaN checks and deep comparison
---

## Explain it like I'm 10

Asking "are these two things the same?" sounds easy, but JavaScript has three different ways to ask it, and they disagree in a few corners. One way converts types before comparing, one refuses to convert, and one is even stricter about two odd numbers.

Imagine three referees checking if two players wear the same shirt. The relaxed referee says a red shirt and a "red" label count as a match. The strict referee wants the exact same thing. The super-strict referee also notices tiny details the strict one ignores.

Example: the number 1 and the text "1" are equal to the relaxed referee but not to the strict one. And two lunchboxes that look identical are still not "the same" lunchbox; only the very same box counts.

**Words to know**
- **== (loose equality)**: compares after converting types when they differ.
- **=== (strict equality)**: compares without any conversion; different types are never equal.
- **Object.is**: like ===, but treats NaN as equal to itself and +0 and -0 as different.
- **Identity**: for objects, being equal means being the exact same object.
- **Deep equality**: comparing two objects by their contents, piece by piece.

## Three equality operators

| Operator | Coerces? | `NaN === NaN` | `+0 vs -0` | Use |
|---|---|---|---|---|
| `==` | yes | false | equal | Only for `x == null` |
| `===` | no | false | equal | Default |
| `Object.is` | no | **true** | **different** | React's bail-out check; `Map`/`Set`/`includes` use SameValueZero (NaN equal, zeros equal) |

```js run
console.log(`${NaN === NaN} ${Object.is(NaN, NaN)}`);     // false true
console.log(`${0 === -0} ${Object.is(0, -0)}`);           // true false
console.log(`${[NaN].includes(NaN)} ${[NaN].indexOf(NaN)}`); // true -1
console.log(`${new Set([NaN, NaN]).size}`);                // 1
```

## The == algorithm (Abstract Equality)

For `x == y`:

1. Same type → behave like `===`.
2. `null == undefined` → true (and they equal nothing else).
3. number vs string → convert the string with `ToNumber`.
4. boolean vs anything → convert the boolean to a number (`true → 1`) and retry.
5. object vs primitive → `ToPrimitive(object)` and retry.
6. Otherwise false (e.g. object vs object with different identity, symbol vs anything else).

```js run
console.log(`${"1" == 1}`);        // true  (step 3)
console.log(`${"" == 0}`);         // true  ("" → 0)
console.log(`${"0" == false}`);    // true  (false → 0, "0" → 0)
console.log(`${null == 0}`);       // false (step 2: null only equals undefined)
console.log(`${null == undefined}`); // true
console.log(`${[] == false}`);     // true  (false → 0, [] → "" → 0)
console.log(`${[1] == 1}`);        // true  ([1] → "1" → 1)
console.log(`${[] == ![]}`);       // true  (![] is false → 0; [] → 0)
console.log(`${{} == "[object Object]"}`); // true
console.log(`${"true" == true}`);  // false (true → 1, "true" → NaN)
```

Let's derive the famous one: `[] == ![]`. `![]` evaluates first: `[]` is truthy, so `![]` is `false`. Now `[] == false`. Step 4: boolean → number: `[] == 0`. Step 5: ToPrimitive(`[]`) → `""`. Step 3: `"" == 0` → `0 == 0` → **true**.

## Object equality is identity

`{} === {}` is false. Two arrays with the same contents are not equal. There is no built-in deep equality — you write one (next exercise) or use a library. `JSON.stringify(a) === JSON.stringify(b)` is a hack: key order matters, `undefined` disappears, and `NaN` becomes `null`.

```js run
const a = { x: 1, y: [1, 2] };
const b = { x: 1, y: [1, 2] };
console.log(`${a === b} ${a.y === b.y}`);                     // false false
console.log(`${JSON.stringify(a) === JSON.stringify(b)}`);    // true (fragile)
console.log(`${JSON.stringify({ x: 1, y: 2 }) === JSON.stringify({ y: 2, x: 1 })}`); // false — key order
```

## The acceptable ==

`x == null` is idiomatic: it is true exactly for `null` and `undefined`, and it is shorter than `x === null || x === undefined`. Modern code often prefers `x ?? fallback` or `x?.prop` instead.

## Exercise: deep equality

Implement `deepEqual(a, b)` for primitives, arrays and plain objects. Use `Object.is` semantics for primitives so that `NaN` equals `NaN`. Key order must not matter; a key with value `undefined` is different from a missing key.

```js exercise id=deep-equal
function deepEqual(a, b) {
  // TODO
  return a === b;
}

console.log(`${deepEqual(1, 1)}`);
console.log(`${deepEqual(NaN, NaN)}`);
console.log(`${deepEqual({ x: 1, y: [1, { z: 2 }] }, { y: [1, { z: 2 }], x: 1 })}`);
console.log(`${deepEqual({ x: undefined }, {})}`);
console.log(`${deepEqual([1, 2], [1, 2, 3])}`);
console.log(`${deepEqual(null, {})}`);
console.log(`${deepEqual("1", 1)}`);
```

```text expect id=deep-equal
true
true
true
false
false
false
false
```

```js solution id=deep-equal
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

console.log(`${deepEqual(1, 1)}`);
console.log(`${deepEqual(NaN, NaN)}`);
console.log(`${deepEqual({ x: 1, y: [1, { z: 2 }] }, { y: [1, { z: 2 }], x: 1 })}`);
console.log(`${deepEqual({ x: undefined }, {})}`);
console.log(`${deepEqual([1, 2], [1, 2, 3])}`);
console.log(`${deepEqual(null, {})}`);
console.log(`${deepEqual("1", 1)}`);
```

## Interview check

**Q: Walk me through `"0" == false`.**
> Types differ. Boolean → number: `"0" == 0`. String vs number → ToNumber(`"0"`) = 0. `0 == 0` → true.

**Q: When is `===` wrong and `Object.is` right?**
> When NaN must equal itself (e.g. detecting "value unchanged" in a `useState` bail-out — React uses `Object.is`) or when +0 and -0 must be distinguished.

**Q: What equality do `Map`, `Set`, `includes` use?**
> SameValueZero: like `===` but NaN equals NaN. So a `Set` dedupes NaN, and `[NaN].includes(NaN)` is true while `indexOf` (strict equality) returns -1.

**Q: Is `x == null` acceptable in a codebase that bans `==`?**
> Most lint configs (`eqeqeq: ["error", "always", { null: "ignore" }]`) allow exactly that case because it's the only coercion that is both intentional and unambiguous.

**Q: How does React decide whether props changed in `React.memo`?**
> Shallow comparison: `Object.is` on each own enumerable prop. New object/array/function literals each render therefore defeat memoization — hence `useMemo`/`useCallback`.
