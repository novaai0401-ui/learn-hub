---
title: Template method and chain of responsibility
description: Template method fixes an algorithm's skeleton and lets subclasses fill steps; chain of responsibility passes a request along handlers, which is exactly how middleware works.
minutes: 14
objectives:
  - Implement template method with hooks, and its functional equivalent
  - Build an Express/Koa-style middleware chain
  - Explain the Hollywood principle
---

## Explain it like I'm 10

Template method fixes the steps of a process and lets each version fill in some of them. Chain of responsibility passes a request along a line of handlers until one deals with it, which is how web server middleware works.

**Picture it:** a recipe template: "prepare base, add topping, bake". A pizza fills in tomato and cheese; a cake fills in cream. The order of steps never changes. A chain is a school helpdesk: a question goes to the class teacher, then the year head, then the head teacher, each passing it on if they cannot help.

**Tiny example:** support tickets: a bot handles password resets, tier 1 takes low-severity tickets, on-call is paged for severe ones, and anything left is "unhandled". A data importer is a template: it always parses, then validates, then saves; a CSV or TSV version only fills in "parse". In middleware, each step can act before and after the next one, like layers of an onion: in A, in B, out B, out A.

**Words to know:**
- **Template method**: a fixed algorithm with overridable steps.
- **Hook**: an optional step a subclass may fill in.
- **Chain of responsibility**: handlers linked so each may handle or pass on.
- **Middleware**: functions a request passes through in order, as in Express.
- **next()**: the call that passes control to the next handler.
- **Onion order**: work before and after `next` runs in nested order.

## Template method

Intent: define the skeleton of an algorithm in a base operation and let subclasses override specific
**steps** (abstract methods) or **hooks** (optional, with defaults) without changing the order.

```typescript run
abstract class DataImporter {
  // the template method: fixed order, not meant to be overridden
  run(raw: string): string {
    const rows = this.parse(raw);
    const valid = rows.filter((r) => this.isValid(r));
    this.beforeSave(valid);                                  // hook
    return `saved ${valid.length}/${rows.length} via ${this.constructor.name}`;
  }
  protected abstract parse(raw: string): string[][];
  protected isValid(row: string[]) { return row.every((c) => c.length > 0); }   // default step
  protected beforeSave(_rows: string[][]) {}                                     // hook: no-op by default
}

class CsvImporter extends DataImporter {
  protected parse(raw: string) { return raw.split("\n").map((l) => l.split(",")); }
}
class TsvImporter extends DataImporter {
  protected parse(raw: string) { return raw.split("\n").map((l) => l.split("\t")); }
  protected beforeSave(rows: string[][]) { console.log("  tsv hook sees", rows.length, "rows"); }
}

console.log(new CsvImporter().run("a,b\n,c\nd,e"));
console.log(new TsvImporter().run("a\tb\nc\td"));
```

This embodies the **Hollywood principle**: "don't call us, we'll call you". The base class (or
framework) controls the flow and calls your code. React class lifecycle methods, JUnit's
`setUp`/`tearDown`, Spring's `JdbcTemplate` and `AbstractController` are template methods.

The functional version is a higher-order function taking the varying steps; it avoids inheritance
entirely:

```typescript run
const importer = (parse: (raw: string) => string[][], isValid = (r: string[]) => r.every(Boolean)) =>
  (raw: string) => { const rows = parse(raw); return `${rows.filter(isValid).length}/${rows.length}`; };
console.log(importer((r) => r.split(";").map((x) => [x]))("a;;b"));
```

## Chain of responsibility

Intent: pass a request along a chain of handlers; each handler either **handles it, passes it on,
or both**. The sender does not know which handler will act. DOM event bubbling, Express/Koa
middleware, Axios interceptors, Redux middleware, Java servlet filters and Spring Security's filter
chain all follow it.

```typescript run
type Ctx = { path: string; headers: Record<string, string>; user?: string; status?: number; body?: string; log: string[] };
type Middleware = (ctx: Ctx, next: () => Promise<void>) => Promise<void>;

function compose(mws: Middleware[]) {
  return (ctx: Ctx) => {
    let lastIndex = -1;
    const dispatch = async (i: number): Promise<void> => {
      if (i <= lastIndex) throw new Error("next() called multiple times");
      lastIndex = i;
      const mw = mws[i];
      if (mw) await mw(ctx, () => dispatch(i + 1));
    };
    return dispatch(0);
  };
}

const logger: Middleware = async (ctx, next) => { ctx.log.push(`> ${ctx.path}`); await next(); ctx.log.push(`< ${ctx.status}`); };
const auth: Middleware = async (ctx, next) => {
  const token = ctx.headers.authorization;
  if (token !== "Bearer good") { ctx.status = 401; ctx.body = "unauthorised"; return; }   // short-circuit
  ctx.user = "ada"; await next();
};
const handler: Middleware = async (ctx) => { ctx.status = 200; ctx.body = `hello ${ctx.user}`; };

const app = compose([logger, auth, handler]);
for (const h of [{ authorization: "Bearer good" }, {}]) {
  const ctx: Ctx = { path: "/me", headers: h, log: [] };
  await app(ctx);
  console.log(ctx.status, ctx.body, ctx.log.join(" "));
}
```

This is Koa's "onion" model (`koa-compose`): code before `await next()` runs on the way in, code
after it runs on the way out.

## Express 4 vs Express 5: the same chain, different error semantics

Express's chain is callback-based: `next()` returns nothing useful, so a middleware cannot `await`
downstream work the way Koa does. Error handling is a second chain: calling `next(err)` skips the
normal middleware and jumps to the next **error-handling middleware**, recognised by its arity of
four, `(err, req, res, next)`.

**Express 5.0.0 was released on 9 September 2024** (its first major in about a decade) and became
the default `latest` on npm with **5.1.0 on 31 March 2025**. It requires Node.js 18 or newer. The
changes interviewers ask about:

| Area | Express 4 | Express 5 |
|---|---|---|
| Rejected promise from an `async` handler or middleware | not caught: an unhandled rejection, the request hangs until timeout (and Node 15+ crashes the process by default) | the rejection (or a thrown error) is passed to `next(err)` automatically |
| Workaround needed | `express-async-errors` or an `asyncHandler(fn)` wrapper on every route | none |
| Route path syntax | `path-to-regexp` 0.1.x: `*` wildcard, `/:id?` optional, inline regex | `path-to-regexp` 8.x: named wildcards `/*splat`, optional groups `/{:id}`, no inline regex (ReDoS hardening) |
| Removed APIs | `app.del`, `req.param(name)`, `res.send(status)` with a number, `res.json(obj, status)` | use `app.delete`, `req.params` / `req.query` / `req.body`, `res.status(n).send()` |
| `req.body` with no body parser | `{}` | `undefined` |
| `req.query` | a mutable property, extended parser by default | a getter; the default query parser is `"simple"` |

What did **not** change: middleware still runs in registration order, `next()` still does not
return a promise you can await for the downstream result, and there is still no built-in onion. If
you need "after" logic (timing, response logging) in Express, hook `res.on("finish", ...)`.

```typescript run
// A faithful mini-model of Express's dispatch: normal chain + arity-4 error chain.
type Req = { path: string }; type Res = { status?: number; body?: string };
type Next = (err?: unknown) => void;
type Mw = ((req: Req, res: Res, next: Next) => unknown) | ((err: unknown, req: Req, res: Res, next: Next) => unknown);
function app(version: 4 | 5, stack: Mw[]) {
  return (req: Req, res: Res, done: (note: string) => void) => {
    let i = 0;
    const next: Next = (err) => {
      const mw = stack[i++];
      if (!mw) { done(err ? `unhandled error -> default 500` : "fell through -> 404"); return; }
      const isErrorHandler = mw.length === 4;
      if (err !== undefined && !isErrorHandler) return next(err);   // skip normal middleware while erroring
      if (err === undefined && isErrorHandler) return next();       // skip error handlers when all is well
      try {
        const out = isErrorHandler ? (mw as any)(err, req, res, next) : (mw as any)(req, res, next);
        if (version === 5 && out && typeof out.then === "function") out.then(undefined, (e: unknown) => next(e ?? new Error("rejected")));
        else if (version === 4 && out && typeof out.then === "function") out.then(undefined, () => done("UNHANDLED REJECTION: request hangs"));
      } catch (e) { next(e); }                                     // sync throws are caught in both versions
      if (res.status !== undefined) done(`${res.status} ${res.body}`);
    };
    next();
  };
}
const loadUser = async (_req: Req, _res: Res, _next: Next) => { await Promise.resolve(); throw new Error("db down"); };
const errorHandler = (err: unknown, _req: Req, res: Res, _next: Next) => { res.status = 500; res.body = `handled: ${(err as Error).message}`; };
const run = (v: 4 | 5) => new Promise<string>((resolve) => {
  let settled = false;
  app(v, [loadUser, errorHandler])({ path: "/me" }, {}, (note) => { if (!settled) { settled = true; resolve(`Express ${v}: ${note}`); } });
});
console.log(await run(4));
console.log(await run(5));
```

The Express 4 fix you will still see in older codebases is a decorator around each handler:

```typescript
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.get("/me", asyncHandler(async (req, res) => res.json(await users.find(req.user.id))));
```

## Exercise: support-ticket chain

Build `chain(...handlers)` where each handler returns a string if it handles the ticket or `null` to
pass it on; if nobody handles it, return `"unhandled"`. Use the three handlers given.

```typescript exercise id=support-chain
type Ticket = { severity: number; topic: string };
type Handler = (t: Ticket) => string | null;

function chain(...hs: Handler[]) {
  return (t: Ticket): string => "unhandled"; // TODO
}

const bot: Handler = (t) => (t.topic === "password" ? "bot: reset link sent" : null);
const tier1: Handler = (t) => (t.severity <= 2 ? `tier1: ${t.topic}` : null);
const oncall: Handler = (t) => (t.severity >= 4 ? `oncall paged: ${t.topic}` : null);

const support = chain(bot, tier1, oncall);
console.log(support({ severity: 5, topic: "password" }));
console.log(support({ severity: 1, topic: "billing" }));
console.log(support({ severity: 5, topic: "outage" }));
console.log(support({ severity: 3, topic: "api" }));
```

```text expect id=support-chain
bot: reset link sent
tier1: billing
oncall paged: outage
unhandled
```

```typescript solution id=support-chain
type Ticket = { severity: number; topic: string };
type Handler = (t: Ticket) => string | null;

function chain(...hs: Handler[]) {
  return (t: Ticket): string => {
    for (const h of hs) { const r = h(t); if (r !== null) return r; }
    return "unhandled";
  };
}

const bot: Handler = (t) => (t.topic === "password" ? "bot: reset link sent" : null);
const tier1: Handler = (t) => (t.severity <= 2 ? `tier1: ${t.topic}` : null);
const oncall: Handler = (t) => (t.severity >= 4 ? `oncall paged: ${t.topic}` : null);

const support = chain(bot, tier1, oncall);
console.log(support({ severity: 5, topic: "password" }));
console.log(support({ severity: 1, topic: "billing" }));
console.log(support({ severity: 5, topic: "outage" }));
console.log(support({ severity: 3, topic: "api" }));
```

## Exercise: onion order

Using the `compose` from the lesson (re-implemented below), write middlewares `a` and `b` that push
`"a-in"`, `"a-out"`, `"b-in"`, `"b-out"` around `next()`, and a final handler pushing `"core"`.

```typescript exercise id=onion-order
type Mw = (log: string[], next: () => Promise<void>) => Promise<void>;
const compose = (mws: Mw[]) => (log: string[]) => {
  const d = async (i: number): Promise<void> => { if (mws[i]) await mws[i](log, () => d(i + 1)); };
  return d(0);
};

// TODO: a, b, core
const a: Mw = async (log, next) => { await next(); };
const b: Mw = async (log, next) => { await next(); };
const core: Mw = async (log) => {};

const log: string[] = [];
await compose([a, b, core])(log);
console.log(log.join(" "));
```

```text expect id=onion-order
a-in b-in core b-out a-out
```

```typescript solution id=onion-order
type Mw = (log: string[], next: () => Promise<void>) => Promise<void>;
const compose = (mws: Mw[]) => (log: string[]) => {
  const d = async (i: number): Promise<void> => { if (mws[i]) await mws[i](log, () => d(i + 1)); };
  return d(0);
};

const a: Mw = async (log, next) => { log.push("a-in"); await next(); log.push("a-out"); };
const b: Mw = async (log, next) => { log.push("b-in"); await next(); log.push("b-out"); };
const core: Mw = async (log) => { log.push("core"); };

const log: string[] = [];
await compose([a, b, core])(log);
console.log(log.join(" "));
```

## Exercise: async errors in Express 4 style

`dispatch` below behaves like Express 4: it catches synchronous throws but ignores the promise a
handler returns. Write `asyncHandler(fn)` so a rejected promise is forwarded to `next(err)` (which
is what Express 5 does natively), then wrap the two async routes. Print each route's outcome.

```typescript exercise id=express-async-handler
type Req = { path: string }; type Res = { out?: string };
type Next = (err?: unknown) => void;
type Handler = (req: Req, res: Res, next: Next) => unknown;
function dispatch(handler: Handler, req: Req): Promise<string> {
  return new Promise((resolve) => {
    const res: Res = {};
    const next: Next = (err) => resolve(err ? `500 ${(err as Error).message}` : "404");
    try { handler(req, res, next); } catch (e) { next(e); }        // Express 4: sync throws only
    setTimeout(() => resolve(res.out ?? "TIMEOUT (unhandled rejection)"), 0);
  });
}
function asyncHandler(fn: Handler): Handler {
  return fn; // TODO
}
const ok = asyncHandler(async (_req, res) => { await Promise.resolve(); res.out = "200 ok"; });
const broken = asyncHandler(async () => { await Promise.resolve(); throw new Error("db down"); });
const syncBroken: Handler = () => { throw new Error("bad input"); };
for (const [name, h] of [["ok", ok], ["broken", broken], ["syncBroken", syncBroken]] as const) console.log(name, await dispatch(h, { path: "/" }));
```

```text expect id=express-async-handler
ok 200 ok
broken 500 db down
syncBroken 500 bad input
```

```typescript solution id=express-async-handler
type Req = { path: string }; type Res = { out?: string };
type Next = (err?: unknown) => void;
type Handler = (req: Req, res: Res, next: Next) => unknown;
function dispatch(handler: Handler, req: Req): Promise<string> {
  return new Promise((resolve) => {
    const res: Res = {};
    const next: Next = (err) => resolve(err ? `500 ${(err as Error).message}` : "404");
    try { handler(req, res, next); } catch (e) { next(e); }
    setTimeout(() => resolve(res.out ?? "TIMEOUT (unhandled rejection)"), 0);
  });
}
function asyncHandler(fn: Handler): Handler {
  return (req, res, next) => { Promise.resolve(fn(req, res, next)).catch(next); };
}
const ok = asyncHandler(async (_req, res) => { await Promise.resolve(); res.out = "200 ok"; });
const broken = asyncHandler(async () => { await Promise.resolve(); throw new Error("db down"); });
const syncBroken: Handler = () => { throw new Error("bad input"); };
for (const [name, h] of [["ok", ok], ["broken", broken], ["syncBroken", syncBroken]] as const) console.log(name, await dispatch(h, { path: "/" }));
```

## Interview check

**Q: What is the template method pattern?**
> A base operation defines the fixed sequence of an algorithm and calls abstract steps and optional
> hooks that subclasses override, so variants differ only in the steps, not the order.

**Q: What is the Hollywood principle?**
> "Don't call us, we'll call you": the framework or base class owns control flow and calls your code
> at defined points. It is the essence of inversion of control.

**Q: Template method vs strategy?**
> Template method varies parts of an algorithm via inheritance (compile-time, the skeleton is fixed);
> strategy swaps the whole algorithm via composition (runtime). Prefer strategy or a higher-order
> function unless the skeleton is shared and stable.

**Q: How is middleware an example of chain of responsibility?**
> Each middleware receives the request and `next`; it can handle and stop (auth failure), modify and
> pass on, or act after downstream handlers finish. The sender does not know which one responds.

**Q: What is the difference between Express 4 and Koa middleware ordering?**
> Koa awaits `next()`, so code after it runs as the stack unwinds (the onion). Express 4's `next()` is
> callback-based and does not return downstream completion. Express 5 (5.0.0 in September 2024,
> npm `latest` from 5.1.0 in March 2025) forwards rejected promises and throws from async handlers
> to the error middleware, tightens route syntax (named wildcards like `/*splat`, `{}` optional
> groups) and removes old APIs, but `next()` still returns nothing to await, so it is not an onion.
