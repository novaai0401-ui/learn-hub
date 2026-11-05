---
title: "Express: the middleware chain, routing and error middleware"
description: How next() walks the stack, how Express recognises error middleware by arity, async errors in Express 4 vs 5, routers and ordering bugs.
minutes: 16
objectives:
  - Implement an Express-style middleware pipeline with next(), next(err) and 4-argument error handlers
  - Explain why async errors were lost in Express 4 and what Express 5 changed
  - Order middleware correctly (parsers, auth, routes, 404, error handler)
---

## Explain it like I'm 10

Express is a popular, minimal Node web framework. Each request passes through a chain of functions called middleware, in the order you added them. Each can respond or call next() to pass the request on. Error-handling middleware is recognised because it takes four inputs. Express 5 also catches errors from async functions automatically, which Express 4 did not.

Think of an airport. You pass through check-in, security, passport control, then the gate. Each desk can stop you or wave you on. If something goes wrong, you are sent to a special help desk.

Example: app.use(logger), app.use(auth), app.get("/me", handler), app.use((err, req, res, next) => ...). If auth calls next(err), Express skips to the error handler.

**Words to know**
- **Middleware**: a function (req, res, next) in the request chain.
- **next()**: passes control to the next middleware.
- **Error middleware**: a function with four parameters (err, req, res, next).
- **Arity**: the number of declared parameters.
- **Router**: a mini app grouping routes and middleware.
- **Ordering bug**: middleware registered in the wrong order.

## The model in one sentence

An Express app is an **ordered list of layers** (path matcher + handler). For each request a `next()` function walks the list; each handler either ends the response or calls `next()` to continue. Calling `next(err)` switches to **error mode**: only handlers with **four parameters** `(err, req, res, next)` are run from then on.

```js
import express from "express";
const app = express();

app.use(helmet());                                   // 1. security headers
app.use(express.json({ limit: "100kb" }));           // 2. body parsing (sets req.body)
app.use(requestId);                                  // 3. cross-cutting (logging context)
app.use("/api/admin", requireRole("admin"));         // 4. auth for a prefix
app.use("/api/orders", ordersRouter);                // 5. routes (express.Router())
app.use((req, res) => res.status(404).json({ title: "Not found" }));   // 6. 404: no one handled it
app.use((err, req, res, next) => {                   // 7. error handler: LAST, 4 args
  req.log.error({ err }, "request failed");
  if (res.headersSent) return next(err);             // delegate to Express's default (closes the socket)
  res.status(err.status ?? 500).json({ title: err.expose ? err.message : "Internal error" });
});
```

Order is the API: a route registered before `express.json()` sees `req.body === undefined`; an error handler registered before the routes never sees their errors; a 404 handler before a router shadows it.

## Implementing the pipeline

This is a faithful model of Express's router `handle`/`next` loop: prefix matching for `use`, exact method + path for routes, arity-based error handlers, `next('route')` omitted for brevity. Like Express 5, it also catches **rejected promises** from async handlers and forwards them to `next(err)`.

```js run
function createApp() {
  const stack = [];
  const add = (method, path, fn) => stack.push({ method, path, fn, isErr: fn.length === 4 });
  const app = {
    use: (path, fn) => typeof path === "function" ? add(null, "/", path) : add(null, path, fn),
    get: (p, fn) => add("GET", p, fn), post: (p, fn) => add("POST", p, fn),
    handle(req) {
      const res = { status: 200, body: undefined, ended: false, trace: [],
        json(b) { this.body = b; this.ended = true; return this; }, code(s) { this.status = s; return this; } };
      let i = 0;
      const matches = (l) => l.method ? (l.method === req.method && l.path === req.path)
        : (l.path === "/" || req.path === l.path || req.path.startsWith(l.path + "/"));
      function next(err) {
        while (i < stack.length) {
          const layer = stack[i++];
          if (!matches(layer)) continue;
          if (err ? !layer.isErr : layer.isErr) continue;       // error mode runs only 4-arg handlers
          try {
            const r = err ? layer.fn(err, req, res, next) : layer.fn(req, res, next);
            if (r && typeof r.then === "function") r.then(undefined, e => next(e ?? new Error("rejected")));
          } catch (e) { return next(e); }
          return;
        }
        if (err && !res.ended) { res.code(500).json({ title: "default handler: " + err.message }); }
      }
      next();
      return res;
    },
  };
  return app;
}

const app = createApp();
app.use((req, res, next) => { res.trace.push("logger"); next(); });
app.use("/admin", (req, res, next) => { res.trace.push("auth"); req.user ? next() : next(Object.assign(new Error("Forbidden"), { status: 403 })); });
app.get("/orders", (req, res) => { res.trace.push("list"); res.json([{ id: 1 }]); });
app.get("/boom", (req, res) => { res.trace.push("boom"); throw new Error("db down"); });
app.get("/admin/stats", (req, res) => { res.trace.push("stats"); res.json({ ok: true }); });
app.use((req, res) => { res.trace.push("404"); res.code(404).json({ title: "Not found" }); });
app.use((err, req, res, next) => { res.trace.push("errorHandler"); res.code(err.status ?? 500).json({ title: err.message }); });

for (const [method, path] of [["GET", "/orders"], ["GET", "/boom"], ["GET", "/admin/stats"], ["GET", "/nope"]]) {
  const r = app.handle({ method, path });
  console.log(`${method} ${path} -> ${r.status} ${JSON.stringify(r.body)}  [${r.trace.join(" > ")}]`);
}
```

## Async errors: Express 4 vs 5

In **Express 4**, a handler that is `async` and rejects is just a function returning a rejected promise; Express ignores the return value, so the error never reaches your error middleware, the request hangs until the client times out, and Node logs an unhandled rejection (which **crashes** the process on Node 15+). Workarounds: wrap every handler (`express-async-errors`, an `asyncHandler(fn)` helper) or `try/catch` + `next(err)`.

**Express 5** (5.0 in Sept 2024, the npm `latest` since 5.1 in March 2025) forwards rejected promises from handlers to `next(err)`. Other 5.x changes: path-to-regexp v8 syntax (`/*splat` instead of `*`, no inline regex), `req.query` is a getter and no longer writable, `res.status()` only accepts integers 100-999, Node 18+ required.

```js exercise id=express-async
// Using createApp() from above (copied here), register:
//  - GET /user: an ASYNC handler that awaits a rejected "lookup" and never responds itself
//  - an error handler returning status 503 with { title: err.message }
// Then await a tick and print the result. Expected:
// GET /user -> 503 {"title":"user service timeout"}
function createApp() {
  const stack = [];
  const add = (method, path, fn) => stack.push({ method, path, fn, isErr: fn.length === 4 });
  return {
    use: (fn) => add(null, "/", fn),
    get: (p, fn) => add("GET", p, fn),
    handle(req) {
      const res = { status: 200, body: undefined, ended: false, json(b) { this.body = b; this.ended = true; return this; }, code(s) { this.status = s; return this; } };
      let i = 0;
      const matches = (l) => l.method ? (l.method === req.method && l.path === req.path) : true;
      function next(err) {
        while (i < stack.length) {
          const layer = stack[i++];
          if (!matches(layer) || (err ? !layer.isErr : layer.isErr)) continue;
          try {
            const r = err ? layer.fn(err, req, res, next) : layer.fn(req, res, next);
            if (r && typeof r.then === "function") r.then(undefined, e => next(e));
          } catch (e) { return next(e); }
          return;
        }
      }
      next();
      return res;
    },
  };
}
const app = createApp();
const lookup = () => Promise.reject(new Error("user service timeout"));
// TODO: register the async route and the error handler
const r = app.handle({ method: "GET", path: "/user" });
await new Promise(resolve => setTimeout(resolve, 0));
console.log(`GET /user -> ${r.status} ${JSON.stringify(r.body)}`);
```

```text expect id=express-async
GET /user -> 503 {"title":"user service timeout"}
```

```js solution id=express-async
function createApp() {
  const stack = [];
  const add = (method, path, fn) => stack.push({ method, path, fn, isErr: fn.length === 4 });
  return {
    use: (fn) => add(null, "/", fn),
    get: (p, fn) => add("GET", p, fn),
    handle(req) {
      const res = { status: 200, body: undefined, ended: false, json(b) { this.body = b; this.ended = true; return this; }, code(s) { this.status = s; return this; } };
      let i = 0;
      const matches = (l) => l.method ? (l.method === req.method && l.path === req.path) : true;
      function next(err) {
        while (i < stack.length) {
          const layer = stack[i++];
          if (!matches(layer) || (err ? !layer.isErr : layer.isErr)) continue;
          try {
            const r = err ? layer.fn(err, req, res, next) : layer.fn(req, res, next);
            if (r && typeof r.then === "function") r.then(undefined, e => next(e));
          } catch (e) { return next(e); }
          return;
        }
      }
      next();
      return res;
    },
  };
}
const app = createApp();
const lookup = () => Promise.reject(new Error("user service timeout"));
app.get("/user", async (req, res) => { const u = await lookup(); res.json(u); });
app.use((err, req, res, next) => { res.code(503).json({ title: err.message }); });
const r = app.handle({ method: "GET", path: "/user" });
await new Promise(resolve => setTimeout(resolve, 0));
console.log(`GET /user -> ${r.status} ${JSON.stringify(r.body)}`);
```

Note the trap this exposes: the error handler is detected by `fn.length === 4`. Write `(err, req, res, next)` even if you never call `next`, and beware default parameters or rest args, which change `Function.length`.

## Routers and other details

* `express.Router()` is a mini-app with its own stack, mounted at a prefix; inside it, `req.url` is relative and `req.baseUrl` holds the prefix. `mergeParams: true` to see parent `:params`.
* `router.param("id", loader)` runs once per request for routes with `:id`.
* `app.set("trust proxy", 1)` behind a load balancer so `req.ip` and `req.protocol` come from `X-Forwarded-*` (needed for rate limiting by IP and secure cookies). Do not set `true` blindly; anyone can forge the header if you trust all hops.
* Express is not the fastest (no schema-compiled serialisation, regex routing), which is why Fastify exists.

## Interview check

**Q: How does Express know a middleware is an error handler?**
> By its arity: a function with exactly four declared parameters `(err, req, res, next)`. After `next(err)`, Express skips normal middleware and runs only error handlers.

**Q: What happens when an async route handler throws in Express 4? In Express 5?**
> Express 4 ignores the returned promise: the error never reaches error middleware, the request hangs, and an unhandled rejection is raised (fatal on Node 15+). Express 5 catches the rejection and calls `next(err)`.

**Q: Where does the error handler go and why?**
> Last, after all routes and the 404 handler, because the stack is walked in registration order and only later layers can receive the error.

**Q: Why might `req.body` be undefined?**
> The body parser (`express.json()`) is not registered, is registered after the route, the `Content-Type` does not match (`application/json`), or the body exceeded the limit.

**Q: What does `trust proxy` do and what is the risk?**
> It makes Express derive `req.ip`, `req.protocol` and `req.hostname` from `X-Forwarded-*` headers. Trusting every hop lets clients spoof their IP (bypassing IP rate limits); trust only the number of proxies you actually have.
