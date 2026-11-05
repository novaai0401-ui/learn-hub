---
title: What TypeScript is and how this track runs
description: Types are erased at build time; learn what that means for you here and in production.
minutes: 10
objectives:
  - Explain erasure and why types never exist at runtime
  - Read inferred types and know when to annotate
  - Know that this browser runtime does not type-check and how to check locally
---

## Explain it like I'm 10

TypeScript is JavaScript with labels that say what kind of value each thing should hold. A checker reads those labels before the code runs and warns you about mistakes, like passing a word where a number was expected. Then the labels are removed and plain JavaScript runs.

Think of a spell-checker on homework. It underlines mistakes while you write, but the teacher only ever receives the plain essay; the red lines are not handed in.

Example: you write add(a: number, b: number) and then call add(2, "3"). The checker complains before anything runs. In the final JavaScript, the ": number" labels are gone.

Where the picture stops working: because the labels are erased, they cannot check data that arrives while the program runs, like a server response.

**Words to know**
- **Type**: a description of what kind of values something may hold.
- **Static checker**: a tool that finds mistakes by reading code, not running it.
- **Type erasure**: removing types when turning TypeScript into JavaScript.
- **Inference**: TypeScript working out a type by itself from the code.
- **Annotation**: a type you write explicitly, like ": number".

## TypeScript is JavaScript plus a static checker

TypeScript adds a **type layer** on top of JavaScript. The compiler (`tsc`) reads the types, reports
errors, then **erases** every annotation and emits plain JavaScript. Nothing you write in a type
position (`: string`, `interface`, `type`, generics `<T>`) survives to runtime.

That has two consequences interviewers love to probe:

1. Types cannot make a runtime check for you. A value typed `string` that arrives from `fetch` as a
   number is still a number. Validation at the boundary (zod, io-ts, hand-written guards) is your job.
2. Type errors do not stop emitted JavaScript unless you configure `noEmitOnError`. CI should run
   `tsc --noEmit` as a gate.

> **How this track runs.** Each cell is stripped of types by [Sucrase](https://github.com/alangpierce/sucrase)
> and executed in a Web Worker. **Type errors are not reported here** – only runtime behaviour is.
> Every exercise is therefore checked through `console.log` output. When a lesson shows a compiler
> error it is static text; to see it yourself, paste the snippet into a file and run
> `npx tsc --noEmit --strict file.ts` (or use the TypeScript playground).

```typescript run
// Annotations are erased. This runs even though the "type" is wrong at runtime.
const port: number = "3000" as unknown as number;
console.log(typeof port);            // string – types did not protect us

// Inference: hover in an editor shows `greeting: string`
const greeting = "hello";
let count = 0;                       // number (widened from the literal 0)
count = count + 1;

console.log(greeting.toUpperCase(), count);
```

## Inference first, annotate at boundaries

TypeScript infers most local types. The idiomatic rule: **annotate function parameters and
exported/public return types; let locals be inferred.**

```typescript run
function area(width: number, height: number): number {
  return width * height;
}

const w = 3;             // inferred number
const result = area(w, 4); // inferred number from the return type
console.log(result);

// `let` widens literals, `const` keeps them
const mode = "dark";     // type: "dark"
let theme = "dark";      // type: string
theme = "light";
console.log(mode, theme);
```

Why does `const` keep the literal type? Because the binding cannot change, so TypeScript can safely
remember the exact value. A `let` may be reassigned, so it is widened to the base type.

## Declaration vs implementation errors

The compiler reports problems at **call sites** as well as definitions:

```typescript
function area(width: number, height: number): number {
  return width * height;
}
area("3", 4);
// error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

The emitted JavaScript still contains `area("3", 4)` and would print `12` because `"3" * 4` coerces.
That is the whole point: **TypeScript finds the bug before the code runs, not while it runs.**

## Exercise: a typed helper with observable behaviour

Write `describe(value)` that returns `"<type>: <value>"` using `typeof`. Annotate the parameter as
`unknown` and the return as `string`.

```typescript exercise id=describe
function describe(value /* TODO: annotate */) {
  // TODO: return `${typeof value}: ${String(value)}`
  return "";
}

console.log(describe(42));
console.log(describe("ts"));
console.log(describe(true));
console.log(describe(null));
```

```text expect id=describe
number: 42
string: ts
boolean: true
object: null
```

```typescript solution id=describe
function describe(value: unknown): string {
  return `${typeof value}: ${String(value)}`;
}

console.log(describe(42));
console.log(describe("ts"));
console.log(describe(true));
console.log(describe(null));
```

## Exercise: inference with `let` vs `const`

Fix the program so it prints the width of each label using a function that only accepts strings.
The starter passes a number by mistake; convert it with `String()` before calling.

```typescript exercise id=widths
function width(label: string): number {
  return label.length;
}

const labels = ["home", "about", 42]; // (string | number)[]

for (const l of labels) {
  // TODO: make the call valid for every element (hint: String(l))
  console.log(width(l as string));
}
```

```text expect id=widths
4
5
2
```

```typescript solution id=widths
function width(label: string): number {
  return label.length;
}

const labels = ["home", "about", 42];

for (const l of labels) {
  console.log(width(String(l)));
}
```

## Interview check

**Q: What does "types are erased" mean, and what is one bug it causes in practice?**
> Annotations, interfaces and generics are removed during compilation; the emitted JS has no runtime
> type information. Classic bug: trusting `as User` on a `fetch` response. Fix: validate at the boundary.

**Q: When do you annotate explicitly instead of relying on inference?**
> Function parameters (cannot be inferred), public/exported return types (stable API, faster
> checking, better error locality), and places where the inferred type is too wide (`[]` becomes
> `never[]` / `any[]`, `{}`) or too narrow.

**Q: Does a type error stop the build?**
> `tsc` still emits JS by default. Set `noEmitOnError: true` or run `tsc --noEmit` in CI. Bundlers such
> as esbuild, swc, Babel and Sucrase never type-check at all.

**Q: Why does `const x = "a"` have type `"a"` but `let x = "a"` has type `string`?**
> Literal widening: a `const` cannot be reassigned so the exact literal is kept; a `let` can, so the
> literal is widened to its primitive. Use `as const` or an annotation to keep literals in `let`/objects.
