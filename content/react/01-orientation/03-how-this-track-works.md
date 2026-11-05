---
title: How this track is organised
description: The module map, how runnable models stand in for React, and how to use them in interviews.
minutes: 8
objectives:
  - Navigate the twelve modules from fundamentals to interview prep
  - Understand which cells are real React (static) and which are models (runnable)
  - Use the models to explain mechanisms out loud
---

## Explain it like I'm 10

This lesson is a map of the track. Some code blocks are real React to read; others are small runnable models that copy how React works inside, so you can run them here and see exactly what happens.

Think of learning how a car works with a see-through toy engine. It is not the real car, but you can watch every part move.

Example: a tiny model shows hooks as a list. The first useState call gets slot 0, the second gets slot 1. If the order changes between renders, slot 0 gets the wrong value. That is why hooks must be called in the same order.

Where the picture stops working: the models are simplified; real React has more steps, so interview answers should mention the real names.

**Words to know**
- **Module**: one chapter of the track.
- **Runnable model**: small code that imitates a React mechanism.
- **Hook**: a function like useState that lets a component keep state.
- **Call order**: the sequence in which hooks are called during a render.

## Module map

```text
01 Orientation
02 Components & JSX ─► 03 Reconciliation & Fiber
04 Hooks in depth ─► 05 Custom hooks, StrictMode, external stores
06 Concurrent React & React 19 (Suspense, Actions, RSC, Compiler)
07 State & Redux core ─► 08 Redux Toolkit & server state
09 Performance & a11y   10 Testing & architecture
11 Interview coding tasks   12 Interview prep
```

## Two kinds of code blocks

- **`tsx` fences are real React.** They are what you would write at work and in an interview. They are not runnable here.
- **`ts run` cells are models.** The browser worker has no DOM and no imports, so we build small, faithful versions of React's mechanisms: a `createElement` and reconciler, a hooks runtime, a batching scheduler, Redux's `createStore`, Immer's `produce`, reselect's `createSelector`, a context propagation model and `useSyncExternalStore`. Each model says where it simplifies.

A senior interviewer rarely asks "what does useEffect do". They ask "why does this effect run twice" or "why does this component re-render". Being able to sketch the mechanism (hook list, dependency comparison, lane priority) is the differentiator.

## A taste: hooks are a list indexed by call order

```ts run
// Each component instance keeps an array of hook slots; calls are matched by position.
const slots: unknown[] = [];
let cursor = 0;
function useState<T>(init: T): [T, (v: T) => void] {
  const i = cursor++;
  if (slots.length <= i) slots.push(init);
  return [slots[i] as T, (v: T) => { slots[i] = v; }];
}
function Profile() {
  cursor = 0;
  const [name, setName] = useState("Ada");
  const [age] = useState(36);
  return { name, age, setName };
}
const r1 = Profile();
r1.setName("Grace");
const r2 = Profile();
console.log(r2.name, r2.age);
```

Module 04 grows this into a full runtime with effects and shows what breaks when a hook is called conditionally.

## Exercise: count the hook slots

`Widget` calls three hooks. Make `Widget` return the number of slots used after one render by reading `slots.length`.

```ts exercise id=count-slots
const slots: unknown[] = [];
let cursor = 0;
function useState<T>(init: T) { const i = cursor++; if (slots.length <= i) slots.push(init); return slots[i] as T; }
function Widget() {
  cursor = 0;
  useState(1); useState("a"); useState(true);
  return 0; // TODO: return slots.length
}
console.log("slots:", Widget());
```

```text expect id=count-slots
slots: 3
```

```ts solution id=count-slots
const slots: unknown[] = [];
let cursor = 0;
function useState<T>(init: T) { const i = cursor++; if (slots.length <= i) slots.push(init); return slots[i] as T; }
function Widget() {
  cursor = 0;
  useState(1); useState("a"); useState(true);
  return slots.length;
}
console.log("slots:", Widget());
```

## Interview check

**Q: Where does React store a function component's state?**
> On its fiber, as a linked list of hook objects (`memoizedState`). The function itself is stateless; each call reads hooks in order from the fiber.

**Q: Why do interviewers care about mechanisms rather than APIs?**
> Production bugs (stale closures, infinite effect loops, unnecessary renders, tearing) are explained by the mechanism, not the API docs.

**Q: What is a renderer?**
> The host-specific part (react-dom, react-native, react-three-fiber) that implements creating, updating and removing host nodes; the reconciler calls it during commit.

**Q: What is the smallest useful definition of a component?**
> A function from props (and hook state) to a React element tree, called by React, that must be pure during render.

**Q: How should you study this track for a senior loop?**
> Run each model, change it, and practise explaining the mechanism out loud; then do the coding tasks in module 11 under a timer.
