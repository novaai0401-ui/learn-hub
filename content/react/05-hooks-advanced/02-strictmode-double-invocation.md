---
title: StrictMode and double invocation
description: What StrictMode does in development, why effects mount-unmount-mount, and how to make code resilient to it.
minutes: 11
objectives:
  - List what StrictMode double-invokes and why
  - Write effects whose cleanup makes double mounting harmless
  - Distinguish a genuine bug from StrictMode noise
---

## Explain it like I'm 10

StrictMode is a development helper. It deliberately runs some things twice, including mounting, unmounting and mounting components again, to expose code that is not safe to repeat. None of this happens in the production build.

Think of a fire drill. The school practises leaving the building to make sure everyone knows the way. If someone gets lost in a drill, it is better to find out now than in a real fire.

Example: an effect subscribes to a chat room but has no cleanup. In StrictMode it subscribes twice and you see duplicate messages. Adding a cleanup that unsubscribes fixes it, and also fixes real bugs that would appear when users navigate away and back.

**Words to know**
- **StrictMode**: a wrapper that adds extra development checks.
- **Double invocation**: calling render functions or effects twice on purpose.
- **Mount / unmount**: a component appearing on or being removed from the screen.
- **Idempotent**: safe to run more than once with the same result.
- **Cleanup**: code that undoes an effect.

## What it does (development only)

```tsx
<StrictMode><App /></StrictMode>
```

- Calls component bodies, `useState`/`useMemo`/`useReducer` initialisers and reducers, and class constructors/render **twice**, discarding one result. Detects impure render.
- Runs every effect **setup, cleanup, setup** on mount (React 18+). Detects missing cleanup. React 19 does the same for callback refs.
- Warns about deprecated APIs (legacy context, string refs, `findDOMNode`).

Nothing is doubled in production builds. React 19 reuses the memoised result from the first render during the second call of `useMemo`/`useCallback`.

## Why effects run twice

Future features (Activity/offscreen, Fast Refresh, back-forward restoration) unmount and remount components while preserving state. An effect that only works if mounted exactly once will break there. StrictMode simulates it now.

```ts run
type Effect = () => (() => void) | void;
function strictMount(effect: Effect, log: string[]) {
  const c1 = effect(); log.push("[strict] simulated unmount"); c1?.();
  return effect();
}
// A subscription with correct cleanup: net one connection
let open = 0;
const logA: string[] = [];
strictMount(() => { open++; logA.push(`connect (open=${open})`); return () => { open--; logA.push(`disconnect (open=${open})`); }; }, logA);
console.log(logA.join("\n"), "\nfinal open connections:", open);

// Missing cleanup: two listeners leak
let listeners = 0;
strictMount(() => { listeners++; }, []);
console.log("listeners without cleanup:", listeners);
```

## Typical "it fetches twice" question

In development the effect fetches twice. That is expected. Fixes are about correctness, not about suppressing it:
- Abort or ignore the first request in cleanup (previous lesson).
- Better, use a cache (React Query, RTK Query, framework loader), which dedupes.
- Do **not** add a `didRun` ref to skip the second call; that hides real bugs and fails with Activity.

For truly once-per-app work (analytics init, reading a token), put it at module level or in the app entry, outside components.

## Exercise: make the effect StrictMode-safe

This effect adds a window listener (modelled) and never removes it, so the strict mount leaves two. Return a cleanup.

```ts exercise id=strict-cleanup
const listeners = new Set<() => void>();
const win = { add: (f: () => void) => listeners.add(f), remove: (f: () => void) => listeners.delete(f) };
function effect() {
  const onResize = () => {};
  win.add(onResize);
  // TODO: return a cleanup
}
const c1 = effect(); (c1 as any)?.();   // strict: setup, cleanup
effect();                              // setup again
console.log("listeners:", listeners.size);
```

```text expect id=strict-cleanup
listeners: 1
```

```ts solution id=strict-cleanup
const listeners = new Set<() => void>();
const win = { add: (f: () => void) => listeners.add(f), remove: (f: () => void) => listeners.delete(f) };
function effect() {
  const onResize = () => {};
  win.add(onResize);
  return () => { win.remove(onResize); };
}
const c1 = effect(); (c1 as any)?.();
effect();
console.log("listeners:", listeners.size);
```

## Exercise: an impure reducer

StrictMode calls reducers twice. This reducer pushes into the existing array, so the double call adds the item twice. Make it pure.

```ts exercise id=impure-reducer
type S = { items: string[] };
function reducer(s: S, a: { type: "add"; item: string }): S {
  s.items.push(a.item);           // TODO: no mutation
  return { ...s };
}
const start: S = { items: [] };
reducer(start, { type: "add", item: "x" });      // StrictMode's discarded call
const result = reducer(start, { type: "add", item: "x" });
console.log(JSON.stringify(result.items), JSON.stringify(start.items));
```

```text expect id=impure-reducer
["x"] []
```

```ts solution id=impure-reducer
type S = { items: string[] };
function reducer(s: S, a: { type: "add"; item: string }): S {
  return { ...s, items: [...s.items, a.item] };
}
const start: S = { items: [] };
reducer(start, { type: "add", item: "x" });
const result = reducer(start, { type: "add", item: "x" });
console.log(JSON.stringify(result.items), JSON.stringify(start.items));
```

## Interview check

**Q: Why does my effect run twice in development?**
> StrictMode (React 18+) mounts, unmounts and remounts each component to verify the effect's cleanup undoes its setup. Production runs it once.

**Q: How should you fix a double fetch in StrictMode?**
> Make it correct under remount: abort/ignore in cleanup or use a deduping cache. Do not suppress with a ref flag.

**Q: What is double-invoked during render?**
> Component bodies, state initialisers, `useMemo` callbacks and reducers, so impure logic (mutation, randomness used as identity, external writes) shows up as inconsistent results.

**Q: Does StrictMode affect production?**
> No. All checks are development-only.

**Q: Why does React want effects to tolerate remounting?**
> Features such as `<Activity>` and Fast Refresh destroy and recreate effects while keeping state, so effects must be reversible.
