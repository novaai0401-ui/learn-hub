---
title: configureStore and createAsyncThunk
description: What configureStore sets up for you, typed hooks, and the pending/fulfilled/rejected lifecycle of createAsyncThunk with conditions, aborts and errors.
minutes: 14
objectives:
  - List configureStore's defaults and how to customise middleware
  - Model createAsyncThunk's lifecycle actions and requestId
  - Handle loading state, errors and cancellation in a slice
---

## Explain it like I'm 10

configureStore sets up a Redux store with sensible defaults: thunks, developer tools and safety checks that warn about mistakes. createAsyncThunk wraps an async job and automatically sends three actions: pending when it starts, fulfilled when it succeeds, rejected when it fails.

Think of a pizza order tracker: "order placed", then "delivered" or "cancelled". Your screen shows a spinner, the pizza, or an apology depending on which message arrived.

Example: fetchUser("7") is created with the name "users/fetchById", so it dispatches users/fetchById/pending, then users/fetchById/fulfilled with the user (or users/fetchById/rejected with an error). The slice marks user 7 as loading, then stores the user and marks it idle again.

**Words to know**
- **configureStore**: creates a store with default middleware and dev tools.
- **Typed hooks**: useAppDispatch and useAppSelector with the app's types.
- **createAsyncThunk**: makes a thunk that dispatches lifecycle actions.
- **pending / fulfilled / rejected**: started / succeeded / failed.
- **condition**: an option to skip running the thunk.
- **Abort**: cancelling a running thunk.

## configureStore

```ts
import { configureStore } from "@reduxjs/toolkit";

export const store = configureStore({
  reducer: { todos: todosReducer, [api.reducerPath]: api.reducer },          // object -> combineReducers
  middleware: getDefault => getDefault().concat(api.middleware, analytics),  // RTK 2: must be a callback
  devTools: process.env.NODE_ENV !== "production",
  preloadedState,
});
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppSelector = useSelector.withTypes<RootState>();           // react-redux 9.1+
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
```

`getDefaultMiddleware()` gives: **thunk**, and in development the **immutability check** (detects mutation between dispatches) and **serializability check** (warns on non-serialisable values such as Dates, class instances, Promises in state or actions). Redux DevTools are wired automatically.

## createAsyncThunk

```ts
export const fetchUser = createAsyncThunk<User, string, { rejectValue: string; state: RootState }>(
  "users/fetchById",
  async (id, { signal, rejectWithValue }) => {
    const res = await fetch(`/api/users/${id}`, { signal });
    if (!res.ok) return rejectWithValue(`HTTP ${res.status}`);
    return (await res.json()) as User;
  },
  { condition: (id, { getState }) => getState().users.status[id] !== "loading" },   // skip duplicates
);

const usersSlice = createSlice({
  name: "users",
  initialState: { byId: {} as Record<string, User>, status: {} as Record<string, Status>, error: null as string | null },
  reducers: {},
  extraReducers: b => {
    b.addCase(fetchUser.pending,   (s, a) => { s.status[a.meta.arg] = "loading"; })
     .addCase(fetchUser.fulfilled, (s, a) => { s.status[a.meta.arg] = "idle"; s.byId[a.payload.id] = a.payload; })
     .addCase(fetchUser.rejected,  (s, a) => { s.status[a.meta.arg] = "failed"; s.error = a.payload ?? a.error.message ?? null; });
  },
});

// component
const promise = dispatch(fetchUser(id));
promise.abort();                               // aborts signal, dispatches rejected with error.name "AbortError"
await promise.unwrap();                        // throws on rejection instead of returning the rejected action
```

## Lifecycle model

```ts run
type Act = { type: string; payload?: unknown; error?: { message: string; name?: string }; meta: { arg: unknown; requestId: string; requestStatus: string; aborted?: boolean } };
let seq = 0;
function createAsyncThunk<Arg, R>(type: string, payloadCreator: (arg: Arg, api: { signal: AbortSignal }) => Promise<R>, opts: { condition?: (arg: Arg) => boolean } = {}) {
  return (arg: Arg) => (dispatch: (a: Act) => void) => {
    const requestId = `req${++seq}`;
    const ctrl = new AbortController();
    const run = (async () => {
      if (opts.condition && opts.condition(arg) === false) return { type: `${type}/skipped`, meta: { arg, requestId, requestStatus: "skipped" } } as Act;
      dispatch({ type: `${type}/pending`, meta: { arg, requestId, requestStatus: "pending" } });
      let final: Act;
      try {
        const payload = await Promise.race([
          payloadCreator(arg, { signal: ctrl.signal }),
          new Promise<never>((_, rej) => ctrl.signal.addEventListener("abort", () => rej(Object.assign(new Error("Aborted"), { name: "AbortError" })))),
        ]);
        final = { type: `${type}/fulfilled`, payload, meta: { arg, requestId, requestStatus: "fulfilled" } };
      } catch (e) {
        const err = e as Error;
        final = { type: `${type}/rejected`, error: { message: err.message, name: err.name }, meta: { arg, requestId, requestStatus: "rejected", aborted: err.name === "AbortError" } };
      }
      dispatch(final);
      return final;
    })();
    return Object.assign(run, { abort: () => ctrl.abort(), requestId });
  };
}

const log: string[] = [];
const dispatch = (a: Act) => log.push(`${a.type} ${a.meta.requestId}${a.payload ? " " + JSON.stringify(a.payload) : ""}${a.error ? " " + a.error.message : ""}`);
const loading = new Set<string>();
const fetchUser = createAsyncThunk("users/fetch", async (id: string) => {
  await new Promise(r => setTimeout(r, 5));
  if (id === "404") throw new Error("Not found");
  return { id, name: id.toUpperCase() };
}, { condition: id => !loading.has(id) });

await fetchUser("ada")(dispatch);
await fetchUser("404")(dispatch);
const p = fetchUser("slow")(dispatch); p.abort(); await p;
console.log(log.join("\n"));
```

Simplification: real RTK serialises thrown errors with `miniSerializeError`, supports `rejectWithValue`, `fulfillWithValue`, `getPendingMeta`, `dispatchConditionRejection`, and the thunk API includes `getState`, `extra` and `requestId`.

## Exercise: track loading per request

Avoid the "late response overwrites newer data" bug: keep `currentRequestId` in state on `pending`, and ignore `fulfilled` actions whose `meta.requestId` is not the current one.

```ts exercise id=request-id
type S = { currentRequestId?: string; data?: string; status: "idle" | "loading" };
type A = { type: "pending" | "fulfilled"; payload?: string; meta: { requestId: string } };
function reducer(s: S, a: A): S {
  switch (a.type) {
    case "pending": return { ...s, status: "loading" };            // TODO: remember requestId
    case "fulfilled": return { ...s, status: "idle", data: a.payload };  // TODO: ignore stale
  }
}
let s: S = { status: "idle" };
const actions: A[] = [
  { type: "pending", meta: { requestId: "r1" } },
  { type: "pending", meta: { requestId: "r2" } },
  { type: "fulfilled", payload: "new", meta: { requestId: "r2" } },
  { type: "fulfilled", payload: "old", meta: { requestId: "r1" } },
];
for (const a of actions) s = reducer(s, a);
console.log(s.data, s.status);
```

```text expect id=request-id
new idle
```

```ts solution id=request-id
type S = { currentRequestId?: string; data?: string; status: "idle" | "loading" };
type A = { type: "pending" | "fulfilled"; payload?: string; meta: { requestId: string } };
function reducer(s: S, a: A): S {
  switch (a.type) {
    case "pending": return { ...s, status: "loading", currentRequestId: a.meta.requestId };
    case "fulfilled":
      if (a.meta.requestId !== s.currentRequestId) return s;
      return { ...s, status: "idle", data: a.payload, currentRequestId: undefined };
  }
}
let s: S = { status: "idle" };
const actions: A[] = [
  { type: "pending", meta: { requestId: "r1" } },
  { type: "pending", meta: { requestId: "r2" } },
  { type: "fulfilled", payload: "new", meta: { requestId: "r2" } },
  { type: "fulfilled", payload: "old", meta: { requestId: "r1" } },
];
for (const a of actions) s = reducer(s, a);
console.log(s.data, s.status);
```

## Interview check

**Q: What does configureStore add over createStore?**
> Combines a reducer map, adds thunk plus dev-only immutability and serializability checks, enables Redux DevTools, and accepts enhancers/middleware via callbacks with good TypeScript inference.

**Q: What actions does createAsyncThunk dispatch?**
> `type/pending` before the call, then `type/fulfilled` with the payload or `type/rejected` with a serialised error (or `rejectWithValue` payload). Each carries `meta.arg` and a unique `meta.requestId`.

**Q: How do you cancel a thunk?**
> Call `.abort()` on the promise returned by `dispatch(thunk(arg))`. The payload creator's `signal` aborts (pass it to `fetch`) and a rejected action with `meta.aborted` is dispatched. `condition` can prevent the thunk from starting.

**Q: What does `.unwrap()` do?**
> Returns the fulfilled payload or throws the rejection, so components can use try/catch instead of inspecting the returned action.

**Q: Why warn on non-serialisable values in state?**
> DevTools, persistence, time-travel and SSR hydration rely on plain serialisable data; Dates, Maps and class instances break them and often hide mutation.
