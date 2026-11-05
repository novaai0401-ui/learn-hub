---
title: "Utility rewrites: classnames and JSON.stringify"
description: Two small utilities that front-end interviews ask you to rebuild, one easy recursive walk and one spec-faithful serializer with cycle detection.
minutes: 14
objectives:
  - Implement classnames with strings, numbers, arrays and object maps
  - Implement JSON.stringify for primitives, arrays, objects, toJSON, undefined holes and non-finite numbers
  - Detect cycles and BigInt the way the native serializer does
---

## Explain it like I'm 10

Two utilities to rebuild. classnames builds a string of CSS class names from a mix of inputs, keeping only the ones that are switched on. JSON.stringify turns data into JSON text, following many exact rules about what to include, skip, or refuse.

Think of packing a school bag from a checklist. classnames is: "pencil yes, ruler no, books yes" becomes "pencil books". JSON.stringify is a strict packer who knows which items fit in the box, which get swapped for "null", and which are left out.

Example: classnames("btn", { active: true, hidden: false }) gives "btn active". JSON.stringify({ a: undefined, b: 2 }) gives {"b":2}, because undefined is skipped.

Where the picture stops working: if an object contains itself, the real stringify throws an error rather than packing forever, so your version must detect that.

**Words to know**
- **classnames**: a helper that joins truthy class names into one string.
- **Serializer**: code that turns data into text.
- **toJSON**: a method an object can provide to choose how it is serialized.
- **Non-finite number**: NaN or Infinity, which JSON writes as null.
- **Cycle detection**: noticing an object that refers back to itself.
- **BigInt**: a big-integer type that JSON.stringify refuses with an error.

## Why these two

Both are in the GreatFrontEnd and BigFrontEnd question banks, and both test the same thing: can you write a recursive walk over arbitrary input and get every edge case from the spec right? `classnames` is the warm-up (React code uses it everywhere). `JSON.stringify` is the senior version, because the rules differ between top level, arrays and objects.

## The native rules you must reproduce

Run this first and keep the output in mind. Your version has to produce exactly the same strings.

```js run
const show = v => { const s = JSON.stringify(v); return s === undefined ? "undefined (not a string)" : s; };
console.log(show(undefined));                       // top level: no output at all
console.log(show([undefined, () => 1, Symbol("s")])); // in arrays: null
console.log(show({ a: undefined, f() {}, k: 1 }));   // in objects: key dropped
console.log(show([NaN, Infinity, -0]));              // non-finite -> null, -0 -> 0
console.log(show({ when: new Date(0) }));            // toJSON wins
console.log(show("say \"hi\"\n"));                   // quotes and control characters escaped
try { JSON.stringify({ n: 1n }); } catch (e) { console.log(`BigInt: ${e.name}`); }
const loop = {}; loop.me = loop;
try { JSON.stringify(loop); } catch (e) { console.log(`cycle: ${e.name}`); }
```

Three positions, three behaviours for `undefined`, functions and symbols: **top level** returns `undefined` (the JavaScript value, not the string), **array element** becomes `null` so indexes stay put, **object property** is skipped. `-0` prints as `0`. Both BigInt and cycles throw `TypeError`.

## Exercise: classnames

`cx(...args)` joins class names. A string or a non-zero number is added. An array is processed recursively. In a plain object, every own key whose value is truthy is added. Falsy values (`null`, `undefined`, `false`, `0`, `""`) are skipped. Like the real library, it does **not** remove duplicates.

```js exercise id=classnames
function cx(...args) {
  // TODO
  return "";
}
console.log(cx("btn", { active: true, disabled: false }, null, undefined, 0, ""));
console.log(cx("a", ["b", ["c", { d: 1, e: 0 }]], 7));
console.log(`[${cx()}] [${cx(false, null)}]`);
console.log(cx("x", { x: true }));
```

```text expect id=classnames
btn active
a b c d 7
[] []
x x
```

```js solution id=classnames
function cx(...args) {
  const out = [];
  const walk = arg => {
    if (!arg) return;
    if (typeof arg === "string" || typeof arg === "number") out.push(String(arg));
    else if (Array.isArray(arg)) arg.forEach(walk);
    else if (typeof arg === "object") {
      for (const key of Object.keys(arg)) if (arg[key]) out.push(key);
    }
  };
  args.forEach(walk);
  return out.join(" ");
}
console.log(cx("btn", { active: true, disabled: false }, null, undefined, 0, ""));
console.log(cx("a", ["b", ["c", { d: 1, e: 0 }]], 7));
console.log(`[${cx()}] [${cx(false, null)}]`);
console.log(cx("x", { x: true }));
```

## Exercise: JSON.stringify

Write `stringify(value)` without calling `JSON.stringify`. Handle:

* `null`, booleans, finite numbers (`-0` → `"0"`), non-finite numbers → `"null"`;
* strings, escaping `"`, `\` and control characters below U+0020 (`\n`, `\r`, `\t`, `\b`, `\f` short forms, others as `\u00XX`);
* any object with a `toJSON` method (call it first, then serialize the result);
* arrays (unsupported elements → `null`) and plain objects (unsupported values → key skipped, own enumerable string keys only);
* top-level `undefined`, function or symbol → return `undefined`;
* BigInt → `TypeError("Do not know how to serialize a BigInt")`, cycles → `TypeError("Converting circular structure to JSON")`.

```js exercise id=json-stringify
function stringify(value) {
  // TODO
  return undefined;
}
const sample = { a: 1, b: [true, null, undefined, () => 1], c: undefined, d: "q\"\n", e: NaN, f: new Date(0), g: -0 };
console.log(stringify(sample));
console.log(`${stringify(undefined)} ${stringify(() => 1)}`);
console.log(`${stringify([])} ${stringify({})} ${stringify("tab\t\u0001")}`);
console.log(`${stringify(sample) === JSON.stringify(sample)}`);
const shared = { x: 1 };
console.log(stringify([shared, shared]));
const loop = { name: "loop" }; loop.self = loop;
try { stringify(loop); } catch (e) { console.log(`${e.name}: ${e.message}`); }
try { stringify({ id: 10n }); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

```text expect id=json-stringify
{"a":1,"b":[true,null,null,null],"d":"q\"\n","e":null,"f":"1970-01-01T00:00:00.000Z","g":0}
undefined undefined
[] {} "tab\t\u0001"
true
[{"x":1},{"x":1}]
TypeError: Converting circular structure to JSON
TypeError: Do not know how to serialize a BigInt
```

```js solution id=json-stringify
function stringify(value) {
  const stack = [];                       // objects on the current path, not all objects seen
  const SHORT = { '"': '\\"', "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t", "\b": "\\b", "\f": "\\f" };
  const quote = s => '"' + s.replace(/["\\\u0000-\u001f]/g, c =>
    SHORT[c] ?? "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + '"';

  function ser(v) {
    if (v !== null && typeof v === "object" && typeof v.toJSON === "function") v = v.toJSON();
    if (v === null) return "null";
    switch (typeof v) {
      case "boolean": return String(v);
      case "number": return Number.isFinite(v) ? String(v) : "null";   // String(-0) is "0"
      case "string": return quote(v);
      case "bigint": throw new TypeError("Do not know how to serialize a BigInt");
      case "undefined": case "function": case "symbol": return undefined;
    }
    if (stack.includes(v)) throw new TypeError("Converting circular structure to JSON");
    stack.push(v);
    let out;
    if (Array.isArray(v)) {
      out = "[" + v.map(item => ser(item) ?? "null").join(",") + "]";
    } else {
      const parts = [];
      for (const key of Object.keys(v)) {
        const s = ser(v[key]);
        if (s !== undefined) parts.push(quote(key) + ":" + s);
      }
      out = "{" + parts.join(",") + "}";
    }
    stack.pop();
    return out;
  }
  return ser(value);
}
const sample = { a: 1, b: [true, null, undefined, () => 1], c: undefined, d: "q\"\n", e: NaN, f: new Date(0), g: -0 };
console.log(stringify(sample));
console.log(`${stringify(undefined)} ${stringify(() => 1)}`);
console.log(`${stringify([])} ${stringify({})} ${stringify("tab\t\u0001")}`);
console.log(`${stringify(sample) === JSON.stringify(sample)}`);
const shared = { x: 1 };
console.log(stringify([shared, shared]));
const loop = { name: "loop" }; loop.self = loop;
try { stringify(loop); } catch (e) { console.log(`${e.name}: ${e.message}`); }
try { stringify({ id: 10n }); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

Note the `[shared, shared]` line: the same object twice is **not** a cycle. Track the objects on the current path (push on entry, pop on exit), not every object ever visited, or you will wrongly reject shared references. The native error message for cycles in V8 is longer (it describes the path), so interviewers only check the error type.

What this version leaves out: the `replacer` and `space` arguments, boxed primitives (`new String("x")` serializes as `"x"`), and lone surrogates (well-formed `JSON.stringify` since ES2019 escapes them, so a lone high surrogate comes out as the six characters `\ud83d`).

## Interview check

**Q: Why does `JSON.stringify([undefined])` give `[null]` but `JSON.stringify({ a: undefined })` give `{}`?**
> Arrays are positional. Dropping an element would shift every later index, so the serializer writes `null` to keep the length. Object keys have no position, so an unsupported value is simply left out.

**Q: How do you detect a cycle without rejecting shared references?**
> Keep a stack (or a Set you add to on entry and delete from on exit) of the objects on the current recursion path. A cycle means the value is already on the path. A `WeakSet` of everything ever seen would also flag `[x, x]`, which is valid JSON input.

**Q: What does `toJSON` do, and who uses it?**
> If the value has a `toJSON` method, the serializer calls it (with the key) and serializes the result instead. `Date.prototype.toJSON` returns the ISO string, which is why Dates come back from `JSON.parse` as strings.

**Q: Why doesn't `classnames` dedupe, and when would you want it to?**
> Deduping costs a Set on every render for a case that rarely matters, because duplicate class tokens are harmless in the DOM. The library ships a separate `dedupe` build for when later arguments must be able to turn off an earlier class.
