---
title: Conditional types and infer
description: if/else at the type level, pattern matching with infer, and the distributive behaviour that trips everyone up.
minutes: 14
objectives:
  - Write conditional types and understand distribution over unions
  - Extract types with infer from functions, promises, arrays and tuples
  - Disable distribution deliberately with a tuple wrapper
---

## Explain it like I'm 10

A conditional type is an if/else for types: if this type fits that shape, the result is one type, otherwise another. infer lets you pull a piece out of a type while matching, like grabbing what is inside a box. When the input is a union, the check runs on each member separately.

Think of a sorting machine at a recycling plant. If an item is plastic, send it left; otherwise right. infer is the machine reading the label on the bottle as it passes.

Example: IsString<T> = T extends string ? "yes" : "no". IsString<"hi"> is "yes". Unwrap<Promise<number>> using infer gives number. Given string | number, the check runs twice and gives "yes" | "no".

**Words to know**
- **Conditional type**: A extends B ? X : Y.
- **infer**: declare a type variable captured during matching.
- **Distributive**: a conditional type applied to each member of a union separately.
- **Naked type parameter**: a bare T in the check, which triggers distribution.

## `A extends B ? X : Y`

```typescript run
type IsString<T> = T extends string ? "yes" : "no";
type A = IsString<"hi">;    // "yes"
type B = IsString<42>;      // "no"

// A runtime mirror lets us *see* the behaviour:
const isString = (v: unknown): IsString<typeof v> extends "yes" ? true : boolean => typeof v === "string";
console.log(isString("hi"), isString(42));

// Conditional return types pair with overload-free APIs
type Parsed<T extends "json" | "text"> = T extends "json" ? Record<string, unknown> : string;

function read<T extends "json" | "text">(kind: T, raw: string): Parsed<T> {
  return (kind === "json" ? JSON.parse(raw) : raw) as Parsed<T>;
}
const obj = read("json", '{"a":1}');   // Record<string, unknown>
const txt = read("text", "plain");     // string
console.log(obj.a, txt.toUpperCase());
```

## Distribution over unions

When the checked type is a **naked type parameter**, the conditional is applied to each union member
separately and the results are unioned. This is why `Exclude` works.

```typescript
type ToArray<T> = T extends unknown ? T[] : never;
type R1 = ToArray<string | number>;     // string[] | number[]   (distributed)

type ToArrayND<T> = [T] extends [unknown] ? T[] : never;
type R2 = ToArrayND<string | number>;   // (string | number)[]   (not distributed)

type Exclude<T, U> = T extends U ? never : T;   // "a" | "b" | "c" minus "a" => "b" | "c"
```

Distribution also explains the surprising `never` results: `IsNever<never>` with a naked `T` yields
`never` (there are zero members to distribute over), so you test with `[T] extends [never]`.

```typescript run
type IsNever<T> = [T] extends [never] ? true : false;
type T1 = IsNever<never>;   // true
type T2 = IsNever<string>;  // false

// Runtime analogue: distributing a function over a union of inputs
const toArray = <T,>(v: T | T[]): T[] => (Array.isArray(v) ? v : [v]);
console.log(toArray(1).length, toArray([1, 2, 3]).length);
```

## `infer` – pattern matching on types

`infer X` introduces a type variable inside the `extends` clause and binds whatever is in that position.

```typescript run
type ElementOf<T> = T extends (infer U)[] ? U : never;
type ReturnOf<F> = F extends (...args: any[]) => infer R ? R : never;
type Unwrap<T> = T extends Promise<infer U> ? Unwrap<U> : T;    // recursive
type FirstArg<F> = F extends (first: infer A, ...rest: any[]) => any ? A : never;
type Head<T extends unknown[]> = T extends [infer H, ...unknown[]] ? H : never;

type E = ElementOf<string[]>;                   // string
type R = ReturnOf<() => number>;                // number
type U = Unwrap<Promise<Promise<boolean>>>;     // boolean
type FA = FirstArg<(id: number, name: string) => void>;  // number
type H = Head<[1, 2, 3]>;                       // 1

// Runtime demo of the Unwrap idea: await flattens nested promises exactly like the type does
const nested: Promise<Promise<boolean>> = Promise.resolve(Promise.resolve(true));
const value: Unwrap<typeof nested> = await nested;
console.log(value, typeof value);

// infer with a constraint (TS 4.7): `infer S extends string`
type EnsureString<T> = T extends [infer S extends string] ? S : never;
type OK = EnsureString<["a"]>;   // "a"
type NO = EnsureString<[1]>;     // never
console.log("types above are erased; check them with tsc");
```

## Exercise: `unwrapAll` matches `Awaited`-like typing

Implement `unwrapAll(values)` for an array of `T | Promise<T>` returning `Promise<T[]>`. The type is
`Unwrapped<T[]>`; make the runtime behaviour match by awaiting each element.

```typescript exercise id=unwrap-all
type Unwrapped<T> = T extends Promise<infer U> ? U : T;

async function unwrapAll<T>(values: T[]): Promise<Unwrapped<T>[]> {
  // TODO: await every element
  return values as Unwrapped<T>[];
}

const out = await unwrapAll([1, Promise.resolve(2), 3, Promise.resolve(4)]);
console.log(out.join(","));
console.log(out.every((n) => typeof n === "number"));
```

```text expect id=unwrap-all
1,2,3,4
true
```

```typescript solution id=unwrap-all
type Unwrapped<T> = T extends Promise<infer U> ? U : T;

async function unwrapAll<T>(values: T[]): Promise<Unwrapped<T>[]> {
  const out: Unwrapped<T>[] = [];
  for (const v of values) out.push((await v) as Unwrapped<T>);
  return out;
}

const out = await unwrapAll([1, Promise.resolve(2), 3, Promise.resolve(4)]);
console.log(out.join(","));
console.log(out.every((n) => typeof n === "number"));
```

## Exercise: distributive filter at runtime

`OnlyStrings<T>` keeps string members of a union. Implement `onlyStrings(values)` that returns
`OnlyStrings<T>[]` – the runtime filter must match the type-level filter exactly.

```typescript exercise id=only-strings
type OnlyStrings<T> = T extends string ? T : never;

function onlyStrings<T>(values: T[]): OnlyStrings<T>[] {
  // TODO
  return [];
}

const mixed: (string | number | boolean | null)[] = ["a", 1, "b", true, null, "c"];
const strs = onlyStrings(mixed);   // string[]
console.log(strs.join(""));
console.log(strs.length);
```

```text expect id=only-strings
abc
3
```

```typescript solution id=only-strings
type OnlyStrings<T> = T extends string ? T : never;

function onlyStrings<T>(values: T[]): OnlyStrings<T>[] {
  return values.filter((v): v is OnlyStrings<T> => typeof v === "string");
}

const mixed: (string | number | boolean | null)[] = ["a", 1, "b", true, null, "c"];
const strs = onlyStrings(mixed);
console.log(strs.join(""));
console.log(strs.length);
```

## Interview check

**Q: What does "distributive conditional type" mean?**
> When the checked type is a bare type parameter, the conditional is evaluated per union member and
> the results are unioned: `ToArray<string | number>` → `string[] | number[]`.

**Q: How do you stop distribution?**
> Wrap both sides in a tuple: `[T] extends [U] ? X : Y`. Needed for `IsNever`, `IsUnion`, and whenever
> you want to treat the union as a whole.

**Q: Why does `T extends never ? 1 : 0` give `never` for `T = never`?**
> Distribution over an empty union produces an empty union. Use `[T] extends [never]`.

**Q: What can `infer` capture?**
> Any position in a type pattern: array element, function parameter/return, promise payload, tuple
> head/tail, template literal parts, even generic class type arguments. Since 4.7 it can carry its own
> `extends` constraint.
