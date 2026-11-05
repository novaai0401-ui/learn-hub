---
title: "Error handling: operational vs programmer errors, rejections and exit codes"
description: The error taxonomy that decides whether to recover or crash, error classes with causes, unhandledRejection and uncaughtException behaviour, and process exit codes.
minutes: 15
objectives:
  - Classify errors as operational or programmer errors and handle each correctly
  - Build error classes with codes, HTTP status and cause chains
  - Explain unhandled rejection behaviour since Node 15 and what to do in uncaughtException
  - Read process exit codes (1, 13, 130, 137, 143) in container logs
---

## Explain it like I'm 10

There are two kinds of errors. Operational errors are expected problems from the outside world, like a timeout or bad input; you handle them and carry on. Programmer errors are bugs, like reading a property of undefined; the safest response is usually to crash and restart cleanly. Node has rules for errors nobody caught, and the exit code tells others why a process stopped.

Think of a shop. A customer without enough money is an operational problem: politely say no. Finding the till is wired wrong is a programmer problem: close the shop and fix it, rather than keep giving wrong change.

Example: a database timeout returns 503 and the server continues. An unhandled promise rejection crashes Node with exit code 1, and the container restarts it.

**Words to know**
- **Operational error**: an expected runtime failure to handle.
- **Programmer error**: a bug in code.
- **cause**: a property linking an error to the one that caused it.
- **unhandledRejection / uncaughtException**: events for errors nobody caught.
- **Exit code**: a number a process ends with; 0 means success.
- **Fail fast**: crashing early rather than continuing in a bad state.

## Two kinds of errors

| Operational errors | Programmer errors |
|---|---|
| expected failures of a correct program: `ECONNREFUSED`, timeouts, 404 from upstream, validation failure, disk full | bugs: `TypeError: cannot read properties of undefined`, wrong arguments, broken invariants |
| **handle**: retry, fall back, return 4xx/5xx, log | **do not try to continue**: the process state is unknown; log, crash, let the orchestrator restart |

Joyent's classic guidance still holds: you cannot "handle" a bug at runtime. Catch-all handlers that swallow programmer errors leave half-updated in-memory state, leaked resources and corrupted caches.

## Error classes

```js
export class AppError extends Error {
  constructor(message, { code, status = 500, expose = false, cause } = {}) {
    super(message, { cause });            // ES2022 cause: keep the original stack chain
    this.name = new.target.name;
    this.code = code; this.status = status; this.expose = expose;
  }
}
export class NotFoundError extends AppError {
  constructor(what, id) { super(`${what} ${id} not found`, { code: "NOT_FOUND", status: 404, expose: true }); }
}

try { await db.query(sql); }
catch (e) { throw new AppError("failed to load order", { code: "ORDER_LOAD", status: 503, cause: e }); }
```

Rules: throw `Error` objects (never strings: no stack); match on `err.code`, not on message text; expose messages to clients only for errors you mark as safe; always log `cause` chains (pino serialises them).

## Unhandled rejections and uncaught exceptions

* **Node 15+**: an unhandled promise rejection is treated like an uncaught exception: printed and the process **exits with code 1** (`--unhandled-rejections=throw` is the default). Before 15 it was only a warning, which hid many bugs.
* `process.on("uncaughtException", ...)` is a last-resort hook for **logging and exiting**, not for resuming. After it, the process is in an undefined state.

```js
process.on("unhandledRejection", (reason) => { throw reason; });     // funnel into one path (default anyway)
process.on("uncaughtException", (err, origin) => {
  logger.fatal({ err, origin }, "fatal, exiting");
  // try a quick graceful close with a hard deadline, then exit non-zero
  shutdown("uncaughtException").finally(() => process.exit(1));
  setTimeout(() => process.exit(1), 5_000).unref();
});
```

`process.exit()` exits immediately, skipping pending writes (async stdout to a pipe can lose the last log lines). Prefer setting `process.exitCode = 1` and letting the loop drain when you can.

## Why "it crashed" is usually good

A crash in Kubernetes means a restart in seconds with clean state, a visible restart count and an alert. A swallowed programmer error means wrong data served silently for hours. Make crashes cheap (fast startup, multiple replicas, graceful shutdown) instead of making them rare by hiding them.

```js run
// Model of an error-classifying handler: operational errors become responses,
// programmer errors are reported as fatal (the real handler would exit and be restarted).
class AppError extends Error {
  constructor(message, { code, status = 500, expose = false, cause } = {}) { super(message, { cause }); this.name = new.target.name; Object.assign(this, { code, status, expose }); }
}
const isOperational = (e) => e instanceof AppError || ["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(e.code);
function handle(fn) {
  try { return { status: 200, body: fn() }; }
  catch (e) {
    if (!isOperational(e)) return { status: 500, body: { title: "Internal error" }, fatal: `${e.name}: ${e.message}` };
    const status = e.status ?? 503;
    return { status, body: { title: e.expose ? e.message : "Service unavailable", code: e.code }, cause: e.cause?.message };
  }
}
const order = undefined;
console.log(handle(() => { throw new AppError("order 9 not found", { code: "NOT_FOUND", status: 404, expose: true }); }));
console.log(handle(() => { throw new AppError("failed to load order", { code: "ORDER_LOAD", status: 503, cause: Object.assign(new Error("connect ECONNREFUSED 10.0.0.7:5432"), { code: "ECONNREFUSED" }) }); }));
console.log(handle(() => order.items.length));
```

## Exit codes in container logs

| Code | Meaning |
|---|---|
| 0 | clean exit |
| 1 | uncaught exception / unhandled rejection / `process.exit(1)` |
| 7 | the uncaughtException handler itself threw |
| 9 | invalid argument (bad CLI flag) |
| 13 | unsettled top-level await (ESM entry awaited a promise that never settled) |
| 128 + N | killed by signal N: **130** SIGINT (Ctrl-C), **137** SIGKILL (OOMKilled, or grace period expired), **143** SIGTERM (normal stop when no handler) |

`137` with `OOMKilled: true` in `kubectl describe pod` means the container hit its memory limit; `137` without it usually means your SIGTERM handling did not finish within `terminationGracePeriodSeconds`.

```js exercise id=exit-codes
// Write explainExit(code) returning a short diagnosis string for container exit codes.
// Rules: 0 "clean exit"; 1 "uncaught error"; 13 "unsettled top-level await";
// codes > 128 "killed by <SIGNAME>" using the map below (else "killed by signal <n>");
// anything else "exit <code>". Expected output:
// 0: clean exit
// 1: uncaught error
// 13: unsettled top-level await
// 137: killed by SIGKILL
// 143: killed by SIGTERM
// 130: killed by SIGINT
// 134: killed by SIGABRT
// 158: killed by signal 30
// 2: exit 2
const SIGNALS = { 2: "SIGINT", 6: "SIGABRT", 9: "SIGKILL", 15: "SIGTERM" };
function explainExit(code) {
  // TODO
  return "?";
}
for (const c of [0, 1, 13, 137, 143, 130, 134, 158, 2]) console.log(`${c}: ${explainExit(c)}`);
```

```text expect id=exit-codes
0: clean exit
1: uncaught error
13: unsettled top-level await
137: killed by SIGKILL
143: killed by SIGTERM
130: killed by SIGINT
134: killed by SIGABRT
158: killed by signal 30
2: exit 2
```

```js solution id=exit-codes
const SIGNALS = { 2: "SIGINT", 6: "SIGABRT", 9: "SIGKILL", 15: "SIGTERM" };
function explainExit(code) {
  if (code === 0) return "clean exit";
  if (code === 1) return "uncaught error";
  if (code === 13) return "unsettled top-level await";
  if (code > 128) { const n = code - 128; return SIGNALS[n] ? `killed by ${SIGNALS[n]}` : `killed by signal ${n}`; }
  return `exit ${code}`;
}
for (const c of [0, 1, 13, 137, 143, 130, 134, 158, 2]) console.log(`${c}: ${explainExit(c)}`);
```

## Interview check

**Q: Operational vs programmer errors?**
> Operational errors are expected runtime failures in a correct program (network, timeouts, invalid input) and should be handled. Programmer errors are bugs; the safe response is to log and crash so a supervisor restarts the process with clean state.

**Q: What happens on an unhandled promise rejection?**
> Since Node 15 the default mode is `throw`: it becomes an uncaught exception and the process exits with code 1. Earlier versions only warned.

**Q: Should you keep the process running after `uncaughtException`?**
> No. Log it, attempt a bounded graceful shutdown, and exit non-zero. The application state is unknown; continuing risks corrupted data and leaks.

**Q: A pod restarts with exit code 137. What do you check?**
> `kubectl describe pod` for `OOMKilled` (memory limit hit: heap size vs limit, leaks, buffers) versus a SIGKILL after the termination grace period (SIGTERM not handled or shutdown too slow, or Node not receiving the signal as PID 1).

**Q: Why use `cause` and error codes?**
> `cause` preserves the original error and stack when wrapping with context; codes give stable machine-readable identifiers to branch on and to map to HTTP responses, unlike message strings.
