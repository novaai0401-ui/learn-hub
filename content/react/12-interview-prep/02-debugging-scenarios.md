---
title: Debugging scenarios
description: Realistic bug reports from production React apps, the questions to ask, the root cause and the fix, with runnable reproductions.
minutes: 16
objectives:
  - Diagnose infinite loops, stale closures, lost state, memory leaks, hydration errors and slow renders
  - Explain the root cause in terms of the underlying mechanism
  - Propose a fix and a guard (lint, test, monitoring) so it does not recur
---

## Explain it like I'm 10

Interviewers often describe a real bug and ask how you would find and fix it. This lesson walks through common React bugs: endless update loops, old data showing after a change, text appearing in the wrong row, timers stuck on old values, memory leaks, server and browser output not matching, slow typing, broken hooks after upgrades, and components re-rendering too often.

Think of a doctor. They do not guess straight away; they ask questions, check symptoms, find the cause, then treat it.

Example: "My counter in setInterval stops at 1." The interval captured count as 0, so it keeps setting 0 plus 1. Fix: use setCount(c => c + 1).

**Words to know**
- **Root cause**: the real reason behind a bug, not just its symptom.
- **Infinite loop**: an update that triggers itself again and again.
- **Stale closure**: a callback holding an outdated value.
- **Hydration mismatch**: server HTML differs from the browser's first render.
- **Invalid hook call**: often two copies of React or hooks called outside components.
- **Reproduction**: a small example that shows the bug reliably.

## How to answer a debugging question

1. Reproduce and narrow: which interaction, which component, every time or intermittently?
2. Form a hypothesis from the mechanism (render causes, effect deps, keys, closures, hydration).
3. Verify with a tool: React DevTools (components, profiler, "why did this render"), Performance panel, network tab, console warnings.
4. Fix the cause, not the symptom; add a guard (lint rule, test, monitoring).

## Scenario 1: "Maximum update depth exceeded"

```tsx
function Filters({ options }: { options: string[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const defaults = options.filter(o => o.startsWith("*"));     // new array every render
  useEffect(() => { setSelected(defaults); }, [defaults]);      // runs every render -> setState -> render -> ...
}
```

Cause: an object/array dependency recreated every render, and the effect sets state. Fix: derive instead of syncing (`const selected = userSelection ?? defaults`), or depend on a primitive/memoised value. Guard: `react-hooks/exhaustive-deps` and the "you might not need an effect" review rule.

```ts run
// Reproduction: an effect whose dependency is a fresh array, and which sets state, never settles.
let renders = 0;
let prevDeps: unknown[] | undefined;
function renderOnce(): boolean {
  renders++;
  const defaults = ["*a"].slice();                     // new reference each render
  const deps = [defaults];
  const changed = !prevDeps || deps.some((d, i) => !Object.is(d, prevDeps![i]));
  prevDeps = deps;
  return changed;                                      // effect runs and calls setState -> another render
}
while (renderOnce() && renders < 50) { /* React would throw after its nested update limit (50) */ }
console.log("renders before bail:", renders);
```

## Scenario 2: "The chat shows messages from the previous room"

Effect subscribes to `roomId` without cleanup, or the async response for room A arrives after switching to room B. Fix: cleanup unsubscribes / aborts / sets `ignore`. Guard: StrictMode surfaces missing cleanup in development.

## Scenario 3: "Typing in the second row's input shows text from the deleted row"

Index keys on a deletable list. Fix: stable ids. Guard: lint rule `react/no-array-index-key`.

## Scenario 4: "Counter in setInterval stops at 1"

Stale closure over `count` with `[]` deps. Fix: updater form or `useEffectEvent`.

## Scenario 5: "Memory leak warning / state update after unmount; memory grows on navigation"

Subscriptions, intervals, observers, or event listeners not cleaned up; large closures held by global listeners; caches without eviction. Fix: cleanup functions, `AbortController`, bounded caches. Verify with heap snapshots (Detached DOM nodes). (React 18 removed the "setState on unmounted component" warning because it was mostly false positives, so do not rely on it.)

## Scenario 6: "Hydration failed because the server rendered HTML didn't match the client"

Causes: `Date.now()`/`Math.random()` during render, `typeof window` branches, locale/timezone formatting differences, invalid HTML nesting (`<div>` inside `<p>`), browser extensions modifying the DOM. Fixes: render stable values on the server and update in an effect (`useSyncExternalStore` with `getServerSnapshot`), `useId` for ids, fix nesting, `suppressHydrationWarning` only for unavoidable single-node text like timestamps.

```ts run
// Model: hydration compares the server HTML with the first client render.
function App(env: { isServer: boolean; now: number }) {
  const label = env.isServer ? "Loading clock" : `Time ${env.now}`;   // BUG: branches on environment
  return `<p>${label}</p>`;
}
function AppFixed(env: { isServer: boolean; now: number }, mounted: boolean) {
  return `<p>${mounted ? `Time ${env.now}` : "Loading clock"}</p>`;   // same first render on both sides
}
const server = App({ isServer: true, now: 1 });
const client = App({ isServer: false, now: 2 });
console.log("buggy matches:", server === client);
const server2 = AppFixed({ isServer: true, now: 1 }, false);
const firstClient = AppFixed({ isServer: false, now: 2 }, false);
const afterEffect = AppFixed({ isServer: false, now: 2 }, true);
console.log("fixed matches:", server2 === firstClient, "| then updates to:", afterEffect);
```

## Scenario 7: "The list page is janky when typing in the search box"

Profiler shows the whole page re-rendering on each keystroke: state too high, unstable props into memo rows, a selector returning a new array, or a context value recreated. Fixes in order: move state down, memoised selector, stable callbacks, `useDeferredValue` for the list, virtualization.

## Scenario 8: "After upgrading, `Invalid hook call`"

Two copies of React (a linked package, micro-frontend without a singleton share, mismatched `react`/`react-dom` versions), or a hook called outside a component. Check `npm ls react`, dedupe, peer dependencies, Module Federation `singleton: true`.

## Scenario 9: "useSelector component re-renders on every dispatch"

Selector returns `s.items.filter(...)` or `{ a, b }`. Fix: `createSelector`, multiple selectors, or `shallowEqual`. Verify with React DevTools highlight updates.

## Exercise: diagnose from symptoms

Map each symptom to a root-cause code: `deps` (unstable dependency), `stale` (stale closure), `keys` (index keys), `hydration` (server/client mismatch), `copies` (duplicate React). The check prints the score.

```ts exercise id=diagnose
const answers: Record<string, string> = {
  "Effect runs on every render and the network tab shows a request loop": "stale",
  "Interval logs the same value forever": "deps",
  "Deleting the first row moves its checkbox state to the next row": "hydration",
  "Console says server HTML did not match; a date flickers on load": "keys",
  "Invalid hook call after adding a component library via npm link": "deps",
};
const truth = ["deps", "stale", "keys", "hydration", "copies"];
console.log(`${Object.values(answers).filter((a, i) => a === truth[i]).length}/5`);
```

```text expect id=diagnose
5/5
```

```ts solution id=diagnose
const answers: Record<string, string> = {
  "Effect runs on every render and the network tab shows a request loop": "deps",
  "Interval logs the same value forever": "stale",
  "Deleting the first row moves its checkbox state to the next row": "keys",
  "Console says server HTML did not match; a date flickers on load": "hydration",
  "Invalid hook call after adding a component library via npm link": "copies",
};
const truth = ["deps", "stale", "keys", "hydration", "copies"];
console.log(`${Object.values(answers).filter((a, i) => a === truth[i]).length}/5`);
```

## Interview check

**Q: How do you debug an infinite render loop?**
> Find the state update that runs during render or in an effect whose dependencies change every render (unstable object/function, or the state it sets). Derive instead of syncing, stabilise or remove the dependency, or add a guard condition.

**Q: How do you find why a component re-renders?**
> React DevTools Profiler with "record why each component rendered", or temporarily `why-did-you-render`; then trace to state, props identity, context or a store selector.

**Q: What causes hydration mismatches and how do you fix them?**
> Non-deterministic or environment-dependent render output and invalid HTML nesting. Make the first client render identical to the server (defer client-only values to an effect or `useSyncExternalStore` with a server snapshot), use `useId`, fix markup.

**Q: What does "Invalid hook call" usually mean in a large codebase?**
> Duplicate React copies (linked packages, micro-frontends, version mismatch) or a hook called outside a component render.

**Q: How do you find a memory leak in a React SPA?**
> Navigate repeatedly, take heap snapshots, compare retained objects and detached DOM nodes, look at retainers (listeners, intervals, caches, closures), then add cleanup or eviction.
