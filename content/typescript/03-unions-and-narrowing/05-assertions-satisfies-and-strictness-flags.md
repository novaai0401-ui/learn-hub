---
title: Assertions, satisfies and strictness flags
description: as, !, and satisfies compared, then the compiler flags (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes) a lead must be able to justify.
minutes: 14
objectives:
  - Know what `as` can and cannot do and why double assertion is a smell
  - Use `satisfies` to validate without widening
  - Explain each strict flag and the bugs it prevents
---

## Explain it like I'm 10

Sometimes you know more than TypeScript. as lets you tell it "trust me, this is that type", without changing anything at runtime. The ! sign says "this is not null". satisfies checks a value against a type but keeps the more precise type TypeScript worked out. Compiler flags decide how strict TypeScript is overall.

Think of a label maker. as is sticking a new label on a jar: it does not change what is inside. satisfies is a quality inspector checking the jar meets the rules while leaving your exact label on.

Example: routes = { home: { path: "/" }, admin: { path: "/admin", auth: true } } satisfies Record<string, Route>. A typo like pth instead of path is an error, yet TypeScript still remembers the exact keys, so routes.admin works and routes.other is an error. With a plain ": Record<string, Route>" label, those exact keys would be forgotten.

Where the picture stops working: as and ! are promises, not checks. "42" as unknown as number is still text when the code runs.

**Words to know**
- **Type assertion (as)**: telling the checker to treat a value as a type, with no runtime check.
- **Non-null assertion (!)**: claiming a value is not null or undefined.
- **satisfies**: checks compatibility without widening the inferred type.
- **strict**: a flag that turns on a group of safer checks.
- **noUncheckedIndexedAccess**: makes list[i] include undefined.
- **exactOptionalPropertyTypes**: treats "missing" and "set to undefined" differently.

## `as` – an assertion, not a conversion

`x as T` tells the compiler "trust me". It requires the types to be *comparable* (one assignable to
the other); otherwise you need `as unknown as T`, which is a loud smell. **Nothing happens at runtime.**

```typescript run
const el = { tagName: "INPUT", value: "42" } as { tagName: string; value: string }; // like document.getElementById(...) as HTMLInputElement
console.log(el.value);

const n = "42" as unknown as number;   // compiles – and lies
console.log(typeof n, n + 1);          // "string" "421": the lie leaks into behaviour

// Non-null assertion: strips null | undefined, again without checking
const maybe: string | undefined = ["a"].find((s) => s === "a");
console.log(maybe!.toUpperCase());
```

Rules of thumb: prefer narrowing or a guard; accept `as` for DOM lookups and for `as const`; treat
`as unknown as` and `!` as code-review flags that require a comment.

## `satisfies` (TS 4.9) – check without widening

An annotation `const x: T = ...` *widens* `x` to `T`, losing literal information. `satisfies T`
**validates** the expression against `T` but keeps the inferred (narrower) type.

```typescript run
type Route = { path: string; auth?: boolean };

const routes = {
  home: { path: "/" },
  admin: { path: "/admin", auth: true },
} satisfies Record<string, Route>;
// typo like { pth: "/x" } would error here; excess property checks apply.

// Inferred type keeps the literal keys: `routes.admin.auth` is `true`, and `routes.other` is an error.
console.log(routes.home.path, routes.admin.auth);
console.log(Object.keys(routes).join(","));

const palette = { primary: "#0af", accent: [0, 170, 255] } satisfies Record<string, string | number[]>;
console.log(palette.primary.toUpperCase(), palette.accent.length); // each key keeps its own type
```

## Strictness flags

`"strict": true` is an umbrella for the first group (and since TypeScript 6.0 it is the default when a tsconfig omits it; in 5.x it defaulted to off). Interviewers expect you to know what each does
and which extra flags you would turn on in a greenfield project.

| Flag | Effect | Bug prevented |
|---|---|---|
| `strictNullChecks` | `null`/`undefined` are not in every type | "cannot read property of undefined" |
| `noImplicitAny` | unannotated parameters error instead of `any` | silent `any` spreading |
| `strictFunctionTypes` | contravariant parameter checks for function types | passing a Dog handler as an Animal handler |
| `strictPropertyInitialization` | class fields must be set in constructor or declared `!` | uninitialised fields |
| `noImplicitThis`, `alwaysStrict`, `useUnknownInCatchVariables`, `strictBindCallApply` | as named | `catch (e)` is `unknown`, not `any` |
| **`noUncheckedIndexedAccess`** (not in strict) | `arr[i]`, `rec[key]` become `T \| undefined` | out-of-bounds / missing key |
| **`exactOptionalPropertyTypes`** (not in strict) | `prop?: T` no longer accepts explicit `undefined` | `{...obj, key: undefined}` wiping defaults |
| `noPropertyAccessFromIndexSignature` | must use `rec["x"]` not `rec.x` on index signatures | typos on dynamic records |
| `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals` | hygiene | – |

```typescript run
// What noUncheckedIndexedAccess forces you to write – and why it is right at runtime:
const envs: Record<string, string> = { prod: "https://api" };
const url = envs["staging"];          // string with the flag off, string | undefined with it on
console.log(url === undefined ? "missing env" : url);

// exactOptionalPropertyTypes: distinguishes "absent" from "present but undefined"
type Opts = { retries?: number };
const a: Opts = {};
const b: Opts = { retries: undefined };  // error with the flag on
console.log("retries" in a, "retries" in b);  // runtime difference the flag protects
```

## Exercise: replace a cast with a guard

The starter uses `as` and crashes on bad input. Replace the cast with a real check so that invalid
entries print `invalid` instead of throwing.

```typescript exercise id=no-cast
type Msg = { text: string };

function render(input: unknown): string {
  // TODO: check before use; return "invalid" when input is not a Msg
  const m = input as Msg;
  return m.text.toUpperCase();
}

for (const v of [{ text: "hi" }, { txt: "oops" }, null, { text: 3 }]) {
  try { console.log(render(v)); } catch { console.log("crashed"); }
}
```

```text expect id=no-cast
HI
invalid
invalid
invalid
```

```typescript solution id=no-cast
type Msg = { text: string };

function render(input: unknown): string {
  if (typeof input === "object" && input !== null && typeof (input as Msg).text === "string") {
    return (input as Msg).text.toUpperCase();
  }
  return "invalid";
}

for (const v of [{ text: "hi" }, { txt: "oops" }, null, { text: 3 }]) {
  try { console.log(render(v)); } catch { console.log("crashed"); }
}
```

## Exercise: honest index access

Implement `lookup(table, key)` as if `noUncheckedIndexedAccess` were on: return the value or the
string `"<missing>"`. Then implement `nth(arr, i)` returning `T | undefined` and print safely.

```typescript exercise id=honest-index
function lookup(table: Record<string, string>, key: string): string {
  // TODO: treat table[key] as string | undefined
  return table[key];
}

function nth<T>(arr: readonly T[], i: number): T | undefined {
  // TODO
  return arr[i];
}

const t = { a: "alpha" };
console.log(lookup(t, "a"), lookup(t, "b"));
console.log(nth([1, 2, 3], 1) ?? "none", nth([1, 2, 3], 7) ?? "none");
```

```text expect id=honest-index
alpha <missing>
2 none
```

```typescript solution id=honest-index
function lookup(table: Record<string, string>, key: string): string {
  const v: string | undefined = table[key];
  return v ?? "<missing>";
}

function nth<T>(arr: readonly T[], i: number): T | undefined {
  return i >= 0 && i < arr.length ? arr[i] : undefined;
}

const t = { a: "alpha" };
console.log(lookup(t, "a"), lookup(t, "b"));
console.log(nth([1, 2, 3], 1) ?? "none", nth([1, 2, 3], 7) ?? "none");
```

## Interview check

**Q: `as T` vs `satisfies T` vs `: T`?**
> `: T` annotates and widens to `T`. `as T` overrides the checker (only comparable types; no runtime
> effect). `satisfies T` checks the expression is assignable to `T` but keeps the narrower inferred type.

**Q: When is `as unknown as T` acceptable?**
> Almost never in app code; it signals that the types are unrelated. Acceptable in tests to build
> intentionally malformed fixtures, and in low-level adapters with a comment explaining why.

**Q: Which non-`strict` flags would you turn on for a new project and why?**
> `noUncheckedIndexedAccess` (honest `T | undefined` for index access), `exactOptionalPropertyTypes`
> (absent vs undefined), `noImplicitOverride`, `noFallthroughCasesInSwitch`, `isolatedModules` (ensures
> single-file transpilers work), `verbatimModuleSyntax` for explicit type-only imports.

**Q: What does `useUnknownInCatchVariables` change?**
> `catch (e)` is `unknown` instead of `any`, forcing `e instanceof Error` checks before `e.message`.
