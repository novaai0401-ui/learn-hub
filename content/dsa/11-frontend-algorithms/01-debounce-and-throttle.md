---
title: Debounce and throttle
description: Implementing debounce (trailing, leading, cancel, flush) and throttle, their call-count and memory complexity, and testing them deterministically with a fake clock.
minutes: 16
objectives:
  - Implement debounce with leading/trailing options, cancel and flush
  - Implement throttle and explain how it differs from debounce
  - Reason about invocation counts, timers created, and memory as complexity
---

## Explain it like I'm 10

Debounce and throttle control how often a function runs when an event fires many times, like typing or scrolling. Front-end interviews often ask you to write them.

**Picture it:** debounce is a lift that waits until nobody has pressed the button for 3 seconds before closing its doors. Every new press restarts the wait. Throttle is a sweet dispenser that gives at most one sweet per second no matter how fast you press.

**Tiny example:** you type "cat" quickly with a 300 ms debounce. The search runs once, 300 ms after "t". With a 1-second throttle on scroll, 50 scroll events in one second give one call straight away and, at most, one more when the second is up.

Leading mode runs on the first event instead of the last; cancel stops a waiting call; flush runs it now. Tests use a fake clock so you can jump time forward without waiting.

**Words to know:**
- **Debounce**: run only after events stop for a set time.
- **Throttle**: run at most once per time interval.
- **Leading / trailing**: run at the start / end of the burst.
- **Cancel / flush**: drop a pending call / run it immediately.
- **Timer**: a scheduled callback, like `setTimeout`.
- **Fake clock**: a test clock you advance manually.

## What they do

- **Debounce**: run once the calls have **stopped** for `wait` ms. Use it for search-as-you-type, resize end and autosave. Every call resets the timer.
- **Throttle**: run **at most once per** `wait` ms during a burst. Use it for scroll handlers, pointer move and analytics pings.

```text
 calls:     x x x x x       x x           (time ->)
 debounce:            ^              ^     (trailing, after quiet period)
 throttle:  ^    ^    ^     ^    ^         (leading + every wait ms)
```

## Complexity model

For n calls in a burst:

- Debounce runs the target **1** time (trailing) instead of n. Each call does O(1) work: clear the timer, set a timer, store the args.
- Throttle runs it about ⌈burst duration / wait⌉ times.
- Memory is O(1): one timer id, the last args and the last `this`. A naive version that keeps every call's args is O(n) and leaks.
- `clearTimeout` and `setTimeout` are O(log T) in browsers' timer heaps, where T is the number of pending timers, but effectively O(1).

## A fake clock for deterministic tests

Real timers make the output timing-dependent. Inject a scheduler so the cells are deterministic: real code uses `setTimeout`, and the tests use a virtual clock. This is how Jest's `useFakeTimers` works.

```js run
class FakeClock {
  constructor() { this.now = 0; this.q = []; this.id = 0; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.now + ms, fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((t) => t.id !== id); }
  advance(ms) {
    const end = this.now + ms;
    while (true) {
      this.q.sort((a, b) => a.at - b.at || a.id - b.id);
      if (!this.q.length || this.q[0].at > end) break;
      const t = this.q.shift(); this.now = t.at; t.fn();
    }
    this.now = end;
  }
}
function debounce(fn, wait, clock) {
  let t = null;
  return (...args) => { clock.clearTimeout(t); t = clock.setTimeout(() => fn(...args), wait); };
}
const c = new FakeClock(), log = [];
const search = debounce((q) => log.push(`${c.now}:${q}`), 100, c);
search("r"); c.advance(50); search("re"); c.advance(50); search("rea"); c.advance(100);
search("react"); c.advance(300);
console.log(log.join(" "));
```

## Exercise: full debounce

Implement `debounce(fn, wait, { leading, trailing }, clock)`, returning a function with `.cancel()` and `.flush()`.

- `leading: true` calls immediately on the first call of a burst.
- `trailing: true` (the default) calls after the quiet period with the **latest** args, but only if there was a call after the leading one.
- `flush()` runs the pending trailing call now. `cancel()` drops it.

The fake clock is provided.

```js exercise id=dsa-debounce
class FakeClock {
  constructor() { this.now = 0; this.q = []; this.id = 0; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.now + ms, fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((t) => t.id !== id); }
  advance(ms) { const end = this.now + ms;
    while (true) { this.q.sort((a, b) => a.at - b.at || a.id - b.id); if (!this.q.length || this.q[0].at > end) break;
      const t = this.q.shift(); this.now = t.at; t.fn(); }
    this.now = end; }
}
function debounce(fn, wait, { leading = false, trailing = true } = {}, clock) {
  const d = (...args) => { fn(...args); };
  d.cancel = () => {};
  d.flush = () => {};
  return d;
}
function scenario(opts) {
  const c = new FakeClock(), log = [];
  const d = debounce((x) => log.push(`${c.now}:${x}`), 100, opts, c);
  d("a"); c.advance(30); d("b"); c.advance(30); d("c"); c.advance(150);
  d("d"); c.advance(150);
  d("e"); c.advance(20); d("f"); d.flush(); c.advance(200);
  d("g"); d.cancel(); c.advance(200);
  return log.join(" ");
}
console.log("trailing:", scenario({}));
console.log("leading :", scenario({ leading: true, trailing: false }));
console.log("both    :", scenario({ leading: true, trailing: true }));
```

```text expect id=dsa-debounce
trailing: 160:c 310:d 380:f
leading : 0:a 210:d 360:e 580:g
both    : 0:a 160:c 210:d 360:e 380:f 580:g
```

```js solution id=dsa-debounce
class FakeClock {
  constructor() { this.now = 0; this.q = []; this.id = 0; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.now + ms, fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((t) => t.id !== id); }
  advance(ms) { const end = this.now + ms;
    while (true) { this.q.sort((a, b) => a.at - b.at || a.id - b.id); if (!this.q.length || this.q[0].at > end) break;
      const t = this.q.shift(); this.now = t.at; t.fn(); }
    this.now = end; }
}
function debounce(fn, wait, { leading = false, trailing = true } = {}, clock) {
  let timer = null, pendingArgs = null;
  const fire = () => {
    timer = null;
    if (trailing && pendingArgs) { const a = pendingArgs; pendingArgs = null; fn(...a); }
    pendingArgs = null;
  };
  const d = (...args) => {
    const startOfBurst = timer === null;
    clock.clearTimeout(timer);
    if (leading && startOfBurst) { fn(...args); pendingArgs = null; }
    else pendingArgs = args;
    timer = clock.setTimeout(fire, wait);
  };
  d.cancel = () => { clock.clearTimeout(timer); timer = null; pendingArgs = null; };
  d.flush = () => { if (timer !== null) { clock.clearTimeout(timer); fire(); } };
  return d;
}
function scenario(opts) {
  const c = new FakeClock(), log = [];
  const d = debounce((x) => log.push(`${c.now}:${x}`), 100, opts, c);
  d("a"); c.advance(30); d("b"); c.advance(30); d("c"); c.advance(150);
  d("d"); c.advance(150);
  d("e"); c.advance(20); d("f"); d.flush(); c.advance(200);
  d("g"); d.cancel(); c.advance(200);
  return log.join(" ");
}
console.log("trailing:", scenario({}));
console.log("leading :", scenario({ leading: true, trailing: false }));
console.log("both    :", scenario({ leading: true, trailing: true }));
```

## Exercise: throttle

Implement `throttle(fn, wait, clock)`. It calls immediately if `wait` has passed since the last run (leading). Otherwise it remembers the latest args and schedules **one** trailing call for when the window ends. Use `clock.now` for timestamps.

```js exercise id=dsa-throttle
class FakeClock {
  constructor() { this.now = 0; this.q = []; this.id = 0; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.now + ms, fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((t) => t.id !== id); }
  advance(ms) { const end = this.now + ms;
    while (true) { this.q.sort((a, b) => a.at - b.at || a.id - b.id); if (!this.q.length || this.q[0].at > end) break;
      const t = this.q.shift(); this.now = t.at; t.fn(); }
    this.now = end; }
}
function throttle(fn, wait, clock) {
  return (...args) => fn(...args);
}
const c = new FakeClock(), log = [];
const onScroll = throttle((y) => log.push(`${c.now}:${y}`), 100, c);
for (let t = 0; t <= 350; t += 25) { onScroll(t); c.advance(25); }
c.advance(500);
onScroll("late");
c.advance(500);
console.log(log.join(" "));
console.log("calls:", log.length, "of", 16);
```

```text expect id=dsa-throttle
0:0 100:75 200:175 300:275 400:350 875:late
calls: 6 of 16
```

```js solution id=dsa-throttle
class FakeClock {
  constructor() { this.now = 0; this.q = []; this.id = 0; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.now + ms, fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((t) => t.id !== id); }
  advance(ms) { const end = this.now + ms;
    while (true) { this.q.sort((a, b) => a.at - b.at || a.id - b.id); if (!this.q.length || this.q[0].at > end) break;
      const t = this.q.shift(); this.now = t.at; t.fn(); }
    this.now = end; }
}
function throttle(fn, wait, clock) {
  let last = -Infinity, timer = null, pending = null;
  const run = (args) => { last = clock.now; fn(...args); };
  return (...args) => {
    const remaining = wait - (clock.now - last);
    if (remaining <= 0 && timer === null) { run(args); return; }
    pending = args;
    if (timer === null) timer = clock.setTimeout(() => { timer = null; const a = pending; pending = null; run(a); }, Math.max(remaining, 0));
  };
}
const c = new FakeClock(), log = [];
const onScroll = throttle((y) => log.push(`${c.now}:${y}`), 100, c);
for (let t = 0; t <= 350; t += 25) { onScroll(t); c.advance(25); }
c.advance(500);
onScroll("late");
c.advance(500);
console.log(log.join(" "));
console.log("calls:", log.length, "of", 16);
```

## Interview check

**Q: Debounce vs throttle for a search box?**
> Debounce: you want one request after the user pauses (≈200–300 ms). Throttle would still fire mid-typing. Also cancel stale requests (AbortController) or ignore out-of-order responses, since debounce alone doesn't prevent races.

**Q: Why preserve `this` and the latest args?**
> Methods passed as handlers rely on `this`. Capture it with a regular `function` wrapper and `fn.apply(this, args)`. Trailing calls should use the **latest** args, which hold the final input value. Keeping only the latest also bounds memory at O(1).

**Q: How do you test debounced code deterministically?**
> Inject the clock, or use fake timers (Jest's `jest.useFakeTimers()` with `advanceTimersByTime`, or Vitest's `vi.useFakeTimers()`). Never sleep in tests. Assert both the call count and the arguments.

**Q: What does `requestAnimationFrame` throttling give you?**
> At most one run per frame (≈16.7 ms at 60 Hz), aligned to paint, which is ideal for visual updates on scroll or pointer move. It is paused in background tabs, so don't use it for analytics.

**Q: Debounce in React: what is the common bug?**
> Creating the debounced function inside render, so each render makes a new debounce with its own timer and nothing is ever debounced. Memoise it (`useMemo` or `useRef`) and cancel it in the effect cleanup on unmount.
