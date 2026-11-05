---
title: Typed async utilities
description: Generic retry, timeouts with Promise.race, AbortSignal, typed event emitters and async iterators.
minutes: 13
objectives:
  - Write generic async helpers that preserve the wrapped function's types
  - Type cancellation with AbortSignal
  - Type async generators and for await
---

## Explain it like I'm 10

Helpers for real-world async work, with types that stay precise. retry runs a task again if it fails and still returns the right type. A timeout rejects if the task is too slow. AbortSignal lets you cancel. Async generators produce values over time. The exercises add a typed event emitter and a debounce that only runs the last call in a burst while keeping the exact inputs of the wrapped function.

Think of calling a friend. Retry: if nobody answers, call again a few times. Timeout: hang up after 10 rings. Abort: you decide halfway through that you no longer need to call.

Example: retry(() => fetchUser(7), 3) has type Promise<User>, the same as fetchUser, so you keep all the type safety.

**Words to know**
- **Generic retry**: a retry helper whose return type follows the task's type.
- **Promise.race**: settles with whichever promise settles first, used for timeouts.
- **AbortSignal**: an object that signals cancellation.
- **Async generator**: async function* that yields values over time.
- **AsyncIterable**: something you can loop over with for await.
- **Debounce**: waiting until calls stop for a moment, then running only the last one.

## Generic retry

```typescript run
async function retry<T>(fn: (attempt: number) => Promise<T>, times: number): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= times; attempt++) {
    try {
      return await fn(attempt);          // `return await` so the catch below sees the rejection
    } catch (e) {
      lastError = e;
      console.log(`attempt ${attempt} failed`);
    }
  }
  throw lastError;
}

const value = await retry(async (n) => {
  if (n < 3) throw new Error("flaky");
  return { status: "ok" as const, attempt: n };
}, 5);
console.log(value.status, value.attempt);
```

`T` is inferred from the callback, so `value.status` is the literal `"ok"`.

## Timeouts and `AbortSignal`

```typescript
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let id: ReturnType<typeof setTimeout>;        // number in browsers, Timeout in Node
  const timeout = new Promise<never>((_, reject) => {
    id = setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(id));
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;              // json() is Promise<any>: validate in real code
}
```

`Promise<never>` for the timeout means `race([Promise<T>, Promise<never>])` is still `Promise<T>`.
`ReturnType<typeof setTimeout>` avoids the browser/Node mismatch.

## Async generators

```typescript run
async function* paginate(pages: number): AsyncGenerator<number[], void, undefined> {
  for (let p = 0; p < pages; p++) {
    await null;                       // pretend network
    yield [p * 2, p * 2 + 1];
  }
}

const all: number[] = [];
for await (const page of paginate(3)) all.push(...page);
console.log(all.join(","));
```

## Exercise: typed event emitter

Implement `on` and `emit` so handlers receive the payload type for their event. A handler list per
event, called in registration order.

```typescript exercise id=typed-emitter
type Events = { login: { user: string }; logout: undefined; error: Error };

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(payload: E[K]) => void> } = {};
  on<K extends keyof E>(event: K, fn: (payload: E[K]) => void): this {
    // TODO
    return this;
  }
  emit<K extends keyof E>(event: K, payload: E[K]): number {
    // TODO: call handlers, return how many ran
    return 0;
  }
}

const em = new Emitter<Events>();
em.on("login", (p) => console.log(`hi ${p.user}`)).on("login", () => console.log("audit"));
em.on("error", (e) => console.log(e.message));
console.log(em.emit("login", { user: "ada" }), em.emit("error", new Error("bad")), em.emit("logout", undefined));
```

```text expect id=typed-emitter
hi ada
audit
bad
2 1 0
```

```typescript solution id=typed-emitter
type Events = { login: { user: string }; logout: undefined; error: Error };

class Emitter<E extends Record<string, unknown>> {
  private handlers: { [K in keyof E]?: Array<(payload: E[K]) => void> } = {};
  on<K extends keyof E>(event: K, fn: (payload: E[K]) => void): this {
    (this.handlers[event] ??= []).push(fn);
    return this;
  }
  emit<K extends keyof E>(event: K, payload: E[K]): number {
    const list = this.handlers[event] ?? [];
    for (const fn of list) fn(payload);
    return list.length;
  }
}

const em = new Emitter<Events>();
em.on("login", (p) => console.log(`hi ${p.user}`)).on("login", () => console.log("audit"));
em.on("error", (e) => console.log(e.message));
console.log(em.emit("login", { user: "ada" }), em.emit("error", new Error("bad")), em.emit("logout", undefined));
```

## Exercise: cancellable task

`runSteps` runs steps in order and stops before a step if `signal.aborted`, returning the names that
completed. Step 2 aborts the controller. To stay runtime-independent, the cell uses a minimal
structural stand-in: any object with `aborted: boolean` fits, so a real `AbortSignal` would too.

```typescript exercise id=abortable
type SignalLike = { readonly aborted: boolean };
async function runSteps(steps: Array<[string, () => Promise<void>]>, signal: SignalLike): Promise<string[]> {
  const done: string[] = [];
  for (const [name, step] of steps) {
    // TODO: check signal before each step
    await step();
    done.push(name);
  }
  return done;
}

class Controller {
  signal = { aborted: false };
  abort() { this.signal.aborted = true; }
}
const ctrl = new Controller();
const done = await runSteps([
  ["a", async () => {}],
  ["b", async () => { ctrl.abort(); }],
  ["c", async () => {}],
], ctrl.signal);
console.log(done.join(","), ctrl.signal.aborted);
```

```text expect id=abortable
a,b true
```

```typescript solution id=abortable
type SignalLike = { readonly aborted: boolean };
async function runSteps(steps: Array<[string, () => Promise<void>]>, signal: SignalLike): Promise<string[]> {
  const done: string[] = [];
  for (const [name, step] of steps) {
    if (signal.aborted) break;
    await step();
    done.push(name);
  }
  return done;
}

class Controller {
  signal = { aborted: false };
  abort() { this.signal.aborted = true; }
}
const ctrl = new Controller();
const done = await runSteps([
  ["a", async () => {}],
  ["b", async () => { ctrl.abort(); }],
  ["c", async () => {}],
], ctrl.signal);
console.log(done.join(","), ctrl.signal.aborted);
```

## Exercise: a signature-preserving debounce

The classic live-coding task: `debounce(fn, ms)` returns a function that takes **exactly** `fn`'s
parameters (`A extends unknown[]` captures them as a tuple), plus a `cancel()` method. Only the last
call in a burst runs, `ms` after that call. To keep the output deterministic the timer is injected:
`FakeClock` has the same `set`/`clear` shape as `setTimeout`/`clearTimeout`, and `advance(ms)` runs
due timers instead of waiting.

```typescript exercise id=debounce
type Scheduler = { set(fn: () => void, ms: number): number; clear(id: number): void };

class FakeClock implements Scheduler {
  private now = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; fn: () => void }>();
  set(fn: () => void, ms: number) { const id = this.nextId++; this.timers.set(id, { at: this.now + ms, fn }); return id; }
  clear(id: number) { this.timers.delete(id); }
  advance(ms: number) {
    const end = this.now + ms;
    for (;;) {
      let due: [number, { at: number; fn: () => void }] | undefined;
      for (const t of this.timers) if (t[1].at <= end && (!due || t[1].at < due[1].at)) due = t;
      if (!due) break;
      this.timers.delete(due[0]);
      this.now = due[1].at;
      due[1].fn();
    }
    this.now = end;
  }
}

type Debounced<A extends unknown[]> = ((...args: A) => void) & { cancel(): void };

function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number, timer: Scheduler): Debounced<A> {
  // TODO: keep the pending timer id; each call clears it and schedules fn with the latest args.
  // cancel() clears any pending call.
  const d = (...args: A) => fn(...args);
  return Object.assign(d, { cancel() {} });
}

const clock = new FakeClock();
const search = debounce((q: string, page: number) => console.log(`search ${q} page ${page}`), 100, clock);
// search(1, "a");  // compile error: the tuple [q: string, page: number] is preserved

search("a", 1); clock.advance(50);
search("ab", 1); clock.advance(50);
search("abc", 2); clock.advance(100);
search("x", 1); search.cancel(); clock.advance(200);
search("y", 3); clock.advance(99);
console.log("before");
clock.advance(1);
```

```text expect id=debounce
search abc page 2
before
search y page 3
```

```typescript solution id=debounce
type Scheduler = { set(fn: () => void, ms: number): number; clear(id: number): void };

class FakeClock implements Scheduler {
  private now = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; fn: () => void }>();
  set(fn: () => void, ms: number) { const id = this.nextId++; this.timers.set(id, { at: this.now + ms, fn }); return id; }
  clear(id: number) { this.timers.delete(id); }
  advance(ms: number) {
    const end = this.now + ms;
    for (;;) {
      let due: [number, { at: number; fn: () => void }] | undefined;
      for (const t of this.timers) if (t[1].at <= end && (!due || t[1].at < due[1].at)) due = t;
      if (!due) break;
      this.timers.delete(due[0]);
      this.now = due[1].at;
      due[1].fn();
    }
    this.now = end;
  }
}

type Debounced<A extends unknown[]> = ((...args: A) => void) & { cancel(): void };

function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number, timer: Scheduler): Debounced<A> {
  let pending: number | undefined;
  const d = (...args: A) => {
    if (pending !== undefined) timer.clear(pending);
    pending = timer.set(() => { pending = undefined; fn(...args); }, ms);
  };
  return Object.assign(d, {
    cancel() { if (pending !== undefined) timer.clear(pending); pending = undefined; },
  });
}

const clock = new FakeClock();
const search = debounce((q: string, page: number) => console.log(`search ${q} page ${page}`), 100, clock);
// search(1, "a");  // compile error: the tuple [q: string, page: number] is preserved

search("a", 1); clock.advance(50);
search("ab", 1); clock.advance(50);
search("abc", 2); clock.advance(100);
search("x", 1); search.cancel(); clock.advance(200);
search("y", 3); clock.advance(99);
console.log("before");
clock.advance(1);
```

With the real timer you would type the id as `ReturnType<typeof setTimeout>`. Typing the wrapper as
`<F extends (...args: any[]) => any>(fn: F) => (...args: Parameters<F>) => void` also works; the
`A extends unknown[]` form avoids `any` and infers the tuple directly.

## Interview check

**Q: Why `return await` inside `try`?**
> Without `await`, the promise is returned before it settles, so a rejection skips the local `catch`.
> Outside a `try`, `return await` is redundant.

**Q: How do you type a timeout promise so `race` keeps `T`?**
> Type it `Promise<never>`: `never` disappears from the union `T | never`.

**Q: `setTimeout` returns `number` in one place and `Timeout` in another – how do you type it?**
> `ReturnType<typeof setTimeout>`, which follows whichever lib (`dom` or `@types/node`) is loaded.

**Q: How do you type `res.json()`?**
> It returns `Promise<any>`. Cast to a type only after runtime validation (zod, valibot), or return
> `unknown` and narrow. A bare `as T` is an unchecked assertion.
