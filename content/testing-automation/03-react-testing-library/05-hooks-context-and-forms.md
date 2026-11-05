---
title: Providers, hooks and custom render
description: Test wrappers, renderHook, reducers and when not to test a hook directly.
minutes: 11
objectives:
  - Build a custom render with providers
  - Use renderHook
  - Test error boundaries and portals
---

## Explain it like I'm 10

Many components need things around them to work, like a theme, a logged-in user, or a router. A custom render wraps them in those providers for tests. renderHook tests a hook on its own, though often it is better to test the component that uses it.

It is like testing a lamp. It needs a socket and a plug to work. Instead of wiring each lamp by hand, you build one test socket and plug every lamp into it.

Tiny example: a profile card reads the user from a context. A custom render wraps it with a provider giving the user "Asha", so the card shows "Hi Asha". A counter hook that steps by 2 is tested with renderHook: call increment inside act, then check the count is 2.

Words to know:
- Provider: a component that supplies shared values to children.
- Context: React's way to share values without passing them down by hand.
- Custom render: a render function that adds providers automatically.
- Hook: a reusable function for state and effects in React.
- renderHook: a helper to test a hook outside a component.
- Reducer: a function that computes new state from old state and an action.
- Portal: rendering an element outside its parent, like a modal.
- Error boundary: a component that catches rendering errors in its children.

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
