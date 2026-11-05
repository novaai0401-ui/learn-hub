---
title: Typing promises and async functions
description: Promise<T>, async return types, Promise.all tuples, allSettled results, and the floating-promise pitfall.
minutes: 12
objectives:
  - Annotate async functions and understand their inferred Promise return type
  - Get precise tuple types from Promise.all and narrow allSettled results
  - Recognise floating promises and the no-floating-promises lint rule
---

## Explain it like I'm 10

A promise is a value that will arrive later. TypeScript writes its type as Promise of the value type, so a promise of a number is Promise<number>. An async function always returns a promise. When you wait on several promises together, TypeScript keeps track of which result is which.

Think of a cloakroom ticket. The ticket says "coat", so when you hand it in you know you get a coat back, not a hat.

Example: async function getAge(): Promise<number>. Promise.all([getAge(), getName()]) gives [number, string], in that order.

Where the picture stops working: forgetting to await a promise is not a type error by default; that "floating" promise can fail silently, so linters are used to catch it.

**Words to know**
- **Promise<T>**: a future value of type T.
- **async function**: always returns Promise of its return type.
- **await**: unwraps a promise's value.
- **Tuple-preserving**: Promise.all keeps each position's type.
- **PromiseSettledResult**: allSettled's result, either fulfilled with a value or rejected with a reason.
- **Floating promise**: a promise that is created but never awaited or handled.

## An async function always returns `Promise<T>`

```typescript run
async function getCount(): Promise<number> {
  return 3;                       // number is wrapped automatically
}

async function getName() {        // inferred: Promise<string>
  return "Ada";
}

// const n: number = getCount();  // error TS2322: Type 'Promise<number>' is not assignable to type 'number'
const n = await getCount();
console.log(n, await getName());
```

`Promise<T>` is covariant in `T`; `Awaited<T>` (module 5) is what `await` gives you, recursively.

## `Promise.all` preserves tuple positions

```typescript run
const fetchUser = async (id: number) => ({ id, name: `user${id}` });
const fetchPosts = async (id: number) => [`post-a-${id}`, `post-b-${id}`];
const fetchFlag = async () => true;

const [user, posts, flag] = await Promise.all([fetchUser(1), fetchPosts(1), fetchFlag()]);
//      ^? { id; name }  ^? string[]  ^? boolean
console.log(user.name, posts.length, flag);
```

Because the parameter is typed `T extends readonly unknown[] | []`, an array literal is inferred as
a tuple, and the result is `{ -readonly [P in keyof T]: Awaited<T[P]> }`.

## `allSettled` and narrowing

```typescript run
const results = await Promise.allSettled([
  Promise.resolve(1),
  Promise.reject(new Error("boom")),
  Promise.resolve(3),
]);

const ok = results
  .filter((r): r is PromiseFulfilledResult<number> => r.status === "fulfilled")
  .map((r) => r.value);
const failed = results
  .filter((r): r is PromiseRejectedResult => r.status === "rejected")
  .map((r) => (r.reason as Error).message);

console.log(ok.join(","), failed.join(","));
```

`PromiseSettledResult<T>` is a discriminated union on `status`, so the type predicates narrow
cleanly. Note `reason` is `any`.

## Floating promises

```typescript
async function save() { /* ... */ }
function onClick() {
  save();          // floating: rejection is unhandled, ordering is lost
  void save();     // explicit fire-and-forget
}
arr.forEach(async (x) => { await save(); }); // forEach ignores the returned promises
```

The compiler does not flag these; `@typescript-eslint/no-floating-promises` and `no-misused-promises`
(type-aware lint rules) do.

## Exercise: typed parallel loader

Implement `loadAll` so it runs the loaders **in parallel** and returns an object with the same keys
and unwrapped values. The return type is already declared.

```typescript exercise id=load-all
type Loaders = Record<string, () => Promise<unknown>>;
type Loaded<T extends Loaders> = { [K in keyof T]: Awaited<ReturnType<T[K]>> };

async function loadAll<T extends Loaders>(loaders: T): Promise<Loaded<T>> {
  // TODO: Promise.all over entries, rebuild the object
  return {} as Loaded<T>;
}

const data = await loadAll({
  user: async () => ({ id: 1 }),
  count: async () => 42,
});
console.log(data.count + 1);
console.log(data);
```

```text expect id=load-all
43
{
  "user": {
    "id": 1
  },
  "count": 42
}
```

```typescript solution id=load-all
type Loaders = Record<string, () => Promise<unknown>>;
type Loaded<T extends Loaders> = { [K in keyof T]: Awaited<ReturnType<T[K]>> };

async function loadAll<T extends Loaders>(loaders: T): Promise<Loaded<T>> {
  const entries = Object.entries(loaders);
  const values = await Promise.all(entries.map(([, load]) => load()));
  return Object.fromEntries(entries.map(([k], i) => [k, values[i]])) as Loaded<T>;
}

const data = await loadAll({
  user: async () => ({ id: 1 }),
  count: async () => 42,
});
console.log(data.count + 1);
console.log(data);
```

## Exercise: sequential vs parallel order

`mapSeries` must await each item **in order** (unlike `Promise.all`, it must not start the next
before the previous finished). The log records start/end events.

```typescript exercise id=map-series
const log: string[] = [];
const work = async (n: number) => { log.push(`start${n}`); await null; log.push(`end${n}`); return n * 10; };

async function mapSeries<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  // TODO: sequential
  return Promise.all(items.map(fn));
}

const out = await mapSeries([1, 2], work);
console.log(out.join(","), log.join(" "));
```

```text expect id=map-series
10,20 start1 end1 start2 end2
```

```typescript solution id=map-series
const log: string[] = [];
const work = async (n: number) => { log.push(`start${n}`); await null; log.push(`end${n}`); return n * 10; };

async function mapSeries<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (const item of items) out.push(await fn(item));
  return out;
}

const out = await mapSeries([1, 2], work);
console.log(out.join(","), log.join(" "));
```

## Interview check

**Q: What is the return type of `async function f() { return 1 }`?**
> `Promise<number>`. You may annotate only `Promise<...>` (or a thenable alias); `async (): number` is
> an error.

**Q: How does `Promise.all` keep a tuple type?**
> Its signature takes `T extends readonly unknown[] | []`; the `| []` hint makes TS infer a tuple from
> the literal, then maps each position through `Awaited`.

**Q: Why is `arr.forEach(async ...)` a bug?**
> `forEach` discards the returned promises: nothing waits for them and rejections are unhandled. Use
> `for...of` with `await` or `Promise.all(arr.map(...))`.

**Q: `Promise.all` vs `allSettled` vs `any` vs `race`?**
> `all` rejects on the first failure; `allSettled` never rejects and returns a status union; `any`
> resolves with the first success (rejects with `AggregateError`); `race` settles with the first to
> settle.
