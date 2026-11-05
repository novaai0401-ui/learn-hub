---
title: Fiber, lanes and interruptible rendering
description: What a fiber is, double buffering, the work loop that yields to the browser, and priority lanes.
minutes: 14
objectives:
  - Describe a fiber node and the current/work-in-progress trees
  - Explain how the work loop yields and why that needs pure render
  - Explain lanes and how urgent updates interrupt transitions
---

## Explain it like I'm 10

Fiber is React's internal way of splitting rendering work into small pieces. Because work is split up, React can pause to let the browser handle a click or draw a frame, then continue. Lanes are priority labels, so urgent updates like typing go before less urgent ones like a big filtered list.

Think of doing homework in small chunks. After each question you check if someone is calling you for dinner (urgent). If so, you go, and finish the homework later.

Example: typing "a" into a search box updates the input straight away (urgent lane), while filtering 10,000 results happens in a lower lane and can be interrupted by the next keystroke.

**Words to know**
- **Fiber**: an internal object for one unit of work, roughly one component.
- **Double buffering**: keeping the current tree and building a work-in-progress tree, then swapping.
- **Work loop**: the loop that processes fibers one at a time.
- **Yielding**: pausing work to let the browser do other things.
- **Lane**: a priority bucket for updates.
- **Interruptible rendering**: rendering that can be paused or discarded.

## Why Fiber

The old "stack reconciler" (React 15 and earlier) rendered recursively; once started it could not stop, so a big update froze input. **Fiber** (React 16) re-implemented reconciliation as a loop over a linked data structure, so work can be split into units, paused, prioritised and resumed.

## A fiber

Each component instance or host node in the tree has a fiber object. Simplified fields:

```text
Fiber {
  tag            FunctionComponent | HostComponent | ...
  type, key      the element type and key
  stateNode      DOM node (host) or null
  child, sibling, return     tree links (first child, next sibling, parent)
  pendingProps, memoizedProps
  memoizedState  for function components: the head of the hook linked list
  updateQueue    effects / state updates
  flags          Placement | Update | Deletion | Passive ...
  lanes          pending priority bits
  alternate      the twin in the other tree
}
```

**Double buffering**: React keeps the `current` tree (what is on screen) and builds a `workInProgress` tree. Commit swaps the pointer. A discarded render just throws away the work-in-progress tree, which is why render must have no side effects.

## The work loop (model)

```ts run
type F = { name: string; child?: F; sibling?: F; ret?: F };
function link(name: string, kids: F[] = []): F {
  const f: F = { name };
  kids.forEach((k, i) => { k.ret = f; if (i === 0) f.child = k; else kids[i - 1].sibling = k; });
  return f;
}
const root = link("App", [link("Header"), link("Feed", [link("Post1"), link("Post2"), link("Post3")]), link("Footer")]);

const log: string[] = [];
let next: F | undefined = root;
function performUnit(f: F): F | undefined {
  log.push(`begin ${f.name}`);
  if (f.child) return f.child;
  let n: F | undefined = f;
  while (n) {
    log.push(`complete ${n.name}`);
    if (n.sibling) return n.sibling;
    n = n.ret;
  }
}
let slice = 0;
const budget = 4;                     // units per time slice (real React: ~5 ms)
while (next) {
  let done = 0;
  while (next && done < budget) { next = performUnit(next); done++; }
  if (next) log.push(`-- yield to browser after slice ${++slice} --`);
}
console.log(log.join("\n"));
```

Real React uses `shouldYield()` from its Scheduler package (a time check, about 5 ms per slice, driven by `MessageChannel`) instead of a unit count, and only yields in **concurrent** renders (transitions, deferred values, Suspense retries). Sync updates (e.g. a discrete click) are not sliced.

## Lanes

Every update gets a **lane** (a bit in a 31-bit mask). Lower bits are higher priority:

| Lane (simplified) | Source |
|---|---|
| SyncLane | discrete events: click, keydown, `flushSync` |
| InputContinuousLane | continuous events: mousemove, scroll |
| DefaultLane | updates outside events: timers, promise callbacks |
| TransitionLanes (several) | `startTransition`, `useTransition`, `useDeferredValue` |
| IdleLane, OffscreenLane | idle work, hidden `<Activity>` content |

When a higher-priority update arrives during a transition render, React **abandons** the in-progress work-in-progress tree, handles the urgent update, then restarts the transition.

```ts run
const SyncLane = 0b0001, DefaultLane = 0b0100, TransitionLane = 0b1000_0000;
let pending = 0;
const schedule = (lane: number, what: string) => { pending |= lane; console.log(`schedule ${what}`); };
const highestPriority = (lanes: number) => lanes & -lanes;   // lowest set bit
const name = (l: number) => ({ [SyncLane]: "Sync", [DefaultLane]: "Default", [TransitionLane]: "Transition" } as Record<number, string>)[l];

schedule(TransitionLane, "filter 10k rows (transition)");
schedule(SyncLane, "keystroke in input");
while (pending) {
  const lane = highestPriority(pending);
  console.log(`render ${name(lane)} lane`);
  pending &= ~lane;
}
```

## Exercise: pick the next lane

Implement `nextLanes(pending)` that returns the names of the lanes in the order React would process them (highest priority first).

```ts exercise id=next-lanes
const LANES: Record<string, number> = { Sync: 1, InputContinuous: 4, Default: 16, Transition1: 128, Idle: 1 << 28 };
function nextLanes(pending: number): string[] {
  // TODO: repeatedly take the lowest set bit
  return [];
}
console.log(nextLanes(LANES.Idle | LANES.Transition1 | LANES.Sync | LANES.Default).join(" > "));
```

```text expect id=next-lanes
Sync > Default > Transition1 > Idle
```

```ts solution id=next-lanes
const LANES: Record<string, number> = { Sync: 1, InputContinuous: 4, Default: 16, Transition1: 128, Idle: 1 << 28 };
function nextLanes(pending: number): string[] {
  const out: string[] = [];
  while (pending) {
    const lane = pending & -pending;
    out.push(Object.keys(LANES).find(k => LANES[k] === lane)!);
    pending &= ~lane;
  }
  return out;
}
console.log(nextLanes(LANES.Idle | LANES.Transition1 | LANES.Sync | LANES.Default).join(" > "));
```

## Interview check

**Q: What problem did Fiber solve?**
> Rendering was a non-interruptible recursion. Fiber turned it into an iterative loop over linked nodes so React can split work, yield to the browser, prioritise updates and discard stale work.

**Q: What is the `alternate` field?**
> The link between a fiber in the current tree and its counterpart in the work-in-progress tree (double buffering). Commit swaps which tree is current.

**Q: Is every render interruptible in React 18/19?**
> No. Only concurrent renders (transitions, deferred values, Suspense retries, hydration) yield. Default and sync updates render to completion.

**Q: What are lanes?**
> Bitmask priorities attached to updates. React picks the highest-priority pending lanes to render, can batch lanes together, and can interrupt a lower-priority render when a higher one arrives.

**Q: Why can concurrent rendering expose bugs in impure components?**
> Render may run several times or be discarded before commit, so side effects or mutation during render run unpredictably. StrictMode double rendering surfaces these early.
