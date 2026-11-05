---
title: What React is and why it exists
description: UI as a function of state, the declarative model, and the problem React was built to solve.
minutes: 10
objectives:
  - Explain UI = f(state) and why declarative beats imperative DOM code at scale
  - Name what React does and what it leaves to libraries and frameworks
  - Describe the render/commit split at a high level
---

## Explain it like I'm 10

React is a library for building what people see and click on in an app. Instead of telling the screen step by step what to change, you describe what the screen should look like for the current data, and React works out the changes for you.

Think of a scoreboard operator. Old style: "erase the 2, write a 3, move the arrow". React style: "the score is 3 to 1", and the operator makes the board match.

Example: you have a counter with count 0 and a button. Clicking sets count to 1. You never touch the screen yourself; React sees the new count and updates the number shown.

**Words to know**
- **UI (user interface)**: the parts of an app people see and use.
- **State**: data that can change over time, like the current count.
- **Declarative**: describing the result you want, not the steps.
- **Component**: a reusable piece of UI written as a function.
- **DOM**: the browser's tree of page elements, which React updates for you.

## The problem

Before React (2013), large UIs were mostly **imperative**: on every event you found DOM nodes and patched them (`$('#count').text(n)`). Every new feature added another path that could leave the DOM out of sync with the data. Two-way binding frameworks (Angular 1) fixed some of this but made data flow hard to trace.

React's idea: **describe what the UI should look like for a given state, and let the library work out the DOM operations.**

```text
          state  ──►  component(state)  ──►  element tree (plain objects)
                                                  │
                                        reconcile │ (diff with previous tree)
                                                  ▼
                                         minimal DOM mutations (commit)
```

```tsx
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(c => c + 1)}>Clicked {count} times</button>;
}
```

You never write "find the text node and change it". You change state; React re-runs the function and applies the difference.

## What React is, and is not

| React gives you | You pick separately |
|---|---|
| Components, JSX, hooks, reconciliation | Routing (React Router, Next.js, TanStack Router) |
| Renderers: `react-dom`, `react-native` | Data fetching/cache (React Query, RTK Query, SWR) |
| Concurrent rendering, Suspense, transitions | Global state (Redux Toolkit, Zustand, Jotai) |
| Server Components protocol (needs a framework) | Build tooling (Vite, Next.js, webpack + Babel/SWC) |

The `react` package is renderer-agnostic: it defines components and hooks. `react-dom` (or React Native) is the **renderer** that knows how to talk to a host platform. The reconciler in between is shared.

## The model in a few lines of TypeScript

React itself cannot run in these cells (no DOM, no imports), so the track uses faithful models. Here is the core loop: state goes in, a description comes out, and a commit step applies only the differences.

```ts run
type State = { count: number };
const view = (s: State) => ({ tag: "button", text: `Clicked ${s.count} times` });

let dom = { tag: "button", text: "" };       // pretend host node
let mutations = 0;
function commit(next: { tag: string; text: string }) {
  if (dom.text !== next.text) { dom.text = next.text; mutations++; }
}

let state: State = { count: 0 };
commit(view(state));
state = { count: 1 }; commit(view(state));
state = { count: 1 }; commit(view(state));   // same output: no DOM write
console.log(dom.text, "| DOM writes:", mutations);
```

Notice the third update writes nothing: the diff found no change. That is the whole value proposition, and it is also the source of every performance question later: **re-running components is cheap but not free**, and diffing large trees costs CPU.

## Exercise: make the view a pure function

`view` below reads a global `clicks` instead of its argument, so the same state can produce different output. Make it pure (use only `s`), so both calls print the same line.

```ts exercise id=pure-view
let clicks = 0;
type S = { count: number };
const view = (s: S) => `Count: ${clicks}`; // TODO: depend only on s
const s: S = { count: 3 };
console.log(view(s));
clicks = 99;
console.log(view(s));
```

```text expect id=pure-view
Count: 3
Count: 3
```

```ts solution id=pure-view
let clicks = 0;
type S = { count: number };
const view = (s: S) => `Count: ${s.count}`;
const s: S = { count: 3 };
console.log(view(s));
clicks = 99;
console.log(view(s));
```

## Interview check

**Q: What does "declarative" mean in React, concretely?**
> You return a description of the UI for the current props and state; React computes and applies the DOM changes. You do not write the transitions between UI states yourself.

**Q: Why must components be pure during render?**
> React may call them more than once, out of order, or throw a render away (StrictMode, concurrent rendering). Side effects in render would run an unpredictable number of times. Effects belong in event handlers or `useEffect`.

**Q: What is the difference between `react` and `react-dom`?**
> `react` holds the component and hook APIs and is platform-agnostic. `react-dom` is a renderer: it hosts the reconciler for the DOM, `createRoot`, portals, form actions and DOM-specific APIs.

**Q: Is the virtual DOM why React is fast?**
> Not exactly. Diffing is overhead compared with hand-written precise updates. The win is a simple programming model with good-enough performance, plus scheduling (batching, concurrent rendering) that avoids wasted work.

**Q: Is React a framework?**
> React calls itself a library. It has no router, data layer or build story. Frameworks such as Next.js, Remix/React Router v7 and Expo supply those and are now the recommended way to start a new app.
