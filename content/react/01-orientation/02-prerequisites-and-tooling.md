---
title: Prerequisites, versions and tooling
description: The JavaScript you need, which React version this track targets, and how a React app is built and started.
minutes: 9
objectives:
  - List the JS features React code leans on
  - State the React version milestones (16.8, 18, 19, 19.2) and what each introduced
  - Describe the build pipeline from TSX to the browser
---

## Explain it like I'm 10

Before React, you need comfortable JavaScript: functions, arrays, objects, modules and promises. You also need to know which React version you are talking about, because features changed between versions. And your code goes through build tools before the browser runs it.

Think of learning to cook a dish. You need to know how to chop and measure first (JavaScript), which edition of the recipe book you are using (React version), and that the oven turns raw dough into bread (the build tool turns your code into something browsers run).

Example: you write a component in a .tsx file. A tool turns the HTML-like tags into plain JavaScript, bundles files together, and a dev server shows the result in your browser.

**Words to know**
- **TSX / JSX**: HTML-like syntax inside TypeScript or JavaScript.
- **Bundler**: a tool that combines and prepares code for the browser, like Vite or webpack.
- **Dev server**: a local server that rebuilds and reloads as you edit.
- **Version milestone**: a release that introduced key features, like React 18 or 19.

## JavaScript you must be fluent in

React is "just JavaScript", so most React bugs are JavaScript bugs: closures, reference equality, `this`-free functions, array methods, destructuring, spread, modules, promises and `async/await`. If any of those feel shaky, do the JavaScript track first, especially closures and the event loop.

The two ideas used on every page of this track:

```ts run
// 1. Reference equality: React compares props, deps and state with Object.is
console.log(Object.is({}, {}), Object.is(NaN, NaN), Object.is(0, -0));

// 2. Closures capture the variables of the render that created them
function render(count: number) {
  return () => `handler sees ${count}`;
}
const fromRender1 = render(1);
const fromRender2 = render(2);
console.log(fromRender1(), "|", fromRender2());
```

## Version milestones (be precise in interviews)

| Version | Date | What arrived |
|---|---|---|
| 16.0 | Sep 2017 | Fiber reconciler, error boundaries, portals, returning arrays/strings from render (`<Fragment>` and `<>` arrived in 16.2, Nov 2017) |
| 16.8 | Feb 2019 | Hooks |
| 17 | Oct 2020 | No new features; new JSX transform, event delegation on the root container instead of `document` |
| 18 | Mar 2022 | `createRoot`, concurrent rendering, automatic batching, `useTransition`, `useDeferredValue`, `useId`, `useSyncExternalStore`, Suspense on the server |
| 19 | Dec 2024 | Actions, `useActionState`, `useOptimistic`, `use`, `ref` as a prop, `<Context>` as provider, document metadata, stable Server Components |
| 19.2 | Oct 2025 | `<Activity>`, `useEffectEvent`, partial pre-rendering APIs |
| Compiler 1.0 | Oct 2025 | Stable React Compiler (automatic memoization) |

This track teaches React 19 and calls out where older code differs.

## From TSX to pixels

```text
App.tsx ──(TS strip + JSX transform: Babel / SWC / esbuild / oxc)──► App.js
       ──(bundler: Vite / webpack / Turbopack, code splitting)──► chunks
       ──(browser)──► createRoot(el).render(<App/>)  ──► DOM
```

```tsx
// main.tsx (client-only app, e.g. Vite)
import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode><App /></StrictMode>
);
```

```bash
npm create vite@latest my-app -- --template react-ts
npx create-next-app@latest my-app     # framework route
```

The framework route is covered in the [Next.js track](/learn/nextjs/01-orientation/01-why-nextjs), starting with [Pages vs App Router](/learn/nextjs/01-orientation/02-pages-vs-app-router).

The "new JSX transform" (React 17+) compiles `<div/>` to `_jsx("div", {})` imported from `react/jsx-runtime`, which is why you no longer `import React` in every file.

## Exercise: Object.is predictions

Fill in `answers` with the boolean result of each comparison, in order. React uses exactly these semantics for `useState` bail-outs and dependency arrays.

```ts exercise id=objectis
const a = { x: 1 };
const results = [Object.is(a, a), Object.is(a, { x: 1 }), Object.is([], []), Object.is("hi", "hi")];
const answers = [false, false, false, false]; // TODO
console.log(results.every((r, i) => r === answers[i]) ? "all correct" : "check again");
```

```text expect id=objectis
all correct
```

```ts solution id=objectis
const a = { x: 1 };
const results = [Object.is(a, a), Object.is(a, { x: 1 }), Object.is([], []), Object.is("hi", "hi")];
const answers = [true, false, false, true];
console.log(results.every((r, i) => r === answers[i]) ? "all correct" : "check again");
```

## Interview check

**Q: What changed in React 17's JSX transform?**
> JSX compiles to `jsx()`/`jsxs()` from `react/jsx-runtime` (auto-imported by the compiler) instead of `React.createElement`, so `React` need not be in scope and the output is slightly smaller.

**Q: What did React 17 change about events?**
> React attaches its delegated listeners to the root container rather than `document`, which made nesting multiple React versions (and micro-frontends) safer.

**Q: `ReactDOM.render` vs `createRoot`?**
> `ReactDOM.render` is the legacy root (removed in React 19). `createRoot` opts into the concurrent renderer, automatic batching and transitions.

**Q: Why do framework teams recommend Next.js or React Router over a bare SPA?**
> Routing, data loading, code splitting, SSR/SSG and Server Components are hard to wire correctly yourself; the React docs since 2023 recommend starting with a framework.

**Q: Which Object.is cases differ from `===`?**
> `Object.is(NaN, NaN)` is true and `Object.is(0, -0)` is false; otherwise it matches `===`.
