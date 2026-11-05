---
title: Module mocking and fake timers
description: vi.mock hoisting, spies, and how a fake clock really works.
minutes: 14
objectives:
  - Explain why vi.mock is hoisted
  - Choose vi.fn, vi.spyOn or vi.mock
  - Control time with fake timers and build a fake clock
---

## Explain it like I'm 10

This lesson covers three tools for controlling tests. Module mocking swaps a whole imported file for a fake one. Spies watch calls to a function. Fake timers let you move time forward without waiting.

It is like rehearsing a play. You swap the real orchestra for a recording, someone notes each time an actor speaks, and you can skip the 10-minute interval by pressing fast-forward.

Tiny example: code waits 5 seconds and then saves. With fake timers, you tell the clock to advance 5 seconds and the save happens straight away. A module mock is moved to the top of the file automatically, called hoisting, so it is ready before the real file loads.

Words to know:
- Module: a file of code you import.
- Module mock: replacing an imported module with a fake.
- vi.mock: Vitest's function for module mocking.
- Hoisting: moving code to the top so it runs first.
- Spy: a function that records its calls.
- Fake timers: a pretend clock tests can move forward.

## Three tools

| Tool | Use |
|---|---|
| `vi.fn()` | A new stand-alone function, injected by you |
| `vi.spyOn(obj, "m")` | Observe or replace one method, restorable |
| `vi.mock("./mod")` | Replace a whole module for every importer in the file |

```ts
import { beforeEach, expect, test, vi } from "vitest";
import { notify } from "./notify";
import { send } from "./mailer";

vi.mock("./mailer", () => ({ send: vi.fn() }));

test("sends", async () => {
  vi.mocked(send).mockResolvedValue({ ok: true });
  await notify("ada");
  expect(send).toHaveBeenCalledWith("ada");
});
```

**Hoisting:** ES imports are evaluated before any code in the file, so `vi.mock` would be too late if it ran in place. Vitest
moves `vi.mock` calls to the top during transform. So a factory cannot use a local variable defined normally; use
`vi.hoisted(() => ...)`. In Jest, `babel-jest` hoists `jest.mock` in the same way, and native ESM needs
`jest.unstable_mockModule` plus dynamic import.

A module mock affects importers of that module only. It cannot intercept a call between two functions inside the same
file. That is the usual reason for "my spy was never called".

Partial mock:

```ts
vi.mock("./config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./config")>()),
  flag: true,
}));
```

## Fake timers from scratch

A fake clock replaces `setTimeout` with a queue, and `advance(ms)` runs what is due, in time order.

```ts run
class FakeClock {
  now = 0;
  private q: { at: number; fn: () => void; id: number }[] = [];
  private id = 0;
  setTimeout = (fn: () => void, ms: number) => {
    this.q.push({ at: this.now + ms, fn, id: ++this.id });
    return this.id;
  };
  clearTimeout = (id: number) => { this.q = this.q.filter((t) => t.id !== id); };
  advance(ms: number) {
    const end = this.now + ms;
    for (;;) {
      const due = this.q.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      this.q = this.q.filter((t) => t !== due);
      this.now = due.at;
      due.fn(); // may schedule more timers
    }
    this.now = end;
  }
}
const c = new FakeClock();
c.setTimeout(() => {
  console.log(`a at ${c.now}`);
  c.setTimeout(() => console.log(`c at ${c.now}`), 50);
}, 100);
c.setTimeout(() => console.log(`b at ${c.now}`), 120);
c.advance(200);
```

The real API:

```ts
vi.useFakeTimers();
vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
await vi.advanceTimersByTimeAsync(300); // also flushes promises between timers
vi.useRealTimers();
```

**The hang:** fake timers plus code that awaits a timer. `advanceTimersByTime` is synchronous and does not let promises
settle, so use the `Async` variant. With user-event pass `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`.

## Exercise: fix the failing test

`debounce` should call the function once, 300 ms after the *last* call. The test fails because the implementation never cancels
the earlier timer. Fix `debounce`.

```ts exercise id=debounce
const q: { at: number; fn: () => void; id: number }[] = [];
let now = 0, nextId = 0;
const setT = (fn: () => void, ms: number) => { q.push({ at: now + ms, fn, id: ++nextId }); return nextId; };
const clearT = (id: number) => { const i = q.findIndex((t) => t.id === id); if (i >= 0) q.splice(i, 1); };
const advance = (ms: number) => { now += ms; for (const t of q.filter((t) => t.at <= now)) { clearT(t.id); t.fn(); } };

function debounce(fn: () => void, ms: number) {
  return () => {
    setT(fn, ms); // BUG
  };
}
let calls = 0;
const d = debounce(() => calls++, 300);
d(); advance(200); d(); advance(200); d(); advance(300);
console.log(calls === 1 ? "PASS" : `FAIL calls=${calls}`);
```

```text expect id=debounce
PASS
```

```ts solution id=debounce
const q: { at: number; fn: () => void; id: number }[] = [];
let now = 0, nextId = 0;
const setT = (fn: () => void, ms: number) => { q.push({ at: now + ms, fn, id: ++nextId }); return nextId; };
const clearT = (id: number) => { const i = q.findIndex((t) => t.id === id); if (i >= 0) q.splice(i, 1); };
const advance = (ms: number) => { now += ms; for (const t of q.filter((t) => t.at <= now)) { clearT(t.id); t.fn(); } };

function debounce(fn: () => void, ms: number) {
  let t = 0;
  return () => {
    clearT(t);
    t = setT(fn, ms);
  };
}
let calls = 0;
const d = debounce(() => calls++, 300);
d(); advance(200); d(); advance(200); d(); advance(300);
console.log(calls === 1 ? "PASS" : `FAIL calls=${calls}`);
```

## Interview check

**Q: Why is `vi.mock` hoisted, and what follows from that?**
> Imports evaluate first, so the mock must be registered before them. The transform moves it to the top, which means its factory cannot close over ordinary local variables. Use `vi.hoisted`.

**Q: My spy on `helper` is never called, though `main` calls it. Why?**
> `main` and `helper` are in one module, so `main` uses the local binding, not the export the spy replaced. Move `helper` to its own module or inject it.

**Q: `clearMocks`, `resetMocks`, `restoreMocks`?**
> Clear wipes call history. Reset also removes stubbed implementations. Restore puts original methods back after `spyOn`. In Vitest 5, `clearMocks` defaults to true.

**Q: Why does a test hang with fake timers?**
> The code awaits a timer that never advances, or the async steps between timers never get a chance to run. Use `advanceTimersByTimeAsync` and configure user-event to advance timers.

**Q: What can fake timers not fake?**
> Real I/O. A real socket or file read does not advance with a fake clock. Only the APIs listed in `toFake` are replaced, and `nextTick` needs explicit opt-in.
