---
title: MSW patterns - browser, GraphQL, streams, and scale
description: Browser worker, GraphQL links, stateful handlers, and keeping mocks honest.
minutes: 10
objectives:
  - Enable the browser worker in development
  - Mock GraphQL and SSE with the MSW 3 entry points
  - Keep handlers aligned with the API
---

## Explain it like I'm 10

This lesson covers MSW beyond the basics: mocking in a real browser, GraphQL requests, handlers that remember changes, and keeping mocks honest so they match the real server.

It is like a toy shop till used in a play. Sometimes it is in the classroom, sometimes on stage. It must remember what was bought, so stock goes down. And it must match a real till closely, or the children learn the wrong thing.

Tiny example: a stateful handler starts with 5 items. A POST adds one, so the next GET returns 6. A paginated handler returns items 1 to 10 for page 1, and 11 to 20 for page 2. Typing mock replies from the API's OpenAPI description, and running a few tests against the real server, keeps them honest.

Words to know:
- Service worker: a browser script that can catch network requests.
- GraphQL: a way to request exactly the data you need from one endpoint.
- Stateful handler: a handler that remembers data between requests.
- Pagination: splitting results into pages.
- Schema: a description of the shape of data.
- Mock drift: mocks slowly becoming different from the real server.

## Browser

```bash
npx msw init public
```

```ts
// src/mocks/browser.ts
import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers);
```

```ts
if (import.meta.env.DEV) {
  const { worker } = await import("./mocks/browser");
  await worker.start({ onUnhandledFrame: "bypass" });
}
```

Dynamic import keeps MSW out of the production bundle.

## GraphQL in MSW 3

```ts
import { graphql } from "msw/graphql"; // needs the graphql package installed too
import { HttpResponse } from "msw/http";

const api = graphql.link("https://api.example.com/graphql");
export const handlers = [
  api.query("GetUser", ({ variables }) =>
    HttpResponse.json({ data: { user: { id: variables.id, name: "Ada" } } }),
  ),
];
```

`msw/graphql` exports only `graphql`, and it imports the `graphql` package, so install that as well.

## Stateful handlers

A list that grows after POST needs an in-memory store, reset between tests. Keep it simple: the moment handlers contain business
logic, you are writing a second backend.

```ts run
function db() {
  let rows: { id: number; title: string }[] = [];
  let next = 1;
  return {
    list: () => rows,
    add: (title: string) => { const r = { id: next++, title }; rows = [...rows, r]; return r; },
    reset: () => { rows = []; next = 1; },
  };
}
const todos = db();
todos.add("a");
console.log(todos.list().length);
todos.reset();
console.log(todos.add("b").id);
```

## Keeping mocks honest

* Generate types with `openapi-typescript` so `HttpResponse.json` bodies are checked.
* Run a small set of tests against a real backend.
* Use Pact where teams are separate.

## Exercise: paginate a handler

Implement a resolver returning the page for `?page=N&size=S` with `{items, next}`, where `next` is the next page or `null`.

```ts exercise id=page
const rows = [1, 2, 3, 4, 5];
function resolver(url: string) {
  const q = new URL(url, "http://x").searchParams;
  // TODO
  return { items: [] as number[], next: null as number | null };
}
console.log(JSON.stringify(resolver("/a?page=1&size=2")));
console.log(JSON.stringify(resolver("/a?page=3&size=2")));
```

```text expect id=page
{"items":[1,2],"next":2}
{"items":[5],"next":null}
```

```ts solution id=page
const rows = [1, 2, 3, 4, 5];
function resolver(url: string) {
  const q = new URL(url, "http://x").searchParams;
  const page = Number(q.get("page")), size = Number(q.get("size"));
  const start = (page - 1) * size;
  return { items: rows.slice(start, start + size), next: start + size < rows.length ? page + 1 : null };
}
console.log(JSON.stringify(resolver("/a?page=1&size=2")));
console.log(JSON.stringify(resolver("/a?page=3&size=2")));
```

## Interview check

**Q: How do you keep MSW out of production?**
> Start the worker only behind a dev flag with a dynamic `import()`, so the bundler drops it.

**Q: What are the risks of using MSW in development?**
> The Service Worker can stay registered and confuse people, and mock data can diverge. Show a banner and keep a real-backend mode.

**Q: How would you share handlers across teams?**
> A package of API handlers per domain, typed from the OpenAPI spec, with per-test overrides for edge cases.

**Q: Can MSW mock WebSockets?**
> Yes, via `msw/ws`. In MSW 3, `onUnhandledFrame` also applies to WebSocket connections.

**Q: How do you test retry logic?**
> A handler that returns 503 twice then 200, using a counter or `{ once: true }` overrides, then assert the final UI and count.
