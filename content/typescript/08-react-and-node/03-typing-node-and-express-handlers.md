---
title: Typing Node and Express handlers
description: Request/Response generics, typed params, body and query, middleware that adds fields, async error handling and env config.
minutes: 13
objectives:
  - Use Express's Request generics for params, body and query
  - Validate untrusted input at the boundary instead of trusting a type
  - Type middleware pipelines and environment configuration
---

## Explain it like I'm 10

On the server, Express handlers receive a request and send a response. TypeScript can describe what is in the request's URL parameters, body and query string, and what the response sends. Middleware that adds fields, like a logged-in user, can be typed too, along with error handling and environment settings.

Think of a restaurant order slip. It says which table (params), what dish (body), and any extras (query). A waiter (middleware) can staple a "VIP" tag before it reaches the kitchen.

Example: Request<{ id: string }> makes req.params.id a string. An auth middleware adds req.user so later handlers can read it safely.

**Words to know**
- **Handler**: a function that responds to a request.
- **Request / Response generics**: type parameters for params, response body, request body and query.
- **Middleware**: a function that runs before handlers, possibly adding data.
- **Query string**: key=value pairs after ? in a URL.
- **Environment config**: settings read from environment variables, ideally validated.

## Express handler generics (static)

```typescript
import express, { Request, Response, NextFunction, RequestHandler } from "express";

type Params = { id: string };                    // route params are ALWAYS strings
type Body = { name: string };
type Query = { include?: string };
type ResBody = { id: number; name: string } | { error: string };

const updateUser: RequestHandler<Params, ResBody, Body, Query> = (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "bad id" });
  res.json({ id, name: req.body.name });
};

app.put("/users/:id", express.json(), updateUser);
```

Order: `Request<Params, ResBody, ReqBody, ReqQuery>`. The generics are **promises, not checks**:
`req.body` comes from the network. Validate it (zod, valibot) and infer the type from the schema.

```typescript
// Async errors: Express 4 does not catch rejected promises; Express 5 does.
const asyncHandler = <P, R, B>(fn: (req: Request<P, R, B>, res: Response<R>) => Promise<void>): RequestHandler<P, R, B> =>
  (req, res, next) => { fn(req, res).catch(next); };

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: err instanceof Error ? err.message : "unknown" });
}); // four params = error middleware
```

## A typed middleware pipeline, runnable

```typescript run
type Ctx = { path: string; headers: Record<string, string | undefined> };
type Middleware<In, Out> = (ctx: In) => Out;

const withUser: Middleware<Ctx, Ctx & { user: string | null }> = (ctx) => ({
  ...ctx,
  user: ctx.headers.authorization?.replace("Bearer ", "") ?? null,
});
const withRequestId: Middleware<Ctx & { user: string | null }, Ctx & { user: string | null; id: string }> = (ctx) => ({
  ...ctx,
  id: `req-${ctx.path.length}`,
});

const handle = (ctx: Ctx) => {
  const full = withRequestId(withUser(ctx));
  return `${full.id} ${full.user ?? "anonymous"} ${full.path}`;
};
console.log(handle({ path: "/me", headers: { authorization: "Bearer ada" } }));
console.log(handle({ path: "/public", headers: {} }));
```

Each step's output type is the next step's input, so forgetting `withUser` is a compile error rather
than `req.user` being silently `undefined`. In real Express you get this via module augmentation
(`declare module "express-serve-static-core"`, module 6).

## Exercise: validate the request body

Write a type guard `isCreateUser(body: unknown): body is CreateUser`. The handler returns 400 for
invalid bodies.

```typescript exercise id=validate-body
type CreateUser = { name: string; age: number; tags?: string[] };

function isCreateUser(body: unknown): body is CreateUser {
  // TODO: object, string name (non-empty), integer age >= 0, optional string[] tags
  return true;
}

function handler(body: unknown): { status: number; json: unknown } {
  if (!isCreateUser(body)) return { status: 400, json: { error: "invalid body" } };
  return { status: 201, json: { created: body.name, tagCount: body.tags?.length ?? 0 } };
}

const bodies: unknown[] = [
  { name: "Ada", age: 36, tags: ["math"] },
  { name: "", age: 1 },
  { name: "Bob", age: "36" },
  { name: "Cy", age: 5, tags: [1] },
  null,
];
console.log(bodies.map((b) => handler(b).status).join(","));
console.log(handler(bodies[0]).json);
```

```text expect id=validate-body
201,400,400,400,400
{
  "created": "Ada",
  "tagCount": 1
}
```

```typescript solution id=validate-body
type CreateUser = { name: string; age: number; tags?: string[] };

function isCreateUser(body: unknown): body is CreateUser {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  if (typeof b.name !== "string" || b.name.length === 0) return false;
  if (typeof b.age !== "number" || !Number.isInteger(b.age) || b.age < 0) return false;
  if (b.tags !== undefined && !(Array.isArray(b.tags) && b.tags.every((t) => typeof t === "string"))) return false;
  return true;
}

function handler(body: unknown): { status: number; json: unknown } {
  if (!isCreateUser(body)) return { status: 400, json: { error: "invalid body" } };
  return { status: 201, json: { created: body.name, tagCount: body.tags?.length ?? 0 } };
}

const bodies: unknown[] = [
  { name: "Ada", age: 36, tags: ["math"] },
  { name: "", age: 1 },
  { name: "Bob", age: "36" },
  { name: "Cy", age: 5, tags: [1] },
  null,
];
console.log(bodies.map((b) => handler(b).status).join(","));
console.log(handler(bodies[0]).json);
```

## Exercise: typed environment config

`process.env` values are `string | undefined`. Implement `loadConfig(env)` that parses the values,
applies defaults, and collects errors for missing or malformed required keys.

```typescript exercise id=env-config
type Env = Record<string, string | undefined>;
type Config = { port: number; dbUrl: string; debug: boolean };

function loadConfig(env: Env): { ok: true; config: Config } | { ok: false; errors: string[] } {
  // TODO: PORT (default 3000, must be integer), DATABASE_URL (required), DEBUG ("true" -> true, default false)
  return { ok: false, errors: [] };
}

console.log(loadConfig({ DATABASE_URL: "postgres://x", DEBUG: "true" }));
console.log(loadConfig({ PORT: "abc" }));
```

```text expect id=env-config
{
  "ok": true,
  "config": {
    "port": 3000,
    "dbUrl": "postgres://x",
    "debug": true
  }
}
{
  "ok": false,
  "errors": [
    "PORT must be an integer",
    "DATABASE_URL is required"
  ]
}
```

```typescript solution id=env-config
type Env = Record<string, string | undefined>;
type Config = { port: number; dbUrl: string; debug: boolean };

function loadConfig(env: Env): { ok: true; config: Config } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const port = env.PORT === undefined ? 3000 : Number(env.PORT);
  if (!Number.isInteger(port)) errors.push("PORT must be an integer");
  const dbUrl = env.DATABASE_URL;
  if (!dbUrl) errors.push("DATABASE_URL is required");
  if (errors.length > 0 || !dbUrl) return { ok: false, errors };
  return { ok: true, config: { port, dbUrl, debug: env.DEBUG === "true" } };
}

console.log(loadConfig({ DATABASE_URL: "postgres://x", DEBUG: "true" }));
console.log(loadConfig({ PORT: "abc" }));
```

## Interview check

**Q: Is `req.body` typed safely by `Request<{}, {}, Body>`?**
> No. The generic is an assertion about network data. Validate at the boundary and derive the type from
> the validator (`z.infer<typeof schema>`).

**Q: Why are route params always `string`?**
> They are parsed from the URL. Convert and validate (`Number(req.params.id)`) explicitly.

**Q: How do you attach `req.user` with types?**
> Module augmentation of `express-serve-static-core`'s `Request` interface, set in an auth middleware.
> Make it optional, or use a typed per-route wrapper, because not every route runs the middleware.

**Q: What happens when an async Express 4 handler rejects?**
> The rejection is unhandled and the request hangs. Wrap handlers to `.catch(next)`, or use Express 5,
> which forwards rejected promises to error middleware.
