---
title: DeepPartial, DeepReadonly and deep merges
description: Recursive mapped types that handle arrays, functions and primitives, with deepFreeze and deepMerge as their runtime twins.
minutes: 14
objectives:
  - Write DeepPartial and DeepReadonly that treat arrays and functions correctly
  - Explain why naive recursion breaks on functions, Dates and arrays
  - Implement deepFreeze and deepMerge whose behaviour matches the types
---

## Explain it like I'm 10

Partial makes the top-level fields optional, and Readonly locks the top level. Deep versions do it for every nested level too, which means a type that refers to itself. Getting it right means not breaking arrays, functions and simple values along the way. The lesson pairs each with real runtime code that deeply freezes or merges objects.

Think of nesting boxes. Readonly tapes shut the outer box. DeepReadonly tapes every box inside, down to the smallest.

Example: settings { theme: { mode: "dark", accent: "blue" } }. DeepPartial lets you pass just { theme: { accent: "teal" } }. DeepReadonly makes settings.theme.mode = "light" an error.

Where the picture stops working: DeepReadonly tape exists only before the code runs. To really block changes at runtime you need deepFreeze.

**Words to know**
- **Recursive type**: a type defined in terms of itself.
- **DeepPartial / DeepReadonly**: apply optional or readonly at every level.
- **deepFreeze**: runtime code that freezes every nested object.
- **deepMerge**: runtime code that combines nested objects.
- **Primitive**: a simple value that should be left unchanged by these types.

## The naive version and why it is wrong

```typescript
type NaiveDeepPartial<T> = { [K in keyof T]?: NaiveDeepPartial<T[K]> };
// Primitive: mapped types over primitives return the primitive, so number stays number (ok).
// Function: becomes {} with no call signature   -> you lose callability.
// Array: homomorphic mapped types map arrays to arrays (ok), but Date becomes { getTime?: ... }.
```

## Robust versions

```typescript run
type Primitive = string | number | boolean | bigint | symbol | null | undefined;
type Builtin = Primitive | Function | Date | RegExp;

type DeepPartial<T> =
  T extends Builtin ? T
  : T extends ReadonlyArray<infer U> ? ReadonlyArray<DeepPartial<U>>
  : T extends Map<infer K, infer V> ? Map<K, DeepPartial<V>>
  : { [K in keyof T]?: DeepPartial<T[K]> };

type DeepReadonly<T> =
  T extends Builtin ? T
  : T extends ReadonlyArray<infer U> ? ReadonlyArray<DeepReadonly<U>>
  : { readonly [K in keyof T]: DeepReadonly<T[K]> };

type Settings = { theme: { mode: "dark" | "light"; accent: string }; plugins: { name: string }[]; onSave: () => void };

const patch: DeepPartial<Settings> = { theme: { accent: "teal" } };   // nested keys optional
const frozen: DeepReadonly<Settings> = {
  theme: { mode: "dark", accent: "blue" }, plugins: [{ name: "git" }], onSave: () => {},
};
// frozen.theme.mode = "light";      // error TS2540: read-only
// frozen.plugins.push({ name: "x" }); // error TS2339: 'push' does not exist on readonly array
frozen.onSave();                      // still callable
console.log(JSON.stringify(patch), frozen.plugins[0].name);
```

The `T extends ...` checks distribute over unions, so `DeepPartial<A | B>` works member-wise.

## Exercise: deepFreeze

`DeepReadonly` is compile-time only. Implement `deepFreeze` so mutations really fail at runtime
(in strict mode, assigning to a frozen property throws a `TypeError`).

```typescript exercise id=deep-freeze
type DeepReadonly<T> = T extends Function | Date ? T
  : T extends ReadonlyArray<infer U> ? ReadonlyArray<DeepReadonly<U>>
  : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

function deepFreeze<T>(value: T): DeepReadonly<T> {
  // TODO: freeze nested objects/arrays too
  return Object.freeze(value) as DeepReadonly<T>;
}

const cfg = deepFreeze({ db: { host: "h", ports: [1, 2] }, name: "app" });
const attempts: Array<() => void> = [
  () => { (cfg as any).name = "x"; },
  () => { (cfg as any).db.host = "x"; },
  () => { (cfg.db.ports as number[]).push(3); },
];
console.log(attempts.map((a) => { try { a(); return "mutated"; } catch { return "blocked"; } }).join(","));
console.log(cfg.db.host, cfg.db.ports.length);
```

```text expect id=deep-freeze
blocked,blocked,blocked
h 2
```

```typescript solution id=deep-freeze
"use strict";
type DeepReadonly<T> = T extends Function | Date ? T
  : T extends ReadonlyArray<infer U> ? ReadonlyArray<DeepReadonly<U>>
  : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;

function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}

const cfg = deepFreeze({ db: { host: "h", ports: [1, 2] }, name: "app" });
const attempts: Array<() => void> = [
  () => { (cfg as any).name = "x"; },
  () => { (cfg as any).db.host = "x"; },
  () => { (cfg.db.ports as number[]).push(3); },
];
console.log(attempts.map((a) => { try { a(); return "mutated"; } catch { return "blocked"; } }).join(","));
console.log(cfg.db.host, cfg.db.ports.length);
```

## Exercise: deepMerge with a DeepPartial patch

Implement `deepMerge(base, patch)`: plain objects merge recursively, arrays and primitives in the
patch **replace**, and `undefined` patch values are ignored. Do not mutate `base`.

```typescript exercise id=deep-merge
type DeepPartial<T> = T extends readonly unknown[] ? T
  : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function deepMerge<T extends object>(base: T, patch: DeepPartial<T>): T {
  // TODO
  return { ...base, ...patch } as T;
}

const base = { theme: { mode: "light", accent: "blue" }, tags: ["a", "b"], retries: 3 };
const merged = deepMerge(base, { theme: { mode: "dark" }, tags: ["z"], retries: undefined });
console.log(merged);
console.log(base.theme.mode);
```

```text expect id=deep-merge
{
  "theme": {
    "mode": "dark",
    "accent": "blue"
  },
  "tags": [
    "z"
  ],
  "retries": 3
}
light
```

```typescript solution id=deep-merge
type DeepPartial<T> = T extends readonly unknown[] ? T
  : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function deepMerge<T extends object>(base: T, patch: DeepPartial<T>): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = isPlain(v) && isPlain(out[k]) ? deepMerge(out[k] as object, v as never) : v;
  }
  return out as T;
}

const base = { theme: { mode: "light", accent: "blue" }, tags: ["a", "b"], retries: 3 };
const merged = deepMerge(base, { theme: { mode: "dark" }, tags: ["z"], retries: undefined });
console.log(merged);
console.log(base.theme.mode);
```

## Interview check

**Q: Write `DeepReadonly`. What edge cases matter?**
> Base case for primitives and functions (else functions lose call signatures), arrays to
> `ReadonlyArray`, and built-ins like `Date`/`Map` that should be left alone or handled specially.

**Q: Does `DeepReadonly` prevent mutation?**
> Only at compile time. Pair it with `Object.freeze` recursively (or Immer) for runtime guarantees.

**Q: Why do these types distribute over unions?**
> They are conditional types on a naked type parameter, so `DeepPartial<A | B>` becomes
> `DeepPartial<A> | DeepPartial<B>`.

**Q: What is the risk of deeply recursive types?**
> "Type instantiation is excessively deep" (limit 100 levels for ordinary recursive instantiation, 1000 for tail-recursive
> conditional types) and slow editors on large types. Cap depth with a counter tuple if needed.
