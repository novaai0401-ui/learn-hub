---
title: Deep clone, deep equal and flatten
description: The recursion trio interviewers love, with cycles, special types, depth limits and an iterative version.
minutes: 15
objectives:
  - Implement deepClone handling Date, RegExp, Map, Set, arrays and cycles
  - Implement deepEqual with the same type rules
  - Implement flatten with depth, recursively and iteratively
---

## Explain it like I'm 10

Three classic coding tasks that use recursion, meaning a function that calls itself on smaller pieces. Deep clone makes a full independent copy of nested data. Deep equal checks if two nested things hold the same contents. Flatten turns nested lists into one flat list.

Think of copying a set of nesting boxes. You copy the outer box, then open it and copy each box inside, and so on. If a box somehow contains itself (a cycle), you must remember which boxes you already copied or you will go round forever.

Example: flatten [1, [2, [3, 4]]] with depth 1 gives [1, 2, [3, 4]]; with full depth it gives [1, 2, 3, 4].

**Words to know**
- **Recursion**: a function solving a problem by calling itself on smaller parts.
- **Deep clone**: a copy where nested objects are copied too, not shared.
- **Cycle**: an object that refers back to itself somewhere inside.
- **Deep equal**: comparing nested contents rather than identity.
- **Flatten**: removing nesting from lists, optionally only up to a depth.
- **Iterative**: solving with a loop and a manual stack instead of recursion.

## What a good deep clone must handle

Primitives returned as-is, arrays vs objects, `Date`/`RegExp`/`Map`/`Set`, symbol keys, the prototype (optionally), and **cycles** (a `WeakMap` from original to copy). Mention `structuredClone` as the production answer, then write it anyway.

```js run
function deepClone(value, seen = new WeakMap()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) return new Date(value);
  if (value instanceof RegExp) return new RegExp(value.source, value.flags);
  if (value instanceof Map) {
    const m = new Map(); seen.set(value, m);
    value.forEach((v, k) => m.set(deepClone(k, seen), deepClone(v, seen)));
    return m;
  }
  if (value instanceof Set) {
    const s = new Set(); seen.set(value, s);
    value.forEach(v => s.add(deepClone(v, seen)));
    return s;
  }
  const out = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
  seen.set(value, out);
  for (const key of Reflect.ownKeys(value)) out[key] = deepClone(value[key], seen);
  return out;
}
const src = { n: 1, d: new Date(0), list: [1, { x: 2 }], m: new Map([["k", { v: 1 }]]), [Symbol.for("s")]: "sym" };
src.self = src;
const c = deepClone(src);
console.log(`${c !== src} ${c.self === c} ${c.list[1] !== src.list[1]} ${c.d.getTime()} ${c.m.get("k").v} ${c[Symbol.for("s")]}`);
```

## Exercise: deepEqual

Write `deepEqual(a, b)`: primitives with `Object.is`; arrays and plain objects compare same keys and recursively equal values; Dates by time. Different types (array vs object) are not equal.

```js exercise id=deep-equal
function deepEqual(a, b) {
  // TODO
  return a === b;
}
const cases = [
  [{ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }],
  [{ a: 1 }, { a: 1, b: undefined }],
  [[1, 2], { 0: 1, 1: 2 }],
  [NaN, NaN],
  [new Date(5), new Date(5)],
  [{ x: { y: [3] } }, { x: { y: [4] } }],
  [null, {}],
];
console.log(cases.map(([a, b]) => deepEqual(a, b)).join(" "));
```

```text expect id=deep-equal
true false false true true false false
```

```js solution id=deep-equal
function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
}
const cases = [
  [{ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }],
  [{ a: 1 }, { a: 1, b: undefined }],
  [[1, 2], { 0: 1, 1: 2 }],
  [NaN, NaN],
  [new Date(5), new Date(5)],
  [{ x: { y: [3] } }, { x: { y: [4] } }],
  [null, {}],
];
console.log(cases.map(([a, b]) => deepEqual(a, b)).join(" "));
```

## Exercise: flatten with depth

Implement `flatten(arr, depth = 1)` recursively (like `Array.prototype.flat`, without using it), and `flattenDeep(arr)` **iteratively** with an explicit stack (no recursion, so very deep arrays cannot overflow the call stack). Preserve order.

```js exercise id=flatten
function flatten(arr, depth = 1) {
  // TODO
  return arr;
}
function flattenDeep(arr) {
  // TODO: use a stack
  return arr;
}
const nested = [1, [2, [3, [4, [5]]]], 6];
console.log(JSON.stringify(flatten(nested)));
console.log(JSON.stringify(flatten(nested, 2)));
console.log(JSON.stringify(flatten(nested, Infinity)));
console.log(JSON.stringify(flattenDeep(nested)));
let deep = [0];
for (let i = 0; i < 20000; i++) deep = [deep];
console.log(flattenDeep(deep).length);
```

```text expect id=flatten
[1,2,[3,[4,[5]]],6]
[1,2,3,[4,[5]],6]
[1,2,3,4,5,6]
[1,2,3,4,5,6]
1
```

```js solution id=flatten
function flatten(arr, depth = 1) {
  const out = [];
  for (const item of arr) {
    if (Array.isArray(item) && depth > 0) out.push(...flatten(item, depth - 1));
    else out.push(item);
  }
  return out;
}
function flattenDeep(arr) {
  const stack = [...arr];
  const out = [];
  while (stack.length) {
    const item = stack.pop();
    if (Array.isArray(item)) stack.push(...item);
    else out.push(item);
  }
  return out.reverse();
}
const nested = [1, [2, [3, [4, [5]]]], 6];
console.log(JSON.stringify(flatten(nested)));
console.log(JSON.stringify(flatten(nested, 2)));
console.log(JSON.stringify(flatten(nested, Infinity)));
console.log(JSON.stringify(flattenDeep(nested)));
let deep = [0];
for (let i = 0; i < 20000; i++) deep = [deep];
console.log(flattenDeep(deep).length);
```

## Exercise: flatten an object to dotted keys

`flattenObject({ a: { b: 1, c: [2, 3] }, d: null })` returns `{ "a.b": 1, "a.c.0": 2, "a.c.1": 3, "d": null }`. Empty objects/arrays become their own leaf.

```js exercise id=flatten-object
function flattenObject(obj, prefix = "") {
  // TODO
  return {};
}
console.log(flattenObject({ a: { b: 1, c: [2, 3] }, d: null, e: {} }));
```

```text expect id=flatten-object
{
  "a.b": 1,
  "a.c.0": 2,
  "a.c.1": 3,
  "d": null,
  "e": {}
}
```

```js solution id=flatten-object
function flattenObject(obj, prefix = "") {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && Object.keys(v).length > 0) {
      Object.assign(out, flattenObject(v, key));
    } else {
      out[key] = v;
    }
  }
  return out;
}
console.log(flattenObject({ a: { b: 1, c: [2, 3] }, d: null, e: {} }));
```

## Interview check

**Q: How do you handle circular references in a deep clone?**
> Keep a `WeakMap` from each original object to its copy; register the copy *before* recursing into children, and return the existing copy when an object is seen again.

**Q: Why not `JSON.parse(JSON.stringify(x))`?**
> It drops `undefined`, functions and symbols, converts Dates to strings, loses Map/Set/RegExp/prototypes, and throws on cycles and BigInt. `structuredClone` is the built-in deep clone (still no functions or prototypes).

**Q: Recursion vs iteration for flatten?**
> Recursion is clearer but each nesting level costs a stack frame (~10k levels can overflow). An explicit stack is O(n) time and immune to stack overflow.

**Q: What edge cases do you test for deepEqual?**
> `NaN` vs `NaN`, `+0` vs `-0`, array vs array-like object, missing key vs key with `undefined`, Dates, nested cycles (needs a seen-pairs map), and prototype differences if strict.
