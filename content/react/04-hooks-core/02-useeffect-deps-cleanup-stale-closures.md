---
title: useEffect, dependencies, cleanup and stale closures
description: Extend the hooks runtime with effects compared by Object.is, cleanup ordering, stale closure bugs and their fixes, and when not to use an effect.
minutes: 16
objectives:
  - Explain how React decides whether to re-run an effect
  - Order cleanups and effects correctly across renders and unmount
  - Diagnose and fix stale closures (updater, ref, useEffectEvent)
  - Recognise effects that should not exist
---

## Explain it like I'm 10

useEffect runs code after React has updated the page, for things outside rendering like timers, subscriptions or fetching. You list the values it depends on; it re-runs only when one changes. It can return a cleanup function that undoes the previous run. A stale closure is when the effect keeps using an old value.

Think of setting an alarm clock. When your wake-up time changes, you first switch off the old alarm (cleanup), then set the new one (effect).

Example: an effect with an empty dependency list starts a timer that calls setCount(count + 1) every second. The count goes to 1 and sticks there, because the timer captured count when it was 0, so it keeps setting 0 + 1. Using the updater form setCount(c => c + 1) fixes it, because React hands in the latest value.

**Words to know**
- **useEffect**: a hook for side effects after commit.
- **Dependency array**: the list of values that make the effect re-run when changed (compared with Object.is).
- **Cleanup**: the function returned by an effect, run before the next effect or unmount.
- **Stale closure**: a function reading an outdated captured value.
- **Side effect**: work that reaches outside rendering.

## The contract

```tsx
useEffect(() => {
  const id = setInterval(tick, 1000);    // synchronise with an external system
  return () => clearInterval(id);        // undo it
}, [tick]);                               // re-run when any dep changes (Object.is)
```

| deps | runs |
|---|---|
| omitted | after every commit |
| `[]` | after mount; cleanup on unmount |
| `[a, b]` | after mount and after any commit where `!Object.is(prev[i], next[i])` for some i |

Cleanup runs **before the next effect run** (with the old closure) and on unmount. Effects run after paint; use `useLayoutEffect` to run before paint.

## The runtime, now with effects

```ts run
type EffectHook = { deps?: unknown[]; cleanup?: (() => void) | void; create?: () => (() => void) | void; pending: boolean };
const hooks: EffectHook[] = [];
let cursor = 0;
const log: string[] = [];

function depsChanged(prev: unknown[] | undefined, next: unknown[] | undefined) {
  if (!prev || !next) return true;                       // no deps array: always
  if (prev.length !== next.length) return true;
  return next.some((d, i) => !Object.is(d, prev[i]));
}
function useEffect(create: () => (() => void) | void, deps?: unknown[]) {
  const i = cursor++;
  const old = hooks[i];
  if (!old) { hooks[i] = { deps, create, pending: true }; return; }
  if (depsChanged(old.deps, deps)) { old.deps = deps; old.create = create; old.pending = true; }
}
function commit() {
  for (const h of hooks) if (h.pending && h.cleanup) { h.cleanup(); h.cleanup = undefined; } // all cleanups first
  for (const h of hooks) if (h.pending) { h.cleanup = h.create!(); h.pending = false; }
}
function unmount() { for (const h of hooks) h.cleanup?.(); }

function Chat(roomId: string, theme: { dark: boolean }) {
  cursor = 0;
  useEffect(() => { log.push(`connect ${roomId}`); return () => log.push(`disconnect ${roomId}`); }, [roomId]);
  useEffect(() => { log.push(`theme effect`); }, [theme]);     // object dep: new identity each render
}
const theme = { dark: true };
Chat("general", theme); commit();
Chat("general", { dark: true }); commit();     // roomId same; theme is a new object -> re-runs
Chat("random", theme); commit();              // roomId changed: cleanup old, connect new
unmount();
console.log(log.join("\n"));
```

The second effect re-ran every time because `{ dark: true } !== { dark: true }`. Fixes: depend on primitives (`theme.dark`), create the object inside the effect, or memoise it (`useMemo`).

## Stale closures

An effect or callback captures the variables of the render that created it. If it outlives that render (interval, subscription, async callback) it keeps reading old values.

```tsx
function Timer() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setCount(count + 1), 1000);  // BUG: count is always 0, so it sticks at 1
    return () => clearInterval(id);
  }, []);                                                     // lint: missing dependency 'count'
}
```

Fixes, in order of preference:
1. **Updater form**: `setCount(c => c + 1)`; no dependency on `count`.
2. **Ref to latest value** when you need to read without re-subscribing: `latest.current = value` each render.
3. **`useEffectEvent`** (stable in React 19.2): a non-reactive function that always sees the latest props/state, called from inside an effect.

```tsx
const onTick = useEffectEvent(() => { log(count, step); }); // reads latest, not a dependency
useEffect(() => {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}, []);
```

```ts run
// Simulate three renders and an interval created on mount
const renders: Array<{ count: number }> = [];
let latest = { current: 0 };
let callbackFromMount: (() => string) | null = null;
for (const count of [0, 1, 2]) {
  latest.current = count;                         // ref updated each render
  if (!callbackFromMount) {
    callbackFromMount = () => `closure sees ${count}, ref sees ${latest.current}`;
  }
}
console.log(callbackFromMount!());
```

## You might not need an effect

| Instead of an effect that... | Do |
|---|---|
| computes derived data from props/state | compute during render (`useMemo` if expensive) |
| resets state when a prop changes | `key` on the component |
| reacts to a user event (POST on submit) | do it in the event handler |
| chains state updates (`setA` triggers effect that `setB`) | compute both in one handler |
| fetches data | a framework loader, React Query/RTK Query, or `use` with a cached promise; if you must, an effect with abort/ignore |

Effects are for **synchronising with external systems**: subscriptions, timers, DOM APIs, non-React widgets, analytics on display.

## Exercise: implement depsChanged

Implement React's dependency comparison and print the verdict for each case.

```ts exercise id=deps-changed
function depsChanged(prev: unknown[] | undefined, next: unknown[] | undefined): boolean {
  // TODO: no array -> true; otherwise compare positionally with Object.is
  return false;
}
const obj = { a: 1 };
const cases: Array<[unknown[] | undefined, unknown[] | undefined]> = [
  [undefined, undefined], [[], []], [[1, "x"], [1, "x"]], [[obj], [obj]], [[obj], [{ a: 1 }]], [[NaN], [NaN]], [[0], [-0]],
];
console.log(cases.map(([p, n]) => depsChanged(p, n)).join(" "));
```

```text expect id=deps-changed
true false false false true false true
```

```ts solution id=deps-changed
function depsChanged(prev: unknown[] | undefined, next: unknown[] | undefined): boolean {
  if (!prev || !next) return true;
  if (prev.length !== next.length) return true;
  return next.some((d, i) => !Object.is(d, prev[i]));
}
const obj = { a: 1 };
const cases: Array<[unknown[] | undefined, unknown[] | undefined]> = [
  [undefined, undefined], [[], []], [[1, "x"], [1, "x"]], [[obj], [obj]], [[obj], [{ a: 1 }]], [[NaN], [NaN]], [[0], [-0]],
];
console.log(cases.map(([p, n]) => depsChanged(p, n)).join(" "));
```

## Exercise: fix the stale interval

The fake interval below fires 3 times. It was set up once (empty deps) with `setCount(count + 1)`. Fix it so the final count is 3.

```ts exercise id=stale-interval
let state = 0;
const setCount = (u: number | ((c: number) => number)) => { state = typeof u === "function" ? u(state) : u; };
function mountEffect() {
  const count = state;                       // captured at mount
  return () => setCount(count + 1);          // TODO: avoid the stale value
}
const tick = mountEffect();
tick(); tick(); tick();
console.log("count:", state);
```

```text expect id=stale-interval
count: 3
```

```ts solution id=stale-interval
let state = 0;
const setCount = (u: number | ((c: number) => number)) => { state = typeof u === "function" ? u(state) : u; };
function mountEffect() {
  return () => setCount(c => c + 1);
}
const tick = mountEffect();
tick(); tick(); tick();
console.log("count:", state);
```

## Interview check

**Q: How does React decide to re-run an effect?**
> It compares each dependency with the previous render's using `Object.is`. Any difference (or no deps array) re-runs it, after running the previous cleanup.

**Q: When does the cleanup run?**
> Before the effect re-runs (with the previous render's values) and when the component unmounts. In development StrictMode it also runs once right after mount to test it.

**Q: What is a stale closure and how do you fix it?**
> A callback that keeps reading values from the render that created it. Fix with the updater form, by listing the dependency, by reading a ref, or with `useEffectEvent` (React 19.2).

**Q: Why does an object or function dependency make an effect run every render?**
> A new object/function is created each render, so `Object.is` is false. Depend on primitives, move creation into the effect, or memoise it.

**Q: Is it OK to omit dependencies to stop an infinite loop?**
> No. Lying about deps creates stale closures. Remove the reason for the dependency (updater form, move logic into the effect, `useEffectEvent`) instead.
