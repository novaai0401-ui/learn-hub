---
title: Error handling strategies
description: Expected versus unexpected failures, Result types, fail fast, and cleanup.
minutes: 13
objectives:
  - Classify failures and pick a mechanism
  - Implement a Result type
  - Preserve context with error causes
---

## Explain it like I'm 10

An error is something going wrong while a program runs: a missing file, a bad input, a network cut. Handling errors well means deciding which ones can be fixed, which should be reported, and which should stop the program right away. Hiding errors makes bugs invisible until they become disasters.

Think of a smoke alarm. Taking the battery out stops the beeping, but the fire is still there. Swallowing an error is taking the battery out.

Tiny example: `catch (e) { log(e) }` then carrying on means a failed payment looks successful. Better: add a note like "charging order 42 failed", keep the original error attached, and let it travel up to code that can tell the user.

Words to know:
- **Exception**: an error that jumps out of normal flow until something catches it.
- **Result type**: a return value that is either "ok with data" or "failed with a reason".
- **Swallowing**: catching an error and doing nothing useful with it.
- **Cause chain**: wrapping an error with context while keeping the original inside.
- **Fail fast**: stop at the first sign of a broken assumption instead of limping on.

A first pass is in [Error handling](/learn/design-principles/09-clean-code-and-refactoring/02-error-handling). This lesson focuses on choosing a strategy.

## Classify first

| Kind | Example | Mechanism |
|---|---|---|
| Expected domain outcome | card declined | return value or Result |
| Environmental | network timeout | exception, retry at a boundary |
| Bug | null where impossible | fail fast, crash, alert |

The most common mistake is treating all three the same: a blanket `catch` that logs and continues turns a bug into corrupted data.

**Rules:** catch only where you can do something useful. Never swallow. Add context as the error rises, keeping the cause. Fail fast on broken
invariants. Do not return `null` for failure, because the caller forgets and the crash appears far away.

```typescript run
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
const ok = <T,>(value: T): Result<T, never> => ({ ok: true, value });
const err = <E,>(error: E): Result<never, E> => ({ ok: false, error });

type ChargeError = "declined" | "expired";
function charge(cents: number, card: string): Result<string, ChargeError> {
  if (card === "expired") return err("expired");
  if (cents > 5000) return err("declined");
  return ok("receipt-1");
}

for (const [cents, card] of [[100, "c"], [9000, "c"], [100, "expired"]] as const) {
  const r = charge(cents, card);
  console.log(r.ok ? `paid ${r.value}` : `failed: ${r.error}`);
}
```

## Exceptions or Result?

Exceptions keep the happy path clean and cannot be ignored silently, but failure is invisible in the signature. Result makes failure part of the type
and forces handling, at the price of plumbing. A sensible split: Result for expected domain failures, exceptions for the rest.

## Cause chains

```typescript run
function loadConfig() {
  try { JSON.parse("{bad"); }
  catch (e) { throw new Error("config load failed for app.json", { cause: e }); }
}
try { loadConfig(); }
catch (e) {
  const error = e as Error;
  console.log(error.message, "/", (error.cause as Error).name);
}
```

ESLint v10 added `preserve-caught-error` to `eslint:recommended`: it reports a rethrow that drops the caught error instead of passing it as `cause`.

## Logging is part of error design

A log line is an interface for the on-call engineer. Log a failure **once**, where it is handled, with structured fields (`orderId`, `attempt`) instead of a sentence glued from strings. Pick levels by the action needed: `error` means a person should look, `warn` means degraded but handled, `info` records business events. Never log secrets or personal data. Attach a correlation id so one request can be followed across services.

## Exercise: stop swallowing

`parseAge` hides failure as `0`, so callers cannot tell an infant from junk. Return a Result. Keep it pure.

```typescript exercise id=swallow
type R = { ok: true; value: number } | { ok: false; error: string };
function parseAge(input: string): R {
  const n = Number(input);
  return { ok: true, value: Number.isNaN(n) ? 0 : n }; // TODO: errors "not a number", "out of range" (allowed 0..150)
}
for (const s of ["0", "x", "200"]) {
  const r = parseAge(s);
  console.log(r.ok ? r.value : r.error);
}
```

```text expect id=swallow
0
not a number
out of range
```

```typescript solution id=swallow
type R = { ok: true; value: number } | { ok: false; error: string };
function parseAge(input: string): R {
  const n = Number(input);
  if (Number.isNaN(n)) return { ok: false, error: "not a number" };
  if (n < 0 || n > 150) return { ok: false, error: "out of range" };
  return { ok: true, value: n };
}
for (const s of ["0", "x", "200"]) {
  const r = parseAge(s);
  console.log(r.ok ? r.value : r.error);
}
```

## Interview check

**Q: Exceptions or Result types?**
> Result for expected outcomes callers must handle. Exceptions for environmental failures and bugs that should travel to a boundary.

**Q: Where should catches live?**
> At boundaries where you can respond: a request handler, a retry wrapper, a job runner.

**Q: Why is `catch (e) { log(e); }` dangerous?**
> Execution continues in an unknown state, and if the caller also logs, one failure appears many times. Log once, at the handling point.

**Q: What does fail fast mean in production?**
> Surfacing broken invariants immediately, at the point of cause, instead of carrying bad data. The process supervisor restarts; the request fails cleanly.

**Q: Why not return null?**
> It makes failure ignorable and moves the crash far from its cause. Use Option, Result, or a thrown error.
