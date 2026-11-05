---
title: Narrowing with typeof, instanceof and in
description: Control-flow analysis turns runtime checks into type refinements; learn every built-in guard and its limits.
minutes: 12
objectives:
  - Use typeof, instanceof, in, equality and truthiness narrowing
  - Explain how control-flow analysis tracks a variable through branches
  - Avoid the classic traps (typeof null, truthiness of 0 and "")
---

## Explain it like I'm 10

When a value could be several types, you check at runtime with an if, and TypeScript follows along, so inside the if it knows the exact type. This is called narrowing. TypeScript understands several kinds of checks, and the lesson shows where its tracking stops.

Think of sorting post. "Is it a parcel or a letter?" Once you put it in the parcel pile, everyone working on that pile knows it is a parcel.

Example: if (typeof x === "number") then x is a number inside; else it is a string. if (e instanceof HttpError) lets you read e.status. if ("radius" in s) tells a circle apart from a rectangle.

Where the picture stops working: if you check a let variable and then use it inside a callback that runs later, TypeScript may forget the check, because the variable could have been reassigned by then. Copying it into a const first fixes that.

**Words to know**
- **Control-flow analysis**: TypeScript tracking types through ifs, returns and assignments.
- **typeof guard**: checks a primitive kind, like "string".
- **instanceof guard**: checks whether an object was made by a class.
- **in guard**: checks whether an object has a property.
- **Truthiness check**: if (x), which also removes 0 and "", sometimes by mistake.

## Control-flow analysis

TypeScript tracks the type of each reference **per code path**. A runtime check in a condition
refines the type in the branches that follow, including after an early `return`/`throw`.

```typescript run
function format(v: string | number | null | undefined): string {
  if (v == null) return "(empty)";        // narrows out both null and undefined
  // here v: string | number
  if (typeof v === "number") return v.toFixed(2);
  // here v: string
  return v.toUpperCase();
}

console.log(format(null), format(undefined), format(3), format("ok"));
```

## The built-in guards

| Guard | Narrows | Caveat |
|---|---|---|
| `typeof x === "string"` | primitives, `"function"`, `"object"` | `typeof null === "object"`; arrays are `"object"` |
| `x instanceof Cls` | class instances via prototype chain | fails across iframes/realms; plain objects never match |
| `"key" in x` | object unions by property presence | since 4.9 also narrows an `object`-typed value to `object & Record<"key", unknown>`; on raw `unknown` it is an error (TS18046), so check `typeof x === "object" && x !== null` first |
| `x === literal` | literal unions | the basis of discriminated unions |
| `if (x)` truthiness | removes `null`/`undefined`/`""`/`0`/`false` | removes legitimate `0` and `""` too |
| `Array.isArray(x)` | `any[]`-ish | returns `any[]` on `unknown`, so re-type elements |

```typescript run
class HttpError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }

function explain(e: unknown): string {
  if (e instanceof HttpError) return `http ${e.status}`;     // most specific first
  if (e instanceof Error) return `error ${e.message}`;
  if (typeof e === "object" && e !== null && "code" in e) return `code ${String(e.code)}`;
  return `unknown ${String(e)}`;
}

console.log(explain(new HttpError(404)));
console.log(explain(new TypeError("bad")));
console.log(explain({ code: "E_FAIL" }));
console.log(explain("boom"));
```

## Truthiness traps

```typescript run
function label(count: number | undefined): string {
  if (!count) return "none";          // BUG: 0 is a valid count
  return `${count} items`;
}
function labelFixed(count: number | undefined): string {
  if (count === undefined) return "none";
  return `${count} items`;
}
console.log(label(0), "|", labelFixed(0));
```

## Narrowing does not survive callbacks or mutation

A narrowed `let` reverts inside closures because TypeScript cannot know when the closure runs.
Copy to a `const` first.

```typescript
let name: string | undefined = getName();
if (name) {
  setTimeout(() => console.log(name.length)); // error: 'name' is possibly 'undefined'
}
const fixed = name;
if (fixed) setTimeout(() => console.log(fixed.length)); // ok
```

## Exercise: a robust `sizeOf`

Return the "size" of an unknown value: string → length, array → length, `Map`/`Set` → `size`, object →
number of own keys, anything else → 0. Test the cases shown.

```typescript exercise id=size-of
function sizeOf(v: unknown): number {
  // TODO: typeof / Array.isArray / instanceof / object fallbacks
  return 0;
}

console.log(sizeOf("hello"));
console.log(sizeOf([1, 2, 3]));
console.log(sizeOf(new Map([["a", 1], ["b", 2]])));
console.log(sizeOf(new Set([1])));
console.log(sizeOf({ a: 1, b: 2, c: 3, d: 4 }));
console.log(sizeOf(null), sizeOf(42), sizeOf(undefined));
```

```text expect id=size-of
5
3
2
1
4
0 0 0
```

```typescript solution id=size-of
function sizeOf(v: unknown): number {
  if (typeof v === "string") return v.length;
  if (Array.isArray(v)) return v.length;
  if (v instanceof Map || v instanceof Set) return v.size;
  if (typeof v === "object" && v !== null) return Object.keys(v).length;
  return 0;
}

console.log(sizeOf("hello"));
console.log(sizeOf([1, 2, 3]));
console.log(sizeOf(new Map([["a", 1], ["b", 2]])));
console.log(sizeOf(new Set([1])));
console.log(sizeOf({ a: 1, b: 2, c: 3, d: 4 }));
console.log(sizeOf(null), sizeOf(42), sizeOf(undefined));
```

## Exercise: `in` narrowing on an object union

`describeShape` receives `Circle | Rect` without a discriminant field. Use `in` to tell them apart and
compute the area (circle rounded to an integer).

```typescript exercise id=in-narrow
type Circle = { radius: number };
type Rect = { width: number; height: number };

function describeShape(s: Circle | Rect): string {
  // TODO: "circle area=N" or "rect area=N"
  return "";
}

console.log(describeShape({ radius: 2 }));
console.log(describeShape({ width: 3, height: 4 }));
```

```text expect id=in-narrow
circle area=13
rect area=12
```

```typescript solution id=in-narrow
type Circle = { radius: number };
type Rect = { width: number; height: number };

function describeShape(s: Circle | Rect): string {
  if ("radius" in s) return `circle area=${Math.round(Math.PI * s.radius ** 2)}`;
  return `rect area=${s.width * s.height}`;
}

console.log(describeShape({ radius: 2 }));
console.log(describeShape({ width: 3, height: 4 }));
```

## Interview check

**Q: Why does `typeof x === "object"` not prove `x` is a non-null object?**
> Because `typeof null === "object"`. TypeScript narrows to `object | null`; add `x !== null`.

**Q: When does `instanceof` fail even though the object is the right class?**
> Across realms (iframes, worker boundaries, some bundler duplicates) where there are two copies of
> the class, and for plain deserialized JSON which never has the prototype. Prefer discriminant fields.

**Q: Why does narrowing disappear inside a callback?**
> The closure may run later, after the variable could have been reassigned, so TypeScript resets
> `let`/parameter narrowing inside function bodies. `const` and (since 5.4) un-reassigned `let` after
> the last assignment keep the narrowing.

**Q: What does `if (value)` remove from `number | undefined`?**
> `undefined` – but also `0` and `NaN`, which are falsy. Compare explicitly with `=== undefined`.
