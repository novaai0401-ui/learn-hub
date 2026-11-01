---
title: Providers, hooks and custom render
description: Test wrappers, renderHook, reducers and when not to test a hook directly.
minutes: 11
objectives:
  - Build a custom render with providers
  - Use renderHook
  - Test error boundaries and portals
---

## Custom render

Most components need providers: theme, router, query client, store. Wrap them once.

```tsx
// test-utils.tsx
import { render, type RenderOptions } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function renderApp(ui: React.ReactElement, options?: RenderOptions) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
    ...options,
  });
}
```

Create a **new** client or store per test, since a shared cache is a classic leak between tests. Disable retries so error states
appear promptly.

## Hooks

Test a hook through a component when you can. For reusable hooks, `renderHook` ships in RTL:

```tsx
import { act, renderHook } from "@testing-library/react";

test("counts", () => {
  const { result, rerender, unmount } = renderHook(({ step }) => useCounter(step), {
    initialProps: { step: 2 },
  });
  act(() => result.current.inc());
  expect(result.current.count).toBe(2);
});
```

`act` is needed here because no RTL event helper is wrapping the update. Pure reducers and selectors need no React at all, so
test them as plain functions. That is the cheapest test you can write.

```ts run
type S = { items: string[]; error: string | null };
type A = { type: "add"; title: string } | { type: "fail"; message: string };
const reducer = (s: S, a: A): S =>
  a.type === "add" ? { ...s, items: [...s.items, a.title], error: null } : { ...s, error: a.message };
let s: S = { items: [], error: null };
for (const a of [{ type: "add", title: "x" }, { type: "fail", message: "boom" }] as A[]) s = reducer(s, a);
console.log(s);
```

## Boundaries and portals

* `screen` searches `document.body`, so modals in portals are found automatically.
* Testing an error boundary: a child throws, assert the fallback. Silence `console.error` with a `vi.spyOn(...).mockImplementation` in that test.
* React 19 `use()` and Suspense: wrap in `<Suspense>` and await with `findBy`.
* Forms: use real submission through the button, and assert validation messages via `role="alert"`.

## Exercise: fix the failing test

The shared `cache` makes the second test see data from the first. Create a new cache per test through `makeClient`.

```ts exercise id=client
const shared = new Map<string, string>();
const makeClient = () => shared; // BUG
const get = (c: Map<string, string>, k: string) => c.get(k) ?? "miss";

const t1 = makeClient();
t1.set("user", "ada");
console.log(get(t1, "user") === "ada" ? "PASS" : "FAIL");

const t2 = makeClient();
console.log(get(t2, "user") === "miss" ? "PASS" : "FAIL");
```

```text expect id=client
PASS
PASS
```

```ts solution id=client
const makeClient = () => new Map<string, string>();
const get = (c: Map<string, string>, k: string) => c.get(k) ?? "miss";

const t1 = makeClient();
t1.set("user", "ada");
console.log(get(t1, "user") === "ada" ? "PASS" : "FAIL");

const t2 = makeClient();
console.log(get(t2, "user") === "miss" ? "PASS" : "FAIL");
```

## Interview check

**Q: Should you test custom hooks directly?**
> If they are reusable library-like units, yes, with `renderHook`. If used by one component, test through that component.

**Q: Why build a new QueryClient per test?**
> Caches otherwise leak data between tests and cause order-dependent results. Set `retry: false` too, or error states wait on backoff.

**Q: How do you test a Redux component?**
> With a real store built per test by `configureStore` and preloaded state, not a mocked store. Reducers and selectors get plain unit tests.

**Q: How do you test a router-dependent component?**
> A memory router in the wrapper with the initial entry, then assert on the UI, rather than mocking `useNavigate`.

**Q: How do you test an error boundary?**
> Render a child that throws, assert the fallback text, and suppress the expected `console.error` in that test only.
