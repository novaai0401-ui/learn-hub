---
title: Flatten, tuple puzzles and UnionToIntersection
description: Recursive tuple types (Flatten, Length, Last, Reverse), tuple-to-union, and the contravariance trick behind UnionToIntersection.
minutes: 14
objectives:
  - Manipulate tuples with variadic tuple types and infer
  - Convert tuples to unions and objects
  - Explain how UnionToIntersection exploits contravariant inference
---

## Explain it like I'm 10

Puzzles where you calculate with tuple types, like getting the length, the last item, reversing, or flattening nested tuples, all done by the type checker. A trickier one turns a union ("this or that") into an intersection ("this and that") using the fact that function inputs flip direction.

Think of stacking blocks with instructions only. "Take the first block off, put it at the end of a new tower, repeat" reverses a tower without ever touching the blocks.

Example: Reverse<[1, 2, 3]> is [3, 2, 1]. Flatten<[1, [2, [3]]]> is [1, 2, 3]. UnionToIntersection<{a: 1} | {b: 2}> is {a: 1} & {b: 2}.

**Words to know**
- **Tuple type**: a fixed-length list type.
- **Variadic tuple**: spreading tuples inside tuples, like [...A, ...B].
- **Recursive conditional type**: a conditional type that calls itself.
- **Contravariance**: function parameter positions flip assignability, which turns unions into intersections when inferred.

## Tuple basics at the type level

```typescript run
type Length<T extends readonly unknown[]> = T["length"];
type First<T extends readonly unknown[]> = T extends [infer H, ...unknown[]] ? H : never;
type Last<T extends readonly unknown[]> = T extends [...unknown[], infer L] ? L : never;
type Reverse<T extends readonly unknown[]> = T extends [infer H, ...infer R] ? [...Reverse<R>, H] : [];
type TupleToUnion<T extends readonly unknown[]> = T[number];

const roles = ["admin", "editor", "viewer"] as const;
type Role = TupleToUnion<typeof roles>;            // "admin" | "editor" | "viewer"
type L = Length<typeof roles>;                     // 3
type R = Reverse<[1, 2, 3]>;                        // [3, 2, 1]

const isRole = (s: string): s is Role => (roles as readonly string[]).includes(s);
const len: L = roles.length;
console.log(len, ["admin", "root", "viewer"].filter(isRole).join(","));
```

`T[number]` indexes a tuple by every numeric key, giving the union of element types: the standard
way to derive a union from an `as const` array that also exists at runtime.

## Flatten

```typescript
type Flatten<T extends readonly unknown[]> =
  T extends [infer H, ...infer R]
    ? H extends readonly unknown[] ? [...Flatten<H>, ...Flatten<R>] : [H, ...Flatten<R>]
    : [];
type F = Flatten<[1, [2, [3, 4]], 5]>;   // [1, 2, 3, 4, 5]
type FlatOnce<T> = T extends readonly (infer U)[] ? U extends readonly (infer V)[] ? V : U : T; // element type
```

## UnionToIntersection

```typescript
type UnionToIntersection<U> =
  (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

type I = UnionToIntersection<{ a: 1 } | { b: 2 }>;   // { a: 1 } & { b: 2 }
```

1. The first conditional **distributes**: `((x: {a:1}) => void) | ((x: {b:2}) => void)`.
2. Inferring `I` from a **parameter** position (contravariant) with several candidates yields their
   **intersection** (a function accepting both must accept `A & B`).

Uses: merging plugin option types, turning overload unions into intersections, `LastOfUnion`
(intersecting functions gives overloads, and `infer` picks the last).

## Exercise: runtime flatten matching the type

Implement `flatten` so the runtime result matches `Flatten<T>` (fully recursive).

```typescript exercise id=flatten-deep
type Flatten<T extends readonly unknown[]> =
  T extends readonly [infer H, ...infer R]
    ? H extends readonly unknown[] ? [...Flatten<H>, ...Flatten<R>] : [H, ...Flatten<R>]
    : [];

function flatten<const T extends readonly unknown[]>(arr: T): Flatten<T> {
  // TODO: recursive (do not use .flat(Infinity))
  return arr as unknown as Flatten<T>;
}

const out = flatten([1, [2, [3, [4]]], "x"]);
console.log(out);
```

```text expect id=flatten-deep
[
  1,
  2,
  3,
  4,
  "x"
]
```

```typescript solution id=flatten-deep
type Flatten<T extends readonly unknown[]> =
  T extends readonly [infer H, ...infer R]
    ? H extends readonly unknown[] ? [...Flatten<H>, ...Flatten<R>] : [H, ...Flatten<R>]
    : [];

function flatten<const T extends readonly unknown[]>(arr: T): Flatten<T> {
  const out: unknown[] = [];
  for (const item of arr) {
    if (Array.isArray(item)) out.push(...(flatten(item) as unknown[]));
    else out.push(item);
  }
  return out as Flatten<T>;
}

const out = flatten([1, [2, [3, [4]]], "x"]);
console.log(out);
```

## Exercise: mergeAll with UnionToIntersection

`mergeAll(objs)` merges an array of objects. Its return type uses `UnionToIntersection` on the element
union, so `merged.a` and `merged.b` are both available. Implement the runtime.

```typescript exercise id=merge-all
type UnionToIntersection<U> =
  (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

function mergeAll<T extends object>(objs: readonly T[]): UnionToIntersection<T> {
  // TODO: later objects win on key conflicts
  return {} as UnionToIntersection<T>;
}

const merged = mergeAll([{ a: 1 }, { b: "two" }, { c: true, a: 9 }]);
console.log(merged.a, merged.b, merged.c, Object.keys(merged).join(","));
```

```text expect id=merge-all
9 two true a,b,c
```

```typescript solution id=merge-all
type UnionToIntersection<U> =
  (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

function mergeAll<T extends object>(objs: readonly T[]): UnionToIntersection<T> {
  return Object.assign({}, ...objs) as UnionToIntersection<T>;
}

const merged = mergeAll([{ a: 1 }, { b: "two" }, { c: true, a: 9 }]);
console.log(merged.a, merged.b, merged.c, Object.keys(merged).join(","));
```

## Exercise: tuple to object

`TupleToObject<T>` maps `["a","b"]` to `{ a: "a"; b: "b" }`. Implement `toObject` so it matches.

```typescript exercise id=tuple-to-object
type TupleToObject<T extends readonly PropertyKey[]> = { [K in T[number]]: K };

function toObject<const T extends readonly PropertyKey[]>(keys: T): TupleToObject<T> {
  // TODO
  return {} as TupleToObject<T>;
}

const statuses = toObject(["open", "closed"]);
const s: "open" = statuses.open;
console.log(s, statuses);
```

```text expect id=tuple-to-object
open {
  "open": "open",
  "closed": "closed"
}
```

```typescript solution id=tuple-to-object
type TupleToObject<T extends readonly PropertyKey[]> = { [K in T[number]]: K };

function toObject<const T extends readonly PropertyKey[]>(keys: T): TupleToObject<T> {
  return Object.fromEntries(keys.map((k) => [k, k])) as TupleToObject<T>;
}

const statuses = toObject(["open", "closed"]);
const s: "open" = statuses.open;
console.log(s, statuses);
```

## Interview check

**Q: How do you get a union from a tuple?**
> `T[number]`. Combined with `as const`, one array gives both the runtime list and the union type.

**Q: Explain `UnionToIntersection`.**
> Distribute the union into a union of functions taking each member, then infer the parameter of that
> union of functions. Multiple candidates in a contravariant position are intersected.

**Q: What does `const T` in `<const T extends readonly unknown[]>` do?**
> (TS 5.0) Infers the argument as if written with `as const`: literal types and readonly tuples,
> without the caller writing `as const`.

**Q: How do you get the length of a tuple type?**
> `T["length"]`, which is a literal number for tuples and `number` for arrays. Type-level arithmetic
> builds tuples of a given length and reads `["length"]`.
