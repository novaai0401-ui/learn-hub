---
title: "More machine-coding classics: call, apply, new, a mini Observable and fetchWithRetry"
description: Polyfill Function.prototype.call/apply and the new operator, build a cancellable Observable with operators, and combine exponential backoff with per-attempt timeouts.
minutes: 15
objectives:
  - Implement myCall and myApply with a Symbol-keyed temporary method
  - Implement myNew including the primitive-return rule
  - Build an Observable with subscribe, teardown, map and filter
  - Implement fetchWithRetry with exponential backoff and an AbortSignal timeout per attempt
---

## Explain it like I'm 10

More "rebuild it yourself" puzzles. You write your own call and apply (run a function with a chosen this), your own new (make an object from a constructor), a tiny Observable (a stream of values you can subscribe to and cancel), and a fetch that retries with growing waits and gives up on each try after a time limit.

Think of a newspaper subscription for the Observable: you sign up, papers arrive one by one, and you can cancel any time, which stops deliveries and tidies up. The retry is like knocking on a door: knock, wait 1 second, knock, wait 2, then 4, and only wait so long at the door each time.

Example: with a 10 ms limit per try and a 2 ms starting wait, try 0 hangs and is cancelled at 10 ms; wait 2 ms; try 1 gets a 503 server error; wait 4 ms; try 2 succeeds, so you get its answer.

**Words to know**
- **call / apply**: run a function with a chosen this; apply takes arguments as a list.
- **Symbol key**: a unique property name that cannot clash with existing ones.
- **new**: create an object linked to a prototype and run the constructor on it.
- **Observable**: a source of values over time, with subscribe and unsubscribe.
- **Teardown**: clean-up that runs when a subscription ends.
- **Exponential backoff**: waiting longer between each retry, often doubling.
- **AbortSignal timeout**: a signal that cancels an attempt after a time limit.

## call and apply

`fn.call(thisArg, ...args)` invokes `fn` with `this` set. The classic trick: temporarily attach `fn` as a method of `thisArg`, call it as a method (implicit binding), then remove it. A `Symbol` key avoids clobbering a real property.

```js run
Function.prototype.myCall = function (thisArg, ...args) {
  if (typeof this !== "function") throw new TypeError("not callable");
  const ctx = thisArg == null ? globalThis : Object(thisArg); // sloppy-mode semantics; boxes primitives
  const key = Symbol("fn");
  ctx[key] = this;
  try { return ctx[key](...args); } finally { delete ctx[key]; }
};
function greet(greeting, punct) { return `${greeting}, ${this.name}${punct}`; }
console.log(greet.myCall({ name: "Ada" }, "Hello", "!"));
console.log(function () { return typeof this; }.myCall(42));
```

Note: real `call` in strict-mode functions passes primitives and `null` unboxed; a polyfill cannot fully reproduce that without `Reflect.apply`, which interviewers usually rule out.

```js exercise id=my-apply-new
// 1. Implement myApply(thisArg, argsArray) (argsArray may be null/undefined).
// 2. Implement myNew(Ctor, ...args):
//    - create an object whose prototype is Ctor.prototype
//    - call Ctor with that object as this
//    - if Ctor returns an object (or function), return that; otherwise return the new object
Function.prototype.myApply = function (thisArg, argsArray) {
  // TODO
};
function myNew(Ctor, ...args) {
  // TODO
}

function sum(a, b) { return this.base + a + b; }
console.log(sum.myApply({ base: 10 }, [1, 2]));
console.log((function () { return arguments.length; }).myApply(null));

function Person(name) { this.name = name; }
Person.prototype.hi = function () { return `hi ${this.name}`; };
const p = myNew(Person, "Lin");
console.log(p.hi(), p instanceof Person);

function ReturnsObject() { this.a = 1; return { b: 2 }; }
function ReturnsPrimitive() { this.a = 1; return 42; }
console.log(JSON.stringify(myNew(ReturnsObject)), JSON.stringify(myNew(ReturnsPrimitive)));
```

```text expect id=my-apply-new
13
0
hi Lin true
{"b":2} {"a":1}
```

```js solution id=my-apply-new
Function.prototype.myApply = function (thisArg, argsArray) {
  if (typeof this !== "function") throw new TypeError("not callable");
  const ctx = thisArg == null ? globalThis : Object(thisArg);
  const key = Symbol("fn");
  ctx[key] = this;
  try { return ctx[key](...(argsArray ?? [])); } finally { delete ctx[key]; }
};
function myNew(Ctor, ...args) {
  const obj = Object.create(Ctor.prototype);
  const result = Ctor.apply(obj, args);
  return (result !== null && typeof result === "object") || typeof result === "function" ? result : obj;
}

function sum(a, b) { return this.base + a + b; }
console.log(sum.myApply({ base: 10 }, [1, 2]));
console.log((function () { return arguments.length; }).myApply(null));

function Person(name) { this.name = name; }
Person.prototype.hi = function () { return `hi ${this.name}`; };
const p = myNew(Person, "Lin");
console.log(p.hi(), p instanceof Person);

function ReturnsObject() { this.a = 1; return { b: 2 }; }
function ReturnsPrimitive() { this.a = 1; return 42; }
console.log(JSON.stringify(myNew(ReturnsObject)), JSON.stringify(myNew(ReturnsPrimitive)));
```

## A mini Observable

An Observable is a lazy **function from an observer to a teardown**. Nothing runs until `subscribe`; each subscription runs the producer again (cold); `unsubscribe` calls the teardown and stops delivery. Operators return new Observables that subscribe to the source.

Contrast with a Promise: eager, one value, not cancellable, always async. Observables: lazy, zero to many values, cancellable, sync or async.

```js exercise id=mini-observable
// Implement Observable with:
//  - subscribe(observer) where observer has optional next/error/complete; returns { unsubscribe }
//  - after complete/error or unsubscribe, no further callbacks are delivered and teardown runs once
//  - map(fn) and filter(pred) operators returning new Observables
class Observable {
  constructor(producer) { this.producer = producer; }
  subscribe(observer) {
    // TODO
    this.producer(observer);
    return { unsubscribe() {} };
  }
  map(fn) { /* TODO */ return this; }
  filter(pred) { /* TODO */ return this; }
}

const log = [];
const numbers = new Observable(obs => {
  log.push("start");
  [1, 2, 3, 4, 5].forEach(n => obs.next(n));
  obs.complete();
  obs.next(99);                       // must be ignored
  return () => log.push("teardown");
});
numbers.filter(n => n % 2).map(n => n * 10).subscribe({
  next: v => log.push(`next ${v}`),
  complete: () => log.push("done"),
});

const ticks = new Observable(obs => {
  let i = 0;
  const id = setInterval(() => obs.next(i++), 1);
  return () => { clearInterval(id); log.push("interval cleared"); };
});
let stopped;
const finished = new Promise(r => (stopped = r));
const sub = ticks.subscribe({ next: v => { log.push(`tick ${v}`); if (v === 2) { sub.unsubscribe(); stopped(); } } });
await finished; // wait for the third tick, however slow the timer is
console.log(log.join("\n"));
```

```text expect id=mini-observable
start
next 10
next 30
next 50
done
teardown
tick 0
tick 1
tick 2
interval cleared
```

```js solution id=mini-observable
class Observable {
  constructor(producer) { this.producer = producer; }
  subscribe(observer) {
    let closed = false, teardown = null, torn = false;
    const cleanup = () => {
      closed = true;
      if (teardown && !torn) { torn = true; teardown(); }
    };
    const safe = {
      next: v => { if (!closed) observer.next?.(v); },
      error: e => { if (!closed) { closed = true; observer.error?.(e); cleanup(); } },
      complete: () => { if (!closed) { closed = true; observer.complete?.(); cleanup(); } },
    };
    const sub = { unsubscribe: cleanup };
    teardown = this.producer(safe) ?? null;
    if (closed) cleanup();              // completed synchronously before teardown was known
    return sub;
  }
  map(fn) {
    return new Observable(obs => {
      const s = this.subscribe({ next: v => obs.next(fn(v)), error: e => obs.error(e), complete: () => obs.complete() });
      return () => s.unsubscribe();
    });
  }
  filter(pred) {
    return new Observable(obs => {
      const s = this.subscribe({ next: v => { if (pred(v)) obs.next(v); }, error: e => obs.error(e), complete: () => obs.complete() });
      return () => s.unsubscribe();
    });
  }
}

const log = [];
const numbers = new Observable(obs => {
  log.push("start");
  [1, 2, 3, 4, 5].forEach(n => obs.next(n));
  obs.complete();
  obs.next(99);
  return () => log.push("teardown");
});
numbers.filter(n => n % 2).map(n => n * 10).subscribe({
  next: v => log.push(`next ${v}`),
  complete: () => log.push("done"),
});

const ticks = new Observable(obs => {
  let i = 0;
  const id = setInterval(() => obs.next(i++), 1);
  return () => { clearInterval(id); log.push("interval cleared"); };
});
let stopped;
const finished = new Promise(r => (stopped = r));
const sub = ticks.subscribe({ next: v => { log.push(`tick ${v}`); if (v === 2) { sub.unsubscribe(); stopped(); } } });
await finished; // wait for the third tick, however slow the timer is
console.log(log.join("\n"));
```

## fetchWithRetry: backoff plus per-attempt timeout

Requirements interviewers usually state: retry on network errors and 5xx (not 4xx), exponential backoff (`base * 2^attempt`, often with jitter), a timeout **per attempt** via `AbortSignal.timeout(ms)` or a manual `AbortController`, and an outer signal that cancels everything. The fetcher is injected so the code can be tested without a network.

```js run
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(id); reject(signal.reason); }, { once: true });
});
console.log(typeof AbortSignal.timeout, typeof AbortSignal.any);
await sleep(1);
console.log("slept");
```

```js exercise id=fetch-retry
// Implement fetchWithRetry(fetcher, { retries, baseDelay, timeout }).
// - call fetcher(attempt, signal); signal must abort after `timeout` ms for that attempt
// - resolve with the response if res.status < 500
// - retry on a thrown error (including a timeout abort) or status >= 500, waiting baseDelay * 2**attempt
// - after `retries` retries, throw the last error, or Error("HTTP <status>") for a 5xx
// Push "attempt <n>" and "wait <ms>" into log so the schedule is visible.
const log = [];
async function fetchWithRetry(fetcher, { retries, baseDelay, timeout }) {
  // TODO
  return fetcher(0, undefined);
}

// fake server: attempt 0 hangs past the timeout, attempt 1 returns 503, attempt 2 succeeds
function fakeFetch(attempt, signal) {
  return new Promise((resolve, reject) => {
    const delay = attempt === 0 ? 50 : 1;
    const id = setTimeout(() => resolve({ status: attempt === 1 ? 503 : 200, body: `ok on ${attempt}` }), delay);
    signal?.addEventListener("abort", () => { clearTimeout(id); reject(new Error("timeout")); }, { once: true });
  });
}
const res = await fetchWithRetry(fakeFetch, { retries: 3, baseDelay: 2, timeout: 10 });
log.push(res.body);
try { await fetchWithRetry(async () => ({ status: 500 }), { retries: 1, baseDelay: 1, timeout: 10 }); }
catch (e) { log.push(`failed: ${e.message}`); }
console.log(log.join("\n"));
```

```text expect id=fetch-retry
attempt 0
wait 2
attempt 1
wait 4
attempt 2
ok on 2
attempt 0
wait 1
attempt 1
failed: HTTP 500
```

```js solution id=fetch-retry
const log = [];
async function fetchWithRetry(fetcher, { retries, baseDelay, timeout }) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    log.push(`attempt ${attempt}`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("timeout")), timeout);
    try {
      const res = await fetcher(attempt, controller.signal);
      if (res.status < 500) return res;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) {
      const wait = baseDelay * 2 ** attempt;
      log.push(`wait ${wait}`);
      await new Promise(r => setTimeout(r, wait));
    }
  }
  throw lastError;
}

function fakeFetch(attempt, signal) {
  return new Promise((resolve, reject) => {
    const delay = attempt === 0 ? 50 : 1;
    const id = setTimeout(() => resolve({ status: attempt === 1 ? 503 : 200, body: `ok on ${attempt}` }), delay);
    signal?.addEventListener("abort", () => { clearTimeout(id); reject(new Error("timeout")); }, { once: true });
  });
}
const res = await fetchWithRetry(fakeFetch, { retries: 3, baseDelay: 2, timeout: 10 });
log.push(res.body);
try { await fetchWithRetry(async () => ({ status: 500 }), { retries: 1, baseDelay: 1, timeout: 10 }); }
catch (e) { log.push(`failed: ${e.message}`); }
console.log(log.join("\n"));
```

In production add jitter (`wait * (0.5 + Math.random())`) so many clients do not retry in lockstep, honor `Retry-After`, retry only idempotent requests (or ones with an idempotency key), and combine an outer cancel signal with the per-attempt one via `AbortSignal.any([outer, AbortSignal.timeout(ms)])`.

## Interview check

**Q: Why use a Symbol key in a `call` polyfill?**
> The function is attached to `thisArg` temporarily; a unique Symbol cannot collide with or overwrite an existing property, and it is removed in `finally`.

**Q: What does `new` do, step by step?**
> Creates an object with `[[Prototype]]` = `Ctor.prototype`, calls `Ctor` with `this` bound to it, and returns the constructor's return value if it is an object or function, otherwise the new object. Class constructors additionally throw if called without `new`.

**Q: Observable vs Promise?**
> Promise: eager, single value, not cancellable, always resolves asynchronously, multicast to all `.then`s. Observable: lazy, 0..n values, cancellable via unsubscribe/teardown, can emit synchronously, cold by default (each subscriber re-runs the producer).

**Q: Which failures should a retry wrapper retry?**
> Network errors, timeouts, 5xx and 429 (respecting `Retry-After`); not other 4xx. Only idempotent operations, or ones protected by an idempotency key, with capped exponential backoff and jitter.

**Q: Why a timeout per attempt rather than one overall timeout?**
> A single hung attempt would consume the whole budget and no retry would happen. Use a per-attempt signal, and optionally an overall deadline combined with `AbortSignal.any`.
