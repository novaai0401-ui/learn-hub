---
title: async/await
description: What await desugars to, sequential vs parallel awaits, error handling with try/catch, and async in loops.
minutes: 12
objectives:
  - Explain async functions as promise-returning and await as a suspension point
  - Run independent work in parallel instead of accidentally serializing it
  - Handle errors and use await correctly inside loops
---

## Explain it like I'm 10

async and await let you write waiting code that reads top to bottom like normal steps, while still not freezing the program. An async function always gives back a promise, and await means "pause this function here until that promise is done".

Think of baking. You put the cake in the oven and wait, but the kitchen does not stop: someone else can wash dishes meanwhile. And if you need both a cake and cookies, you put both in at once instead of waiting for the cake first.

Example: fetching a user takes 1 second and fetching news takes 1 second. Awaiting one then the other takes 2 seconds. Starting both and awaiting them together takes about 1 second.

**Words to know**
- **async function**: a function that always returns a promise.
- **await**: pause the async function until a promise settles, then continue with its value.
- **Sequential vs parallel**: one after another, versus started together.
- **try / catch**: the way to handle a rejected awaited promise.
- **Promise.all**: wait for several promises together.

## The rules

* An `async` function **always returns a promise**: return values fulfill it, thrown errors reject it.
* `await x` converts `x` to a promise, suspends the function, and resumes it in a **microtask** when it settles (throwing on rejection).
* Code before the first `await` runs synchronously.

```js run
async function f() {
  console.log("f: before await");
  const v = await 42;
  console.log(`f: after await ${v}`);
  return v + 1;
}
const result = f();
console.log(`sync: ${Object.prototype.toString.call(result)}`);   // [object Promise], already, before any await resolves
await result.then(v => console.log(`resolved ${v}`));
```

## Sequential vs parallel

Awaiting in sequence serializes independent work. Start everything first, then await together.

```js run
const wait = (ms, v) => new Promise(r => setTimeout(r, ms, v));
const t0 = Date.now();
const a = await wait(100, "a");
const b = await wait(100, "b");
const seq = Date.now() - t0;

const t1 = Date.now();
const [c, d] = await Promise.all([wait(100, "c"), wait(100, "d")]);
const par = Date.now() - t1;
console.log(`${a}${b}${c}${d} sequential>=200: ${seq >= 195} parallel<180: ${par < 180}`);
```

## Errors

```js run
async function load(ok) {
  if (!ok) throw new Error("load failed");
  return "data";
}
async function main() {
  try {
    console.log(await load(true));
    console.log(await load(false));
  } catch (e) {
    console.log(`caught: ${e.message}`);
  } finally {
    console.log("cleanup");
  }
  // Go-style tuple helper
  const to = p => p.then(v => [null, v], e => [e, null]);
  const [err] = await to(load(false));
  console.log(`tuple err: ${err.message}`);
}
await main();
```

> `return promise` vs `return await promise` inside `try`: only `return await` lets the local `catch` see the rejection.

## Loops

* `for...of` + `await`: sequential, one at a time.
* `array.map(async ...)` returns an array of promises: wrap in `Promise.all` for parallel.
* `forEach(async ...)` fires everything and **does not wait**; code after it runs first.

```js run
const ids = [3, 1, 2];
const fetchItem = id => new Promise(r => setTimeout(r, id * 10, `item${id}`));
const out = [];
ids.forEach(async id => out.push(await fetchItem(id)));
console.log(`after forEach: ${out.length}`);
const all = await Promise.all(ids.map(fetchItem));
console.log(all.join(","));     // order of input, not completion
```

## Exercise: fix the serialized dashboard

`loadDashboard` awaits three independent requests one after another. Make them run in parallel, keeping the returned shape. The check prints whether it finished in under 150 ms.

```js exercise id=parallel-await
const api = (ms, v) => new Promise(r => setTimeout(r, ms, v));
async function loadDashboard() {
  const user = await api(80, "ada");
  const notifications = await api(80, 3);
  const settings = await api(80, "dark");
  return { user, notifications, settings };
}
const start = Date.now();
const data = await loadDashboard();
console.log(data);
console.log(Date.now() - start < 150 ? "fast" : "slow");
```

```text expect id=parallel-await
{
  "user": "ada",
  "notifications": 3,
  "settings": "dark"
}
fast
```

```js solution id=parallel-await
const api = (ms, v) => new Promise(r => setTimeout(r, ms, v));
async function loadDashboard() {
  const [user, notifications, settings] = await Promise.all([api(80, "ada"), api(80, 3), api(80, "dark")]);
  return { user, notifications, settings };
}
const start = Date.now();
const data = await loadDashboard();
console.log(data);
console.log(Date.now() - start < 150 ? "fast" : "slow");
```

## Exercise: retry with backoff

Write `retry(fn, attempts, baseMs)` that awaits `fn()`; on failure waits `baseMs * 2 ** i` and retries, up to `attempts` total tries, then rethrows the last error. Log each failure as `attempt N failed`.

```js exercise id=retry-backoff
async function retry(fn, attempts, baseMs) {
  // TODO
  return fn();
}
let calls = 0;
const flaky = async () => { calls++; if (calls < 3) throw new Error(`fail ${calls}`); return `ok after ${calls}`; };
console.log(await retry(flaky, 5, 1));
calls = -10;
try { await retry(flaky, 2, 1); } catch (e) { console.log(`gave up: ${e.message}`); }
```

```text expect id=retry-backoff
attempt 1 failed
attempt 2 failed
ok after 3
attempt 1 failed
attempt 2 failed
gave up: fail -8
```

```js solution id=retry-backoff
async function retry(fn, attempts, baseMs) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      console.log(`attempt ${i + 1} failed`);
      if (i < attempts - 1) await new Promise(r => setTimeout(r, baseMs * 2 ** i));
    }
  }
  throw lastErr;
}
let calls = 0;
const flaky = async () => { calls++; if (calls < 3) throw new Error(`fail ${calls}`); return `ok after ${calls}`; };
console.log(await retry(flaky, 5, 1));
calls = -10;
try { await retry(flaky, 2, 1); } catch (e) { console.log(`gave up: ${e.message}`); }
```

## Interview check

**Q: What does an async function return if you `return 5`?**
> A promise fulfilled with 5. If it throws, a rejected promise. It never returns a raw value.

**Q: How do you run awaits in parallel?**
> Create the promises first (starting the work), then `await Promise.all([...])` (or `allSettled` if partial failure is OK).

**Q: Why doesn't `forEach` work with `await`?**
> `forEach` ignores the promises its callback returns, so nothing waits. Use `for...of` (sequential) or `Promise.all(arr.map(...))` (parallel).

**Q: Does `await` block the thread?**
> No. It suspends only that async function; the event loop keeps running other tasks. The continuation is queued as a microtask when the awaited promise settles.
