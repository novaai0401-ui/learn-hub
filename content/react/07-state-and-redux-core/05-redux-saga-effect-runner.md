---
title: "redux-saga: a runnable effect runner"
description: How redux-saga executes generator sagas, built as a small runner with take, call, put, fork, cancel and delay, plus takeLatest, cancellation and the fork model.
minutes: 16
objectives:
  - Explain why sagas yield effect descriptions instead of performing side effects
  - Trace how a saga middleware resumes generators for take, call, put, fork and cancel
  - Build takeLatest and takeEvery from primitives and explain attached vs detached forks
---

## Explain it like I'm 10

redux-saga writes side effects as generator functions that pause and resume. Instead of doing work directly, a saga yields plain objects describing what it wants, like "call this API" or "dispatch this action", and a runner carries them out. This lesson builds a small runner to show how it all works.

Think of a child writing instructions on cards for a helper: "fetch the milk", "tell Mum", "wait 5 minutes". The child hands over one card at a time and waits; the helper does the job and comes back with the result.

Example: a saga yields take("SEARCH"), then call(api, "cat"), then put({ type: "RESULTS" }). takeLatest cancels the previous search if a new one starts.

**Words to know**
- **Generator**: a function that can pause with yield and resume.
- **Effect**: a plain object describing a side effect.
- **take / call / put**: wait for an action / call a function / dispatch an action.
- **fork / cancel**: start a background task / stop it.
- **takeLatest**: keep only the newest task for an action type.
- **Effect runner**: code that interprets effects and resumes the generator.

## Effects are data

A saga is a generator. It never calls the API or dispatches itself: it **yields a plain object describing the effect** (`call(fn, arg)` returns something like `{ type: "CALL", payload: { fn, args } }`), and the saga middleware performs it and resumes the generator with the result. That is the whole trick, and it is why sagas are easy to test: step the generator and compare objects.

```ts
import { call, put, takeLatest } from "redux-saga/effects";
function* fetchUser(action: { payload: string }) {
  try {
    const user = yield call(api.getUser, action.payload);   // blocking: waits for the promise
    yield put({ type: "user/loaded", payload: user });      // dispatch an action
  } catch (e) {
    yield put({ type: "user/failed", error: String(e) });   // a rejected promise is thrown into the generator
  }
}
export function* rootSaga() { yield takeLatest("user/requested", fetchUser); }
// store setup: const sagaMiddleware = createSagaMiddleware(); ...; sagaMiddleware.run(rootSaga);

// unit test: no mocks needed
const gen = fetchUser({ payload: "u1" });
expect(gen.next().value).toEqual(call(api.getUser, "u1"));
expect(gen.next({ id: "u1" }).value).toEqual(put({ type: "user/loaded", payload: { id: "u1" } }));
```

| Effect | Blocking? | What the middleware does |
|---|---|---|
| `take(pattern)` | yes | parks the saga until a matching action is dispatched, resumes with the action |
| `call(fn, ...args)` | yes | calls `fn`; if it returns a promise, resumes with the value or throws the rejection into the generator |
| `put(action)` | no | dispatches the action to the store |
| `fork(saga, ...args)` | no | starts a child task attached to the parent, resumes immediately with the task |
| `spawn(saga)` | no | like fork but **detached**: errors do not propagate, parent cancellation does not cancel it |
| `cancel(task)` | no | cancels the task: its generator jumps to `finally`, and its attached forks are cancelled too |
| `cancelled()` | no | inside `finally`, true if the task was cancelled (vs finished normally) |
| `delay(ms)` | yes | resumes after `ms` |
| `all([...])`, `race({...})` | yes | parallel effects; `race` cancels the losers |

## The runner

Below is the runner used by every cell in this lesson (it is loaded into each cell automatically). It keeps a list of parked `take`s (the channel), resumes generators with `step`, and runs `delay` and the fake API on a **virtual clock** so the output is deterministic.

```ts
// ---- a tiny redux-saga runner with a virtual clock ----
type Action = { type: string; payload?: any };
type Effect =
  | { kind: "TAKE"; pattern: string }
  | { kind: "CALL"; fn: (...a: any[]) => any; args: any[] }
  | { kind: "PUT"; action: Action }
  | { kind: "FORK"; saga: (...a: any[]) => Generator<Effect, any, any>; args: any[] }
  | { kind: "CANCEL"; task: Task }
  | { kind: "DELAY"; ms: number }
  | { kind: "CANCELLED" };
const take = (pattern: string): Effect => ({ kind: "TAKE", pattern });
const call = (fn: (...a: any[]) => any, ...args: any[]): Effect => ({ kind: "CALL", fn, args });
const put = (action: Action): Effect => ({ kind: "PUT", action });
const fork = (saga: (...a: any[]) => Generator<Effect, any, any>, ...args: any[]): Effect => ({ kind: "FORK", saga, args });
const cancel = (task: Task): Effect => ({ kind: "CANCEL", task });
const delay = (ms: number): Effect => ({ kind: "DELAY", ms });
const cancelled = (): Effect => ({ kind: "CANCELLED" });

type Task = { name: string; gen: Generator<Effect, any, any>; done: boolean; isCancelled: boolean; children: Task[] };
let now = 0;
let timers: { at: number; seq: number; fn: () => void }[] = [];
let seq = 0;
let pending = 0;                                   // promises from call() not yet handled
let waiting = 0;                                   // virtual API calls whose timer has not fired
const takers: { pattern: string; task: Task }[] = [];
const sagaLog: string[] = [];
const trace = (msg: string) => sagaLog.push(`${String(now).padStart(4)}ms ${msg}`);

function dispatch(action: Action) {
  trace(`dispatch ${action.type}${action.payload !== undefined ? " " + JSON.stringify(action.payload) : ""}`);
  for (const t of takers.filter(t => t.pattern === action.type)) {          // channel: wake matching takers once
    takers.splice(takers.indexOf(t), 1);
    step(t.task, { value: action });
  }
}
function step(task: Task, input: { value?: any; error?: any }) {
  if (task.done || task.isCancelled) return;
  let r: IteratorResult<Effect, any>;
  try { r = "error" in input ? task.gen.throw(input.error) : task.gen.next(input.value); }
  catch (e) { task.done = true; trace(`${task.name} failed: ${(e as Error).message}`); return; }
  if (r.done) { task.done = true; return; }
  const eff = r.value;
  switch (eff.kind) {
    case "TAKE": takers.push({ pattern: eff.pattern, task }); return;            // block until a matching action
    case "PUT": dispatch(eff.action); return step(task, {});
    case "CALL": {
      const out = eff.fn(...eff.args);
      if (out instanceof Promise) {
        pending++;
        out.then(v => { pending--; step(task, { value: v }); }, e => { pending--; step(task, { error: e }); });
        return;                                                                  // blocking: wait for the promise
      }
      return step(task, { value: out });
    }
    case "DELAY": timers.push({ at: now + eff.ms, seq: ++seq, fn: () => step(task, {}) }); return;
    case "FORK": { const child = runSaga(eff.saga, ...eff.args); task.children.push(child); return step(task, { value: child }); }  // non-blocking
    case "CANCEL": cancelTask(eff.task); return step(task, {});
    case "CANCELLED": return step(task, { value: task.isCancelled });
  }
}
function cancelTask(task: Task) {
  if (task.done || task.isCancelled) return;
  task.isCancelled = true;
  task.children.forEach(cancelTask);                                             // attached forks are cancelled too
  for (let i = takers.length - 1; i >= 0; i--) if (takers[i].task === task) takers.splice(i, 1);
  let r = task.gen.return(undefined);                                            // jumps into `finally`
  while (!r.done) {                                                              // effects yielded inside finally
    const eff = r.value;
    if (eff.kind === "CANCELLED") r = task.gen.next(true);
    else { if (eff.kind === "PUT") dispatch(eff.action); r = task.gen.next(); }
  }
  task.done = true;
}
function runSaga(saga: (...a: any[]) => Generator<Effect, any, any>, ...args: any[]): Task {
  const task: Task = { name: saga.name, gen: saga(...args), done: false, isCancelled: false, children: [] };
  step(task, {});
  return task;
}
async function settle() { while (pending > waiting) await Promise.resolve(); }   // drain resolved calls only
async function advanceTo(t: number) {                                            // run virtual timers in order
  await settle();
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
    const next = timers[0];
    if (!next || next.at > t) break;
    timers.shift(); now = next.at; next.fn();
    await settle();
  }
  now = t;
}
// fake API whose latency is driven by the virtual clock
function apiCall<T>(ms: number, value: T): Promise<T> {
  waiting++;
  return new Promise(r => timers.push({ at: now + ms, seq: ++seq, fn: () => { waiting--; r(value); } }));
}
```

Simplifications against real redux-saga: patterns are exact action types (no wildcards or predicates), there is no `all`/`race`/`spawn`/`select`, an error in a forked child does not abort its parent, and `put` dispatches synchronously (real `put` goes through a scheduler queue so nested puts are ordered).

```ts setup
// ---- a tiny redux-saga runner with a virtual clock ----
type Action = { type: string; payload?: any };
type Effect =
  | { kind: "TAKE"; pattern: string }
  | { kind: "CALL"; fn: (...a: any[]) => any; args: any[] }
  | { kind: "PUT"; action: Action }
  | { kind: "FORK"; saga: (...a: any[]) => Generator<Effect, any, any>; args: any[] }
  | { kind: "CANCEL"; task: Task }
  | { kind: "DELAY"; ms: number }
  | { kind: "CANCELLED" };
const take = (pattern: string): Effect => ({ kind: "TAKE", pattern });
const call = (fn: (...a: any[]) => any, ...args: any[]): Effect => ({ kind: "CALL", fn, args });
const put = (action: Action): Effect => ({ kind: "PUT", action });
const fork = (saga: (...a: any[]) => Generator<Effect, any, any>, ...args: any[]): Effect => ({ kind: "FORK", saga, args });
const cancel = (task: Task): Effect => ({ kind: "CANCEL", task });
const delay = (ms: number): Effect => ({ kind: "DELAY", ms });
const cancelled = (): Effect => ({ kind: "CANCELLED" });

type Task = { name: string; gen: Generator<Effect, any, any>; done: boolean; isCancelled: boolean; children: Task[] };
let now = 0;
let timers: { at: number; seq: number; fn: () => void }[] = [];
let seq = 0;
let pending = 0;                                   // promises from call() not yet handled
let waiting = 0;                                   // virtual API calls whose timer has not fired
const takers: { pattern: string; task: Task }[] = [];
const sagaLog: string[] = [];
const trace = (msg: string) => sagaLog.push(`${String(now).padStart(4)}ms ${msg}`);

function dispatch(action: Action) {
  trace(`dispatch ${action.type}${action.payload !== undefined ? " " + JSON.stringify(action.payload) : ""}`);
  for (const t of takers.filter(t => t.pattern === action.type)) {          // channel: wake matching takers once
    takers.splice(takers.indexOf(t), 1);
    step(t.task, { value: action });
  }
}
function step(task: Task, input: { value?: any; error?: any }) {
  if (task.done || task.isCancelled) return;
  let r: IteratorResult<Effect, any>;
  try { r = "error" in input ? task.gen.throw(input.error) : task.gen.next(input.value); }
  catch (e) { task.done = true; trace(`${task.name} failed: ${(e as Error).message}`); return; }
  if (r.done) { task.done = true; return; }
  const eff = r.value;
  switch (eff.kind) {
    case "TAKE": takers.push({ pattern: eff.pattern, task }); return;            // block until a matching action
    case "PUT": dispatch(eff.action); return step(task, {});
    case "CALL": {
      const out = eff.fn(...eff.args);
      if (out instanceof Promise) {
        pending++;
        out.then(v => { pending--; step(task, { value: v }); }, e => { pending--; step(task, { error: e }); });
        return;                                                                  // blocking: wait for the promise
      }
      return step(task, { value: out });
    }
    case "DELAY": timers.push({ at: now + eff.ms, seq: ++seq, fn: () => step(task, {}) }); return;
    case "FORK": { const child = runSaga(eff.saga, ...eff.args); task.children.push(child); return step(task, { value: child }); }  // non-blocking
    case "CANCEL": cancelTask(eff.task); return step(task, {});
    case "CANCELLED": return step(task, { value: task.isCancelled });
  }
}
function cancelTask(task: Task) {
  if (task.done || task.isCancelled) return;
  task.isCancelled = true;
  task.children.forEach(cancelTask);                                             // attached forks are cancelled too
  for (let i = takers.length - 1; i >= 0; i--) if (takers[i].task === task) takers.splice(i, 1);
  let r = task.gen.return(undefined);                                            // jumps into `finally`
  while (!r.done) {                                                              // effects yielded inside finally
    const eff = r.value;
    if (eff.kind === "CANCELLED") r = task.gen.next(true);
    else { if (eff.kind === "PUT") dispatch(eff.action); r = task.gen.next(); }
  }
  task.done = true;
}
function runSaga(saga: (...a: any[]) => Generator<Effect, any, any>, ...args: any[]): Task {
  const task: Task = { name: saga.name, gen: saga(...args), done: false, isCancelled: false, children: [] };
  step(task, {});
  return task;
}
async function settle() { while (pending > waiting) await Promise.resolve(); }   // drain resolved calls only
async function advanceTo(t: number) {                                            // run virtual timers in order
  await settle();
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
    const next = timers[0];
    if (!next || next.at > t) break;
    timers.shift(); now = next.at; next.fn();
    await settle();
  }
  now = t;
}
// fake API whose latency is driven by the virtual clock
function apiCall<T>(ms: number, value: T): Promise<T> {
  waiting++;
  return new Promise(r => timers.push({ at: now + ms, seq: ++seq, fn: () => { waiting--; r(value); } }));
}
```

## takeLatest from primitives

`takeLatest` is a helper written with `take`, `fork` and `cancel`: remember the last forked task and cancel it before forking the next. Run it: "r" is cancelled during its debounce, "re" is cancelled while its API call is in flight (the late response is ignored), and only "rea" puts a result.

```ts run
function* searchWorker(q: string) {
  try {
    yield delay(300);                                        // debounce inside the worker
    const results = yield call(apiCall, 200, [`${q}-1`, `${q}-2`]);
    yield put({ type: "search/succeeded", payload: results });
  } finally {
    if (yield cancelled()) trace(`searchWorker("${q}") cancelled`);
  }
}
function* watchSearch() {                                    // takeLatest, built from take + fork + cancel
  let last: Task | undefined;
  while (true) {
    const action: Action = yield take("search/changed");
    if (last && !last.done) yield cancel(last);
    last = yield fork(searchWorker, action.payload);
  }
}
runSaga(watchSearch);
for (const [t, q] of [[0, "r"], [100, "re"], [500, "rea"]] as const) { await advanceTo(t); dispatch({ type: "search/changed", payload: q }); }
await advanceTo(2000);
console.log(sagaLog.join("\n"));
```

Cancellation in real redux-saga also aborts the effect the task is blocked on: a pending `call` whose promise has a `[CANCEL]` method gets it invoked, which is how sagas abort `fetch` with an `AbortController`.

## Exercise: takeEvery

Write `takeEveryWatcher` so every `search/changed` action forks a worker and **nothing is cancelled**. The worker and the input timeline are given.

```ts exercise id=saga-take-every
function* worker(q: string) {
  yield delay(300);
  const results = yield call(apiCall, 200, [`${q}-1`, `${q}-2`]);
  yield put({ type: "search/succeeded", payload: results });
}
function* takeEveryWatcher(): Generator<Effect, void, any> {
  // TODO: loop forever: take the action, fork the worker with its payload
}
runSaga(takeEveryWatcher);
for (const [t, q] of [[0, "r"], [100, "re"], [500, "rea"]] as const) { await advanceTo(t); dispatch({ type: "search/changed", payload: q }); }
await advanceTo(2000);
console.log(sagaLog.join("\n"));
```

```text expect id=saga-take-every
   0ms dispatch search/changed "r"
 100ms dispatch search/changed "re"
 500ms dispatch search/succeeded ["r-1","r-2"]
 500ms dispatch search/changed "rea"
 600ms dispatch search/succeeded ["re-1","re-2"]
1000ms dispatch search/succeeded ["rea-1","rea-2"]
```

```ts solution id=saga-take-every
function* worker(q: string) {
  yield delay(300);
  const results = yield call(apiCall, 200, [`${q}-1`, `${q}-2`]);
  yield put({ type: "search/succeeded", payload: results });
}
function* takeEveryWatcher(): Generator<Effect, void, any> {
  while (true) {
    const action: Action = yield take("search/changed");
    yield fork(worker, action.payload);
  }
}
runSaga(takeEveryWatcher);
for (const [t, q] of [[0, "r"], [100, "re"], [500, "rea"]] as const) { await advanceTo(t); dispatch({ type: "search/changed", payload: q }); }
await advanceTo(2000);
console.log(sagaLog.join("\n"));
```

At 500 ms the timer for "r"'s API call is due before the "rea" dispatch is processed, so its result appears first. With `takeEvery`, responses can also arrive **out of order** when latencies differ, which is why search uses `takeLatest`.

## Exercise: start/stop polling with cancel

The watcher forks a poller on `poll/start` and should cancel it on `poll/stop`. Add the cancel. The poller's `finally` reports whether it was cancelled.

```ts exercise id=saga-poll-cancel
function* poller() {
  let n = 0;
  try {
    while (true) {
      const v = yield call(apiCall, 50, ++n);
      yield put({ type: "poll/tick", payload: v });
      yield delay(1000);
    }
  } finally {
    if (yield cancelled()) trace("poller cancelled");
  }
}
function* pollWatcher() {
  while (true) {
    yield take("poll/start");
    const task: Task = yield fork(poller);
    yield take("poll/stop");
    // TODO: cancel the poller
  }
}
runSaga(pollWatcher);
dispatch({ type: "poll/start" });
await advanceTo(2500);
dispatch({ type: "poll/stop" });
await advanceTo(5000);
console.log(sagaLog.join("\n"));
```

```text expect id=saga-poll-cancel
   0ms dispatch poll/start
  50ms dispatch poll/tick 1
1100ms dispatch poll/tick 2
2150ms dispatch poll/tick 3
2500ms dispatch poll/stop
2500ms poller cancelled
```

```ts solution id=saga-poll-cancel
function* poller() {
  let n = 0;
  try {
    while (true) {
      const v = yield call(apiCall, 50, ++n);
      yield put({ type: "poll/tick", payload: v });
      yield delay(1000);
    }
  } finally {
    if (yield cancelled()) trace("poller cancelled");
  }
}
function* pollWatcher() {
  while (true) {
    yield take("poll/start");
    const task: Task = yield fork(poller);
    yield take("poll/stop");
    yield cancel(task);
  }
}
runSaga(pollWatcher);
dispatch({ type: "poll/start" });
await advanceTo(2500);
dispatch({ type: "poll/stop" });
await advanceTo(5000);
console.log(sagaLog.join("\n"));
```

Without the cancel the poller keeps going (ticks 4 and 5 at 3200 ms and 4250 ms). The `take` / `fork` / `take` / `cancel` loop is the canonical saga for any start/stop background process: websockets, polling, timers.

## Interview check

**Q: Why do sagas yield effects instead of calling functions directly?**
> The middleware performs the effect and resumes the generator, so the saga is a description of the workflow. Tests can step the generator and compare effect objects without mocking, and the middleware can cancel a task at any yield point.

**Q: How does `takeLatest` work?**
> It is a loop of `take`, then `cancel` the previous task if it is still running, then `fork` a new worker. Cancelling a task runs its `finally` block and aborts the effect it was blocked on, so stale responses never `put`.

**Q: `fork` vs `spawn`?**
> `fork` creates an attached child: the parent waits for it before completing, an uncaught error in the child aborts the parent, and cancelling the parent cancels it. `spawn` creates a detached task with none of those links, for independent root-level watchers.

**Q: How do you run cleanup when a saga is cancelled?**
> Put it in `finally` and check `yield cancelled()` to distinguish cancellation from normal completion, for example to close a socket channel or dispatch a "cancelled" action.

**Q: When would you still choose redux-saga in 2026?**
> For long-lived, cancellable orchestration (websockets with reconnection, multi-step workflows, races between user actions and timeouts) in an app already on Redux. For request/response data fetching use RTK Query; for simple reactions to actions, RTK's listener middleware.
