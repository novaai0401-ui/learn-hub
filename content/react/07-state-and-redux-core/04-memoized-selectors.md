---
title: Memoized selectors (reselect)
description: Why derived data needs memoisation, a working createSelector, cache size pitfalls, and per-component selector instances.
minutes: 13
objectives:
  - Implement createSelector with input selectors and a result function
  - Explain why a selector returning a new array re-renders every time
  - Fix cache-size-1 thrashing with per-component selectors or weakMap memoisation
---

## Explain it like I'm 10

A selector is a function that reads or calculates something from the store's state. If it builds a new list every time, components think the data changed and re-render, even when it did not. A memoised selector remembers its last inputs and result, and returns the same result if inputs have not changed.

Think of a librarian asked "list all red books". If no books changed since last time, she hands over the same list, instead of writing a fresh copy that looks identical.

Example: selectDoneTodos filters todos. Without memoisation it returns a new array each call, so a component re-renders on every action. With createSelector, it returns the same array until todos change.

**Words to know**
- **Selector**: a function from state to a value.
- **Derived data**: values calculated from state, like a filtered list.
- **createSelector (reselect)**: builds memoised selectors from input selectors and a result function.
- **Cache size**: how many previous results a selector remembers, often just one.
- **Per-component selector**: a separate selector instance per component to avoid cache thrashing.

## The problem

```tsx
const done = useSelector((s: RootState) => s.todos.filter(t => t.done));   // new array every dispatch -> re-render every dispatch
```

`useSelector` compares with `===`. A selector that derives data must return the **same reference** when its inputs did not change.

## createSelector

```ts
const selectTodos = (s: RootState) => s.todos;
const selectFilter = (s: RootState) => s.filter;
const selectVisible = createSelector([selectTodos, selectFilter], (todos, filter) => todos.filter(t => filter === "all" || t.done));
```

Input selectors run on every call (they should be cheap lookups). The result function runs only when an input changed by reference.

```ts run
function createSelector<S, I extends unknown[], R>(inputs: { [K in keyof I]: (s: S) => I[K] }, result: (...args: I) => R) {
  let lastArgs: I | undefined;
  let lastResult: R;
  let recomputations = 0;
  const selector = (state: S): R => {
    const args = inputs.map(fn => fn(state)) as I;
    if (lastArgs && args.every((a, i) => a === lastArgs![i])) return lastResult;
    recomputations++;
    lastArgs = args;
    lastResult = result(...args);
    return lastResult;
  };
  return Object.assign(selector, { recomputations: () => recomputations });
}

type Todo = { id: number; text: string; done: boolean };
type State = { todos: Todo[]; filter: "all" | "done"; theme: string };
const selectVisible = createSelector(
  [(s: State) => s.todos, (s: State) => s.filter] as const,
  (todos, filter) => todos.filter(t => filter === "all" || t.done),
);

let state: State = { todos: [{ id: 1, text: "a", done: true }, { id: 2, text: "b", done: false }], filter: "done", theme: "light" };
const r1 = selectVisible(state);
state = { ...state, theme: "dark" };                    // unrelated change
const r2 = selectVisible(state);
state = { ...state, todos: [...state.todos, { id: 3, text: "c", done: true }] };
const r3 = selectVisible(state);
console.log("r1===r2:", r1 === r2, "| r2===r3:", r2 === r3, "| length:", r3.length, "| recomputations:", selectVisible.recomputations());
```

Composition: selectors can be inputs to other selectors, so derived data forms a memoised graph.

## Cache size pitfalls

Classic reselect (v4) caches **one** argument set. Sharing one selector across list items with different arguments thrashes:

```tsx
const selectItemsByCategory = createSelector([s => s.items, (_s, cat: string) => cat], (items, cat) => items.filter(i => i.cat === cat));
// <List cat="a"/> and <List cat="b"/> alternate arguments -> recomputes every time
```

Fixes:
- Create a selector **per component instance**: `const select = useMemo(makeSelectByCategory, [])`.
- Reselect 5 (2023, shipped with RTK 2) defaults to `weakMapMemoize`, which caches by argument identity with effectively unbounded size; `lruMemoize` with `maxSize` is also available.
- Reselect 5 also runs dev-mode checks warning when input selectors return new references or when the result function just returns its input (identity function).

## Exercise: build a memoised total

Write `createTotal()` returning a selector over `state.cart` that sums `price * qty`, recomputing only when `state.cart` changes. Print the number of computations.

```ts exercise id=memo-total
type Line = { price: number; qty: number };
type S = { cart: Line[]; user: string };
let computations = 0;
function createTotal() {
  // TODO: memoise on state.cart identity
  return (s: S) => { computations++; return s.cart.reduce((sum, l) => sum + l.price * l.qty, 0); };
}
const selectTotal = createTotal();
let s: S = { cart: [{ price: 5, qty: 2 }, { price: 1, qty: 3 }], user: "a" };
selectTotal(s);
s = { ...s, user: "b" };
selectTotal(s);
s = { ...s, cart: [...s.cart, { price: 10, qty: 1 }] };
console.log(selectTotal(s), "computations:", computations);
```

```text expect id=memo-total
23 computations: 2
```

```ts solution id=memo-total
type Line = { price: number; qty: number };
type S = { cart: Line[]; user: string };
let computations = 0;
function createTotal() {
  let lastCart: Line[] | undefined;
  let last = 0;
  return (s: S) => {
    if (s.cart === lastCart) return last;
    lastCart = s.cart;
    computations++;
    last = s.cart.reduce((sum, l) => sum + l.price * l.qty, 0);
    return last;
  };
}
const selectTotal = createTotal();
let s: S = { cart: [{ price: 5, qty: 2 }, { price: 1, qty: 3 }], user: "a" };
selectTotal(s);
s = { ...s, user: "b" };
selectTotal(s);
s = { ...s, cart: [...s.cart, { price: 10, qty: 1 }] };
console.log(selectTotal(s), "computations:", computations);
```

## Interview check

**Q: Why do you need memoised selectors with useSelector?**
> `useSelector` re-renders when the result changes by `===`. Derived arrays/objects are new each call, causing re-renders on every dispatch; memoisation returns the cached reference until inputs change.

**Q: How does createSelector decide to recompute?**
> It runs the input selectors and compares their results with the previous ones by reference. Only if one differs does it call the result function.

**Q: What breaks memoisation?**
> Input selectors that create new values (`s => s.items.map(...)`), mutating state so references do not change when they should, and sharing one cache-size-1 selector across components with different arguments.

**Q: Should a primitive lookup like `s => s.user.name` be memoised?**
> No. It already returns a stable value; wrapping it adds overhead.

**Q: What changed in Reselect 5?**
> Default memoiser became `weakMapMemoize` (multi-entry cache keyed by argument identity), plus development checks for unstable input selectors and identity result functions.
