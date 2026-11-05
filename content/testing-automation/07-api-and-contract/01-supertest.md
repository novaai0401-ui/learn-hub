---
title: API integration tests with Supertest
description: Test an Express app in-process, with a real database strategy.
minutes: 11
objectives:
  - Set up Supertest without opening a fixed port
  - Test status, body, auth and validation
  - Keep the test database isolated
---

## Explain it like I'm 10

Supertest lets you send real HTTP requests to your Express server inside the test process, without you starting it on a fixed port. Supertest quietly picks a free port itself, so test files never clash. You then check the status code and response. This lesson also covers giving tests a real database safely.

It is like testing a shop's counter by walking up to it, rather than reading the shop's rule book. You ask for an item and check what you get.

Tiny example: send a POST to /users with email "a@x.test". Expect status 201 and a body with that email. Send no email and expect 400. Each test runs against a clean test database, so a user made in one test is not seen by another.

Words to know:
- Supertest: a library for testing HTTP servers in-process.
- Express: a popular Node.js web framework.
- HTTP: the protocol web browsers and servers use.
- In-process: running inside the same program as the test.
- Status code: a number showing the result of a request.
- Test database: a separate database used only for tests.
- Transaction rollback: undoing database changes after each test.

## Setup

```bash
npm install -D supertest @types/supertest
```

Separate the app from `listen`, so tests can import it:

```ts
// app.ts
export const app = express();
app.use(express.json());
app.post("/users", (req, res) => {
  if (!req.body.email) return res.status(400).json({ error: "email required" });
  res.status(201).json({ id: 1, email: req.body.email });
});
```

```ts
// server.ts
app.listen(3000);
```

```ts
// app.test.ts
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "./app";

describe("POST /users", () => {
  it("creates", async () => {
    const res = await request(app).post("/users").send({ email: "a@x.test" }).expect(201);
    expect(res.body).toMatchObject({ email: "a@x.test" });
  });
  it("rejects a missing email", () =>
    request(app).post("/users").send({}).expect(400));
});
```

Passing the app makes Supertest bind an ephemeral port itself, so parallel files never clash. `request.agent(app)` keeps cookies across calls for session flows.
It also works with a Fastify server, or a Node `http` server; NestJS tests pass `app.getHttpServer()`.

## Data

Options, in order of fidelity: a real database in a container (Testcontainers, module 10), a transaction rolled back per test, an in-memory database (fast but with different semantics). What you
should test: status codes, validation, authn versus authz (401 and 403), error shape, pagination, idempotency, and the database side effect.

```ts run
type Res = { status: number; body: unknown };
const app = (m: string, p: string, b?: { email?: string }): Res =>
  m === "POST" && p === "/users"
    ? b?.email ? { status: 201, body: { id: 1, email: b.email } } : { status: 400, body: { error: "email required" } }
    : { status: 404, body: null };
function request(a: typeof app) {
  return { post: (p: string, b?: { email?: string }) => ({
    expect(s: number) {
      const r = a("POST", p, b);
      if (r.status !== s) throw new Error(`expected ${s}, got ${r.status}`);
      return r;
    },
  })};
}
console.log(request(app).post("/users", { email: "a" }).expect(201).body);
try { request(app).post("/users").expect(201); } catch (e) { console.log((e as Error).message); }
```

## Exercise: fix the failing test

The test passes in isolation but fails after the first because the rows are shared. Reset the table between tests in `beforeEach`.

```ts exercise id=dbreset
const users: string[] = [];
const create = (email: string) => {
  if (users.includes(email)) return 409;
  users.push(email);
  return 201;
};
const beforeEach = () => { /* TODO */ };

beforeEach();
console.log(create("a@x.test") === 201 ? "PASS" : "FAIL");
beforeEach();
console.log(create("a@x.test") === 201 ? "PASS" : "FAIL");
```

```text expect id=dbreset
PASS
PASS
```

```ts solution id=dbreset
const users: string[] = [];
const create = (email: string) => {
  if (users.includes(email)) return 409;
  users.push(email);
  return 201;
};
const beforeEach = () => { users.length = 0; };

beforeEach();
console.log(create("a@x.test") === 201 ? "PASS" : "FAIL");
beforeEach();
console.log(create("a@x.test") === 201 ? "PASS" : "FAIL");
```

## Interview check

**Q: Why export the app separately from `listen`?**
> Tests import it without a fixed port, and Supertest binds an ephemeral one, so tests can run in parallel.

**Q: How do you isolate the database?**
> A schema or database per worker, and truncation or a rolled-back transaction per test. A rollback can't cover code that commits by itself.

**Q: What should an API test cover beyond the happy path?**
> Validation errors, 401 versus 403, not found, conflicts, idempotent retries, pagination edges, and the error body format.

**Q: 401 or 403?**
> 401 means not authenticated. 403 means authenticated, but not permitted.

**Q: In-memory SQLite for tests of a Postgres app?**
> Risky: different types, constraints, and locking. Use a real Postgres in a container.
