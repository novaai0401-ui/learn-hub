---
title: Utility types, re-implemented
description: Partial, Required, Readonly, Pick, Omit, Record, Exclude, Extract, NonNullable, ReturnType, Parameters, Awaited - write each one yourself.
minutes: 14
objectives:
  - Reproduce every built-in utility type from mapped and conditional types
  - Know the subtle differences (Omit is loose, Awaited is recursive)
  - Pair each type with the runtime helper that fulfils it
---

## Explain it like I'm 10

TypeScript ships ready-made type tools: make all fields optional, required or read-only, keep or drop some fields, build a dictionary type, filter unions, get a function's return or input types, and unwrap promises. In this lesson you rebuild each one yourself, which shows how they really work.

Think of a set of kitchen gadgets. Instead of just using the apple slicer, you learn to make one from a knife and a template, so you know exactly what it does.

Example: Pick<User, "name"> keeps only name. Omit<User, "age"> drops age. ReturnType<() => number> is number. Awaited<Promise<string>> is string.

**Words to know**
- **Partial / Required / Readonly**: change modifiers on all fields.
- **Pick / Omit**: keep or remove chosen fields.
- **Record<K, V>**: an object type with keys K and values V.
- **Exclude / Extract / NonNullable**: filter members out of or into a union.
- **ReturnType / Parameters**: the output or inputs of a function type.
- **Awaited**: the value inside a promise, unwrapped recursively.

## The object utilities

```typescript
type MyPartial<T>  = { [K in keyof T]?: T[K] };
type MyRequired<T> = { [K in keyof T]-?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type MyRecord<K extends PropertyKey, V> = { [P in K]: V };
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
type MyOmit<T, K extends PropertyKey> = MyPick<T, Exclude<keyof T, K>>;
```

Notice `Omit` accepts **any** key (`K extends PropertyKey`), not just `keyof T` – `Omit<User, "typo">`
compiles silently. Many teams define a `StrictOmit<T, K extends keyof T>`.

```typescript run
type MyPick<T, K extends keyof T> = { [P in K]: T[P] };
type MyOmit<T, K extends PropertyKey> = MyPick<T, Exclude<keyof T, K>>;
type StrictOmit<T, K extends keyof T> = MyOmit<T, K>;

type User = { id: number; name: string; password: string };
type PublicUser = StrictOmit<User, "password">;
// type Typo = StrictOmit<User, "pasword">;  // error – caught; plain Omit would accept it

function omit<T extends object, K extends keyof T>(obj: T, ...keys: K[]): StrictOmit<T, K> {
  const out = { ...obj } as T;
  for (const k of keys) delete out[k];
  return out;
}

const pub: PublicUser = omit({ id: 1, name: "Ada", password: "x" }, "password");
console.log(Object.keys(pub).join(","));
```

## The union utilities

```typescript
type MyExclude<T, U> = T extends U ? never : T;      // distributive: remove members assignable to U
type MyExtract<T, U> = T extends U ? T : never;      // keep members assignable to U
type MyNonNullable<T> = T & {};                      // since 4.8; previously T extends null | undefined ? never : T
```

```typescript run
type MyExclude<T, U> = T extends U ? never : T;
type MyExtract<T, U> = T extends U ? T : never;

type Shape = { kind: "circle"; r: number } | { kind: "square"; s: number } | { kind: "line"; len: number };
type Round = MyExtract<Shape, { kind: "circle" }>;        // the circle variant
type NotLine = MyExclude<Shape, { kind: "line" }>;        // circle | square

// Runtime twin: Extract by discriminant
function extractKind<S extends { kind: string }, K extends S["kind"]>(shapes: S[], kind: K): Extract<S, { kind: K }>[] {
  return shapes.filter((s): s is Extract<S, { kind: K }> => s.kind === kind);
}
const shapes: Shape[] = [{ kind: "circle", r: 1 }, { kind: "square", s: 2 }, { kind: "circle", r: 3 }];
console.log(extractKind(shapes, "circle").map((c) => c.r).join(","));
```

## The function utilities

```typescript
type MyReturnType<F> = F extends (...args: any[]) => infer R ? R : never;
type MyParameters<F> = F extends (...args: infer P) => any ? P : never;
type MyConstructorParameters<C> = C extends abstract new (...args: infer P) => any ? P : never;
type MyInstanceType<C> = C extends abstract new (...args: any[]) => infer R ? R : never;
```

```typescript run
type MyReturnType<F> = F extends (...args: any[]) => infer R ? R : never;
type MyParameters<F> = F extends (...args: infer P) => any ? P : never;

function createUser(name: string, age: number, tags: string[] = []) {
  return { id: 1, name, age, tags };
}
type User = MyReturnType<typeof createUser>;      // { id: number; name: string; age: number; tags: string[] }
type Args = MyParameters<typeof createUser>;      // [name: string, age: number, tags?: string[]]

// Use case: a memoize that preserves the wrapped signature
function memoize<F extends (...args: any[]) => any>(fn: F): (...args: Parameters<F>) => ReturnType<F> {
  const cache = new Map<string, ReturnType<F>>();
  return (...args) => {
    const key = JSON.stringify(args);
    if (!cache.has(key)) cache.set(key, fn(...args));
    return cache.get(key)!;
  };
}
let calls = 0;
const slowSquare = (n: number) => { calls++; return n * n; };
const fast = memoize(slowSquare);
console.log(fast(4), fast(4), fast(5), "calls:", calls);
```

## `Awaited` (TS 4.5)

```typescript
type MyAwaited<T> = T extends null | undefined ? T
  : T extends object & { then(onfulfilled: infer F, ...args: infer _): any }
    ? F extends (value: infer V, ...args: infer _) => any ? MyAwaited<V> : never
    : T;
```

It is **recursive** and works on any thenable, mirroring how `await` behaves. `Promise.all` is
typed with it, which is why `await Promise.all([p1, p2])` gives a tuple of unwrapped values.

## Exercise: implement `partialUpdate` for `Partial`

`partialUpdate(target, patch)` applies only the keys present in `patch` (a `Partial<T>`), ignoring
`undefined` values, and returns a new object.

```typescript exercise id=partial-update
type MyPartial<T> = { [K in keyof T]?: T[K] };

function partialUpdate<T extends object>(target: T, patch: MyPartial<T>): T {
  // TODO
  return target;
}

const base = { name: "Ada", age: 36, city: "London" };
const next = partialUpdate(base, { age: 37, city: undefined });
console.log(next.name, next.age, next.city);
console.log(base.age);
```

```text expect id=partial-update
Ada 37 London
36
```

```typescript solution id=partial-update
type MyPartial<T> = { [K in keyof T]?: T[K] };

function partialUpdate<T extends object>(target: T, patch: MyPartial<T>): T {
  const out = { ...target };
  for (const k of Object.keys(patch) as (keyof T)[]) {
    const v = patch[k];
    if (v !== undefined) out[k] = v as T[keyof T];
  }
  return out;
}

const base = { name: "Ada", age: 36, city: "London" };
const next = partialUpdate(base, { age: 37, city: undefined });
console.log(next.name, next.age, next.city);
console.log(base.age);
```

## Exercise: `Parameters`-preserving `retry`

Write `retry(fn, times)` that returns a function with the same parameters as `fn` and the same
`ReturnType`, retrying on thrown errors. Count the attempts.

```typescript exercise id=retry
function retry<F extends (...args: any[]) => any>(fn: F, times: number): (...args: Parameters<F>) => ReturnType<F> {
  // TODO: call fn up to `times` times; rethrow the last error
  return fn;
}

let attempts = 0;
const flaky = (n: number): string => {
  attempts++;
  if (attempts < 3) throw new Error("flaky");
  return `ok after ${attempts} for ${n}`;
};

console.log(retry(flaky, 5)(42));
attempts = 0;
try { retry(flaky, 2)(1); } catch (e) { console.log((e as Error).message, attempts); }
```

```text expect id=retry
ok after 3 for 42
flaky 2
```

```typescript solution id=retry
function retry<F extends (...args: any[]) => any>(fn: F, times: number): (...args: Parameters<F>) => ReturnType<F> {
  return (...args) => {
    let lastError: unknown;
    for (let i = 0; i < times; i++) {
      try { return fn(...args); } catch (e) { lastError = e; }
    }
    throw lastError;
  };
}

let attempts = 0;
const flaky = (n: number): string => {
  attempts++;
  if (attempts < 3) throw new Error("flaky");
  return `ok after ${attempts} for ${n}`;
};

console.log(retry(flaky, 5)(42));
attempts = 0;
try { retry(flaky, 2)(1); } catch (e) { console.log((e as Error).message, attempts); }
```

## Exercise: `MyReturnType` + `MyAwaited` behind `settle`

Type-challenges style, with a runtime twin. Write `MyReturnType<F>` and a recursive `MyAwaited<T>`
(unwrap anything with a `then(onfulfilled)` method, as many levels deep as it goes), then implement
`settle(fn, ...args)` whose result type is `Promise<MyAwaited<MyReturnType<F>>>`. At runtime one
`await` already does what `MyAwaited` describes: it unwraps promises **and** plain thenables recursively.
The cell cannot check the types (they are erased), so confirm them with `npx tsc --noEmit --strict`.

```typescript exercise id=my-awaited
type MyReturnType<F> = unknown;       // TODO: infer the return type of a function type
type MyAwaited<T> = T;                // TODO: recursive, thenable-aware

async function settle<F extends (...args: any[]) => unknown>(
  fn: F, ...args: Parameters<F>
): Promise<MyAwaited<MyReturnType<F>>> {
  // TODO: call fn with args and resolve to the fully unwrapped value
  return undefined as MyAwaited<MyReturnType<F>>;
}

const thenable = { then(resolve: (v: number) => void) { resolve(42); } };

const results = [
  await settle((a: number, b: number) => a + b, 2, 3),              // number
  await settle(async (s: string) => Promise.resolve(s.toUpperCase()), "ok"), // string, not Promise<string>
  await settle(() => thenable),                                      // number
];
for (const v of results) console.log(v, typeof v);
```

```text expect id=my-awaited
5 number
OK string
42 number
```

```typescript solution id=my-awaited
type MyReturnType<F> = F extends (...args: any[]) => infer R ? R : never;
type MyAwaited<T> =
  T extends null | undefined ? T
  : T extends object & { then(onfulfilled: infer OnF, ...rest: any[]): any }
    ? OnF extends (value: infer V, ...rest: any[]) => any ? MyAwaited<V> : never
    : T;

async function settle<F extends (...args: any[]) => unknown>(
  fn: F, ...args: Parameters<F>
): Promise<MyAwaited<MyReturnType<F>>> {
  return (await fn(...args)) as MyAwaited<MyReturnType<F>>;
}

const thenable = { then(resolve: (v: number) => void) { resolve(42); } };

const results = [
  await settle((a: number, b: number) => a + b, 2, 3),              // number
  await settle(async (s: string) => Promise.resolve(s.toUpperCase()), "ok"), // string, not Promise<string>
  await settle(() => thenable),                                      // number
];
for (const v of results) console.log(v, typeof v);
```

The cast in `settle` is the same trade-off as `parse2` in module 2: the compiler cannot evaluate a
conditional type over an unresolved `F`, so the implementation is asserted and the signature is what
callers rely on.

## Interview check

**Q: Implement `Omit` from scratch and name its weakness.**
> `Pick<T, Exclude<keyof T, K>>`. `K` is constrained to `PropertyKey`, not `keyof T`, so misspelled
> keys are silently ignored. A strict variant constrains `K extends keyof T`.

**Q: Why are `Exclude`/`Extract` written with a naked `T extends U`?**
> To be distributive: each union member is tested separately so members can be removed/kept one by one.

**Q: What is `NonNullable<T>` today?**
> `T & {}`. Intersecting with the empty object type drops `null` and `undefined` (they are not
> assignable to `{}`) and keeps everything else, with better behaviour on generics than the old conditional.

**Q: Why is `Awaited` recursive and why does `Promise.all` need it?**
> `await` flattens nested thenables, so the type must too. `Promise.all([Promise<Promise<number>>])`
> resolves to `[number]`, which only `Awaited` can express.
