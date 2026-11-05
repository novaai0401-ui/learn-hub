---
title: useMemo, useCallback and React.memo
description: What memoisation actually caches, the cases where it helps, the cases where it is pure overhead, and how the React Compiler changes the picture.
minutes: 14
objectives:
  - Implement useMemo/useCallback in the hooks runtime
  - Identify the three situations where memoisation pays off
  - Explain why memo fails with inline objects and children
---

## Explain it like I'm 10

Memoisation means remembering a result so you do not redo work. useMemo remembers a calculated value, useCallback remembers a function, and React.memo lets a component skip re-rendering when its props have not changed. They help only in certain cases, and add cost when used everywhere.

Think of a student who writes the answer to a long sum on a sticky note. If the question is the same next time, they read the note. If the question changes, they must work it out again. Checking the note also takes a moment, so it is not worth it for 2 plus 2.

Example: filtering 10,000 products only when the search text changes is a good use. Wrapping a simple "a plus b" is pure overhead.

**Words to know**
- **Memoisation**: caching a result based on inputs.
- **useMemo**: caches a computed value until dependencies change.
- **useCallback**: caches a function's identity until dependencies change.
- **React.memo**: skips re-render when props are shallowly equal.
- **Referential equality**: two values being the very same object.
- **React Compiler**: a build tool that adds memoisation automatically.

## What they are

```tsx
const sorted = useMemo(() => rows.toSorted(byDate), [rows]);   // cache a value
const onSelect = useCallback((id: string) => select(id), [select]); // cache a function identity
const Row = memo(function Row({ item, onSelect }: RowProps) { ... }); // skip render if props shallow-equal
```

`useCallback(fn, deps)` is exactly `useMemo(() => fn, deps)`.

## A model

```ts run
const slots: Array<{ deps: unknown[]; value: unknown }> = [];
let cursor = 0;
let computeCount = 0;
function useMemo<T>(factory: () => T, deps: unknown[]): T {
  const i = cursor++;
  const prev = slots[i];
  if (prev && prev.deps.length === deps.length && deps.every((d, k) => Object.is(d, prev.deps[k]))) return prev.value as T;
  computeCount++;
  const value = factory();
  slots[i] = { deps, value };
  return value;
}
const useCallback = <F,>(fn: F, deps: unknown[]) => useMemo(() => fn, deps);

const rows = [3, 1, 2];
const handlers: unknown[] = [];
function Table(filter: string) {
  cursor = 0;
  const sorted = useMemo(() => rows.toSorted((a, b) => a - b), [rows]);
  const onClick = useCallback(() => filter, [filter]);
  handlers.push(onClick);
  return sorted;
}
Table("a"); Table("a"); Table("b");
console.log("computes:", computeCount, "| handler stable across 1->2:", handlers[0] === handlers[1], "| 2->3:", handlers[1] === handlers[2]);
```

(3 computes: the sort once, the callback for "a", and again when `filter` became "b".)

## When it helps

1. **Expensive calculation** whose inputs rarely change (measured, e.g. > 1 ms in the Profiler, filtering thousands of rows).
2. **Referential stability for a memoised child**: passing an object/function to a `memo` component; without stable identity, `memo` always fails.
3. **Referential stability for a dependency**: a value used in another hook's deps (`useEffect`, `useMemo`) or a context value.

When it does not help: cheap computations, props to non-memo children, values that change every render anyway. Each `useMemo` costs a deps comparison and memory.

## How memo is defeated

```tsx
const Chart = memo(ChartImpl);
<Chart options={{ animate: true }} />          // new object each render -> always re-renders
<Chart onHover={() => setX(1)} />              // new function each render
<Chart>{<Legend />}</Chart>                     // children is a new element each render
<Chart data={data.filter(f)} />                 // new array each render
```

```ts run
function shallowEqual(a: Record<string, unknown>, b: Record<string, unknown>) {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => Object.is(a[k], b[k]));
}
const stableOptions = { animate: true };
console.log("inline object:", shallowEqual({ options: { animate: true } }, { options: { animate: true } }));
console.log("hoisted object:", shallowEqual({ options: stableOptions }, { options: stableOptions }));
console.log("inline fn:", shallowEqual({ f: () => 1 }, { f: () => 1 }));
```

`memo(Comp, arePropsEqual)` accepts a custom comparator (return `true` to skip). Avoid deep comparisons there; they can cost more than the render.

## React Compiler

React Compiler 1.0 (stable, October 2025) is a Babel plugin (also wired into Vite, Next.js and Expo) that analyses components and hooks and **inserts memoisation automatically**, at a finer grain than you would by hand (individual JSX elements and values). It relies on code following the Rules of React (pure render, immutable props/state, hooks rules); code it cannot prove safe is skipped. With the compiler on, most manual `useMemo`/`useCallback`/`memo` becomes unnecessary, but you still need them as escape hatches (e.g. effect deps you want explicit), and you must still understand them for code review.

## Exercise: implement memo's comparison

Write `shouldRender(prev, next)` for a `memo` component: `true` when React must re-render (any prop differs by `Object.is`, or the key sets differ).

```ts exercise id=memo-compare
function shouldRender(prev: Record<string, unknown>, next: Record<string, unknown>): boolean {
  // TODO
  return true;
}
const onClick = () => {};
const style = { color: "red" };
console.log([
  shouldRender({ id: 1, onClick }, { id: 1, onClick }),
  shouldRender({ id: 1, onClick }, { id: 1, onClick: () => {} }),
  shouldRender({ style }, { style }),
  shouldRender({ a: 1 }, { a: 1, b: undefined }),
  shouldRender({ n: NaN }, { n: NaN }),
].join(" "));
```

```text expect id=memo-compare
false true false true false
```

```ts solution id=memo-compare
function shouldRender(prev: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const kp = Object.keys(prev), kn = Object.keys(next);
  if (kp.length !== kn.length) return true;
  return kn.some(k => !Object.prototype.hasOwnProperty.call(prev, k) || !Object.is(prev[k], next[k]));
}
const onClick = () => {};
const style = { color: "red" };
console.log([
  shouldRender({ id: 1, onClick }, { id: 1, onClick }),
  shouldRender({ id: 1, onClick }, { id: 1, onClick: () => {} }),
  shouldRender({ style }, { style }),
  shouldRender({ a: 1 }, { a: 1, b: undefined }),
  shouldRender({ n: NaN }, { n: NaN }),
].join(" "));
```

## Interview check

**Q: When should you use useCallback?**
> When the function's identity matters: passed to a `memo` child, used as a dependency of another hook, or provided through context. Otherwise it is overhead.

**Q: Does useMemo guarantee the value is cached?**
> No. The docs say React may discard the cache (e.g. for offscreen components in the future). Treat it as a performance hint, never for correctness.

**Q: Why might a `memo` component still re-render every time?**
> A prop gets a new identity each render: inline objects, arrays, functions or `children` JSX. Or it reads a context that changed, or its own state changed.

**Q: What does the React Compiler do?**
> At build time it memoises components, hooks' values and JSX automatically based on data-flow analysis, assuming the Rules of React. It made manual memoisation mostly unnecessary in 2025+ codebases that adopt it.

**Q: Is memoising everything a good default without the compiler?**
> Usually not. It adds comparison cost and code noise and is easily defeated. Profile, then memoise the hot paths, or adopt the compiler.
