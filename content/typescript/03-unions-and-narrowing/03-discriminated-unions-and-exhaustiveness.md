---
title: Discriminated unions and exhaustiveness
description: The single most useful TypeScript pattern - tagged variants, switch narrowing, and compile-time exhaustiveness via never.
minutes: 13
objectives:
  - Model state machines and API results as discriminated unions
  - Narrow on the discriminant with switch and destructuring
  - Enforce exhaustiveness with assertNever and the satisfies trick
---

## Explain it like I'm 10

A discriminated union is a set of object shapes that each carry a label field saying which shape it is. Checking that label tells TypeScript exactly what other fields exist. And by using the never type, you can make TypeScript complain if you forget to handle one of the shapes.

Think of coloured envelopes: red ones contain a bill, blue ones a birthday card. Look at the colour and you know what is inside. If a new green envelope is added, a good checklist reminds you to handle it.

Example: a loading screen's state is { status: "loading" }, { status: "success", data } or { status: "error", error }. In a switch on status, only the "success" case can use data. Add a new action type to a reducer and forget to handle it, and the never check (assertNever) fails to compile.

**Words to know**
- **Discriminant (tag)**: a shared literal field like status, type or kind that identifies the variant.
- **Variant**: one of the shapes in the union.
- **Exhaustiveness**: handling every variant.
- **never**: the type with no values; reaching it means a case was missed.
- **Switch narrowing**: TypeScript narrowing the type inside each case.

## The pattern

Each variant carries a **literal discriminant** (`kind`, `type`, `status`…). Checking it narrows the
whole object. This replaces "optional soup" types where every field is `?` and combinations are
impossible to validate.

```typescript run
// Bad: 4 fields, 16 combinations, most of them nonsense
type FetchStateBad = { loading?: boolean; data?: string; error?: string };

// Good: exactly 3 legal states
type FetchState =
  | { status: "loading" }
  | { status: "success"; data: string }
  | { status: "error"; error: string };

function render(s: FetchState): string {
  switch (s.status) {
    case "loading": return "spinner";
    case "success": return `data=${s.data}`;   // s.data exists only here
    case "error": return `error=${s.error}`;
  }
}

console.log(render({ status: "loading" }));
console.log(render({ status: "success", data: "42" }));
console.log(render({ status: "error", error: "timeout" }));
```

Because every branch returns, TypeScript knows the function never falls through – the implicit
`undefined` return is **not** added to the return type.

## Exhaustiveness with `never`

```typescript run
type Action =
  | { type: "add"; amount: number }
  | { type: "reset" }
  | { type: "multiply"; factor: number };

function assertNever(x: never): never {
  throw new Error(`Unexpected variant: ${JSON.stringify(x)}`);
}

function reduce(state: number, action: Action): number {
  switch (action.type) {
    case "add": return state + action.amount;
    case "reset": return 0;
    case "multiply": return state * action.factor;
    default: return assertNever(action);   // remove the multiply case to see the compile error
  }
}

let s = 0;
for (const a of [{ type: "add", amount: 5 }, { type: "multiply", factor: 3 }, { type: "reset" }] as Action[]) {
  s = reduce(s, a);
  console.log(s);
}
try { reduce(1, { type: "divide" } as unknown as Action); } catch (e) { console.log((e as Error).message); }
```

If someone adds `{ type: "divide" }` to `Action`, `action` in `default` is `{type:"divide"}`, not
`never`, so `assertNever(action)` fails to compile **at every reducer that forgot to handle it**. This
is the strongest argument for discriminated unions over class hierarchies in TypeScript.

## Destructuring keeps the link (TS 4.6+)

```typescript run
// TS 4.6: destructured *sibling* bindings narrow together (no casts needed).
// It does not work for a `...rest` element, and the bindings must be const (or unreassigned params).
type Reply = { ok: true; payload: number } | { ok: false; payload: string };

function unwrap({ ok, payload }: Reply): string {
  return ok ? `value ${payload.toFixed(0)}` : `failed: ${payload.toUpperCase()}`;
}

// TS 4.4: narrowing the original object through a destructured const discriminant
type Msg = { ok: true; value: number } | { ok: false; reason: string };
function unwrap2(m: Msg): string {
  const { ok } = m;
  if (ok) return `value ${m.value}`;
  return `failed: ${m.reason}`;
}

console.log(unwrap({ ok: true, payload: 1 }), "/", unwrap2({ ok: false, reason: "nope" }));
```

## Exercise: a traffic-light state machine

Implement `next(light)` using a `switch` on `color` with an exhaustive `default` that throws
`unknown color: X`. Green → yellow (duration 3), yellow → red (duration 20), red → green (duration 15).

```typescript exercise id=traffic
type Light =
  | { color: "green"; duration: number }
  | { color: "yellow"; duration: number }
  | { color: "red"; duration: number };

function next(light: Light): Light {
  // TODO
  return light;
}

let l: Light = { color: "green", duration: 15 };
for (let i = 0; i < 4; i++) {
  l = next(l);
  console.log(`${l.color}:${l.duration}`);
}
try { next({ color: "blue", duration: 1 } as unknown as Light); } catch (e) { console.log((e as Error).message); }
```

```text expect id=traffic
yellow:3
red:20
green:15
yellow:3
unknown color: blue
```

```typescript solution id=traffic
type Light =
  | { color: "green"; duration: number }
  | { color: "yellow"; duration: number }
  | { color: "red"; duration: number };

function next(light: Light): Light {
  switch (light.color) {
    case "green": return { color: "yellow", duration: 3 };
    case "yellow": return { color: "red", duration: 20 };
    case "red": return { color: "green", duration: 15 };
    default: {
      const x: never = light;
      throw new Error(`unknown color: ${(x as Light).color}`);
    }
  }
}

let l: Light = { color: "green", duration: 15 };
for (let i = 0; i < 4; i++) {
  l = next(l);
  console.log(`${l.color}:${l.duration}`);
}
try { next({ color: "blue", duration: 1 } as unknown as Light); } catch (e) { console.log((e as Error).message); }
```

## Exercise: API result union

Model `ApiResult<T>` as `{ ok: true; data: T } | { ok: false; error: { code: number; message: string } }`.
Implement `summarize(results)` returning `"N ok, M failed (codes: a,b)"`.

```typescript exercise id=api-result
type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: number; message: string } };

function summarize(results: ApiResult<unknown>[]): string {
  // TODO
  return "";
}

const rs: ApiResult<string>[] = [
  { ok: true, data: "a" },
  { ok: false, error: { code: 500, message: "boom" } },
  { ok: true, data: "b" },
  { ok: false, error: { code: 404, message: "missing" } },
];
console.log(summarize(rs));
console.log(summarize([]));
```

```text expect id=api-result
2 ok, 2 failed (codes: 500,404)
0 ok, 0 failed (codes: )
```

```typescript solution id=api-result
type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: number; message: string } };

function summarize(results: ApiResult<unknown>[]): string {
  const okCount = results.filter((r) => r.ok).length;
  const codes = results.flatMap((r) => (r.ok ? [] : [r.error.code]));
  return `${okCount} ok, ${codes.length} failed (codes: ${codes.join(",")})`;
}

const rs: ApiResult<string>[] = [
  { ok: true, data: "a" },
  { ok: false, error: { code: 500, message: "boom" } },
  { ok: true, data: "b" },
  { ok: false, error: { code: 404, message: "missing" } },
];
console.log(summarize(rs));
console.log(summarize([]));
```

## Interview check

**Q: What makes a union "discriminated"?**
> Every member has a common property whose type is a distinct literal. Checking that property narrows
> to exactly one member.

**Q: How do you get a compile error when a new variant is added but not handled?**
> In the `default` branch assign the value to `never` (or call `assertNever(x: never)`). The new
> variant is not assignable to `never`, so each unhandled switch becomes an error.

**Q: Why prefer discriminated unions over optional fields for async state?**
> Optional fields allow impossible combinations (`loading && error`). A union makes each legal state
> explicit, gives you narrowing, and gives you exhaustiveness checking in reducers and render code.

**Q: Does narrowing work after `const { type } = action`?**
> Yes since TS 4.4 for `const` aliases of the discriminant, and since 4.6 for destructured parameters
> of a union when the rest is used in the same branch. Reassignable `let` aliases do not narrow.
