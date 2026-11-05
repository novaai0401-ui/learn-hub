---
title: "Coding task: implement useState, useEffect and a mini React"
description: Whiteboard-style implementations of useState with re-rendering, useEffect with deps and cleanup, useMemo and useRef, and a tiny renderer tying them together.
minutes: 16
objectives:
  - Implement a hooks runtime that supports multiple component instances
  - Schedule re-renders from setState and flush effects after render
  - Explain every design choice by reference to how React does it
---

## Explain it like I'm 10

An interview favourite: build your own small versions of useState, useEffect, useMemo and useRef, plus a tiny renderer. Doing so shows you understand that hooks are slots stored in order for each component, and that effects run after rendering when their inputs change.

Think of building a toy version of a clock to understand how gears turn. It is not a real watch, but you see why each gear must be in its place.

Example: your useState stores values in an array and uses an index that resets to 0 each render. Calling setCount(1) updates slot 0 and re-renders; the component reads 1.

**Words to know**
- **Hook slot**: the stored entry for one hook call.
- **Hook index**: the counter that matches hook calls to slots.
- **Dependencies**: inputs compared to decide whether an effect or memo re-runs.
- **Cleanup**: function from the previous effect run before the next one.
- **Renderer**: code that calls components and applies their output.

## The task

"Implement `useState` (and maybe `useEffect`) without React." Interviewers want: hooks stored per component instance, indexed by call order; setState that queues an update and schedules a re-render; effects that run after render with dependency comparison and cleanup.

## A complete mini runtime

```ts run
type Hook =
  | { kind: "state"; value: unknown }
  | { kind: "effect"; deps?: unknown[]; cleanup?: void | (() => void); pending?: () => void | (() => void) }
  | { kind: "memo"; deps: unknown[]; value: unknown }
  | { kind: "ref"; value: { current: unknown } };
type Instance = { name: string; hooks: Hook[]; render: (props: any) => string; props: any; output?: string; mounted: boolean };

let current: Instance | null = null;
let index = 0;
const dirty = new Set<Instance>();
let flushScheduled = false;
const log: string[] = [];

const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));

function useState<T>(initial: T | (() => T)): [T, (u: T | ((p: T) => T)) => void] {
  const inst = current!, i = index++;
  if (!inst.hooks[i]) inst.hooks[i] = { kind: "state", value: typeof initial === "function" ? (initial as () => T)() : initial };
  const hook = inst.hooks[i] as { kind: "state"; value: T };
  const set = (u: T | ((p: T) => T)) => {
    const next = typeof u === "function" ? (u as (p: T) => T)(hook.value) : u;
    if (Object.is(next, hook.value)) return;
    hook.value = next;
    dirty.add(inst);
    if (!flushScheduled) { flushScheduled = true; queueMicrotask(flush); }   // batch
  };
  return [hook.value, set];
}
function useEffect(fn: () => void | (() => void), deps?: unknown[]) {
  const inst = current!, i = index++;
  const old = inst.hooks[i] as Extract<Hook, { kind: "effect" }> | undefined;
  if (!old) inst.hooks[i] = { kind: "effect", deps, pending: fn };
  else if (changed(old.deps, deps)) { old.deps = deps; old.pending = fn; }
}
function useMemo<T>(fn: () => T, deps: unknown[]): T {
  const inst = current!, i = index++;
  const old = inst.hooks[i] as Extract<Hook, { kind: "memo" }> | undefined;
  if (old && !changed(old.deps, deps)) return old.value as T;
  const value = fn();
  inst.hooks[i] = { kind: "memo", deps, value };
  return value;
}
function useRef<T>(initial: T): { current: T } {
  const inst = current!, i = index++;
  if (!inst.hooks[i]) inst.hooks[i] = { kind: "ref", value: { current: initial } };
  return (inst.hooks[i] as { kind: "ref"; value: { current: T } }).value;
}

function render(inst: Instance) {
  current = inst; index = 0;
  inst.output = inst.render(inst.props);
  current = null;
  log.push(`render ${inst.name}: ${inst.output}`);
  for (const h of inst.hooks) if (h.kind === "effect" && h.pending) {          // commit: run effects
    if (typeof h.cleanup === "function") h.cleanup();
    h.cleanup = h.pending(); h.pending = undefined;
  }
  inst.mounted = true;
}
function flush() { flushScheduled = false; for (const inst of [...dirty]) { dirty.delete(inst); render(inst); } }
function unmount(inst: Instance) { for (const h of inst.hooks) if (h.kind === "effect" && typeof h.cleanup === "function") h.cleanup(); log.push(`unmount ${inst.name}`); }
const mount = (name: string, renderFn: Instance["render"], props: any = {}): Instance => { const inst = { name, hooks: [], render: renderFn, props, mounted: false }; render(inst); return inst; };

// ---- components ----
let api: Record<string, () => void> = {};
function Counter({ label }: { label: string }) {
  const [count, setCount] = useState(0);
  const renders = useRef(0); renders.current++;
  const doubled = useMemo(() => count * 2, [count]);
  useEffect(() => { log.push(`  effect ${label}: count=${count}`); return () => log.push(`  cleanup ${label}: count=${count}`); }, [count]);
  api[label] = () => { setCount(c => c + 1); setCount(c => c + 1); };
  return `${label}=${count} doubled=${doubled} renders=${renders.current}`;
}
const a = mount("A", Counter, { label: "A" });
const b = mount("B", Counter, { label: "B" });
api.A();                      // two updates, one batched render, B untouched
await Promise.resolve();
unmount(a);
console.log(log.join("\n"));
```

What to say while writing it:
- **Per-instance hook arrays** (React: a linked list on the fiber) and a global "currently rendering" pointer: why hooks only work during render.
- **Call-order indexing**: why the rules of hooks exist.
- **`Object.is` bail-out** and **batched flush** in a microtask (React: lanes and the scheduler).
- **Effects after render**, cleanup before re-run and on unmount (React: after paint for `useEffect`, before paint for `useLayoutEffect`).
- Simplifications: no reconciliation of children, no priorities, effects run synchronously after each component instead of after the whole commit.

## Exercise: implement useReducer on top of useState

Using a minimal `useState` provided below, implement `useReducer(reducer, initial)` returning `[state, dispatch]`, where `dispatch` applies the reducer to the latest state (use the updater form).

```ts exercise id=usereducer-impl
const slots: unknown[] = []; let idx = 0;
function useState<T>(init: T): [T, (u: (p: T) => T) => void] {
  const i = idx++;
  if (i >= slots.length) slots.push(init);
  return [slots[i] as T, (u) => { slots[i] = u(slots[i] as T); }];
}
function useReducer<S, A>(reducer: (s: S, a: A) => S, initial: S): [S, (a: A) => void] {
  // TODO
  return [initial, () => {}];
}
const reducer = (s: number, a: { type: "add"; n: number } | { type: "reset" }) => (a.type === "add" ? s + a.n : 0);
function App() { idx = 0; return useReducer(reducer, 10); }
let [state, dispatch] = App();
dispatch({ type: "add", n: 5 }); dispatch({ type: "add", n: 1 });
[state] = App(); console.log(state);
dispatch({ type: "reset" });
[state] = App(); console.log(state);
```

```text expect id=usereducer-impl
16
0
```

```ts solution id=usereducer-impl
const slots: unknown[] = []; let idx = 0;
function useState<T>(init: T): [T, (u: (p: T) => T) => void] {
  const i = idx++;
  if (i >= slots.length) slots.push(init);
  return [slots[i] as T, (u) => { slots[i] = u(slots[i] as T); }];
}
function useReducer<S, A>(reducer: (s: S, a: A) => S, initial: S): [S, (a: A) => void] {
  const [state, setState] = useState(initial);
  return [state, (a: A) => setState(s => reducer(s, a))];
}
const reducer = (s: number, a: { type: "add"; n: number } | { type: "reset" }) => (a.type === "add" ? s + a.n : 0);
function App() { idx = 0; return useReducer(reducer, 10); }
let [state, dispatch] = App();
dispatch({ type: "add", n: 5 }); dispatch({ type: "add", n: 1 });
[state] = App(); console.log(state);
dispatch({ type: "reset" });
[state] = App(); console.log(state);
```

## Exercise: usePrevious

Implement `usePrevious(value)` with the provided `useRef` and a post-render "effect" queue: it returns the value from the previous render (undefined on the first).

```ts exercise id=use-previous
const refs: { current: unknown }[] = []; let ri = 0;
const effects: Array<() => void> = [];
function useRef<T>(init: T): { current: T } { const i = ri++; if (!refs[i]) refs[i] = { current: init }; return refs[i] as { current: T }; }
function useEffect(fn: () => void) { effects.push(fn); }
function usePrevious<T>(value: T): T | undefined {
  // TODO: read the ref during render, update it in an effect
  return undefined;
}
function render(v: number) { ri = 0; const prev = usePrevious(v); effects.splice(0).forEach(f => f()); return `${v}/${prev}`; }
console.log([render(1), render(2), render(5)].join(" "));
```

```text expect id=use-previous
1/undefined 2/1 5/2
```

```ts solution id=use-previous
const refs: { current: unknown }[] = []; let ri = 0;
const effects: Array<() => void> = [];
function useRef<T>(init: T): { current: T } { const i = ri++; if (!refs[i]) refs[i] = { current: init }; return refs[i] as { current: T }; }
function useEffect(fn: () => void) { effects.push(fn); }
function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);
  const prev = ref.current;
  useEffect(() => { ref.current = value; });
  return prev;
}
function render(v: number) { ri = 0; const prev = usePrevious(v); effects.splice(0).forEach(f => f()); return `${v}/${prev}`; }
console.log([render(1), render(2), render(5)].join(" "));
```

## Interview check

**Q: Where does your `useState` get the right component's state?**
> From a module-level "currently rendering instance" pointer set by the renderer before calling the component, plus a hook index reset to 0 per render. React does the same with `currentlyRenderingFiber` and a hook cursor.

**Q: How does setState cause a re-render in your implementation?**
> It stores the new value (or queues the updater), marks the instance dirty and schedules a flush; the flush re-runs the component, which reads the updated hook.

**Q: Why run effects after rendering instead of during?**
> Render must be pure and may be discarded; effects need the committed output (DOM) and should not block producing it.

**Q: How would you add useLayoutEffect?**
> A second effect list flushed synchronously right after DOM mutations and before yielding to paint, while `useEffect` is flushed in a later task.

**Q: What does your implementation not do that React does?**
> Reconcile child trees and keys, prioritise and interrupt renders, double-buffer fibers, handle context, Suspense and error boundaries, and commit all effects for the whole tree in one pass.
