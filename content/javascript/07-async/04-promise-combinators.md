---
title: Promise combinators and cancellation
description: all, allSettled, race and any compared, implementing them, and cancelling work with AbortController.
minutes: 13
objectives:
  - Pick the right combinator for fail-fast, partial-failure, first-wins and first-success
  - Implement Promise.allSettled and Promise.any from scratch
  - Cancel async work with AbortController and AbortSignal.timeout
---

## Explain it like I'm 10

When you have several promises at once, combinators decide how to wait for them as a group. Wait for all and fail if any fail; wait for all and report each result; take whichever finishes first; or take the first one that succeeds. There is also a standard way to say "stop, I no longer need this".

Think of four ways to run a relay with friends. "All": everyone must finish or the team loses. "All settled": you write down how each friend did. "Race": first across the line, win or trip. "Any": the first to finish successfully wins.

Example: three weather servers. Promise.any gives you the first good answer even if one server is down. AbortController lets you cancel the slow ones once you have it.

**Words to know**
- **Promise.all**: fulfils with every result, or rejects as soon as one fails.
- **Promise.allSettled**: waits for all and reports each as fulfilled or rejected.
- **Promise.race**: settles like the first promise to settle.
- **Promise.any**: fulfils with the first success; rejects only if all fail.
- **AbortController / AbortSignal**: an object for sending a cancel signal to async work.

## The four combinators

| Combinator | Fulfills when | Rejects when | Typical use |
|---|---|---|---|
| `Promise.all` | all fulfill (array in input order) | **first** rejection | dependent data, fail fast |
| `Promise.allSettled` | all settle (never rejects) | never | batch where partial failure is OK |
| `Promise.race` | first to settle fulfills | first to settle rejects | timeouts |
| `Promise.any` | first fulfillment | all reject → `AggregateError` | fastest mirror/CDN |

```js run
const ok = (ms, v) => new Promise(r => setTimeout(r, ms, v));
const fail = (ms, m) => new Promise((_, j) => setTimeout(j, ms, new Error(m)));

console.log(await Promise.all([ok(20, "a"), ok(10, "b")]));
try { await Promise.all([ok(20, "a"), fail(10, "boom")]); } catch (e) { console.log(`all: ${e.message}`); }
console.log(await Promise.allSettled([ok(5, 1), fail(5, "x")]).then(rs => rs.map(r => r.status).join(",")));
console.log(await Promise.race([ok(30, "slow"), ok(10, "fast")]));
console.log(await Promise.any([fail(5, "e1"), ok(15, "winner")]));
try { await Promise.any([fail(5, "e1"), fail(5, "e2")]); } catch (e) { console.log(`${e.constructor.name}: ${e.errors.map(x => x.message)}`); }
```

> `Promise.all` rejecting does **not** cancel the other operations: they keep running and their results are discarded. Cancellation needs an `AbortSignal`.

## Cancellation with AbortController

`fetch(url, { signal })` rejects with an `AbortError` when the controller aborts. Your own async functions can honor a signal too:

```js run
function sleep(ms, { signal } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms, "done");
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(signal.reason); }, { once: true });
  });
}
const ctrl = new AbortController();
setTimeout(() => ctrl.abort(new Error("user navigated away")), 10);
try { await sleep(1000, { signal: ctrl.signal }); } catch (e) { console.log(e.message); }
try { await sleep(1000, { signal: AbortSignal.timeout(10) }); } catch (e) { console.log(e.name); }
```

In React effects, create a controller per effect run and abort it in the cleanup to avoid setting state from stale requests (race conditions on fast typing).

## Exercise: implement allSettled

Write `allSettled(iterable)` without using `Promise.allSettled`. Results must be in input order and non-promise values must be accepted.

```js exercise id=impl-allsettled
function allSettled(iterable) {
  // TODO
  return Promise.resolve([]);
}
const results = await allSettled([
  new Promise(r => setTimeout(r, 20, "slow")),
  Promise.reject(new Error("nope")),
  42,
]);
console.log(results.map(r => r.status === "fulfilled" ? `ok:${r.value}` : `err:${r.reason.message}`).join(" "));
console.log((await allSettled([])).length);
```

```text expect id=impl-allsettled
ok:slow err:nope ok:42
0
```

```js solution id=impl-allsettled
function allSettled(iterable) {
  const items = Array.from(iterable);
  return new Promise(resolve => {
    const out = new Array(items.length);
    let pending = items.length;
    if (pending === 0) return resolve(out);
    items.forEach((item, i) => {
      Promise.resolve(item).then(
        value => { out[i] = { status: "fulfilled", value }; },
        reason => { out[i] = { status: "rejected", reason }; },
      ).then(() => { if (--pending === 0) resolve(out); });
    });
  });
}
const results = await allSettled([
  new Promise(r => setTimeout(r, 20, "slow")),
  Promise.reject(new Error("nope")),
  42,
]);
console.log(results.map(r => r.status === "fulfilled" ? `ok:${r.value}` : `err:${r.reason.message}`).join(" "));
console.log((await allSettled([])).length);
```

## Exercise: implement any

Write `any(promises)` resolving with the first fulfillment, or rejecting with an `AggregateError` (message `"All promises were rejected"`) holding all reasons in input order.

```js exercise id=impl-any
function any(promises) {
  // TODO
  return Promise.reject(new Error("not implemented"));
}
const wait = (ms, v, bad) => new Promise((res, rej) => setTimeout(() => (bad ? rej(new Error(v)) : res(v)), ms));
console.log(await any([wait(30, "a"), wait(5, "x", true), wait(10, "b")]));
try { await any([wait(10, "e1", true), wait(5, "e2", true)]); }
catch (e) { console.log(`${e instanceof AggregateError} ${e.message} ${e.errors.map(x => x.message).join(",")}`); }
```

```text expect id=impl-any
b
true All promises were rejected e1,e2
```

```js solution id=impl-any
function any(promises) {
  const items = Array.from(promises);
  return new Promise((resolve, reject) => {
    const errors = new Array(items.length);
    let pending = items.length;
    if (pending === 0) return reject(new AggregateError([], "All promises were rejected"));
    items.forEach((p, i) => {
      Promise.resolve(p).then(resolve, err => {
        errors[i] = err;
        if (--pending === 0) reject(new AggregateError(errors, "All promises were rejected"));
      });
    });
  });
}
const wait = (ms, v, bad) => new Promise((res, rej) => setTimeout(() => (bad ? rej(new Error(v)) : res(v)), ms));
console.log(await any([wait(30, "a"), wait(5, "x", true), wait(10, "b")]));
try { await any([wait(10, "e1", true), wait(5, "e2", true)]); }
catch (e) { console.log(`${e instanceof AggregateError} ${e.message} ${e.errors.map(x => x.message).join(",")}`); }
```

## Exercise: implement race

Write `race(iterable)` without `Promise.race`. The first input to **settle** wins, whether it fulfills or rejects. Plain values count as already-fulfilled promises. An empty input returns a promise that stays pending forever (that is what the spec does, and an interviewer will ask).

```js exercise id=impl-race
function race(iterable) {
  // TODO
  return Promise.reject(new Error("not implemented"));
}
const wait = (ms, v, bad) => new Promise((res, rej) => setTimeout(() => (bad ? rej(new Error(v)) : res(v)), ms));
console.log(await race([wait(30, "slow"), wait(10, "fast")]));
try { await race([wait(20, "ok"), wait(5, "boom", true)]); } catch (e) { console.log(`rejected ${e.message}`); }
console.log(await race([wait(5, "timer"), 42]));
const marker = wait(20, "still pending");
console.log(await Promise.race([race([]), marker]));
```

```text expect id=impl-race
fast
rejected boom
42
still pending
```

```js solution id=impl-race
function race(iterable) {
  return new Promise((resolve, reject) => {
    for (const item of iterable) Promise.resolve(item).then(resolve, reject);
  });
}
const wait = (ms, v, bad) => new Promise((res, rej) => setTimeout(() => (bad ? rej(new Error(v)) : res(v)), ms));
console.log(await race([wait(30, "slow"), wait(10, "fast")]));
try { await race([wait(20, "ok"), wait(5, "boom", true)]); } catch (e) { console.log(`rejected ${e.message}`); }
console.log(await race([wait(5, "timer"), 42]));
const marker = wait(20, "still pending");
console.log(await Promise.race([race([]), marker]));
```

Settling twice is harmless: once the outer promise has settled, later `resolve`/`reject` calls are ignored, so no "done" flag is needed.

## Interview check

**Q: `all` vs `allSettled`?**
> `all` fails fast on the first rejection and gives only values; `allSettled` always fulfills with `{status, value|reason}` for every input. Use `allSettled` for independent widgets where one failure should not blank the page.

**Q: `race` vs `any`?**
> `race` settles with whichever settles first, even a rejection. `any` ignores rejections until one fulfills, and rejects with `AggregateError` only if all reject.

**Q: Does `Promise.race` with a timeout cancel the slow request?**
> No, it just stops waiting. Pass an `AbortSignal` (e.g. `AbortSignal.timeout(ms)`) to `fetch` to actually abort the request.

**Q: How do you prevent out-of-order responses in a search box?**
> Abort the previous request on each keystroke (AbortController), or tag requests with an incrementing id and ignore responses that are not the latest. Debouncing reduces requests but does not solve ordering by itself.
