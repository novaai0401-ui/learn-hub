---
title: "REST API design and validation with zod"
description: Resource modelling, status codes, pagination, idempotency, error format, versioning, and schema validation at the boundary with zod.
minutes: 15
objectives:
  - Design resource URLs, methods and status codes a reviewer will accept
  - Choose cursor pagination and idempotency keys for real systems
  - Validate input at the edge with zod (safeParse, coercion, strip unknown keys) and infer types
  - Return consistent problem+json errors
---

## Explain it like I'm 10

REST is a common style for web APIs: things are resources with addresses, and standard methods like GET and POST act on them. Good APIs use correct status codes, page through big lists, are safe to retry, return errors in a consistent shape, and handle versions. Every input must be checked at the edge, often with a schema library like zod.

Think of a library catalogue. Each book has an address (/books/7). You can look it up (GET), add one (POST), or remove one (DELETE). The desk checks your request slip is filled in correctly before doing anything.

Example: POST /orders with an item whose qty is 0 returns 400 with one standard error shape (problem+json) that lists each bad field, like { "path": "items.0.qty", "message": "Must be >= 1" }. A valid order returns 201 with a Location header pointing at the new order. Extra fields such as "role": "admin" are quietly stripped by zod, so they never reach your database.

**Words to know**
- **Resource**: a thing the API exposes, with a URL.
- **HTTP method**: GET, POST, PUT, PATCH, DELETE.
- **Status code**: a number like 200, 201, 400, 404 or 500 describing the result.
- **Pagination**: returning big lists in pages.
- **Idempotency key**: an id letting clients retry a request safely.
- **zod**: a schema library that validates data and infers TypeScript types.

## Resources and methods

| Method | Path | Success | Idempotent |
|---|---|---|---|
| `GET` | `/orders?status=paid&limit=20&cursor=...` | `200` | yes |
| `GET` | `/orders/{id}` | `200`, `404` | yes |
| `POST` | `/orders` | `201` + `Location: /orders/{id}` | **no** (make it so with `Idempotency-Key`) |
| `PUT` | `/orders/{id}` | `200`/`204` (full replace) | yes |
| `PATCH` | `/orders/{id}` | `200` (partial) | not necessarily |
| `DELETE` | `/orders/{id}` | `204` (and `204`/`404` on repeat) | yes |
| `POST` | `/orders/{id}/cancel` | `202`/`200` | action endpoints for state transitions are fine |

Status codes that come up: `400` malformed / validation failed (some teams use `422` for semantically invalid), `401` not authenticated, `403` authenticated but not allowed, `404`, `409` conflict (version mismatch, duplicate), `412` precondition failed (`If-Match` ETag), `415`, `429` + `Retry-After`, `500` your bug, `502/503/504` upstream/overload/timeout.

**Pagination**: offset (`?page=40`) is simple but slow on deep pages (the DB still scans the skipped rows) and unstable when rows are inserted. **Cursor** (keyset) pagination encodes the last seen sort key (`created_at, id`) as an opaque token: `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 21` (fetch one extra to know if there is a next page).

**Idempotency keys**: the client sends `Idempotency-Key: <uuid>` on `POST /payments`; the server stores key → response for 24 h and replays the stored response on a retry instead of charging twice.

**Errors** in one shape, RFC 9457 `application/problem+json`:

```json
{ "type": "https://api.acme.dev/problems/validation", "title": "Invalid request", "status": 400,
  "detail": "2 fields are invalid", "errors": [{ "path": "items.0.qty", "message": "Must be >= 1" }],
  "traceId": "4bf92f3577b34da6" }
```

**Versioning**: URL (`/v2/orders`) is explicit and cache-friendly; header/media-type versioning is purer but harder to debug. Most important: additive changes only within a version, and never repurpose a field.

## Validate at the boundary

TypeScript types vanish at runtime; `req.body` is `any` from the network. Validate every external input (body, query, params, headers, env vars, messages from queues) once at the edge, then work with trusted, typed data.

```ts
import { z } from "zod";

const CreateOrder = z.object({
  customerId: z.string().uuid(),
  items: z.array(z.object({ sku: z.string().min(1), qty: z.number().int().min(1).max(100) })).min(1),
  coupon: z.string().optional(),
});
type CreateOrder = z.infer<typeof CreateOrder>;      // one source of truth for type + validation

app.post("/orders", (req, res) => {
  const parsed = CreateOrder.safeParse(req.body);     // never throws; .parse() throws ZodError
  if (!parsed.success) return res.status(400).json(toProblem(parsed.error.issues));
  const order = parsed.data;                          // unknown keys stripped by default
  // ...
});

const Query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) }); // query strings are strings
```

zod objects **strip** unknown keys by default (`.strict()` rejects them, `.passthrough()` keeps them); stripping is a mass-assignment defence (`{ "role": "admin" }` never reaches your ORM). Alternatives: Fastify uses JSON Schema with Ajv (compiled, very fast), NestJS uses `class-validator` pipes, valibot and ArkType are smaller/faster zod-likes.

## A zod-shaped validator you can run

This model implements the core of zod's design: composable schemas with `safeParse` returning `{ success, data | error.issues }`, path tracking and unknown-key stripping. It is a simplification (no transforms, unions or async refinements).

```js run
const ok = data => ({ ok: true, data }), bad = (path, message) => ({ ok: false, issues: [{ path: path.join("."), message }] });
const z = {
  string: (opts = {}) => ({ _p(v, path) { if (typeof v !== "string") return bad(path, "Expected string"); if (opts.min && v.length < opts.min) return bad(path, `Min length ${opts.min}`); return ok(v); } }),
  number: (opts = {}) => ({ _p(v, path) { if (typeof v !== "number" || Number.isNaN(v)) return bad(path, "Expected number");
    if (opts.int && !Number.isInteger(v)) return bad(path, "Expected integer"); if (opts.min != null && v < opts.min) return bad(path, `Must be >= ${opts.min}`); return ok(v); } }),
  optional: s => ({ _p: (v, path) => v === undefined ? ok(undefined) : s._p(v, path) }),
  array: (s, opts = {}) => ({ _p(v, path) { if (!Array.isArray(v)) return bad(path, "Expected array");
    if (opts.min && v.length < opts.min) return bad(path, `At least ${opts.min} item(s)`);
    const issues = [], data = []; v.forEach((x, i) => { const r = s._p(x, [...path, i]); r.ok ? data.push(r.data) : issues.push(...r.issues); });
    return issues.length ? { ok: false, issues } : ok(data); } }),
  object: shape => ({ _p(v, path) { if (typeof v !== "object" || v === null || Array.isArray(v)) return bad(path, "Expected object");
    const issues = [], data = {}; for (const [k, s] of Object.entries(shape)) { const r = s._p(v[k], [...path, k]); if (r.ok) { if (r.data !== undefined) data[k] = r.data; } else issues.push(...r.issues); }
    return issues.length ? { ok: false, issues } : ok(data); } }),       // keys not in shape are stripped
};
const safeParse = (s, v) => { const r = s._p(v, []); return r.ok ? { success: true, data: r.data } : { success: false, error: { issues: r.issues } }; };

const CreateOrder = z.object({
  customerId: z.string({ min: 1 }),
  items: z.array(z.object({ sku: z.string({ min: 1 }), qty: z.number({ int: true, min: 1 }) }), { min: 1 }),
  coupon: z.optional(z.string()),
});
console.log(safeParse(CreateOrder, { customerId: "c1", items: [{ sku: "A", qty: 2 }], role: "admin" }));
console.log(safeParse(CreateOrder, { customerId: "c1", items: [{ sku: "", qty: 0.5 }, { sku: "B", qty: 0 }] }));
```

Notice `role: "admin"` was stripped from the parsed data, and every issue carries a path you can return to the client.

```js exercise id=problem-json
// Turn zod-style issues into an RFC 9457 problem object. Print it.
const issues = [{ path: "items.0.qty", message: "Expected integer" }, { path: "items.1.qty", message: "Must be >= 1" }];
function toProblem(issues, traceId) {
  // TODO: return { type, title, status, detail, errors, traceId } where
  // type = "https://api.acme.dev/problems/validation", title = "Invalid request", status = 400,
  // detail = "<n> field(s) invalid", errors = issues
  return {};
}
console.log(toProblem(issues, "abc123"));
```

```text expect id=problem-json
{
  "type": "https://api.acme.dev/problems/validation",
  "title": "Invalid request",
  "status": 400,
  "detail": "2 field(s) invalid",
  "errors": [
    {
      "path": "items.0.qty",
      "message": "Expected integer"
    },
    {
      "path": "items.1.qty",
      "message": "Must be >= 1"
    }
  ],
  "traceId": "abc123"
}
```

```js solution id=problem-json
const issues = [{ path: "items.0.qty", message: "Expected integer" }, { path: "items.1.qty", message: "Must be >= 1" }];
function toProblem(issues, traceId) {
  return {
    type: "https://api.acme.dev/problems/validation",
    title: "Invalid request",
    status: 400,
    detail: `${issues.length} field(s) invalid`,
    errors: issues,
    traceId,
  };
}
console.log(toProblem(issues, "abc123"));
```

## Interview check

**Q: 401 vs 403?**
> 401: not authenticated (missing/invalid credentials; send `WWW-Authenticate`). 403: authenticated but not authorised for this resource.

**Q: Offset vs cursor pagination?**
> Offset is simple and supports jumping to page N but gets slower on deep pages and skips/duplicates rows when data changes. Cursor (keyset) pagination uses the last sort key, is O(page) with the right index and stable under inserts, but cannot jump to arbitrary pages.

**Q: How do you make `POST /payments` safe to retry?**
> An `Idempotency-Key` header; the server records key → result (with a uniqueness constraint) and returns the stored result for repeats, rejecting a reused key with a different body.

**Q: Why validate at runtime if you use TypeScript?**
> Types are erased; request bodies, env vars and queue messages are untrusted runtime data. A schema (zod/JSON Schema) validates, coerces, strips unknown keys and, with `z.infer`, produces the static type so they cannot drift.

**Q: zod `parse` vs `safeParse`, and what happens to unknown keys?**
> `parse` throws a `ZodError`; `safeParse` returns a discriminated `{ success, data | error }`. Objects strip unknown keys by default; `.strict()` rejects them, `.passthrough()` keeps them.
