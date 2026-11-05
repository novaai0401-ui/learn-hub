---
title: Async UI, waitFor and act
description: Build a wait-for retry loop, and understand act warnings.
minutes: 14
objectives:
  - Implement waitFor with polling and timeout
  - Know when to use findBy, waitFor and act
  - Fix the common async mistakes
---

## Explain it like I'm 10

Some things on screen appear later, like data loaded from a server. waitFor keeps re-trying a check for a short time until it passes or time runs out. act is React's way of making sure updates finish before you check.

It is like waiting for toast. You do not check once and say "no toast, broken". You peek every few seconds until it pops up, and give up only after a sensible time.

Tiny example: after clicking "Load", a list shows "3 items" about half a second later. waitFor checks every 50 milliseconds for up to 1 second and passes once the text appears. Putting a click inside waitFor is wrong, because it would click again on every retry.

Words to know:
- Async: happening later, not right away.
- waitFor: a helper that retries a check until it passes or times out.
- Retry loop: repeating an attempt on a schedule.
- Timeout: the longest time to keep trying.
- act: a React helper that flushes updates before assertions.
- findBy: a query that waits for an element to appear.

## Why retry?

Effects, promises and transitions finish after the event. A test must wait for a *condition*, never for a duration.
`findBy*` is `waitFor(() => getBy*)`. `waitFor` calls your callback repeatedly until it stops throwing or the timeout (1000 ms
by default, interval 50 ms) expires. It also retries on DOM mutations.

```ts run
async function waitFor<T>(cb: () => T, { timeout = 200, interval = 10 } = {}): Promise<T> {
  const start = performance.now();
  let last: unknown;
  for (;;) {
    try { return cb(); } catch (e) { last = e; }
    if (performance.now() - start > timeout) throw last;
    await new Promise((r) => setTimeout(r, interval));
  }
}
let ready = false;
setTimeout(() => { ready = true; }, 30);
const v = await waitFor(() => {
  if (!ready) throw new Error("not yet");
  return "loaded";
});
console.log(v);
try {
  await waitFor(() => { throw new Error("never"); }, { timeout: 30 });
} catch (e) {
  console.log(`gave up: ${(e as Error).message}`);
}
```

## Rules for waitFor

* **One assertion in the callback.** If several, a failure on the second retries the first too and gives a poor message.
* **No side effects inside.** The callback runs many times, so a click inside clicks many times.
* **Do not nest `getBy` before it** for something that is not there yet.
* `await` it. An un-awaited `waitFor` passes trivially.

```tsx
// Bad
await waitFor(() => { user.click(btn); expect(x).toBe(1); });
// Good
await user.click(btn);
await waitFor(() => expect(x).toBe(1));
// Better for elements
expect(await screen.findByText("Saved")).toBeInTheDocument();
```

## act

React batches state updates. `act()` flushes updates and effects so that assertions see a settled tree. RTL's `render`,
`fireEvent`, `userEvent` and async utilities wrap `act` for you.

The warning *"An update to X inside a test was not wrapped in act(...)"* means a state change happened when nothing was waiting
for it, typically after your test finished its assertions. **Do not silence it by wrapping in `act`.** Find the update and await
what the user would see. The warning often reveals a test that ended early.

The warning only fires when `globalThis.IS_REACT_ACT_ENVIRONMENT` is true. RTL sets that flag for you, and turns it off while its async utilities (`waitFor`, `findBy*`) run, because those deliberately let updates happen between polls. This is why `waitFor` does not warn, and why a test using raw `setTimeout` waits does. Also, import `act` from `react` if you need it directly; the `react-dom/test-utils` export is deprecated.

## Exercise: fix the failing test

The test reads the value straight after starting async work, so it fails. Use the given `waitFor` so it passes.

```ts exercise id=fixwait
async function waitFor<T>(cb: () => T, timeout = 200): Promise<T> {
  const start = performance.now();
  for (;;) {
    try { return cb(); } catch (e) {
      if (performance.now() - start > timeout) throw e;
      await new Promise((r) => setTimeout(r, 5));
    }
  }
}
const dom = { text: "Loading" };
setTimeout(() => { dom.text = "Saved"; }, 20);

const check = () => { if (dom.text !== "Saved") throw new Error(`got ${dom.text}`); };
try {
  check(); // BUG
  console.log("PASS");
} catch (e) {
  console.log(`FAIL ${(e as Error).message}`);
}
```

```text expect id=fixwait
PASS
```

```ts solution id=fixwait
async function waitFor<T>(cb: () => T, timeout = 200): Promise<T> {
  const start = performance.now();
  for (;;) {
    try { return cb(); } catch (e) {
      if (performance.now() - start > timeout) throw e;
      await new Promise((r) => setTimeout(r, 5));
    }
  }
}
const dom = { text: "Loading" };
setTimeout(() => { dom.text = "Saved"; }, 20);

const check = () => { if (dom.text !== "Saved") throw new Error(`got ${dom.text}`); };
try {
  await waitFor(check);
  console.log("PASS");
} catch (e) {
  console.log(`FAIL ${(e as Error).message}`);
}
```

## Interview check

**Q: `findBy` versus `waitFor`?**
> `findBy` is `waitFor` plus `getBy`, and is the choice for an element appearing. `waitFor` is for any other condition, such as a mock having been called.

**Q: Why no side effects inside `waitFor`?**
> The callback runs repeatedly until it passes, so effects repeat. Perform the action before it.

**Q: What does the act warning mean?**
> React state changed outside a known update scope, usually after your assertions finished. Await the resulting UI instead of wrapping the call in `act`.

**Q: Why is a fixed sleep bad?**
> It is slow when the app is fast, and flaky when the machine is slow. Waiting on a condition is both faster and more reliable.

**Q: How does waitFor interact with fake timers?**
> It detects Jest's fake timers and advances them. In Vitest this detection relies on a `jest` global, so a common fix is `vi.useFakeTimers({ shouldAdvanceTime: true })`, or advancing the timers explicitly.
