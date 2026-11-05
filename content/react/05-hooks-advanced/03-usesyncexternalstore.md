---
title: useSyncExternalStore and tearing
description: Subscribing to stores outside React safely under concurrent rendering, snapshot caching, selectors, and server snapshots.
minutes: 14
objectives:
  - Explain tearing and why concurrent rendering makes it possible
  - Implement a useSyncExternalStore model with subscribe and getSnapshot
  - Avoid the infinite-loop bug of uncached snapshots
---

## Explain it like I'm 10

Some data lives outside React, like a store library or the browser's online status. useSyncExternalStore is the safe way to read it. Because React can now pause in the middle of rendering, different parts of the screen could otherwise read different versions of the data and disagree; that is called tearing.

Think of a class reading the scoreboard during a match. If half the class looks before a goal and half after, their reports disagree. The hook makes sure everyone in one render looks at the same moment.

Example: a store holds count 1. During a paused render it changes to 2. Without the hook, one component shows 1 and another shows 2. With it, React notices and re-renders consistently.

**Words to know**
- **External store**: state kept outside React.
- **Subscribe**: register a callback to be told when the store changes.
- **Snapshot**: the current value read from the store; must return the same object if nothing changed.
- **Tearing**: different parts of the UI showing different versions of the same data.
- **Selector**: a function picking part of the store's state.
- **Server snapshot**: the value to use during server rendering.

## The problem: tearing

During a concurrent (yielding) render, an external mutable store can change between rendering component A and component B. A reads the old value, B the new: the UI shows two versions of the "same" data at once. This is **tearing**. React state cannot tear because React controls it; a plain global, Redux store or `window.innerWidth` can.

`useSyncExternalStore` (React 18) fixes it: React checks the snapshot again before commit and, if it changed, re-renders synchronously so everything shows one consistent value.

```tsx
const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot?);

function useOnline() {
  return useSyncExternalStore(
    cb => { addEventListener("online", cb); addEventListener("offline", cb); return () => { removeEventListener("online", cb); removeEventListener("offline", cb); }; },
    () => navigator.onLine,
    () => true,                     // server render and hydration
  );
}
```

React-Redux v8+, Zustand v4+ and many other libraries are built on it.

## Model

```ts run
function createStore<S>(initial: S) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(fn: (s: S) => S) { state = fn(state); listeners.forEach(l => l()); },
    subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
  };
}

// Model of a component using useSyncExternalStore with a selector
function mountComponent<S, T>(name: string, store: { getState: () => S; subscribe: (l: () => void) => () => unknown }, select: (s: S) => T, log: string[]) {
  let rendered = select(store.getState());
  log.push(`${name} render ${JSON.stringify(rendered)}`);
  const unsubscribe = store.subscribe(() => {
    const next = select(store.getState());
    if (Object.is(next, rendered)) return;         // snapshot unchanged: no render
    rendered = next;
    log.push(`${name} render ${JSON.stringify(next)}`);
  });
  return unsubscribe;
}

const store = createStore({ count: 0, user: "ada" });
const log: string[] = [];
mountComponent("Count", store, s => s.count, log);
const unsubUser = mountComponent("User", store, s => s.user, log);
store.setState(s => ({ ...s, count: s.count + 1 }));     // only Count re-renders
store.setState(s => ({ ...s, user: "grace" }));          // only User re-renders
unsubUser();
store.setState(s => ({ ...s, user: "linus" }));          // User unmounted
console.log(log.join("\n"));
```

Simplification: the real hook also re-reads `getSnapshot` during render and before commit to detect tearing, and forces a **synchronous** re-render (not a transition) when the store changes.

## The uncached snapshot bug

`getSnapshot` must return the **same value** when nothing changed. Returning a new object each call makes React think the store changed on every check, causing an infinite loop ("The result of getSnapshot should be cached").

```tsx
// BUG
useSyncExternalStore(store.subscribe, () => ({ count: store.getState().count }));
// FIX: return a primitive or a stored reference; or memoise derived objects (reselect, useSyncExternalStoreWithSelector)
useSyncExternalStore(store.subscribe, () => store.getState().count);
```

## Exercise: detect an unstable snapshot

`isStable(getSnapshot)` should call `getSnapshot` twice without any store change and return `true` only if both results are `Object.is`-equal. Report it for the two snapshot functions.

```ts exercise id=stable-snapshot
const state = { todos: [{ id: 1, done: true }, { id: 2, done: false }] };
const bad = () => state.todos.filter(t => t.done);
const good = () => state.todos;
function isStable(getSnapshot: () => unknown): boolean {
  // TODO
  return true;
}
console.log("bad:", isStable(bad), "good:", isStable(good));
```

```text expect id=stable-snapshot
bad: false good: true
```

```ts solution id=stable-snapshot
const state = { todos: [{ id: 1, done: true }, { id: 2, done: false }] };
const bad = () => state.todos.filter(t => t.done);
const good = () => state.todos;
function isStable(getSnapshot: () => unknown): boolean {
  return Object.is(getSnapshot(), getSnapshot());
}
console.log("bad:", isStable(bad), "good:", isStable(good));
```

## Exercise: memoise a derived snapshot

Write `memoSnapshot(getState, select)` returning a `getSnapshot` that recomputes `select` only when `getState()` returns a new reference, so filtered snapshots become stable.

```ts exercise id=memo-snapshot
type S = { todos: { id: number; done: boolean }[] };
let state: S = { todos: [{ id: 1, done: true }, { id: 2, done: false }] };
function memoSnapshot<T>(getState: () => S, select: (s: S) => T): () => T {
  // TODO: cache last input and last output
  return () => select(getState());
}
const getDone = memoSnapshot(() => state, s => s.todos.filter(t => t.done));
const a = getDone(), b = getDone();
state = { todos: [...state.todos, { id: 3, done: true }] };
const c = getDone();
console.log(a === b, b === c, c.length);
```

```text expect id=memo-snapshot
true false 2
```

```ts solution id=memo-snapshot
type S = { todos: { id: number; done: boolean }[] };
let state: S = { todos: [{ id: 1, done: true }, { id: 2, done: false }] };
function memoSnapshot<T>(getState: () => S, select: (s: S) => T): () => T {
  let lastIn: S | undefined;
  let lastOut: T;
  return () => {
    const s = getState();
    if (s !== lastIn) { lastIn = s; lastOut = select(s); }
    return lastOut;
  };
}
const getDone = memoSnapshot(() => state, s => s.todos.filter(t => t.done));
const a = getDone(), b = getDone();
state = { todos: [...state.todos, { id: 3, done: true }] };
const c = getDone();
console.log(a === b, b === c, c.length);
```

## Interview check

**Q: What is tearing?**
> Different parts of the UI showing different values of the same external data in one commit, possible when a concurrent render yields and the store mutates in between.

**Q: Why use `useSyncExternalStore` rather than `useState` + `useEffect` subscription?**
> The effect approach can tear under concurrent rendering and misses updates between render and subscription. `useSyncExternalStore` reads the snapshot consistently, re-checks before commit, and handles server snapshots for hydration.

**Q: What does `getServerSnapshot` do?**
> Supplies the value during server rendering and hydration, which must match on both sides; browser-only stores return a sensible default.

**Q: Why does an uncached `getSnapshot` loop?**
> React compares consecutive snapshots with `Object.is`. A fresh object each call always looks changed, so React keeps re-rendering.

**Q: What is the downside of `useSyncExternalStore`?**
> Store updates are always synchronous (they cannot be part of a transition), so a heavy store-driven re-render cannot be deferred the way React state can.
