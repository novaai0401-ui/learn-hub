---
title: Custom hooks, useDebounce and useFetch with abort
description: Extracting stateful logic into hooks, a debounce built on effects, and a fetch hook that cancels stale requests.
minutes: 15
objectives:
  - Write custom hooks that compose built-in hooks
  - Implement useDebounce with effect cleanup
  - Implement useFetch that aborts or ignores stale responses
---

## Explain it like I'm 10

A custom hook is your own function, named starting with "use", that combines built-in hooks so several components can reuse the same logic. This lesson builds one that waits until a value stops changing, and one that fetches data and cancels old requests when a newer one starts.

Think of a recipe you write once and share with friends. Each friend cooks their own copy in their own kitchen; they do not share the same pot.

Example: typing "c", "ca", "cat" quickly. useDebounce waits until you pause and gives "cat". useFetch then requests "cat" and cancels any older request, so a slow "ca" reply cannot overwrite the "cat" results.

**Words to know**
- **Custom hook**: a reusable function that calls other hooks.
- **Debounce**: wait for changes to stop for a set time before acting.
- **AbortController**: a tool to cancel a fetch.
- **Race condition**: a bug where an older, slower result arrives after a newer one.
- **Separate state per caller**: each component using a hook gets its own copy of the state.

## What a custom hook is

A function whose name starts with `use` and that calls other hooks. It shares **logic**, not state: each component calling `useOnline()` gets its own state. The `use` prefix lets the linter apply the rules of hooks.

## useDebounce

```tsx
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);          // a new value cancels the pending timer
  }, [value, delay]);
  return debounced;
}

// usage
const [q, setQ] = useState("");
const dq = useDebounce(q, 300);
useEffect(() => { if (dq) search(dq); }, [dq]);
```

Model with a virtual clock (deterministic, no real timers):

```ts run
let now = 0;
const timers: Array<{ at: number; fn: () => void; id: number }> = [];
let nextId = 1;
const setTimeoutV = (fn: () => void, ms: number) => { const id = nextId++; timers.push({ at: now + ms, fn, id }); return id; };
const clearTimeoutV = (id: number) => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); };
function advance(ms: number) {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift(); now = t.at; t.fn();
  }
  now = end;
}

// useDebounce reduced to its effect: each new value cleans up the previous timer
let cleanup: (() => void) | undefined;
const fired: string[] = [];
function onValue(v: string, delay = 300) {
  cleanup?.();
  const id = setTimeoutV(() => fired.push(`${v}@${now}`), delay);
  cleanup = () => clearTimeoutV(id);
}
for (const [t, v] of [[0, "r"], [100, "re"], [200, "rea"], [700, "reac"], [800, "react"]] as const) {
  advance(t - now); onValue(v);
}
advance(1000);
console.log(fired.join(", "));
```

Debounce vs throttle: debounce waits for a pause (search box); throttle runs at most once per interval (scroll handlers). React 18's `useDeferredValue` is a third option that needs no fixed delay (module 06).

## useFetch with abort

The bug interviewers look for: typing "re" then "react", the response for "re" arrives **after** "react" and overwrites it. Fix with `AbortController` (cancels the request) or an `ignore` flag (drops the result). Cleanup runs before the next effect, so either works.

```tsx
export function useFetch<T>(url: string | null) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: !!url });
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    setState(s => ({ ...s, loading: true }));
    fetch(url, { signal: ctrl.signal })
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() as Promise<T>; })
      .then(data => setState({ data, loading: false }))
      .catch(err => { if (err.name !== "AbortError") setState({ error: err, loading: false }); });
    return () => ctrl.abort();
  }, [url]);
  return state;
}
```

In production prefer a server-state library (React Query, RTK Query, SWR) or framework loaders: they add caching, dedupe, retries and revalidation. A hand-written `useFetch` is an interview exercise.

## Exercise: race-safe fetching

`fakeFetch` resolves "re" slowly and "react" quickly. The effect model below sets state from every response, so the final state is wrong. Add an `ignore` flag set by the cleanup so stale responses are dropped.

```ts exercise id=race-fetch
const delays: Record<string, number> = { re: 30, react: 5 };
const fakeFetch = (q: string) => new Promise<string>(r => setTimeout(() => r(`results for ${q}`), delays[q]));

let shown = "";
const inflight: Promise<void>[] = [];   // lets the cell await its own requests
let cleanup: (() => void) | undefined;
function effect(q: string) {
  cleanup?.();
  inflight.push(fakeFetch(q).then(res => { shown = res; }));   // TODO: ignore if superseded
  cleanup = () => {};
}
effect("re");
effect("react");
await Promise.all(inflight);
console.log(shown);
```

```text expect id=race-fetch
results for react
```

```ts solution id=race-fetch
const delays: Record<string, number> = { re: 30, react: 5 };
const fakeFetch = (q: string) => new Promise<string>(r => setTimeout(() => r(`results for ${q}`), delays[q]));

let shown = "";
const inflight: Promise<void>[] = [];   // lets the cell await its own requests
let cleanup: (() => void) | undefined;
function effect(q: string) {
  cleanup?.();
  let ignore = false;
  inflight.push(fakeFetch(q).then(res => { if (!ignore) shown = res; }));
  cleanup = () => { ignore = true; };
}
effect("re");
effect("react");
await Promise.all(inflight);
console.log(shown);
```

## Exercise: useToggle

Write a custom hook `useToggle(initial)` using the provided `useState`, returning `[value, toggle]` where `toggle()` flips the value via the updater form.

```ts exercise id=use-toggle
let slot: unknown; let has = false;
function useState<T>(init: T): [T, (u: (p: T) => T) => void] {
  if (!has) { slot = init; has = true; }
  return [slot as T, (u) => { slot = u(slot as T); }];
}
function useToggle(initial: boolean): [boolean, () => void] {
  // TODO
  return [initial, () => {}];
}
let [v, toggle] = useToggle(false);
toggle(); [v] = useToggle(false); console.log(v);
toggle(); [v] = useToggle(false); console.log(v);
```

```text expect id=use-toggle
true
false
```

```ts solution id=use-toggle
let slot: unknown; let has = false;
function useState<T>(init: T): [T, (u: (p: T) => T) => void] {
  if (!has) { slot = init; has = true; }
  return [slot as T, (u) => { slot = u(slot as T); }];
}
function useToggle(initial: boolean): [boolean, () => void] {
  const [value, setValue] = useState(initial);
  return [value, () => setValue(v => !v)];
}
let [v, toggle] = useToggle(false);
toggle(); [v] = useToggle(false); console.log(v);
toggle(); [v] = useToggle(false); console.log(v);
```

## Interview check

**Q: Do two components using the same custom hook share state?**
> No. A custom hook is a function call; each component gets its own hook slots. Share state with context or a store.

**Q: How do you prevent a race condition in a fetch effect?**
> In cleanup, abort the request with `AbortController` or set an `ignore` flag, so a response for an outdated input never sets state. Better, use a library that keys requests by input.

**Q: Why must custom hooks start with `use`?**
> So the linter (and the React Compiler) can enforce the rules of hooks inside them and at their call sites.

**Q: Debounce, throttle or useDeferredValue for a search box?**
> Debounce if each change triggers a network request (fewer calls). `useDeferredValue` if the cost is local rendering (it adapts to device speed and is interruptible). Throttle for continuous events like scroll.

**Q: What should a reusable useFetch return?**
> Data, error and status (or a discriminated union), plus a refetch function; it should handle abort on unmount and input change, non-2xx responses and JSON errors.
