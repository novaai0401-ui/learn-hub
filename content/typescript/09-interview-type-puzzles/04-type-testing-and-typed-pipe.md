---
title: "Testing types and typing pipe/compose with variadic tuples"
description: Expect<Equal<A, B>> helpers, @ts-expect-error as a negative test, tsd and expectTypeOf, and the classic live-coding task of typing pipe with overloads or recursive tuple checks.
minutes: 14
objectives:
  - Write type-level tests with Equal and Expect, and negative tests with @ts-expect-error
  - Know when to reach for tsd, vitest expectTypeOf or tsc --noEmit in CI
  - Type pipe/compose with overloads and with a recursive validated variadic signature
  - Implement pipe and compose at runtime, including the empty case
---

## Explain it like I'm 10

Types can have bugs too, so you can test them. Helper types check "is A exactly equal to B?", and a special comment checks that a line is supposed to fail. The lesson also types pipe, which chains functions so each output feeds the next input, and checks the chain fits together.

Think of a domino line. Each domino must face the right way to knock over the next. Typing pipe means checking every pair of dominoes lines up before you push the first.

Example: pipe(toNumber, double, toText) is fine if toNumber gives a number and double takes a number. Swapping double for a function that takes text is a type error.

**Words to know**
- **Type test**: a compile-time check that a type is what you expect.
- **Equal<A, B>**: a helper that is true only when types match exactly.
- **@ts-expect-error**: a comment asserting the next line has a type error.
- **tsd / expectTypeOf**: tools for writing type tests.
- **pipe / compose**: chain functions left to right / right to left.
- **Overloads**: several signatures, one per chain length.

## Why test types

Libraries (and shared app utilities like `useForm<T>` or a typed API client) export types as part of their contract. A refactor that turns a return type into `any` passes every runtime test. Type tests are files that **fail to compile** if the types regress; they run as part of `tsc --noEmit` in CI.

### The Equal / Expect helpers

```typescript
type Equal<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
type Expect<T extends true> = T;

type cases = [
  Expect<Equal<ReturnType<typeof parseId>, number>>,
  Expect<Equal<Awaited<Promise<string>>, string>>,
  // @ts-expect-error  any must NOT be considered equal to string
  Expect<Equal<any, string>>,
];
```

Why the odd `Equal`? The naive `[A] extends [B] ? [B] extends [A] ? true : false : false` says `any` equals everything, and treats `{ a: 1 } & { b: 2 }` vs `{ a: 1; b: 2 }` loosely. The generic-function trick compares the types via TypeScript's internal "identical" relation, which is stricter. (It has its own corner cases with intersections, so tools like `expect-type` use more elaborate versions.)

### @ts-expect-error as a negative test

```typescript
// @ts-expect-error  build() must not be callable before method() is set
RequestBuilder.create().url("/a").build();
```

`@ts-expect-error` suppresses the next line's error **and errors itself if there is no error**, so it fails the build when someone accidentally loosens the API. Prefer it over `@ts-ignore`, which silently stays forever.

### Tooling

| Tool | Style | Notes |
|---|---|---|
| `tsc --noEmit` over `*.test-d.ts` files | Equal/Expect, `@ts-expect-error` | zero dependencies; what type-challenges uses |
| **tsd** | `expectType<T>(value)`, `expectError(...)` | runs its own checker on `index.test-d.ts` for a package's `.d.ts` |
| **vitest** `expectTypeOf` | `expectTypeOf(fn).returns.toEqualTypeOf<number>()` | `vitest --typecheck`; types and runtime tests side by side |
| `expect-type` | same API as vitest's | standalone library |
| `@arethetypeswrong/cli` | checks published packages | catches ESM/CJS `exports` resolution bugs |

Since this runtime does not type-check, our exercises verify **runtime** behavior; the static snippets show what the type tests would assert.

```typescript run
type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
// Types vanish at runtime, so we pin the expectations as values for display:
const results: Record<string, boolean> = {
  "Equal<string, string>": true as Equal<string, string>,
  "Equal<any, string>": false as Equal<any, string>,
  "Equal<{ a: 1 }, { readonly a: 1 }>": false as Equal<{ a: 1 }, { readonly a: 1 }>,
};
for (const [k, v] of Object.entries(results)) console.log(`${k} -> ${v}`);
```

## Typing pipe

`pipe(f, g, h)(x) === h(g(f(x)))`. The runtime is trivial; the types are the interview question.

### Approach 1: overloads (what lodash, fp-ts and RxJS do)

```typescript
function pipe<A, B>(ab: (a: A) => B): (a: A) => B;
function pipe<A, B, C>(ab: (a: A) => B, bc: (b: B) => C): (a: A) => C;
function pipe<A, B, C, D>(ab: (a: A) => B, bc: (b: B) => C, cd: (c: C) => D): (a: A) => D;
// ... up to ~10
function pipe(...fns: Array<(x: any) => any>) {
  return (x: any) => fns.reduce((acc, f) => f(acc), x);
}
```

Simple, great error messages, and inference flows left to right so `pipe((s: string) => s.length, n => n * 2)` infers `n: number`. Downside: a fixed maximum arity.

### Approach 2: a validated variadic tuple

```typescript
type Fn = (arg: any) => any;
type Last<T extends any[]> = T extends [...any[], infer L] ? L : never;

// Recursively check that each function's input matches the previous output.
type ValidPipe<F extends Fn[], Prev = never> =
  F extends [infer Head extends Fn, ...infer Rest extends Fn[]]
    ? [Prev] extends [never]
      ? [Head, ...ValidPipe<Rest, ReturnType<Head>>]
      : [(arg: Prev) => ReturnType<Head>, ...ValidPipe<Rest, ReturnType<Head>>]
    : [];

declare function pipe<F extends [Fn, ...Fn[]]>(...fns: F & ValidPipe<F>):
  (arg: Parameters<F[0]>[0]) => ReturnType<Last<F>>;

const f = pipe((s: string) => s.length, (n: number) => n > 3);   // (arg: string) => boolean
pipe((s: string) => s.length, (b: boolean) => !b);               // error at the second argument
```

Unbounded arity, but callbacks need annotated parameters (contextual typing does not flow through the intersection), and error messages are harder to read. Interviewers want you to name these trade-offs.

`compose` is the same with right-to-left order: `compose(h, g, f)(x) === h(g(f(x)))`.

```typescript exercise id=typed-pipe
// Implement pipe, compose and pipeAsync at runtime.
// - pipe() with no functions is the identity
// - compose applies right to left
// - pipeAsync awaits each step (steps may return a value or a Promise)
function pipe(...fns: Array<(x: any) => any>) {
  // TODO
  return (x: any) => x;
}
function compose(...fns: Array<(x: any) => any>) {
  // TODO
  return (x: any) => x;
}
function pipeAsync(...fns: Array<(x: any) => any>) {
  // TODO
  return async (x: any) => x;
}

const len = (s: string) => s.length;
const double = (n: number) => n * 2;
const show = (n: number) => `n=${n}`;
console.log(pipe(len, double, show)("hello"));
console.log(compose(show, double, len)("hey"));
console.log(pipe()("same"));
const fetchUser = async (id: number) => ({ id, name: `user${id}` });
console.log(await pipeAsync(double, fetchUser, (u: { name: string }) => u.name.toUpperCase())(21));
```

```text expect id=typed-pipe
n=10
n=6
same
USER42
```

```typescript solution id=typed-pipe
function pipe(...fns: Array<(x: any) => any>) {
  return (x: any) => fns.reduce((acc, f) => f(acc), x);
}
function compose(...fns: Array<(x: any) => any>) {
  return (x: any) => fns.reduceRight((acc, f) => f(acc), x);
}
function pipeAsync(...fns: Array<(x: any) => any>) {
  return (x: any) => fns.reduce<Promise<any>>((acc, f) => acc.then(f), Promise.resolve(x));
}

const len = (s: string) => s.length;
const double = (n: number) => n * 2;
const show = (n: number) => `n=${n}`;
console.log(pipe(len, double, show)("hello"));
console.log(compose(show, double, len)("hey"));
console.log(pipe()("same"));
const fetchUser = async (id: number) => ({ id, name: `user${id}` });
console.log(await pipeAsync(double, fetchUser, (u: { name: string }) => u.name.toUpperCase())(21));
```

## Interview check

**Q: How do you test that a function's return type does not regress to `any`?**
> A type test: `Expect<Equal<ReturnType<typeof f>, Expected>>` compiled by `tsc --noEmit` in CI, or vitest `expectTypeOf(f).returns.toEqualTypeOf<Expected>()`. The strict `Equal` distinguishes `any` from concrete types.

**Q: Why `@ts-expect-error` over `@ts-ignore`?**
> `@ts-expect-error` fails when the line no longer errors, so it works as a negative test and does not rot. `@ts-ignore` hides errors silently forever.

**Q: Overloads or variadic generics for `pipe`?**
> Overloads give left-to-right contextual typing for unannotated lambdas and clear errors but cap arity. A recursive tuple validation supports any arity but needs annotated parameters and gives harder errors. Most libraries choose overloads.

**Q: What does tsd do differently from a plain type-test file?**
> It type-checks test files against your package's published `.d.ts` (as consumers see it), with `expectType`, `expectError` and `expectDeprecated` assertions, catching declaration-emit problems a source-level test might miss.
