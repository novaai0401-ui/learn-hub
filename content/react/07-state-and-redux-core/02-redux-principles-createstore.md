---
title: Redux principles, createStore and combineReducers
description: The three principles, the data flow, a faithful createStore and combineReducers, and how react-redux connects components.
minutes: 15
objectives:
  - State Redux's three principles and the unidirectional flow
  - Implement createStore (getState, dispatch, subscribe) and combineReducers
  - Explain how useSelector subscribes and when it re-renders
---

## Explain it like I'm 10

Redux is a way to keep an app's shared state in one place. The state is read-only; to change it you send an action describing what happened, and a pure function called a reducer returns the new state. Components subscribe to the store and re-render when the parts they use change.

Think of a class diary kept by the teacher. Nobody writes in it directly. You hand in a note ("Sam brought a plant"), and the teacher writes the new entry following fixed rules.

Example: state { count: 0 }. dispatch({ type: "increment" }) runs the reducer, which returns { count: 1 }. Subscribers are told and read the new state.

**Words to know**
- **Store**: the object holding the whole state, with getState, dispatch and subscribe.
- **Single source of truth**: one store for shared state.
- **Action**: a plain object with a type describing what happened.
- **Reducer**: a pure function (state, action) to new state.
- **combineReducers**: joins several reducers, each managing one slice.
- **react-redux**: the library connecting the store to React components.

## The three principles

1. **Single source of truth**: the whole app state lives in one store object.
2. **State is read-only**: the only way to change it is to dispatch an **action**, a plain object describing what happened (`{ type: "todos/added", payload }`).
3. **Changes are made with pure reducers**: `(state, action) => newState`, no side effects, no mutation.

```text
   UI event ──► dispatch(action) ──► middleware ──► rootReducer(state, action) ──► new state
      ▲                                                                              │
      └──────────── useSelector re-runs selectors; components re-render if result changed ◄┘
```

Benefits interviewers want named: predictable updates, time-travel/devtools, easy testing of reducers, central logging, serialisable state for persistence and SSR hydration.

## createStore, faithfully

```ts run
type Action = { type: string; [k: string]: unknown };
type Reducer<S> = (state: S | undefined, action: Action) => S;

function createStore<S>(reducer: Reducer<S>, preloaded?: S) {
  let state = preloaded as S;
  let listeners: Array<() => void> = [];
  let dispatching = false;
  function getState() { if (dispatching) throw new Error("Cannot getState while reducing"); return state; }
  function subscribe(l: () => void) {
    listeners.push(l);
    return () => { listeners = listeners.filter(x => x !== l); };
  }
  function dispatch(action: Action) {
    if (typeof action !== "object" || action === null || typeof action.type !== "string") throw new Error("Actions must be plain objects with a string type");
    if (dispatching) throw new Error("Reducers may not dispatch actions");
    try { dispatching = true; state = reducer(state, action); } finally { dispatching = false; }
    for (const l of [...listeners]) l();                          // snapshot: safe to (un)subscribe in a listener
    return action;
  }
  dispatch({ type: "@@redux/INIT" });                               // lets each reducer return its initial state
  return { getState, dispatch, subscribe };
}

function combineReducers<M extends Record<string, Reducer<any>>>(map: M) {
  return (state: any = {}, action: Action) => {
    let changed = false;
    const next: any = {};
    for (const key of Object.keys(map)) {
      next[key] = map[key](state[key], action);
      changed = changed || next[key] !== state[key];
    }
    return changed ? next : state;                                  // same reference if nothing changed
  };
}

const counter: Reducer<number> = (s = 0, a) => (a.type === "counter/incremented" ? s + 1 : s);
const todos: Reducer<string[]> = (s = [], a) => (a.type === "todos/added" ? [...s, a.payload as string] : s);
const store = createStore(combineReducers({ counter, todos }));
let notified = 0;
const unsub = store.subscribe(() => notified++);
store.dispatch({ type: "counter/incremented" });
store.dispatch({ type: "todos/added", payload: "learn redux" });
const before = store.getState();
store.dispatch({ type: "unknown/action" });
console.log(JSON.stringify(store.getState()), "| same ref on no-op:", before === store.getState(), "| notified:", notified);
unsub();
```

Note that `subscribe` listeners are called on **every** dispatch, even no-ops; it is react-redux's selector comparison that avoids re-renders.

## Connecting to React

```tsx
// Modern react-redux (v8+/v9): hooks built on useSyncExternalStore
const todos = useSelector((s: RootState) => s.todos);        // re-renders when the selected value changes (===)
const dispatch = useDispatch<AppDispatch>();

<Provider store={store}><App /></Provider>
```

- `useSelector` runs the selector after **every** dispatch and compares the result with the previous one using `===` (pass `shallowEqual` as the second argument for objects).
- A selector returning a new array/object every time (`s => s.todos.filter(...)`) re-renders on every dispatch: memoise it (next lesson).
- `connect()` (HOC) still works; hooks are the recommended API.

## Exercise: implement combineReducers

Implement `combineReducers` so each slice reducer receives only its slice, and the root state reference is preserved when no slice changes.

```ts exercise id=combine-reducers
type A = { type: string };
type R<S> = (s: S | undefined, a: A) => S;
function combineReducers(map: Record<string, R<any>>) {
  return (state: Record<string, unknown> = {}, action: A) => {
    // TODO
    return state;
  };
}
const a: R<number> = (s = 0, act) => (act.type === "inc" ? s + 1 : s);
const b: R<string> = (s = "x", act) => (act.type === "shout" ? s.toUpperCase() : s);
const root = combineReducers({ a, b });
const s0 = root(undefined, { type: "@@INIT" });
const s1 = root(s0, { type: "inc" });
const s2 = root(s1, { type: "noop" });
console.log(JSON.stringify(s0), JSON.stringify(s1), s1 === s2);
```

```text expect id=combine-reducers
{"a":0,"b":"x"} {"a":1,"b":"x"} true
```

```ts solution id=combine-reducers
type A = { type: string };
type R<S> = (s: S | undefined, a: A) => S;
function combineReducers(map: Record<string, R<any>>) {
  return (state: Record<string, unknown> = {}, action: A) => {
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const k of Object.keys(map)) {
      next[k] = map[k](state[k], action);
      if (next[k] !== state[k]) changed = true;
    }
    return changed ? next : state;
  };
}
const a: R<number> = (s = 0, act) => (act.type === "inc" ? s + 1 : s);
const b: R<string> = (s = "x", act) => (act.type === "shout" ? s.toUpperCase() : s);
const root = combineReducers({ a, b });
const s0 = root(undefined, { type: "@@INIT" });
const s1 = root(s0, { type: "inc" });
const s2 = root(s1, { type: "noop" });
console.log(JSON.stringify(s0), JSON.stringify(s1), s1 === s2);
```

## Interview check

**Q: What are Redux's three principles?**
> Single source of truth (one store), state is read-only (change only by dispatching actions), and changes are made by pure reducer functions.

**Q: Why must reducers be pure and not mutate?**
> Redux and react-redux detect changes by reference. Mutation keeps the same reference so subscribers miss updates; side effects break time-travel, replay and tests.

**Q: Why can't a reducer dispatch?**
> It would cause re-entrant state changes in the middle of computing the next state; Redux throws to keep updates atomic and ordered.

**Q: When does `useSelector` cause a re-render?**
> When, after a dispatch, the selector's result is not `===` to the previous result (or not equal by the provided equality function).

**Q: Is the legacy `createStore` still used?**
> It is marked deprecated in Redux 5 in favour of RTK's `configureStore`, which adds good defaults (thunk, devtools, immutability and serialisability checks), but it still works and is the basis of the model.
