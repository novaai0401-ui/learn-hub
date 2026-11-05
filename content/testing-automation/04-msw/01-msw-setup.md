---
title: MSW from scratch
description: Why mock at the network, and a working Node setup with MSW 3.
minutes: 12
objectives:
  - Explain why network mocking beats mocking fetch
  - Set up handlers, server and lifecycle hooks in MSW 3
  - Override handlers per test
---

## Explain it like I'm 10

MSW, Mock Service Worker, fakes the server by catching network requests and sending back prepared answers. Your app's code makes real requests and never knows the difference. This lesson sets it up for tests in Node.

It is like a pretend post office in a school play. Children post real letters, and the pretend post office writes back with prepared replies. The children's letter-writing is real; only the post office is make-believe.

Tiny example: a handler says "for GET /api/user, reply with name Sam". The component fetches /api/user and shows "Hello Sam". If a request has no handler, the test fails loudly so you notice.

Words to know:
- MSW: Mock Service Worker, a library for mocking network requests.
- Network mocking: faking server responses at the network level.
- Handler: a rule that matches a request and returns a response.
- Request: a message sent to a server.
- Response: the server's reply.
- setupServer: MSW's function for using handlers in Node.
- Unhandled request: a request with no matching handler.

## Why at the network?

`vi.mock("./api")` skips your client code, its URL, headers, serialisation and error mapping. Stubbing `fetch` ties tests to
*how* you fetch; swap to axios and every test breaks. **MSW** intercepts actual requests, so your code runs unchanged and the
mock describes the API rather than your implementation. The same handlers work in tests (Node), in the browser during
development, and in Storybook.

In Node, it patches the request modules (`fetch`, `http`, `XMLHttpRequest`). In the browser it registers a real **Service Worker**.

## Setup (MSW 3, verified in `workbench/testing-lab`)

```bash
npm install -D msw     # the 3.x package declares node >=22.12
```

```ts
// src/mocks/handlers.ts
import { http, HttpResponse } from "msw/http";

export const handlers = [
  http.get("*/api/todos", () =>
    HttpResponse.json([{ id: 1, title: "Write tests", done: false }]),
  ),
  http.post("*/api/todos", async ({ request }) => {
    const body = (await request.json()) as { title: string };
    return HttpResponse.json({ id: 2, title: body.title, done: false }, { status: 201 });
  }),
];
```

```ts
// src/mocks/node.ts
import { setupServer } from "msw/node";
import { handlers } from "./handlers";

export const server = setupServer(...handlers);
```

```ts
// src/test-setup.ts
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

Override in one test. `server.use` prepends, so its handler wins until `resetHandlers`:

```ts
server.use(http.get("*/api/todos", () => new HttpResponse(null, { status: 500 })));
```

`HttpResponse.error()` simulates a *network* failure (fetch rejects), which is different from a 500.

## MSW 2 to 3

| MSW 2 | MSW 3 |
|---|---|
| `import { http } from "msw"` | `import { http } from "msw/http"` (also `msw/graphql`, `msw/ws`, `msw/sse`) |
| `onUnhandledRequest` | `onUnhandledFrame`; also covers WebSockets |
| `graphql.query(...)` | `const api = graphql.link(url); api.query(...)` |
| `worker.stop()` sync | Returns a promise, so await it |
| `import { delay } from "msw"` | `import { delay } from "msw/utils/delay"` |
| `onUnhandledRequest(request, print)` callback | `onUnhandledFrame({ frame, defaults })`; narrow the frame type before reading it |
| WebSocket `connection` event | `websocket:connection` |
| `handleRequest()` | `getResponse(handlers, request)` |

The training-data answer of `onUnhandledRequest` is stale on MSW 3. Interviewers on an older codebase will still use it.

```ts run
// First match wins, and server.use prepends.
type H = { method: string; path: string; reply: () => { status: number } };
class Server {
  private extra: H[] = [];
  constructor(private base: H[]) {}
  use(...h: H[]) { this.extra.unshift(...h); }
  reset() { this.extra = []; }
  handle(method: string, path: string) {
    const h = [...this.extra, ...this.base].find((x) => x.method === method && x.path === path);
    if (!h) throw new Error(`unhandled ${method} ${path}`);
    return h.reply().status;
  }
}
const s = new Server([{ method: "GET", path: "/todos", reply: () => ({ status: 200 }) }]);
console.log(s.handle("GET", "/todos"));
s.use({ method: "GET", path: "/todos", reply: () => ({ status: 500 }) });
console.log(s.handle("GET", "/todos"));
s.reset();
console.log(s.handle("GET", "/todos"));
try { s.handle("GET", "/users"); } catch (e) { console.log((e as Error).message); }
```

## Exercise: fix the failing test

The override leaks because `reset` was not called after test one, so test two fails. Add the reset in the `afterEach` function.

```ts exercise id=reset
let override: number | null = null;
const status = () => override ?? 200;
const afterEach = () => { /* TODO */ };

override = 500; // test 1: the error path
console.log(status() === 500 ? "PASS" : "FAIL");
afterEach();
console.log(status() === 200 ? "PASS" : "FAIL"); // test 2: the happy path
```

```text expect id=reset
PASS
PASS
```

```ts solution id=reset
let override: number | null = null;
const status = () => override ?? 200;
const afterEach = () => { override = null; };

override = 500; // test 1: the error path
console.log(status() === 500 ? "PASS" : "FAIL");
afterEach();
console.log(status() === 200 ? "PASS" : "FAIL"); // test 2: the happy path
```

## Interview check

**Q: Why MSW over mocking fetch?**
> Your real client runs, including URL building, headers, parsing and error handling. Tests no longer depend on which HTTP library you use, and handlers are shared across tests, dev and Storybook.

**Q: `HttpResponse.error()` versus a 500?**
> `error()` is a network failure, and `fetch` rejects. A 500 resolves with `ok: false`. Your code needs a path for each.

**Q: Why set unhandled traffic to `error`?**
> A forgotten handler should fail the test, not reach the network or be silently ignored. In MSW 3 the option is `onUnhandledFrame`.

**Q: Why call `resetHandlers` in `afterEach`?**
> `server.use` overrides persist otherwise, and leak into later tests, which makes order-dependent failures.

**Q: Does a mock prove the API really behaves this way?**
> No. Handlers can drift from the real API. Generate them from OpenAPI, or pair them with Pact contract tests.
