---
title: Network mocking and API testing in Playwright
description: page.route, HAR replay, the request fixture and clock control.
minutes: 12
objectives:
  - Fulfil, modify and abort routes
  - Choose mock versus real backend
  - Use API requests for setup and the clock API for time
---

## Explain it like I'm 10

Playwright can intercept network requests from the page and reply with fake data, replay saved recordings, or call APIs directly without a browser page. It can also control the clock. That makes tests faster and lets you test rare cases.

It is like a puppet show where you control the phone that rings on stage. You decide who calls and what they say, so you can rehearse the scene where the caller has bad news.

Tiny example: page.route catches "/api/prices" and returns an error 500, so you can check the page shows "Try again later". A HAR file replays real recorded responses. Setting the clock to 31 December checks the new-year banner.

Words to know:
- page.route: Playwright's way to intercept page requests.
- Mock response: a fake reply.
- HAR file: a recording of network traffic.
- Request fixture: a Playwright helper to call APIs directly.
- API testing: testing a server's endpoints without a UI.
- Clock control: setting or moving the page's time in tests.

## page.route

```ts
await page.route("**/api/todos", (route) =>
  route.fulfill({ status: 200, json: [{ id: 1, title: "Mocked" }] }),
);

// Modify a real response
await page.route("**/api/profile", async (route) => {
  const response = await route.fetch();
  const json = await response.json();
  await route.fulfill({ response, json: { ...json, plan: "pro" } });
});

// Abort
await page.route("**/*.{png,jpg}", (route) => route.abort());
await page.routeWebSocket("wss://example.com/ws", (ws) => ws.onMessage((m) => ws.send(m)));
```

Route **before** `goto`, otherwise early requests get through. The most recently added matching route runs first, and `route.fallback()`
hands on to the next one. The lab's error test depends on this: it adds a 500 route after the `beforeEach` route. `context.route` applies to every
page in a context, and `page.route` to one.

Service Workers can bypass routing. Set `serviceWorkers: "block"` when using MSW-enabled builds with `page.route`.

## HAR replay

```ts
await page.routeFromHAR("hars/app.har", { url: "**/api/**", update: !!process.env.UPDATE_HAR });
```

Record once from a real backend and replay. It is deterministic, but it ages, so re-record it on a schedule.

## Mock or real?

| Use a mock for | Use a real backend for |
|---|---|
| Error states, slow responses | Critical journeys |
| Third parties such as payment | Integration of front and back |
| Rare data | Deployment smoke tests |

A sensible split: most browser tests mock the network, and a small smoke set hits a real environment.

## API testing and setup

```ts
test("creates via API, checks via UI", async ({ page, request }) => {
  const res = await request.post("/api/todos", { data: { title: "Seeded" } });
  expect(res.ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.getByText("Seeded")).toBeVisible();
});
```

API setup is much faster than UI setup, and keeps each test focused.

## Time

```ts
await page.clock.install({ time: new Date("2026-01-01T09:00:00") });
await page.goto("/");
await page.clock.fastForward("01:00:00");
```

```ts run
// Last added, first tried; fallback passes on.
type R = { glob: RegExp; fn: (next: () => string) => string };
const routes: R[] = [];
const route = (glob: RegExp, fn: R["fn"]) => routes.unshift({ glob, fn });
function request(url: string) {
  const match = routes.filter((r) => r.glob.test(url));
  const step = (i: number): string => (i >= match.length ? "network" : match[i].fn(() => step(i + 1)));
  return step(0);
}
route(/\/api\//, () => "base mock");
route(/\/api\/users/, () => "users mock");
route(/\/api\/orders/, (next) => next());
console.log(request("/api/users"));
console.log(request("/api/orders"));
console.log(request("/home"));
```

## Exercise: fix the failing test

The route is registered after navigation, so the first request hits the network. Reorder the two steps.

```ts exercise id=routeorder
const log: string[] = [];
let mocked = false;
const route = () => { mocked = true; };
const goto = () => log.push(mocked ? "mock" : "network");

goto();
route();
console.log(log[0] === "mock" ? "PASS" : "FAIL");
```

```text expect id=routeorder
PASS
```

```ts solution id=routeorder
const log: string[] = [];
let mocked = false;
const route = () => { mocked = true; };
const goto = () => log.push(mocked ? "mock" : "network");

route();
goto();
console.log(log[0] === "mock" ? "PASS" : "FAIL");
```

## Interview check

**Q: Mock or real backend in end-to-end tests?**
> Both. Mock for edge cases and speed, and keep a thin real suite for critical journeys. If everything is mocked you have a component test in a browser.

**Q: In what order do routes run?**
> Most recent first. `route.fallback()` passes to the next handler, while `route.continue()` goes straight to the network.

**Q: How do you mock a third party such as Stripe's script?**
> Use the provider's test mode in a few tests, and route or stub the client boundary elsewhere. Don't depend on a third party's uptime for PR checks.

**Q: What is a HAR, and what is its downside?**
> A recording of HTTP traffic. It gives repeatable tests but goes stale and can contain secrets, so scrub it and refresh it.

**Q: How do you wait for a response?**
> Arm `page.waitForResponse` before the click, then await it after, otherwise the response can arrive before you start waiting.
