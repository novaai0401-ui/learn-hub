---
title: Automatic batching
description: How React 18 batches updates from any source into one render, a scheduler model with microtask flushing, and flushSync.
minutes: 12
objectives:
  - Explain batching before and after React 18
  - Model a scheduler that coalesces updates into one render per task
  - Use flushSync when you must read the DOM after an update
---

## Explain it like I'm 10

Batching means grouping several state updates together so React re-renders once instead of many times. Since React 18, this happens for updates from any source, including timers and promises, not just click handlers. If you really need the screen updated immediately, flushSync forces it.

Think of a post office that collects letters all morning and sends one truck at noon, instead of sending a truck for every letter.

Example: inside a setTimeout you call setA(1) and setB(2). React 17 rendered twice; React 18 renders once with both changes.

**Words to know**
- **Batching**: combining multiple updates into one render.
- **Automatic batching**: React 18 behaviour that batches updates from all sources.
- **Scheduler**: the part of React that decides when to render.
- **Microtask**: a quick follow-up job that runs right after the current code.
- **flushSync**: forces pending updates to render and commit immediately.

## Before and after

| Update source | React 17 (`ReactDOM.render`) | React 18+ (`createRoot`) |
|---|---|---|
| React event handler | batched | batched |
| `setTimeout`, promise `.then`, native listener | **not** batched: one render per `setState` | batched |

```tsx
// React 18: one render, even inside a timeout or after await
setTimeout(() => { setCount(c => c + 1); setFlag(f => !f); }, 0);
async function onSave() { await api.save(); setSaving(false); setToast("Saved"); } // one render
```

Updates in the same task are coalesced. Discrete events (click, keydown) flush at the end of the event synchronously (SyncLane, in a microtask); other updates are scheduled by priority.

## A batching scheduler model

```ts run
type Comp = { name: string; state: Record<string, unknown>; queue: Array<[string, unknown]> };
const renders: string[] = [];
const dirty = new Set<Comp>();
let scheduled = false;

function setState(c: Comp, key: string, value: unknown) {
  c.queue.push([key, value]);
  dirty.add(c);
  if (!scheduled) { scheduled = true; queueMicrotask(flush); }   // one flush per task
}
function flush() {
  scheduled = false;
  for (const c of dirty) {
    for (const [k, v] of c.queue.splice(0)) c.state[k] = v;
    renders.push(`${c.name} ${JSON.stringify(c.state)}`);
  }
  dirty.clear();
}
function flushSync(fn: () => void) { fn(); flush(); }

const form: Comp = { name: "Form", state: { saving: true, toast: "" }, queue: [] };
// inside a timeout / after await: still one render in React 18
setState(form, "saving", false);
setState(form, "toast", "Saved");
await Promise.resolve();
console.log(renders.length, "render(s):", renders.join(" | "));

// flushSync forces a render now, e.g. to scroll to a newly added row
renders.length = 0;
flushSync(() => setState(form, "toast", "A"));
const afterFlushSync = renders.length;
setState(form, "toast", "B");
await Promise.resolve();
console.log("after flushSync:", afterFlushSync, "| total:", renders.length);
```

Simplification: React schedules by lane rather than one microtask for everything (transitions and default updates go through the Scheduler's macrotask queue), but "many setState calls in one task produce one render" is the observable behaviour.

## flushSync

```tsx
import { flushSync } from "react-dom";
function addRow(row: Row) {
  flushSync(() => setRows(r => [...r, row]));   // DOM updated synchronously here
  listRef.current!.lastElementChild!.scrollIntoView();
}
```

It is a de-optimisation: use it only when you must read the DOM right after an update, or integrate with third-party code that expects synchronous DOM.

## Exercise: count renders

Implement `batch` so that all `set` calls made inside `fn` produce exactly one `render()` call at the end (if anything changed). The check prints the render count for three cases.

```ts exercise id=batch-renders
let renders = 0;
let state = { a: 0, b: 0 };
let batching = false;
let pending: Array<Partial<typeof state>> = [];
const render = () => { renders++; };
function set(patch: Partial<typeof state>) {
  pending.push(patch);
  if (!batching) commit();
}
function commit() {
  if (!pending.length) return;
  state = Object.assign({}, state, ...pending);
  pending = [];
  render();
}
function batch(fn: () => void) {
  fn(); // TODO: suppress per-set commits, then commit once
}
batch(() => { set({ a: 1 }); set({ b: 2 }); set({ a: 3 }); });
console.log(renders, JSON.stringify(state));
batch(() => {});
console.log(renders);
set({ b: 9 });
console.log(renders);
```

```text expect id=batch-renders
1 {"a":3,"b":2}
1
2
```

```ts solution id=batch-renders
let renders = 0;
let state = { a: 0, b: 0 };
let batching = false;
let pending: Array<Partial<typeof state>> = [];
const render = () => { renders++; };
function set(patch: Partial<typeof state>) {
  pending.push(patch);
  if (!batching) commit();
}
function commit() {
  if (!pending.length) return;
  state = Object.assign({}, state, ...pending);
  pending = [];
  render();
}
function batch(fn: () => void) {
  batching = true;
  try { fn(); } finally { batching = false; }
  commit();
}
batch(() => { set({ a: 1 }); set({ b: 2 }); set({ a: 3 }); });
console.log(renders, JSON.stringify(state));
batch(() => {});
console.log(renders);
set({ b: 9 });
console.log(renders);
```

## Interview check

**Q: What is automatic batching?**
> With `createRoot` (React 18+), all state updates in the same task, from any source (events, timeouts, promises, native handlers), are combined into a single render.

**Q: Why was batching limited before React 18?**
> React 17 only batched inside its own event handler wrapper (`batchedUpdates`); code running later (timeouts, after `await`) was outside it, so each update rendered synchronously.

**Q: How do you opt out of batching?**
> Wrap the update in `flushSync` from `react-dom`, which renders and commits synchronously before returning.

**Q: After `setState` in a handler, can you read the new DOM on the next line?**
> No. The render happens after the handler. Use `flushSync`, or do the DOM work in an effect/layout effect.

**Q: Does batching change how many times effects run?**
> Yes, favourably: one commit means one round of effects for all the batched updates.
