---
title: Primitives, objects and typeof
description: The seven primitive types, why objects are different, and every typeof quirk an interviewer can throw at you.
minutes: 12
objectives:
  - Name the seven primitives and explain value vs reference semantics
  - Predict typeof for every kind of value, including null and functions
  - Explain autoboxing and why "abc".length works
---

## Explain it like I'm 10

A program juggles values: words, numbers, yes/no answers, and bigger bundles of stuff. JavaScript sorts them into two families. Simple values (like the number 10) are copied whole when you hand them over. Bundles (objects) are not copied; you only hand over directions to where the bundle lives.

Think of a sticky note versus a locker. If I copy the number on my sticky note onto yours, changing yours does not change mine. But if I give you my locker number, we both open the same locker, so anything you add, I see too.

Example: Mia has 10 marbles and Leo copies that number, then adds one: Leo has 11, Mia still has 10. But if Mia and Leo share one toy box and Leo drops a car in, Mia's box has the car too, because it is the same box.

**Words to know**
- **Primitive**: a simple single value such as a number, a piece of text, or true/false.
- **Object**: a bundle of named values; variables hold a reference to it.
- **Reference**: the directions to where an object lives, not the object itself.
- **typeof**: a question you can ask a value: "what kind are you?"
- **Autoboxing**: JavaScript briefly wrapping a simple value in an object so you can call a method on it.

## Two kinds of values

JavaScript has exactly **seven primitive types** — `string`, `number`, `bigint`, `boolean`, `undefined`, `symbol`, `null` — and one compound type: **object** (arrays, functions, dates, maps… are all objects).

The difference that matters in interviews is *copy semantics*:

* Primitives are **immutable** and compared/copied **by value**.
* Objects are **mutable** and variables hold a **reference** to them. Copying the variable copies the reference, not the object.

> How this platform prints: `console.log` of a string prints it raw; anything else is `JSON.stringify(v, null, 2)`. That means `console.log(NaN)` prints `null` and `console.log(undefined)` prints `undefined`. When you want a number or special value shown faithfully, use a template literal: `` console.log(`${NaN}`) ``.

```js run
let a = 10;
let b = a;      // copies the value
b++;
console.log(`a=${a} b=${b}`);           // a=10 b=11

const o1 = { count: 10 };
const o2 = o1;  // copies the reference
o2.count++;
console.log(o1);                         // { "count": 11 } — same object

// const freezes the binding, not the object
o1.count = 99;
console.log(`o1.count = ${o1.count}`);
```

## typeof — the full table

```js run
const samples = [
  ["string", "hi"], ["number", 42], ["bigint", 10n], ["boolean", true],
  ["undefined", undefined], ["symbol", Symbol("s")], ["null", null],
  ["object", {}], ["array", []], ["function", () => {}], ["class", class A {}],
  ["date", new Date(0)], ["regexp", /x/], ["NaN", NaN],
];
for (const [label, v] of samples) console.log(`${label.padEnd(10)} -> ${typeof v}`);
```

Memorize the three surprises:

| Expression | Result | Why |
|---|---|---|
| `typeof null` | `"object"` | A bug from 1995: null's type tag was 0, same as objects. Unfixable now (would break the web). |
| `typeof function(){}` | `"function"` | Functions are objects, but the spec special-cases callables so you can detect them. |
| `typeof NaN` | `"number"` | NaN is a valid IEEE-754 *number* meaning "not a representable number". |

Also note: `typeof []` is `"object"` — use `Array.isArray`. And `typeof` never throws, even for undeclared identifiers (`typeof notDefinedAnywhere === "undefined"`), which is why old feature-detection code used it.

## Autoboxing: primitives with methods

`"abc".length` works even though a string is not an object. When you access a property on a primitive, the engine creates a temporary wrapper (`new String("abc")`), reads the property, and throws the wrapper away. Consequence: you cannot attach properties to primitives.

```js run
const s = "abc";
s.flag = true;                 // silently ignored in sloppy mode (TypeError in strict mode)
console.log(`${s.flag}`);      // undefined

const boxed = new Number(5);
console.log(typeof boxed);     // object — never do this
console.log(`${boxed == 5} ${boxed === 5}`);  // true false
```

## undefined vs null

* `undefined` — "no value was ever assigned": missing properties, uninitialized `let`, functions without `return`, missing arguments.
* `null` — "intentionally empty", always set by a programmer (or a host API like `document.getElementById`).

JSON has `null` but not `undefined`; `JSON.stringify({a: undefined})` drops the key entirely.

## Exercise: a precise type-of

`typeof` is too coarse. Write `typeOf(v)` returning `"null"`, `"array"`, `"date"`, `"regexp"`, `"nan"` for those cases and plain `typeof` otherwise.

```js exercise id=precise-typeof
function typeOf(v) {
  // TODO: return "null", "array", "date", "regexp", "nan" where appropriate
  return typeof v;
}

for (const v of [null, [1], new Date(0), /re/, NaN, 3, "s", {}, () => 1, undefined]) {
  console.log(typeOf(v));
}
```

```text expect id=precise-typeof
null
array
date
regexp
nan
number
string
object
function
undefined
```

```js solution id=precise-typeof
function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number" && Number.isNaN(v)) return "nan";
  const tag = Object.prototype.toString.call(v); // "[object Date]"
  if (tag === "[object Date]") return "date";
  if (tag === "[object RegExp]") return "regexp";
  return typeof v;
}

for (const v of [null, [1], new Date(0), /re/, NaN, 3, "s", {}, () => 1, undefined]) {
  console.log(typeOf(v));
}
```

## Exercise: value vs reference

Predict the output, then fix `reset` so that it actually empties the caller's array **in place** (the caller must observe the change).

```js exercise id=by-reference
function reset(list) {
  // TODO: this reassigns the local parameter only. Make it mutate the caller's array.
  list = [];
}

const items = [1, 2, 3];
reset(items);
console.log(items.length);
```

```text expect id=by-reference
0
```

```js solution id=by-reference
function reset(list) {
  list.length = 0; // or list.splice(0)
}

const items = [1, 2, 3];
reset(items);
console.log(items.length);
```

## Interview check

**Q: Is JavaScript pass-by-value or pass-by-reference?**
> Always pass-by-value — but for objects the *value* is a reference. You can mutate the object a parameter points at; you cannot make the caller's variable point somewhere else. "Call by sharing" is the precise term.

**Q: Why is `typeof null === "object"` and why isn't it fixed?**
> The original implementation encoded types in low bits of the value; null was the null pointer (tag 0 = object). A fix was proposed for ES6 and rejected because too much code depends on it.

**Q: How do you reliably detect an array? A plain object?**
> `Array.isArray(v)` (works across iframes/realms, unlike `instanceof Array`). Plain object: `Object.prototype.toString.call(v) === "[object Object]"` plus a prototype check (`Object.getPrototypeOf(v) === Object.prototype || === null`).

**Q: What does `"abc".toUpperCase()` do under the hood?**
> Autoboxing: creates a transient `String` wrapper, looks up `toUpperCase` on `String.prototype`, calls it with the primitive as `this`, discards the wrapper.

**Q: `let x; x.foo` vs `let x = null; x.foo`?**
> Both throw `TypeError: Cannot read properties of undefined/null`. Only `undefined` and `null` have no wrapper object; every other primitive autoboxes.
