---
title: Error handling design
description: Exceptions versus result types, fail fast at boundaries, typed errors, and never swallowing failures.
minutes: 14
objectives:
  - Choose between throwing and returning a Result
  - Build a typed Result with exhaustive handling
  - Apply fail-fast validation at boundaries and preserve causes
---

## Explain it like I'm 10

Things go wrong: bad input, a server down, a missing file. Good error handling decides which problems are expected and returned as normal results, which are surprises and thrown, and never hides a failure silently.

**Picture it:** a post office. A letter with no stamp is expected and simply returned to sender with a note. The sorting machine catching fire is a surprise and stops everything with an alarm. The worst thing is a clerk who quietly bins letters he cannot deliver.

**Tiny example:** parsing an age from a form: "abc" is expected bad input, so return a result saying "invalid". Once parsed at the edge into a checked type, the rest of the code can trust it, which is "parse, don't validate". Catching an error and doing nothing is swallowing it.

**Words to know:**
- **Exception**: an error that is thrown and stops normal flow until caught.
- **Result type**: a value that is either success with data or failure with a reason.
- **Fail fast**: detect problems as early as possible.
- **Boundary**: where outside data enters your code.
- **Typed error**: an error with a specific class or code you can check.
- **Swallowing**: catching an error and ignoring it.

## Two kinds of failure

| | Expected / domain errors | Unexpected / programmer errors |
|---|---|---|
| Examples | validation failed, out of stock, card declined, 404 | null dereference, broken invariant, misconfiguration |
| Handle with | a **return value** (Result / union) the caller must handle | **throw**; let it crash to a top-level handler that logs and responds 500 |
| Recover? | yes, it is a business flow | usually not locally |

TypeScript's `throw` is untyped: the signature `f(): User` says nothing about what it throws, and
`catch (e)` gives `unknown` (with `useUnknownInCatchVariables`, part of `strict` since TS 4.4). A
**Result type** puts expected failures in the signature.

```typescript run
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
const ok = <T,>(value: T): Result<T, never> => ({ ok: true, value });
const err = <E,>(error: E): Result<never, E> => ({ ok: false, error });

type WithdrawError = { kind: "insufficient"; shortBy: number } | { kind: "frozen" } | { kind: "invalidAmount" };

function withdraw(balance: number, amount: number, frozen = false): Result<number, WithdrawError> {
  if (!(amount > 0)) return err({ kind: "invalidAmount" });
  if (frozen) return err({ kind: "frozen" });
  if (amount > balance) return err({ kind: "insufficient", shortBy: amount - balance });
  return ok(balance - amount);
}

function message(r: Result<number, WithdrawError>): string {
  if (r.ok) return `new balance ${r.value}`;
  switch (r.error.kind) {                       // exhaustive: adding a kind is a compile error here
    case "insufficient": return `short by ${r.error.shortBy}`;
    case "frozen": return "account frozen";
    case "invalidAmount": return "amount must be positive";
  }
}
for (const [b, a, f] of [[100, 30, false], [100, 130, false], [100, 10, true], [100, -5, false]] as const) console.log(message(withdraw(b, a, f)));
```

## Exceptions done right

```typescript run
class AppError extends Error {
  constructor(message: string, readonly code: string, options?: { cause?: unknown }) {
    super(message, options);                         // ES2022 error cause
    this.name = new.target.name;
  }
}
class NotFoundError extends AppError { constructor(what: string, cause?: unknown) { super(`${what} not found`, "NOT_FOUND", { cause }); } }

function loadConfig(raw: string) {
  try { return JSON.parse(raw); }
  catch (e) { throw new AppError("config is not valid JSON", "BAD_CONFIG", { cause: e }); }   // wrap, keep the cause
}

try { loadConfig("{oops"); }
catch (e) {
  if (e instanceof AppError) console.log(e.name, e.code, e.message, "| cause:", (e.cause as Error).name);
}
const nf = new NotFoundError("order 7");
console.log(nf instanceof AppError, nf.name, nf.code);
```

Rules:
- **Never swallow**: `catch {}` hides bugs. Either handle meaningfully, add context and rethrow, or let
  it propagate.
- **Fail fast at boundaries**: validate input at the edge (HTTP handler, form, message consumer) with a
  schema (zod, Joi, Bean Validation in Java), then trust types inside.
- **Preserve the cause** (`{ cause }`, ES2022; Java's `new RuntimeException(msg, e)`).
- **Catch at the right level**: where you can do something (retry, fallback, user message), usually
  near the top. React: error boundaries for render errors; they do **not** catch errors in event
  handlers or async code.
- **Async**: every promise must be awaited or have a `.catch`; unhandled rejections crash Node 15+ by
  default.
- **Do not use exceptions for control flow** in hot paths; they are slow to construct (stack capture)
  and obscure the flow.

Java distinguishes checked exceptions (must be declared; the compiler-enforced cousin of Result) from
unchecked `RuntimeException`. Modern Java and Spring code mostly uses unchecked exceptions with a
global `@ControllerAdvice` mapping them to HTTP responses.

## Exercise: parse, don't validate

Write `parseAge(input: string)` returning a Result: `"empty"` for blank input, `"notNumber"` when it
is not an integer string, `"outOfRange"` outside 0..150, otherwise `ok(number)`. Print each outcome.

```typescript exercise id=parse-age
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type AgeError = "empty" | "notNumber" | "outOfRange";

function parseAge(input: string): Result<number, AgeError> {
  return { ok: false, error: "empty" }; // TODO
}

for (const s of ["42", " ", "4.5", "abc", "200", "0"]) {
  const r = parseAge(s);
  console.log(JSON.stringify(s), r.ok ? `ok ${r.value}` : `error ${r.error}`);
}
```

```text expect id=parse-age
"42" ok 42
" " error empty
"4.5" error notNumber
"abc" error notNumber
"200" error outOfRange
"0" ok 0
```

```typescript solution id=parse-age
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type AgeError = "empty" | "notNumber" | "outOfRange";

function parseAge(input: string): Result<number, AgeError> {
  const s = input.trim();
  if (s === "") return { ok: false, error: "empty" };
  if (!/^\d+$/.test(s)) return { ok: false, error: "notNumber" };
  const n = Number(s);
  if (n < 0 || n > 150) return { ok: false, error: "outOfRange" };
  return { ok: true, value: n };
}

for (const s of ["42", " ", "4.5", "abc", "200", "0"]) {
  const r = parseAge(s);
  console.log(JSON.stringify(s), r.ok ? `ok ${r.value}` : `error ${r.error}`);
}
```

## Interview check

**Q: When do you throw and when do you return an error value?**
> Return a typed result for expected, recoverable domain outcomes the caller must handle; throw for
> unexpected programmer or infrastructure failures that should propagate to a top-level handler.

**Q: Why is `catch (e)` typed as `unknown` in strict TypeScript?**
> Anything can be thrown (strings, objects, `undefined`), so the compiler cannot assume `Error`; you
> must narrow with `instanceof` or a guard. `useUnknownInCatchVariables` is part of `strict` since 4.4.

**Q: What does "parse, don't validate" mean?**
> Convert untrusted input once at the boundary into a type that guarantees validity (a parsed `Age`,
> a zod-inferred object), instead of re-checking booleans throughout the code.

**Q: What do React error boundaries not catch?**
> Errors in event handlers, asynchronous code (timeouts, promises), server-side rendering and errors
> thrown in the boundary itself. Handle those with try/catch or a global handler.

**Q: How should a wrapped error preserve context?**
> Throw a new, more specific error with a domain message and pass the original as `cause` (ES2022) so
> logs keep the full chain and stack.
