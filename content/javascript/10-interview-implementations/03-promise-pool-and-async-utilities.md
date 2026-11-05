---
title: Promise pool, sequencing and async utilities
description: Concurrency-limited task pools, run-in-series, retry, and a cached request dedupe — the async coding round.
minutes: 15
objectives:
  - Implement a concurrency-limited promise pool that preserves result order
  - Run tasks in series with reduce or a loop
  - Deduplicate in-flight requests and add retry around tasks
---

## Explain it like I'm 10

When you have many slow jobs, like 100 downloads, running them all at once can overload things, and running them one by one is slow. A promise pool runs only a few at a time and starts the next job as soon as one finishes. The lesson also covers running jobs strictly in order, each one getting the previous result, and sharing one request when several parts ask for the same thing at once.

Think of a car wash with 3 bays. Ten cars arrive. Three go in; whenever one comes out, the next car enters. Results are written down in the order the cars arrived, not the order they finished.

Example: two buttons both ask for user 7 at the same moment. Dedupe sends one request and gives both the same answer.

**Words to know**
- **Concurrency limit**: the maximum number of jobs running at the same time.
- **Promise pool**: a runner that keeps up to N promises active.
- **Series**: running jobs one after another.
- **Task function (thunk)**: a function that starts the job only when called; a pool needs these because a promise has already started.
- **Dedupe (in-flight)**: reusing the same pending promise for identical requests.

## The problem

You have 100 URLs and must not open more than N requests at once. `Promise.all(urls.map(fetch))` starts all 100. A **pool** keeps exactly `limit` tasks in flight: when one finishes, start the next. Tasks must be **functions** returning promises (a promise has already started).

```js run
async function runPool(tasks, limit) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;                 // claim synchronously: no race in single-threaded JS
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}
let active = 0, peak = 0;
const task = (ms, v) => async () => {
  active++; peak = Math.max(peak, active);
  await new Promise(r => setTimeout(r, ms));
  active--;
  return v;
};
const out = await runPool([task(30, "a"), task(10, "b"), task(20, "c"), task(5, "d"), task(5, "e")], 2);
console.log(`${out.join("")} peak=${peak}`);
```

## Exercise: pool with settled results and progress

Write `pool(tasks, limit, onProgress)` resolving to an array of `{ status, value | reason }` in input order (never rejecting), calling `onProgress(done, total)` after each task. It must never exceed `limit` concurrent tasks.

```js exercise id=promise-pool
async function pool(tasks, limit, onProgress = () => {}) {
  // TODO
  return [];
}
let active = 0, peak = 0;
const make = (ms, v, fail) => async () => {
  active++; peak = Math.max(peak, active);
  await new Promise(r => setTimeout(r, ms));
  active--;
  if (fail) throw new Error(v);
  return v;
};
const progress = [];
const res = await pool([make(20, "a"), make(5, "b", true), make(10, "c"), make(5, "d"), make(1, "e")], 2, (d, t) => progress.push(`${d}/${t}`));
console.log(res.map(r => (r.status === "fulfilled" ? r.value : `!${r.reason.message}`)).join(" "));
console.log(`peak=${peak} progress=${progress.join(",")}`);
console.log((await pool([], 3)).length);
```

```text expect id=promise-pool
a !b c d e
peak=2 progress=1/5,2/5,3/5,4/5,5/5
0
```

```js solution id=promise-pool
async function pool(tasks, limit, onProgress = () => {}) {
  const results = new Array(tasks.length);
  let next = 0, done = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await tasks[i]() };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
      onProgress(++done, tasks.length);
    }
  }
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, worker);
  await Promise.all(workers);
  return results;
}
let active = 0, peak = 0;
const make = (ms, v, fail) => async () => {
  active++; peak = Math.max(peak, active);
  await new Promise(r => setTimeout(r, ms));
  active--;
  if (fail) throw new Error(v);
  return v;
};
const progress = [];
const res = await pool([make(20, "a"), make(5, "b", true), make(10, "c"), make(5, "d"), make(1, "e")], 2, (d, t) => progress.push(`${d}/${t}`));
console.log(res.map(r => (r.status === "fulfilled" ? r.value : `!${r.reason.message}`)).join(" "));
console.log(`peak=${peak} progress=${progress.join(",")}`);
console.log((await pool([], 3)).length);
```

## Exercise: run in series

Write `series(tasks)` that runs task functions one after another (each gets the previous result) and resolves with the final result. Use `reduce` over promises.

```js exercise id=promise-series
function series(tasks, initial) {
  // TODO
  return Promise.resolve(initial);
}
const order = [];
const step = (name, ms, f) => prev => new Promise(r => setTimeout(() => { order.push(name); r(f(prev)); }, ms));
const result = await series([step("x", 20, v => v + 1), step("y", 1, v => v * 10), step("z", 5, v => v - 3)], 1);
console.log(`${result} ${order.join("")}`);
```

```text expect id=promise-series
17 xyz
```

```js solution id=promise-series
function series(tasks, initial) {
  return tasks.reduce((p, task) => p.then(task), Promise.resolve(initial));
}
const order = [];
const step = (name, ms, f) => prev => new Promise(r => setTimeout(() => { order.push(name); r(f(prev)); }, ms));
const result = await series([step("x", 20, v => v + 1), step("y", 1, v => v * 10), step("z", 5, v => v - 3)], 1);
console.log(`${result} ${order.join("")}`);
```

## Exercise: dedupe in-flight requests

Write `dedupe(fetcher)` returning `get(key)`: concurrent calls with the same key share one in-flight promise; once it settles the entry is removed (a later call fetches again). Failed requests must not be cached.

```js exercise id=dedupe-requests
function dedupe(fetcher) {
  // TODO
  return key => fetcher(key);
}
let calls = 0;
const get = dedupe(async key => { calls++; await new Promise(r => setTimeout(r, 5)); if (key === "bad") throw new Error("fail"); return `${key}#${calls}`; });
const [a, b, c] = await Promise.all([get("u1"), get("u1"), get("u2")]);
console.log(`${a} ${b} ${c} calls=${calls}`);
console.log(await get("u1"));
await Promise.allSettled([get("bad"), get("bad")]);
await get("bad").catch(e => console.log(`${e.message} calls=${calls}`));
```

```text expect id=dedupe-requests
u1#2 u1#2 u2#2 calls=2
u1#3
fail calls=5
```

```js solution id=dedupe-requests
function dedupe(fetcher) {
  const inflight = new Map();
  return key => {
    if (inflight.has(key)) return inflight.get(key);
    const p = Promise.resolve()
      .then(() => fetcher(key))
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}
let calls = 0;
const get = dedupe(async key => { calls++; await new Promise(r => setTimeout(r, 5)); if (key === "bad") throw new Error("fail"); return `${key}#${calls}`; });
const [a, b, c] = await Promise.all([get("u1"), get("u1"), get("u2")]);
console.log(`${a} ${b} ${c} calls=${calls}`);
console.log(await get("u1"));
await Promise.allSettled([get("bad"), get("bad")]);
await get("bad").catch(e => console.log(`${e.message} calls=${calls}`));
```

## Interview check

**Q: Why must a pool take functions, not promises?**
> A promise represents work that has already started. To control when work starts, you need thunks (`() => fetch(url)`) the pool can invoke when a slot frees up.

**Q: Is `next++` in concurrent workers a race condition?**
> No. JS runs one piece of code at a time on a thread; `const i = next++` executes synchronously between awaits, so two workers can never claim the same index.

**Q: How would you make the pool fail fast?**
> Reject the outer promise on the first error and stop claiming new tasks (set a flag the workers check); optionally abort in-flight tasks with an `AbortController` passed to each task.

**Q: What is request deduplication and where is it used?**
> Sharing one in-flight promise among concurrent callers for the same key. React Query/SWR do this; Next.js dedupes identical `fetch` calls during a render.
