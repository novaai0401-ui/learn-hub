---
title: Middleware, thunks and sagas
description: The middleware signature, applyMiddleware, writing thunk and logger, and the trade-offs between thunks, sagas and the listener middleware.
minutes: 15
objectives:
  - Explain the store => next => action signature and the order middleware runs in
  - Implement applyMiddleware, a thunk middleware and a logger
  - Compare thunks, redux-saga, redux-observable and RTK's listener middleware
---

## Explain it like I'm 10

Middleware sits between dispatching an action and the reducer. It can log, delay, change, or replace actions, which is how Redux handles async work like fetching. A thunk lets you dispatch a function that does async work and then dispatches real actions. Sagas and listener middleware are other ways to organise side effects.

Think of a mail room between the front desk and the boss. Each clerk can stamp the letter, log it, or go and fetch something before passing it on.

Example: dispatch(fetchUser(7)) where fetchUser returns a function. The thunk middleware calls it; it dispatches "loading", waits for the server, then dispatches "loaded" with the user.

**Words to know**
- **Middleware**: a function wrapping dispatch, with the shape store => next => action.
- **applyMiddleware**: installs middleware into the store.
- **Thunk**: a function dispatched instead of an action to do async work.
- **Saga**: a generator-based side-effect manager.
- **Listener middleware**: Redux Toolkit's way to react to actions with effects.

## Why middleware

Reducers must be pure, so side effects (API calls, logging, analytics, routing) need another place. Middleware wraps `dispatch`: every action passes through a chain before reaching the reducer.

```ts
type Middleware = (api: { getState(): S; dispatch(a: any): any }) => (next: Dispatch) => (action: any) => any;
```

- `api.dispatch` re-enters the **whole** chain (so a thunk can dispatch another thunk).
- `next(action)` passes to the next middleware, ending at the real reducer dispatch.
- The return value of `dispatch` is whatever the first middleware returns (thunks return their promise).

## Implementation

```ts run
type Action = { type: string; payload?: unknown };
type Dispatch = (a: any) => any;
type API<S> = { getState: () => S; dispatch: Dispatch };
type Middleware<S> = (api: API<S>) => (next: Dispatch) => Dispatch;

function createStore<S>(reducer: (s: S | undefined, a: Action) => S) {
  let state = reducer(undefined, { type: "@@INIT" });
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch: (a: Action) => { state = reducer(state, a); listeners.forEach(l => l()); return a; },
    subscribe: (l: () => void) => (listeners.add(l), () => listeners.delete(l)),
  };
}
type Store<S> = { getState: () => S; dispatch: Dispatch; subscribe: (l: () => void) => () => unknown };
function applyMiddleware<S>(store: Store<S>, ...mws: Middleware<S>[]) {
  let dispatch: Dispatch = () => { throw new Error("Dispatching while constructing middleware"); };
  const api: API<S> = { getState: store.getState, dispatch: (a) => dispatch(a) };
  const chain = mws.map(mw => mw(api));
  dispatch = chain.reduceRight((next, mw) => mw(next), store.dispatch as Dispatch);   // compose
  return { ...store, dispatch };
}

const log: string[] = [];
const thunk: Middleware<any> = ({ dispatch, getState }) => next => action =>
  typeof action === "function" ? action(dispatch, getState) : next(action);
const logger: Middleware<{ count: number }> = ({ getState }) => next => action => {
  log.push(`before ${action.type}: ${getState().count}`);
  const result = next(action);
  log.push(`after  ${action.type}: ${getState().count}`);
  return result;
};

const reducer = (s = { count: 0 }, a: Action) => (a.type === "inc" ? { count: s.count + 1 } : s);
const store = applyMiddleware(createStore(reducer), thunk, logger);

const incAsync = () => async (dispatch: Dispatch) => {
  dispatch({ type: "pending" });
  await Promise.resolve();               // pretend API call
  dispatch({ type: "inc" });
  return "done";
};
const result = await store.dispatch(incAsync());
console.log(log.join("\n"));
console.log("thunk returned:", result, "| count:", store.getState().count);
```

Order matters: `thunk` before `logger` means functions are intercepted and never logged; only the plain actions they dispatch are.

## Thunk vs saga vs listener

| | redux-thunk | redux-saga | RTK listener middleware |
|---|---|---|---|
| Model | dispatch a function | generator "sagas" yielding effect descriptions (`call`, `put`, `take`, `fork`) | `startListening({ actionCreator, effect })` callbacks |
| Good for | request/response flows, most apps | complex orchestration: cancellation, debouncing, races, long-running workflows, websockets | reacting to actions/state changes, simple workflows with `take`, `delay`, `cancelActiveListeners` |
| Testing | mock API/dispatch | step through the generator; effects are plain objects | mock API |
| Cost | tiny, default in RTK | learning curve, generator debugging, bundle size | built into RTK, small |

```ts
// redux-saga: latest-only search with debounce and cancellation
function* watchSearch() {
  yield takeLatest("search/changed", function* ({ payload }) {
    yield delay(300);
    const results = yield call(api.search, payload);   // cancelled automatically if a newer action arrives
    yield put(searchSucceeded(results));
  });
}
```

Senior answer: start with RTK (`createAsyncThunk`, RTK Query for data fetching, listener middleware for reactive logic). Reach for sagas only when you have genuinely complex, long-lived async workflows, and most data-fetching use of sagas is better served by RTK Query or React Query.

## Exercise: a crash-reporting middleware

Write `crashReporter` that calls `next(action)` and, if the reducer throws, records `"crash:<type>"` in `reports` and rethrows.

```ts exercise id=crash-reporter
type Dispatch = (a: any) => any;
const reports: string[] = [];
const crashReporter = (_api: unknown) => (next: Dispatch) => (action: { type: string }) => {
  return next(action); // TODO
};
const base: Dispatch = (a) => { if (a.type === "boom") throw new Error("reducer failed"); return a; };
const dispatch = crashReporter({})(base);
dispatch({ type: "ok" });
try { dispatch({ type: "boom" }); } catch (e) { reports.push(`rethrown:${(e as Error).message}`); }
console.log(reports.join(" "));
```

```text expect id=crash-reporter
crash:boom rethrown:reducer failed
```

```ts solution id=crash-reporter
type Dispatch = (a: any) => any;
const reports: string[] = [];
const crashReporter = (_api: unknown) => (next: Dispatch) => (action: { type: string }) => {
  try {
    return next(action);
  } catch (err) {
    reports.push(`crash:${action.type}`);
    throw err;
  }
};
const base: Dispatch = (a) => { if (a.type === "boom") throw new Error("reducer failed"); return a; };
const dispatch = crashReporter({})(base);
dispatch({ type: "ok" });
try { dispatch({ type: "boom" }); } catch (e) { reports.push(`rethrown:${(e as Error).message}`); }
console.log(reports.join(" "));
```

## Exercise: middleware order

Given `compose`d middlewares A, B, C that each log `"<name> in"` before `next` and `"<name> out"` after, write the expected sequence into `prediction`.

```ts exercise id=mw-order
const seen: string[] = [];
const mk = (name: string) => (next: (a: string) => void) => (a: string) => { seen.push(`${name} in`); next(a); seen.push(`${name} out`); };
const reducerDispatch = (_a: string) => { seen.push("reducer"); };
const dispatch = [mk("A"), mk("B"), mk("C")].reduceRight((next, mw) => mw(next), reducerDispatch);
dispatch("x");
const prediction = ["A in", "A out", "B in", "B out", "C in", "C out", "reducer"]; // TODO
console.log(seen.join(",") === prediction.join(",") ? "correct" : "wrong: " + seen.join(","));
```

```text expect id=mw-order
correct
```

```ts solution id=mw-order
const seen: string[] = [];
const mk = (name: string) => (next: (a: string) => void) => (a: string) => { seen.push(`${name} in`); next(a); seen.push(`${name} out`); };
const reducerDispatch = (_a: string) => { seen.push("reducer"); };
const dispatch = [mk("A"), mk("B"), mk("C")].reduceRight((next, mw) => mw(next), reducerDispatch);
dispatch("x");
const prediction = ["A in", "B in", "C in", "reducer", "C out", "B out", "A out"];
console.log(seen.join(",") === prediction.join(",") ? "correct" : "wrong: " + seen.join(","));
```

## Interview check

**Q: Explain the middleware signature.**
> `store => next => action`. The outer function gets `{ getState, dispatch }` once; the middle gets the next dispatcher in the chain; the inner handles each action and decides whether and when to call `next`.

**Q: How does redux-thunk work?**
> If the dispatched value is a function, it calls it with `(dispatch, getState, extraArgument)` instead of passing it on; otherwise it calls `next(action)`. About ten lines.

**Q: What is the difference between `api.dispatch` and `next` inside middleware?**
> `dispatch` restarts the whole chain (needed for dispatching thunks); `next` continues from the current position toward the reducer.

**Q: When would you choose redux-saga over thunks?**
> For complex long-lived workflows needing cancellation, races, debouncing, or channels (websockets), where declarative effects are easier to test. For CRUD data fetching, RTK Query is a better fit than either.

**Q: What is RTK's listener middleware?**
> A built-in, lighter alternative to sagas/observables: register effects that run when matching actions are dispatched or state changes, with helpers like `take`, `condition`, `delay` and `cancelActiveListeners`.
