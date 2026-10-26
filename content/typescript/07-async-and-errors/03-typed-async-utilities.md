---
title: Typed async utilities
description: Generic retry, timeouts with Promise.race, AbortSignal, typed event emitters and async iterators.
minutes: 13
objectives:
  - Write generic async helpers that preserve the wrapped function's types
  - Type cancellation with AbortSignal
  - Type async generators and for await
---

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
