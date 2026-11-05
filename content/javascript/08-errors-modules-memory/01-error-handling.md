---
title: Error handling that survives production
description: Error types, custom errors with cause, finally semantics, async error boundaries and global handlers.
minutes: 13
objectives:
  - Throw and catch the right Error subclasses, with cause chains
  - Know exactly what finally does to return values
  - Handle errors in async code and at the global level
---

## Explain it like I'm 10

Errors happen: missing files, bad input, servers that do not answer. Good error handling means throwing clear, specific errors, catching them where you can do something useful, and making sure nothing slips through unnoticed, including in async code.

Think of a smoke alarm system. Each room's alarm says which room and why (a specific error type with a cause). A guard decides what to do. A "finally" step always switches the lights back on, fire or no fire.

Example: validate({ age: -1 }) throws a ValidationError for the field "age" saying "age must be >= 0". The caller checks "is this a ValidationError?", prints a clear message, and passes any other kind of error on. When a JSON.parse failure is wrapped in a new HttpError, the original error rides along as its cause, so no clue is lost.

**Words to know**
- **throw / try / catch**: raise an error / run risky code / handle an error.
- **finally**: a block that always runs after try and catch; a return in it overrides others.
- **Error subclass**: your own error type built on Error, like ValidationError.
- **cause**: a property linking an error to the earlier error that triggered it.
- **Unhandled rejection**: a failed promise that nobody caught.
- **Result type**: returning success or failure as a value instead of throwing.

## Error objects

Built-ins: `Error`, `TypeError` (wrong type, calling non-function), `RangeError` (invalid length, recursion depth), `ReferenceError` (undeclared or TDZ), `SyntaxError` (parse, `JSON.parse`), `AggregateError` (`Promise.any`). Always throw `Error` instances, not strings: only errors carry a `stack`.

```js run
class HttpError extends Error {
  constructor(status, message, options) {
    super(message, options);         // options.cause (ES2022)
    this.name = "HttpError";
    this.status = status;
  }
  get retryable() { return this.status >= 500; }
}
try {
  try { JSON.parse("{bad"); }
  catch (e) { throw new HttpError(502, "Upstream sent invalid JSON", { cause: e }); }
} catch (e) {
  console.log(`${e.name} ${e.status} ${e.retryable} ${e instanceof Error}`);
  console.log(`cause: ${e.cause.name}`);
}
```

> Catch narrowly: `catch (e) { if (!(e instanceof HttpError)) throw e; ... }`. Swallowing everything hides bugs (a typo becomes "network error").

## finally wins

`finally` runs on normal exit, `return`, `break` and `throw`. A `return` inside `finally` **overrides** the try's return and even swallows a thrown error.

```js run
function f() {
  try { return "try"; } finally { console.log("finally runs before the return completes"); }
}
function g() {
  try { throw new Error("lost"); } finally { return "finally swallowed the error"; }
}
console.log(f());
console.log(g());
```

## Async errors

* A `try/catch` around code that *schedules* a callback does not catch errors thrown later inside that callback.
* In async functions, `try/catch` around `await` works.
* Global nets: `window.onerror` / `addEventListener("error")` for uncaught errors, `addEventListener("unhandledrejection")` for promises. In React, error boundaries catch render errors only, not event handlers or async code.

```js run
try {
  setTimeout(() => { try { throw new Error("late"); } catch (e) { console.log(`inner catch: ${e.message}`); } }, 0);
} catch { console.log("never runs"); }
const safe = fn => async (...args) => { try { return await fn(...args); } catch (e) { return `handled ${e.message}`; } };
console.log(await safe(async () => { throw new Error("x"); })());
await new Promise(r => setTimeout(r, 10));
```

## Exercise: validation errors

Write `ValidationError` (extends `Error`, `name` = `"ValidationError"`, has a `field` property) and `validate(user)` that throws it for a missing `email` (message `email is required`) or `age < 0` (message `age must be >= 0`). `check` should print `ok` or the error details, and rethrow anything that is not a `ValidationError`.

```js exercise id=validation-error
// TODO: class ValidationError
function validate(user) {
  // TODO
}
function check(user) {
  try { validate(user); console.log("ok"); }
  catch (e) {
    if (e instanceof ValidationError) console.log(`${e.name}[${e.field}]: ${e.message}`);
    else throw e;
  }
}
check({ email: "a@b.c", age: 3 });
check({ age: 3 });
check({ email: "a@b.c", age: -1 });
try { check(null); } catch (e) { console.log(`rethrown ${e.constructor.name}`); }
```

```text expect id=validation-error
ok
ValidationError[email]: email is required
ValidationError[age]: age must be >= 0
rethrown TypeError
```

```js solution id=validation-error
class ValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}
function validate(user) {
  if (!user.email) throw new ValidationError("email", "email is required");
  if (user.age < 0) throw new ValidationError("age", "age must be >= 0");
}
function check(user) {
  try { validate(user); console.log("ok"); }
  catch (e) {
    if (e instanceof ValidationError) console.log(`${e.name}[${e.field}]: ${e.message}`);
    else throw e;
  }
}
check({ email: "a@b.c", age: 3 });
check({ age: 3 });
check({ email: "a@b.c", age: -1 });
try { check(null); } catch (e) { console.log(`rethrown ${e.constructor.name}`); }
```

## Exercise: Result type

Write `attempt(fn)` that runs `fn` (sync or async) and always resolves to `{ ok: true, value }` or `{ ok: false, error: message }`.

```js exercise id=result-type
async function attempt(fn) {
  // TODO
}
console.log(JSON.stringify(await attempt(() => 1 + 1)));
console.log(JSON.stringify(await attempt(() => { throw new Error("sync boom"); })));
console.log(JSON.stringify(await attempt(async () => { throw new Error("async boom"); })));
```

```text expect id=result-type
{"ok":true,"value":2}
{"ok":false,"error":"sync boom"}
{"ok":false,"error":"async boom"}
```

```js solution id=result-type
async function attempt(fn) {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
console.log(JSON.stringify(await attempt(() => 1 + 1)));
console.log(JSON.stringify(await attempt(() => { throw new Error("sync boom"); })));
console.log(JSON.stringify(await attempt(async () => { throw new Error("async boom"); })));
```

## Interview check

**Q: Why throw `Error` objects instead of strings?**
> Errors capture a stack trace, have `name`/`message`/`cause`, and work with `instanceof` checks and monitoring tools (Sentry). A thrown string has none of that.

**Q: What does `return` inside `finally` do?**
> It replaces whatever the `try`/`catch` returned or threw. That silently swallows exceptions; avoid control flow in `finally`.

**Q: What does a React error boundary not catch?**
> Errors in event handlers, async code (timeouts, promises), server rendering, and errors in the boundary itself. Use try/catch there and report via `unhandledrejection`/`error` listeners.

**Q: How do you preserve the original error when wrapping?**
> `new Error("context", { cause: original })`. Tools and `console` display the cause chain, so you add context without losing the root stack.
