---
title: From callbacks to promises
description: Why callbacks hurt, promise states, then-chaining semantics, error propagation and promisify.
minutes: 13
objectives:
  - Explain inversion of control and callback hell
  - Describe promise states and how then() returns a new promise
  - Propagate and recover from errors in a chain; write promisify
---

## Explain it like I'm 10

Some jobs take time, like fetching data over the internet. JavaScript does not stop and wait; it carries on and gets told later. The old way was to pass a "call me back" function. The newer way is a promise: an object that stands for a result that will arrive later.

Think of ordering at a burger shop. A callback is giving the cashier your phone number and trusting them to call. A promise is getting a buzzer: it will light up with your burger or with "sorry, we are out", and you decide what to do when it does.

Example: getUser then getOrders then show them. With callbacks that nests three levels deep. With promises you write getUser().then(getOrders).then(show), and one catch at the end handles any failure.

**Words to know**
- **Asynchronous**: work that finishes later while other code keeps running.
- **Callback**: a function you hand over to be called when work finishes.
- **Inversion of control**: trusting someone else's code to call yours correctly.
- **Promise**: an object for a future value, which is pending, then fulfilled or rejected.
- **then / catch**: attach what to do on success / on failure; then returns a new promise.
- **promisify**: wrap a callback-style function so it returns a promise.

## Callbacks and inversion of control

A callback API hands your continuation to someone else's code. It might call it twice, never, synchronously, or swallow errors. Error-first callbacks (`(err, result) => {}`) plus nesting produce the "pyramid of doom".

A **promise** is a placeholder object for a future value, with three states: **pending → fulfilled** or **pending → rejected**. Settling happens once; later `resolve`/`reject` calls are ignored. Handlers always run **asynchronously** (as microtasks), even if the promise is already settled.

```js run
const p = new Promise((resolve, reject) => {
  console.log("executor runs synchronously");
  resolve(1);
  resolve(2);           // ignored
  reject(new Error());  // ignored
});
p.then(v => console.log(`then: ${v}`));
console.log("after then()");
```

## then() returns a new promise

What the handler does decides the next promise:

| Handler... | Next promise |
|---|---|
| returns a value | fulfills with it |
| returns a promise/thenable | adopts its state |
| throws | rejects with the error |
| is missing | passes the value/reason through |

```js run
Promise.resolve(2)
  .then(x => x * 10)
  .then(x => Promise.resolve(x + 1))
  .then(x => { throw new Error(`bad ${x}`); })
  .then(() => console.log("skipped"))
  .catch(e => { console.log(`caught ${e.message}`); return "recovered"; })
  .finally(() => console.log("finally gets no value"))
  .then(v => console.log(v));
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

> **Forgetting `return`** inside `.then` is the #1 promise bug: the chain continues immediately with `undefined` while the inner work runs unattached and its errors become unhandled rejections.

## promisify

```js run
function promisify(fn) {
  return (...args) => new Promise((resolve, reject) => {
    fn(...args, (err, value) => (err ? reject(err) : resolve(value)));
  });
}
function readConfig(name, cb) {
  setTimeout(() => (name ? cb(null, { name }) : cb(new Error("no name"))), 0);
}
const readConfigP = promisify(readConfig);
readConfigP("app").then(c => console.log(c.name));
readConfigP("").catch(e => console.log(e.message));
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Exercise: sequential chain

`fetchUser(id)` and `fetchPosts(user)` return promises. Using only `.then` / `.catch` (no async/await), print `ada has 2 posts`, then for id 99 print `error: user 99 not found`.

```js exercise id=promise-chain
const users = { 1: { name: "ada" } };
const fetchUser = id => new Promise((res, rej) => setTimeout(() => users[id] ? res(users[id]) : rej(new Error(`user ${id} not found`)), 0));
const fetchPosts = user => Promise.resolve(user.name === "ada" ? ["p1", "p2"] : []);

function report(id) {
  // TODO: return a promise chain that logs the summary or the error
  return Promise.resolve();
}
await report(1).then(() => report(99));
```

```text expect id=promise-chain
ada has 2 posts
error: user 99 not found
```

```js solution id=promise-chain
const users = { 1: { name: "ada" } };
const fetchUser = id => new Promise((res, rej) => setTimeout(() => users[id] ? res(users[id]) : rej(new Error(`user ${id} not found`)), 0));
const fetchPosts = user => Promise.resolve(user.name === "ada" ? ["p1", "p2"] : []);

function report(id) {
  return fetchUser(id)
    .then(user => fetchPosts(user).then(posts => `${user.name} has ${posts.length} posts`))
    .then(msg => console.log(msg))
    .catch(e => console.log(`error: ${e.message}`));
}
await report(1).then(() => report(99));
```

## Exercise: delay and timeout

Write `delay(ms, value)` resolving with `value` after `ms`, and `withTimeout(promise, ms)` that rejects with `Error("timeout")` if `promise` has not settled within `ms`.

```js exercise id=with-timeout
function delay(ms, value) { /* TODO */ return Promise.resolve(value); }
function withTimeout(promise, ms) { /* TODO */ return promise; }

withTimeout(delay(10, "fast"), 50).then(v => console.log(v));
await withTimeout(delay(80, "slow"), 20).catch(e => console.log(e.message));
```

```text expect id=with-timeout
fast
timeout
```

```js solution id=with-timeout
function delay(ms, value) { return new Promise(res => setTimeout(res, ms, value)); }
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("timeout")), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

withTimeout(delay(10, "fast"), 50).then(v => console.log(v));
await withTimeout(delay(80, "slow"), 20).catch(e => console.log(e.message));
```

## Interview check

**Q: What are the states of a promise? Can it change after settling?**
> Pending, fulfilled, rejected. Once settled it is immutable; extra `resolve`/`reject` calls are no-ops.

**Q: Is the executor synchronous?**
> Yes, the function passed to `new Promise` runs immediately. Only `then`/`catch`/`finally` callbacks are deferred (microtasks).

**Q: `.then(f, g)` vs `.then(f).catch(g)`?**
> In the first, `g` does not catch errors thrown by `f`. In the second it does, because `catch` is attached to the promise returned by `then(f)`.

**Q: What is an unhandled rejection?**
> A rejected promise with no rejection handler by the end of the microtask checkpoint. Browsers fire `unhandledrejection`; Node (15+) crashes the process by default.
