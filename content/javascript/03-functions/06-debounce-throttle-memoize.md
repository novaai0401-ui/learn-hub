---
title: Debounce, throttle and memoize
description: The three higher-order functions every front-end interview asks you to write — with a fake clock so you can test them deterministically.
minutes: 15
objectives:
  - Implement debounce (trailing and leading) and throttle correctly
  - Implement memoize with a configurable cache key
  - Test time-based code with injected fake timers
---

## Explain it like I'm 10

These are three wrappers that change how often a function really runs. Debounce waits until things go quiet, then runs once. Throttle runs at most once in each time window. Memoize remembers answers so repeated questions are answered instantly from memory.

Picture an elevator. Debounce is the door that waits until nobody has pressed the button for a few seconds before closing. Throttle is a turnstile that lets one person through per second no matter how many push. Memoize is a student who wrote down the answer to 7 times 8 and just reads it next time.

Example: a search box. Without debounce, typing "cat" sends 3 searches. With a 300 ms debounce, it sends one search for "cat" after you stop typing.

**Words to know**
- **Higher-order function**: a function that takes or returns another function.
- **Debounce**: run only after calls have stopped for a set time (trailing) or at the first call (leading).
- **Throttle**: run at most once per time window.
- **Memoize**: cache results by input so repeat calls are instant.
- **Cache key**: the label used to look up a remembered answer.
- **Fake clock**: a pretend timer used in tests so time can be moved forward on command.

## A fake clock

Real timers make tests flaky and this platform's output must be deterministic. Inject the clock, exactly as Jest's `useFakeTimers` or a `scheduler` parameter would.

```js setup
function createClock() {
  let now = 0;
  let seq = 0;
  const queue = [];
  return {
    now: () => now,
    setTimeout(fn, ms) {
      const id = ++seq;
      queue.push({ id, at: now + ms, fn });
      return id;
    },
    clearTimeout(id) {
      const i = queue.findIndex((t) => t.id === id);
      if (i >= 0) queue.splice(i, 1);
    },
    tick(ms) {
      const end = now + ms;
      while (true) {
        queue.sort((a, b) => a.at - b.at || a.id - b.id);
        const next = queue[0];
        if (!next || next.at > end) break;
        queue.shift();
        now = next.at;
        next.fn();
      }
      now = end;
    },
  };
}
```

(The clock above is defined in a hidden setup cell, so `createClock()` is available in every cell of this lesson.)

## Debounce

*Wait until the calls stop for `wait` ms, then run once.* Used for search-as-you-type, resize handlers, autosave. The trailing version calls with the **last** arguments.

```js run
function debounce(fn, wait, { leading = false, clock = globalThis } = {}) {
  let timer = null;
  let lastArgs;
  return function debounced(...args) {
    lastArgs = args;
    const callNow = leading && timer === null;
    if (timer !== null) clock.clearTimeout(timer);
    timer = clock.setTimeout(() => {
      timer = null;
      if (!leading) fn.apply(this, lastArgs);
    }, wait);
    if (callNow) fn.apply(this, args);
  };
}

const clock = createClock();
const log = [];
const save = debounce((text) => log.push(`${clock.now()}:${text}`), 100, { clock });
save("a"); clock.tick(50);
save("ab"); clock.tick(50);
save("abc"); clock.tick(100);        // nothing for 100ms → fires once with "abc" at t=200
save("x"); clock.tick(100);
console.log(log.join(" | "));
```

Production versions also expose `cancel()` and `flush()`; React components must cancel on unmount or the callback fires with a stale closure after the component is gone.

## Throttle

*Run at most once per `wait` ms.* Used for scroll/mousemove handlers where you want regular updates while the event stream continues. The common variant: leading call immediately, trailing call with the latest arguments at the end of the window.

```js run
function throttle(fn, wait, clock = { now: () => Date.now(), setTimeout, clearTimeout }) {
  let last = -Infinity;
  let timer = null;
  let pendingArgs = null;
  return function throttled(...args) {
    const now = clock.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      if (timer) { clock.clearTimeout(timer); timer = null; }
      last = now;
      fn.apply(this, args);
    } else {
      pendingArgs = args;                                // trailing call keeps the latest args
      if (!timer) {
        timer = clock.setTimeout(() => {
          last = clock.now();
          timer = null;
          fn.apply(this, pendingArgs);
          pendingArgs = null;
        }, remaining);
      }
    }
  };
}

const clock = createClock();
const log = [];
const onScroll = throttle((y) => log.push(`${clock.now()}:${y}`), 100, clock);
for (let y = 0; y <= 250; y += 50) { onScroll(y); clock.tick(50); }
clock.tick(200);
console.log(log.join(" | "));   // 0:0 | 100:50 | 200:150 | 300:250
```

## Memoize

Cache results by argument. The key function is the design decision: `JSON.stringify(args)` is simple but slow and wrong for functions/undefined; a `Map` keyed by the single argument is O(1) and supports object identity; a `WeakMap` avoids leaks when keys are objects.

```js run
function memoize(fn, keyFn = (...args) => args.join("|")) {
  const cache = new Map();
  return function (...args) {
    const key = keyFn(...args);
    if (cache.has(key)) return cache.get(key);
    const result = fn.apply(this, args);
    cache.set(key, result);
    return result;
  };
}

let computed = 0;
const slowSquare = memoize((n) => { computed++; return n * n; });
console.log(`${slowSquare(4)} ${slowSquare(4)} ${slowSquare(5)} computed=${computed}`);

// Memoized recursion: fib in O(n) calls
const fib = memoize((n) => (n < 2 ? n : fib(n - 1) + fib(n - 2)));
console.log(`${fib(80)}`);
```

React's `useMemo`/`React.memo` are *single-slot* memoization: they remember only the last inputs, which is why they are cheap and do not leak.

## Exercise: debounce with cancel and flush

Extend the trailing debounce with `cancel()` (drop the pending call) and `flush()` (run the pending call now, if any). Use the injected clock.

```js exercise id=debounce-cancel-flush
function debounce(fn, wait, clock) {
  let timer = null;
  let lastArgs;
  function debounced(...args) {
    lastArgs = args;
    if (timer !== null) clock.clearTimeout(timer);
    timer = clock.setTimeout(() => { timer = null; fn(...lastArgs); }, wait);
  }
  // TODO: add debounced.cancel and debounced.flush
  return debounced;
}

const clock = createClock();
const log = [];
const d = debounce((v) => log.push(`${clock.now()}:${v}`), 100, clock);
d("a"); clock.tick(10); d.cancel(); clock.tick(200);     // cancelled → nothing
d("b"); clock.tick(10); d.flush(); clock.tick(200);      // flushed at t=220 → "220:b", no second call
d("c"); clock.tick(100);                                 // normal → fires at t=520 → "520:c"
d.flush();                                               // nothing pending → no-op
console.log(log.join(" | "));
```

```text expect id=debounce-cancel-flush
220:b | 520:c
```

```js solution id=debounce-cancel-flush
function debounce(fn, wait, clock) {
  let timer = null;
  let lastArgs;
  function debounced(...args) {
    lastArgs = args;
    if (timer !== null) clock.clearTimeout(timer);
    timer = clock.setTimeout(() => { timer = null; fn(...lastArgs); }, wait);
  }
  debounced.cancel = () => {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  };
  debounced.flush = () => {
    if (timer === null) return;
    clock.clearTimeout(timer);
    timer = null;
    fn(...lastArgs);
  };
  return debounced;
}

const clock = createClock();
const log = [];
const d = debounce((v) => log.push(`${clock.now()}:${v}`), 100, clock);
d("a"); clock.tick(10); d.cancel(); clock.tick(200);
d("b"); clock.tick(10); d.flush(); clock.tick(200);
d("c"); clock.tick(100);
d.flush();
console.log(log.join(" | "));
```

## Exercise: memoize with object keys and a size limit

Write `memoizeLimited(fn, max)` for single-argument functions: uses a `Map` so object arguments work by identity, and evicts the **oldest** entry when the cache exceeds `max` entries (`Map` preserves insertion order — the first key of `map.keys()` is the oldest).

```js exercise id=memoize-limited
function memoizeLimited(fn, max) {
  // TODO
  return fn;
}
let calls = 0;
const area = memoizeLimited((rect) => { calls++; return rect.w * rect.h; }, 2);
const r1 = { w: 2, h: 3 }, r2 = { w: 4, h: 5 }, r3 = { w: 1, h: 1 };
area(r1); area(r1); area(r2); area(r2);      // 2 computations, cache full
area(r3);                                    // evicts r1
area(r2);                                    // still cached
area(r1);                                    // recomputed
console.log(`${calls}`);
```

```text expect id=memoize-limited
4
```

```js solution id=memoize-limited
function memoizeLimited(fn, max) {
  const cache = new Map();
  return (arg) => {
    if (cache.has(arg)) return cache.get(arg);
    const result = fn(arg);
    cache.set(arg, result);
    if (cache.size > max) cache.delete(cache.keys().next().value);
    return result;
  };
}
let calls = 0;
const area = memoizeLimited((rect) => { calls++; return rect.w * rect.h; }, 2);
const r1 = { w: 2, h: 3 }, r2 = { w: 4, h: 5 }, r3 = { w: 1, h: 1 };
area(r1); area(r1); area(r2); area(r2);
area(r3);
area(r2);
area(r1);
console.log(`${calls}`);
```

## Interview check

**Q: Debounce vs throttle — when do you use each?**
> Debounce waits for silence (search input, resize end, autosave). Throttle guarantees a steady maximum rate (scroll position, drag, analytics pings).

**Q: What's the bug with a debounced handler in a React component?**
> Creating it inside render makes a new debounced function each render (so it never debounces), and an unmounted component can still receive the trailing call. Create it once (`useMemo`/`useRef`) and cancel on unmount.

**Q: How would you test debounce?**
> Fake timers (Jest `useFakeTimers` + `advanceTimersByTime`) or inject a clock like here; never real `setTimeout` with sleeps.

**Q: Why is `JSON.stringify(args)` a weak memoize key?**
> Slow for large inputs, loses `undefined`/functions/`NaN`, key-order sensitive, and cannot distinguish object identity. Use a `Map`/`WeakMap` on the argument or a custom resolver.

**Q: How do you prevent a memoize cache from growing forever?**
> Bound it (LRU eviction), use `WeakMap` for object keys so entries die with their keys, or time-expire entries.
