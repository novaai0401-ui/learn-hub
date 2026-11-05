---
title: Testing reducers, selectors and hook logic
description: Runnable unit tests for reducers, memoised selectors and state machines, table-driven tests, and what belongs in unit versus integration tests.
minutes: 12
objectives:
  - Write table-driven reducer tests including no-op reference checks
  - Test selector memoisation by counting recomputations
  - Decide what to unit test and what to cover with RTL integration tests
---

## Explain it like I'm 10

Much of an app's logic lives in plain functions like reducers and selectors. These are easy to test: give an input, check the output, no screen needed. The lesson shows how to write such tests, use a table of cases, and decide which things to test in small unit tests and which in bigger integration tests.

Think of testing a calculator's maths chip on its own before building it into the calculator. It is quick, and if a sum is wrong you know exactly where.

Example: a table of cases for a cart reducer: add 1 apple to an empty cart gives 1 apple; add another gives 2; remove one gives 1.

**Words to know**
- **Unit test**: tests one small piece in isolation.
- **Integration test**: tests several pieces working together.
- **Testing pyramid**: many unit tests, fewer integration tests, few end-to-end tests.
- **Table-driven test**: one test looping over a list of input and expected output pairs.
- **State machine**: a model with defined states and allowed transitions.

## The testing pyramid for React apps

| Layer | What | Tools |
|---|---|---|
| Unit | reducers, selectors, pure utilities, validation, hook logic extracted into pure functions | Vitest/Jest |
| Integration (most value) | a screen or feature rendered with real store/router, network mocked | RTL + MSW |
| End-to-end | critical journeys in a real browser against a real or staged backend | Playwright, Cypress |

Static checks (TypeScript, ESLint with react-hooks and jsx-a11y) catch a whole class of bugs before any test.

## Reducer tests

```ts
// todosSlice.test.ts (Vitest)
import reducer, { added, toggled } from "./todosSlice";
it.each([
  ["adds", [], added({ id: "1", text: "a" }), [{ id: "1", text: "a", done: false }]],
  ["toggles", [{ id: "1", text: "a", done: false }], toggled("1"), [{ id: "1", text: "a", done: true }]],
])("%s", (_name, before, action, after) => {
  expect(reducer(before, action)).toEqual(after);
});
```

Runnable version with the same structure:

```ts run
type Todo = { id: string; text: string; done: boolean };
type A = { type: "added"; payload: { id: string; text: string } } | { type: "toggled"; payload: string } | { type: "noop" };
function reducer(s: Todo[] = [], a: A): Todo[] {
  switch (a.type) {
    case "added": return [...s, { ...a.payload, done: false }];
    case "toggled": return s.some(t => t.id === a.payload) ? s.map(t => (t.id === a.payload ? { ...t, done: !t.done } : t)) : s;
    default: return s;
  }
}
const cases: Array<[string, Todo[], A, Todo[]]> = [
  ["adds", [], { type: "added", payload: { id: "1", text: "a" } }, [{ id: "1", text: "a", done: false }]],
  ["toggles", [{ id: "1", text: "a", done: false }], { type: "toggled", payload: "1" }, [{ id: "1", text: "a", done: true }]],
  ["unknown id is a no-op", [{ id: "1", text: "a", done: false }], { type: "toggled", payload: "9" }, [{ id: "1", text: "a", done: false }]],
];
for (const [name, before, action, after] of cases) {
  const out = reducer(before, action);
  const ok = JSON.stringify(out) === JSON.stringify(after);
  console.log(`${ok ? "✓" : "✗"} ${name}`);
}
const s: Todo[] = [{ id: "1", text: "a", done: false }];
console.log(`${reducer(s, { type: "noop" }) === s ? "✓" : "✗"} unknown action returns same reference`);
console.log(`${(() => { const before = JSON.stringify(s); reducer(s, { type: "toggled", payload: "1" }); return JSON.stringify(s) === before; })() ? "✓" : "✗"} does not mutate input`);
```

Test the **reference** behaviour too: a no-op must return the same state (or memoised UI breaks), and the input must not be mutated.

## Selector tests

```ts run
function createSelector<S, A, R>(input: (s: S) => A, fn: (a: A) => R) {
  let last: { a: A; r: R } | undefined; let count = 0;
  const sel = (s: S) => { const a = input(s); if (last && last.a === a) return last.r; count++; last = { a, r: fn(a) }; return last.r; };
  return Object.assign(sel, { recomputations: () => count });
}
type S = { items: { price: number }[]; theme: string };
const selectTotal = createSelector((s: S) => s.items, items => items.reduce((t, i) => t + i.price, 0));
const s1: S = { items: [{ price: 2 }, { price: 3 }], theme: "light" };
const results = [
  selectTotal(s1) === 5,
  selectTotal({ ...s1, theme: "dark" }) === 5 && selectTotal.recomputations() === 1,   // unrelated change: cached
  selectTotal({ ...s1, items: [...s1.items, { price: 5 }] }) === 10 && selectTotal.recomputations() === 2,
];
console.log(results.map((r, i) => `${r ? "✓" : "✗"} selector case ${i + 1}`).join("\n"));
```

## Exercise: test a state machine

A fetch status machine allows only these transitions: `idle -> loading`, `loading -> success | error`, `error -> loading`, `success -> loading`. Write `transition(state, event)` returning the next state (unchanged on invalid events), then the table-driven test prints all passes.

```ts exercise id=state-machine
type St = "idle" | "loading" | "success" | "error";
type Ev = "FETCH" | "RESOLVE" | "REJECT";
function transition(s: St, e: Ev): St {
  // TODO
  return s;
}
const table: Array<[St, Ev, St]> = [
  ["idle", "FETCH", "loading"], ["idle", "RESOLVE", "idle"], ["loading", "RESOLVE", "success"],
  ["loading", "REJECT", "error"], ["error", "FETCH", "loading"], ["success", "REJECT", "success"], ["loading", "FETCH", "loading"],
];
const passed = table.filter(([s, e, want]) => transition(s, e) === want).length;
console.log(`${passed}/${table.length}`);
```

```text expect id=state-machine
7/7
```

```ts solution id=state-machine
type St = "idle" | "loading" | "success" | "error";
type Ev = "FETCH" | "RESOLVE" | "REJECT";
const machine: Record<St, Partial<Record<Ev, St>>> = {
  idle: { FETCH: "loading" },
  loading: { RESOLVE: "success", REJECT: "error" },
  success: { FETCH: "loading" },
  error: { FETCH: "loading" },
};
function transition(s: St, e: Ev): St {
  return machine[s][e] ?? s;
}
const table: Array<[St, Ev, St]> = [
  ["idle", "FETCH", "loading"], ["idle", "RESOLVE", "idle"], ["loading", "RESOLVE", "success"],
  ["loading", "REJECT", "error"], ["error", "FETCH", "loading"], ["success", "REJECT", "success"], ["loading", "FETCH", "loading"],
];
const passed = table.filter(([s, e, want]) => transition(s, e) === want).length;
console.log(`${passed}/${table.length}`);
```

## Interview check

**Q: What should be unit tested in a React + Redux app?**
> Pure logic: reducers (including no-op references and immutability), selectors (values and memoisation), utilities, validation, and state machines. UI behaviour belongs in RTL integration tests.

**Q: Why test that a reducer returns the same reference on a no-op?**
> Selectors, `useSelector` and `memo` depend on reference equality; returning a new object for no change causes needless re-renders.

**Q: How do you test that a selector is memoised?**
> Call it with states that share the input slice and assert `recomputations()` (reselect exposes it) did not increase, and that the returned reference is identical.

**Q: Where do snapshot tests fit?**
> Sparingly, for small stable output (serialisers, error messages). Large component snapshots get rubber-stamped and do not express intent.

**Q: What do E2E tests add over RTL?**
> Real browser layout, routing, network and backend integration for critical journeys, at higher cost and flakiness, so keep them few.
