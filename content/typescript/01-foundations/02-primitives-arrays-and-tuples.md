---
title: Primitives, arrays and tuples
description: The built-in value types, array vs tuple, readonly, and the gaps in index access.
minutes: 12
objectives:
  - Use string, number, boolean, bigint, symbol, null and undefined correctly
  - Distinguish arrays from tuples and know when each is right
  - Apply readonly arrays and optional / rest tuple elements
---

## Explain it like I'm 10

TypeScript has names for the basic kinds of values: numbers, text, true/false and a few more. It also describes lists. An array is a list where every item has the same kind and the length can vary. A tuple is a short list with a fixed number of slots, where each slot has its own kind.

Think of an egg carton versus a lunchbox. The egg carton (array) holds any number of eggs, all eggs. The lunchbox (tuple) has exactly three compartments: sandwich, fruit, drink.

Example: scores: number[] could be [10, 7, 9]. A point: [number, number] is exactly [3, 4]. A readonly list cannot be pushed to.

Where the picture stops working: reading scores[99] is typed as a number even though nothing is there, unless you switch on a stricter setting.

**Words to know**
- **Primitive type**: string, number, boolean, bigint, symbol, null, undefined.
- **Array type**: a list of one element type, written number[] or Array<number>.
- **Tuple**: a fixed-length list with a type for each position.
- **readonly**: a marker that stops changes through that reference.
- **Index access**: reading an item by position, like list[0].

## Primitives

| Type | Notes |
|---|---|
| `string`, `number`, `boolean` | lower-case. `String`/`Number` are the wrapper object types – never use them. |
| `bigint` | `10n` literals; cannot mix with `number` in arithmetic. |
| `symbol` | `Symbol("id")`; `unique symbol` for `const` declared symbols. |
| `null`, `undefined` | Distinct types under `strictNullChecks`. |

```typescript run
const id: bigint = 9007199254740993n;
const tag: symbol = Symbol("tag");
let maybe: string | undefined;

console.log(typeof id, typeof tag, typeof maybe);
console.log((id + 1n).toString());
// `maybe` is possibly undefined – optional chaining makes the check explicit
console.log(maybe?.length ?? "no value yet");
```

## Arrays

`T[]` and `Array<T>` are identical. The important senior-level details:

* `readonly T[]` / `ReadonlyArray<T>` forbids mutators (`push`, `splice`, index assignment) at compile time only.
* Index access `arr[i]` is typed `T`, not `T | undefined`, unless `noUncheckedIndexedAccess` is on.
* An empty array literal `[]` with no annotation is an *evolving* `any[]` under `noImplicitAny`.

```typescript run
const scores: number[] = [90, 72, 85];
const frozen: readonly string[] = ["a", "b"];

// frozen.push("c");  // error TS2339: Property 'push' does not exist on type 'readonly string[]'
// runtime: the array is NOT frozen; readonly is a compile-time view only.
(frozen as string[]).push("c");
console.log(frozen.length);

const tenth = scores[9];            // typed number, but...
console.log(tenth);                 // undefined at runtime
```

## Tuples

A tuple is an array with a **fixed length and a type per position**. Use them for small
heterogeneous pairs (React `useState` returns one), not as a substitute for objects.

```typescript run
type Point = [x: number, y: number];           // labelled elements (docs only)
type Entry = [key: string, value: number, ...rest: string[]];
type Opt = [name: string, nickname?: string];

const p: Point = [3, 4];
const e: Entry = ["hits", 10, "daily", "cached"];
const o: Opt = ["Ada"];

const [x, y] = p;
console.log(x + y);
console.log(e.length, o.length);

// Object.entries returns [string, T][] – a tuple array you destructure in loops
const counts = { a: 1, b: 2 };
for (const [k, v] of Object.entries(counts)) console.log(k, v);
```

> **Pitfall:** without `as const`, `const pair = ["id", 1]` is inferred as `(string | number)[]`,
> not `[string, number]`. Return tuples from functions with an explicit return type or `as const`.

## Exercise: a typed `zip`

Implement `zip(a, b)` returning an array of `[string, number]` tuples, truncated to the shorter input.
Print each pair as `key=value`.

```typescript exercise id=zip
function zip(keys: string[], values: number[]): [string, number][] {
  // TODO: build pairs for i < min(keys.length, values.length)
  return [];
}

for (const [k, v] of zip(["a", "b", "c"], [1, 2])) {
  console.log(`${k}=${v}`);
}
```

```text expect id=zip
a=1
b=2
```

```typescript solution id=zip
function zip(keys: string[], values: number[]): [string, number][] {
  const out: [string, number][] = [];
  const n = Math.min(keys.length, values.length);
  for (let i = 0; i < n; i++) out.push([keys[i], values[i]]);
  return out;
}

for (const [k, v] of zip(["a", "b", "c"], [1, 2])) {
  console.log(`${k}=${v}`);
}
```

## Exercise: safe index access

`first` must return `undefined` (not crash) for an empty array and the element otherwise. Give it
the return type `T | undefined` – the one `noUncheckedIndexedAccess` would force on you.

```typescript exercise id=first
function first<T>(items: readonly T[]) {
  // TODO: return items[0] with an honest return type
  return items[0];
}

const a = first([10, 20]);
const b = first<string>([]);
console.log(a ?? "none");
console.log(b ?? "none");
console.log(b === undefined);
```

```text expect id=first
10
none
true
```

```typescript solution id=first
function first<T>(items: readonly T[]): T | undefined {
  return items.length ? items[0] : undefined;
}

const a = first([10, 20]);
const b = first<string>([]);
console.log(a ?? "none");
console.log(b ?? "none");
console.log(b === undefined);
```

## Interview check

**Q: Difference between `string[]` and `[string]`?**
> `string[]` is any length of strings; `[string]` is exactly one string. Tuples carry per-position
> types and a fixed length (with optional `?` and `...rest` extensions).

**Q: Does `readonly string[]` prevent mutation at runtime?**
> No. It removes mutating methods from the type only. Use `Object.freeze` for a runtime guarantee –
> and note `Object.freeze` is shallow.

**Q: Why is `arr[10]` typed `number` for a `number[]`?**
> For ergonomics TypeScript assumes in-bounds access. `noUncheckedIndexedAccess` changes it to
> `number | undefined`, which is the honest type and worth enabling on new projects.

**Q: Why does `const p = ["x", 1]` not infer a tuple?**
> Array literals are inferred as arrays of the union of element types. Use `as const`, an annotation,
> or a contextual type (e.g. a return type) to get a tuple.
