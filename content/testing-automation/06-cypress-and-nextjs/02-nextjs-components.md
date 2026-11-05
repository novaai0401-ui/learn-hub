---
title: Testing Next.js - Server and Client Components
description: What unit tests can reach in the App Router, and what needs a browser.
minutes: 13
objectives:
  - Set up Vitest and Playwright for Next.js
  - Explain why async Server Components resist unit tests
  - Assign each Next feature to a test level
---

## Explain it like I'm 10

Next.js App Router has Server Components, which run on the server, and Client Components, which run in the browser. Normal unit test tools can test Client Components and plain logic, but async Server Components and the full page need a real browser test.

It is like a restaurant. You can test the chef's recipe in a test kitchen, but to see the whole dinner service, with waiters and real tables, you need to open the restaurant.

Tiny example: a Server Component fetches a product and formats its price. You pull the formatting into a plain function and unit test that 1999 becomes "19.99". The full page with data loading is tested with Playwright.

Words to know:
- Next.js: a React framework for web apps.
- App Router: Next.js's newer routing system.
- Server Component: a React component that runs only on the server.
- Client Component: a component that runs in the browser.
- Async component: a component that awaits data before rendering.
- Extract logic: moving code into a plain function to test it easily.

## Setup

From the Next.js docs:

```bash
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom vite-tsconfig-paths
```

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: { environment: "jsdom" },
});
```

## The rule

The Next.js docs state that async Server Components are not supported by Vitest, and recommend **end-to-end tests** for them. Sync Server and Client
Components can be unit tested.

**Why:** a Server Component is not rendered by the client React that RTL uses. Next renders it on the server through the RSC protocol, streaming a payload that
the client merges, with a request context supplying `cookies()` and `headers()`. Under RTL there is no such renderer, so an async component returned as a Promise
is not something the client `render` can handle.

A workaround you will see is `render(await Page())`. This calls the function directly. It works for a leaf with no async children and no request APIs,
but it is not the real pipeline, and does not cover Suspense streaming, so keep it as a pragmatic check.

**The better design:** pull logic out of the Server Component, leaving it thin.

```tsx
// data.ts: a pure function, unit test it
export const toRows = (orders: Order[]) => orders.filter((o) => o.paid).map(toRow);

// OrdersTable.tsx: props only, render it with RTL
export function OrdersTable({ rows }: { rows: Row[] }) { /* ... */ }

// app/orders/page.tsx: thin, covered by Playwright
export default async function Page() {
  return <OrdersTable rows={toRows(await getOrders())} />;
}
```

## What cannot be unit tested

| Feature | Level |
|---|---|
| Pure helpers, Client Components, sync Server Components | Vitest + RTL |
| Route handlers, Server Actions logic | Vitest, Node environment (next lesson) |
| Async Server Components, streaming, Suspense boundaries | Playwright |
| `middleware`/proxy, redirects, rewrites | Playwright against `next start` |
| Caching and revalidation | Playwright against a production build |
| Metadata, hydration errors | Playwright |

Run end-to-end tests against `next build && next start`, because `next dev` behaves differently in caching and compilation.

A hydration check also works below the browser for a plain React component. Render to a string, put that in a container, then hydrate. RTL has this built in:

```tsx
import { renderToString } from "react-dom/server";

const container = document.createElement("div");
document.body.append(container);
container.innerHTML = renderToString(<Price />);
const onError = vi.spyOn(console, "error");
render(<Price />, { container, hydrate: true });
expect(onError).not.toHaveBeenCalled();
```

jsdom proves the markup matches, which catches `Date.now()` or `window` branches in render. It proves nothing about Next's own pipeline, so keep the Playwright check for pages.

Mock `next/navigation` in Client Component tests:

```ts
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/orders",
}));
```

MSW in a Server Component only works with a server-side integration, because the `fetch` runs in the Next server process, not the browser. So `page.route` cannot see it either. This is a common trap in interviews.

```ts run
const features: [string, string][] = [
  ["pure helper", "unit"], ["client component", "unit"], ["sync server component", "unit"],
  ["async server component", "e2e"], ["streaming", "e2e"], ["middleware", "e2e"],
];
const count = (lvl: string) => features.filter(([, l]) => l === lvl).length;
console.log(count("unit"), count("e2e"));
```

## Exercise: extract and test the logic

The page mixes filtering and rendering. Implement the pure `toRows` so that only paid orders remain, with prices formatted to two decimals.

```ts exercise id=rows
type Order = { id: number; paid: boolean; cents: number };
const toRows = (orders: Order[]) => [] as string[]; // TODO: "id: amount"
console.log(toRows([{ id: 1, paid: true, cents: 1999 }, { id: 2, paid: false, cents: 500 }, { id: 3, paid: true, cents: 5 }]));
```

```text expect id=rows
[
  "1: 19.99",
  "3: 0.05"
]
```

```ts solution id=rows
type Order = { id: number; paid: boolean; cents: number };
const toRows = (orders: Order[]) => orders.filter((o) => o.paid).map((o) => `${o.id}: ${(o.cents / 100).toFixed(2)}`);
console.log(toRows([{ id: 1, paid: true, cents: 1999 }, { id: 2, paid: false, cents: 500 }, { id: 3, paid: true, cents: 5 }]));
```

## Interview check

**Q: Why can't RTL render an async Server Component?**
> It renders with the client React, whereas a Server Component runs in the RSC renderer on the server, with async rendering and request context. The docs advise E2E for these.

**Q: How do you get coverage for a Server Component?**
> Keep it thin. Unit test the data functions and presentational components. Cover the assembled page with Playwright.

**Q: Why can't `page.route` mock a Server Component's fetch?**
> That fetch happens in the Node server, so the browser never sees it. Mock at a test backend, use MSW inside the server process, or point the API base URL at a stub server.

**Q: Why test against `next start`, not `next dev`?**
> Dev has on-demand compilation and different caching, so results don't match production and timing is worse.

**Q: How would you test a hydration mismatch?**
> Playwright with a console listener that fails on hydration errors, on the production build.
