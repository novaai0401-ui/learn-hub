---
title: Route handlers and Server Actions
description: Call them as functions in a Node environment, with mocked request context.
minutes: 11
objectives:
  - Test route handlers directly
  - Test Server Actions by mocking request APIs
  - Know what direct calls skip
---

## Explain it like I'm 10

Next.js route handlers and Server Actions are server code your app calls. You can test them as ordinary functions in Node by handing them a fake request and faking things like cookies or the logged-in user.

It is like testing a vending machine's coin slot by itself on a workbench. You hand it a pretend coin and check it says "accepted", without needing the whole machine in a shop.

Tiny example: a GET handler for /api/orders is called with a fake request that has no login. It should return 401. With a fake admin session, it returns 200 and a list. A logged-in user who is not an admin gets 403. A Server Action that saves a todo is called with fake form data, and you check it asked Next to refresh the /todos page.

Words to know:
- Route handler: a Next.js function that answers HTTP requests.
- Server Action: a server function called directly from a form or component.
- Request: the incoming message, with method, headers and body.
- Status code: a number showing the result, like 200 OK or 401 not logged in.
- Request context: extras like cookies and headers.
- Authorise: check the user is allowed to do this.

## Route handlers

A route handler is a function from `Request` to `Response`, so you can call it directly in a Node environment. In current Next.js, `params` is a Promise.

```ts
// @vitest-environment node
import { expect, test } from "vitest";
import { GET } from "./route";

test("returns the todo", async () => {
  const req = new Request("http://test/api/todos/1");
  const res = await GET(req, { params: Promise.resolve({ id: "1" }) });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: 1 });
});
```

Use `NextRequest` from `next/server` if the handler reads `req.nextUrl` or `req.cookies`.

## Server Actions

An action is an async function too, but it may call `cookies()`, `headers()`, `revalidatePath`, and `redirect`, which need Next's request scope. Mock them:

```ts
import { revalidatePath } from "next/cache";
import { createTodo } from "./actions";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session-1" }) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

test("creates and revalidates", async () => {
  const form = new FormData();
  form.set("title", "Ship");
  await createTodo(form);
  expect(revalidatePath).toHaveBeenCalledWith("/todos");
});
```

`redirect()` throws a special error to unwind, so test it with `rejects.toThrow`, and never swallow it in a `try/catch` in the action.

**What direct calls skip:** middleware, CSRF and origin checks for actions, the serialisation boundary, real caching. So add one Playwright test per critical flow.

```ts run
const handler = async (id: string) =>
  id === "0" ? { status: 404, body: null } : { status: 200, body: { id: Number(id) } };
console.log(await handler("1"));
console.log((await handler("0")).status);
```

## Exercise: authorise a handler

Write `handler(req)`: no `cookie` gives 401, a cookie other than `role=admin` gives 403, and `role=admin` gives 200. Print the statuses.

```ts exercise id=authz
type Req = { cookie?: string };
const handler = (req: Req) => 200; // TODO
console.log(handler({}), handler({ cookie: "role=user" }), handler({ cookie: "role=admin" }));
```

```text expect id=authz
401 403 200
```

```ts solution id=authz
type Req = { cookie?: string };
const handler = (req: Req) => (!req.cookie ? 401 : req.cookie === "role=admin" ? 200 : 403);
console.log(handler({}), handler({ cookie: "role=user" }), handler({ cookie: "role=admin" }));
```

## Interview check

**Q: How do you unit test a route handler?**
> Import `GET`, call it with a `Request` and a `params` promise in a Node environment, and assert on the `Response`.

**Q: How do you test a Server Action?**
> Call it directly, mock `next/headers` and `next/cache`, and verify results. Keep business logic in a plain function so that it needs no mocks.

**Q: How do you test `redirect()`?**
> It throws internally. Mock it or assert the rejection. Never catch-all around it in production code.

**Q: What does a direct call not test?**
> Middleware, the action's origin checks, serialisation and caching. Add E2E for critical flows.

**Q: Which environment for handlers?**
> `node`, set per file with the `// @vitest-environment node` comment, because jsdom's globals can differ from the server's.
