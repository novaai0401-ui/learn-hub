---
title: Typing errors and Result types
description: unknown in catch, narrowing errors, custom error classes, and Result/Either types that put failures in the signature.
minutes: 13
objectives:
  - Narrow caught values safely under useUnknownInCatchVariables
  - Build custom error hierarchies with discriminants
  - Model expected failures with a Result type instead of throwing
---

## Explain it like I'm 10

Anything can be thrown in JavaScript, not just errors, so TypeScript types the caught value as unknown, and you must check what it is. You can make your own error types to tell problems apart. Another approach is to return success or failure as a normal value, so the function's type shows it can fail.

Think of a parcel that comes back from the post office. It might be your parcel, a "wrong address" note, or something weird. You check before opening. A Result type is a parcel that always has a clear "delivered" or "failed: reason" label.

Example: parsePort("8080") returns { ok: true, value: 8080 }, while parsePort("abc") returns { ok: false, error: "not an integer: abc" }. The caller must check ok before using value.

**Words to know**
- **catch (e: unknown)**: the caught value could be anything.
- **instanceof Error**: a check that narrows to an Error object.
- **Custom error class**: class NotFoundError extends Error, for specific failures.
- **Result / Either type**: a union of success and failure values.
- **Discriminant**: the ok field that tells the two cases apart.

## `catch (e)` is `unknown`

Under `strict` (`useUnknownInCatchVariables`), the catch variable is `unknown`, because JS can throw
anything: strings, numbers, `undefined`. TypeScript has no `throws` clause.

```typescript run
function toMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return JSON.stringify(e) ?? String(e);
}

for (const thrower of [() => { throw new Error("err") }, () => { throw "str" }, () => { throw { code: 7 } }]) {
  try { thrower(); } catch (e) { console.log(toMessage(e)); }
}
```

## Custom error classes

```typescript run
class AppError extends Error {
  constructor(message: string, readonly code: "NOT_FOUND" | "INVALID") {
    super(message);
    this.name = new.target.name;   // "NotFoundError" etc., survives minification better than literals
  }
}
class NotFoundError extends AppError {
  constructor(readonly resource: string) { super(`${resource} not found`, "NOT_FOUND"); }
}

try {
  throw new NotFoundError("user");
} catch (e) {
  if (e instanceof NotFoundError) console.log(e.name, e.code, e.resource);
}
const cause = new Error("outer", { cause: new Error("inner") });
console.log((cause.cause as Error).message);
```

> When compiling to ES5, `extends Error` breaks `instanceof` unless you call
> `Object.setPrototypeOf(this, new.target.prototype)`. With ES2015+ targets it just works (and TS 6.0
> deprecates `target: es5`, so this is now mostly a legacy-codebase question).

## Result types: failures in the signature

```typescript run
type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

function parsePort(s: string): Result<number> {
  const n = Number(s);
  if (!Number.isInteger(n)) return err(`not an integer: ${s}`);
  if (n < 1 || n > 65535) return err(`out of range: ${n}`);
  return ok(n);
}

for (const s of ["8080", "abc", "70000"]) {
  const r = parsePort(s);
  console.log(r.ok ? `port ${r.value}` : `error ${r.error}`);  // must check ok before .value
}
```

Use exceptions for **unexpected** failures (bugs, infra down) and Result for **expected** ones
(validation, not found) that callers must handle. Libraries: `neverthrow`, `Effect`.

## Exercise: tryCatch wrapper

Implement `tryCatch(fn)` returning `Result<T, Error>`. Non-`Error` throws must be wrapped in
`new Error(String(x))`.

```typescript exercise id=try-catch
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function tryCatch<T>(fn: () => T): Result<T, Error> {
  // TODO
  return { ok: true, value: fn() };
}

const a = tryCatch(() => JSON.parse('{"x":1}') as { x: number });
const b = tryCatch(() => JSON.parse("{bad"));
const c = tryCatch(() => { throw 404; });
console.log(a.ok && a.value.x, b.ok, c.ok ? "" : c.error.message);
```

```text expect id=try-catch
1 false 404
```

```typescript solution id=try-catch
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function tryCatch<T>(fn: () => T): Result<T, Error> {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e : new Error(String(e)) };
  }
}

const a = tryCatch(() => JSON.parse('{"x":1}') as { x: number });
const b = tryCatch(() => JSON.parse("{bad"));
const c = tryCatch(() => { throw 404; });
console.log(a.ok && a.value.x, b.ok, c.ok ? "" : c.error.message);
```

## Exercise: exhaustive error mapping

Map each `ApiError` kind to an HTTP status. The `default` branch must call `assertNever`, which throws
for unknown kinds that slip in at runtime (for example from untyped JSON).

```typescript exercise id=error-status
type ApiError =
  | { kind: "validation"; field: string }
  | { kind: "notFound"; id: string }
  | { kind: "conflict" };

function assertNever(x: never): never {
  throw new Error(`unhandled: ${JSON.stringify(x)}`);
}

function status(e: ApiError): number {
  switch (e.kind) {
    case "validation": return 400;
    // TODO: notFound -> 404, conflict -> 409, default -> assertNever(e)
    default: return 500;
  }
}

console.log(status({ kind: "validation", field: "email" }), status({ kind: "notFound", id: "1" }), status({ kind: "conflict" }));
try { status(JSON.parse('{"kind":"teapot"}')); } catch (err) { console.log((err as Error).message); }
```

```text expect id=error-status
400 404 409
unhandled: {"kind":"teapot"}
```

```typescript solution id=error-status
type ApiError =
  | { kind: "validation"; field: string }
  | { kind: "notFound"; id: string }
  | { kind: "conflict" };

function assertNever(x: never): never {
  throw new Error(`unhandled: ${JSON.stringify(x)}`);
}

function status(e: ApiError): number {
  switch (e.kind) {
    case "validation": return 400;
    case "notFound": return 404;
    case "conflict": return 409;
    default: return assertNever(e);
  }
}

console.log(status({ kind: "validation", field: "email" }), status({ kind: "notFound", id: "1" }), status({ kind: "conflict" }));
try { status(JSON.parse('{"kind":"teapot"}')); } catch (err) { console.log((err as Error).message); }
```

## Interview check

**Q: Why is the catch variable `unknown` and not `Error`?**
> Anything can be thrown, and TS has no checked exceptions, so it cannot know. `unknown` forces you to
> narrow (`instanceof Error`) before reading `.message`.

**Q: Can you annotate `catch (e: Error)`?**
> No; only `unknown` or `any` are allowed. Narrow inside the block instead.

**Q: Exceptions or Result types?**
> Result for expected, recoverable outcomes the caller must handle (visible in the signature);
> exceptions for programmer errors and unrecoverable failures. Mixing is normal: wrap boundaries with
> `tryCatch`.

**Q: Why might `err instanceof MyError` be false?**
> ES5 target without `Object.setPrototypeOf` in the constructor, or two copies of the class from
> different bundles/realms. Discriminant fields (`code`, `name`) are more robust than `instanceof`.
