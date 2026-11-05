---
title: Build spies, stubs and mocks
description: Implementing fn, verify, module-free interception and fake timers.
minutes: 13
objectives:
  - Implement a spy with call recording
  - Implement a strict mock with verify
  - Control time with a fake clock
---

## Explain it like I'm 10

This lesson builds the test doubles you use every day, so you see how simple they are. A spy is just a function that writes down every time it is called. A strict mock checks calls against what was expected. Fake timers let you move time forward in a test without really waiting.

It is like a guest book at a party. Every visitor signs it, so afterwards you can check "did Sam come, and when?". A strict host has a guest list and complains if someone unexpected arrives. Fake timers are like fast-forwarding a video.

Tiny example: a spy wraps the function send. The code calls send("hi", 2). The spy's list now holds one call with "hi" and 2, so the check "was called with hi and 2" passes. A 5-second wait is skipped by telling fake timers to advance 5 seconds.

Words to know:
- Spy: a function that records its calls.
- Stub: a function that returns a prepared answer.
- Mock: a double with expectations that are verified.
- Closure: a function that remembers variables from where it was made.
- Fake timers: replacements for real clocks that tests can move forward.
- toHaveBeenCalledWith: a check that a spy was called with given inputs.

## A spy is a closure with a list

```typescript run
function fn<A extends unknown[], R>(impl?: (...a: A) => R) {
  const calls: A[] = [];
  let queue: R[] = [];
  const spy = (...a: A): R | undefined => {
    calls.push(a);
    if (queue.length) return queue.shift();
    return impl?.(...a);
  };
  return Object.assign(spy, { calls, returnOnce: (v: R) => { queue.push(v); return spy; } });
}
function spyOn<T extends object, K extends keyof T>(o: T, k: K) {
  const original = o[k] as any;
  const s = fn((...a: unknown[]) => original.apply(o, a));
  (o as any)[k] = s;
  return Object.assign(s, { restore: () => { o[k] = original; } });
}
const add = fn((a: number, b: number) => a + b);
add(1, 2);
(add as any).returnOnce(99);
console.log(add(1, 2), add(3, 4), JSON.stringify(add.calls));

const logger = { prefix: "> ", log(m: string) { return this.prefix + m; } };
const s = spyOn(logger, "log");
console.log(logger.log("hi"), s.calls.length);
s.restore();
console.log(logger.log("back"), logger.log === s ? "still spied" : "restored");
```

`jest.fn`, `vi.fn`, Mockito's `mock()` and Python's `MagicMock` are refinements of this. `spyOn` swaps a property and keeps the original for `restore`, which is why forgetting to restore leaks state into other tests. Set `restoreMocks: true` or call `vi.restoreAllMocks()` in `afterEach`.

In ES modules, exports are immutable bindings, so `vi.mock` rewrites at import time (a hoisted transform). Python's rule is equivalent: `patch` where a name is *looked up*, not where it is defined.

```java
// Mockito
PaymentGateway gw = mock(PaymentGateway.class);
when(gw.charge(100)).thenReturn(Result.OK);
service.pay(100);
verify(gw, times(1)).charge(100);
```

```python
from unittest.mock import patch

@patch("shop.service.gateway")  # patched where shop.service looks it up
def test_pay(gw):
    gw.charge.return_value = "OK"
    pay(100)
    gw.charge.assert_called_once_with(100)
```

Python's `create_autospec` and Mockito's type-based mocks keep doubles aligned with real signatures.

Mockito details interviewers probe: since Mockito 5 the inline mock maker is the default, so final classes and static methods can be mocked without `mockito-inline`. It self-attaches an agent at runtime, and on Java 21+ the JVM warns about this (JEP 451), so configure Mockito as a `-javaagent` in Surefire or Gradle. Strict stubs make an unused `when(...)` fail with `UnnecessaryStubbingException` rather than rot.

## A strict mock

```typescript run
function mock() {
  const expected: { m: string; args: string }[] = [];
  const errors: string[] = [];
  const proxy = new Proxy({}, {
    get: (_t, m: string) => (...args: unknown[]) => {
      const key = JSON.stringify(args);
      const i = expected.findIndex((e) => e.m === m && e.args === key);
      if (i < 0) errors.push(`unexpected ${m}${key}`); else expected.splice(i, 1);
    },
  });
  return {
    proxy: proxy as any,
    expect: (m: string, ...a: unknown[]) => expected.push({ m, args: JSON.stringify(a) }),
    verify: () => [...errors, ...expected.map((e) => `missing ${e.m}${e.args}`)],
  };
}
const gw = mock();
gw.expect("charge", 100);
gw.expect("receipt", "a@x");
gw.proxy.charge(100);
gw.proxy.refund(5);
console.log(gw.verify());
```

## Time and randomness

Prefer injecting `Clock`, as with the reminder lesson. Otherwise fake timers replace `setTimeout` and `Date`.

```typescript run
class FakeTimers {
  now = 0; private q: { at: number; f: () => void }[] = [];
  setTimeout(f: () => void, ms: number) { this.q.push({ at: this.now + ms, f }); }
  tick(ms: number) {
    const end = this.now + ms;
    for (;;) {
      const next = this.q.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.q.splice(this.q.indexOf(next), 1);
      this.now = next.at; next.f();
    }
    this.now = end;
  }
}
const t = new FakeTimers();
t.setTimeout(() => { console.log("a at", t.now); t.setTimeout(() => console.log("b at", t.now), 50); }, 100);
t.tick(120); console.log("now", t.now);
t.tick(40); console.log("now", t.now);
```

An hour of retry back-off now tests in microseconds, with no sleeps.

## Exercise: toHaveBeenCalledWith

Write `calledWith(spy, ...args)` returning true if any call matched.

```typescript exercise id=called
type Spy = { calls: unknown[][] };
function calledWith(s: Spy, ...args: unknown[]): boolean {
  return false; // TODO
}
const s: Spy = { calls: [[1, "a"], [2, { x: 1 }]] };
console.log(calledWith(s, 1, "a"), calledWith(s, 2, { x: 1 }), calledWith(s, 2));
```

```text expect id=called
true true false
```

```typescript solution id=called
type Spy = { calls: unknown[][] };
function calledWith(s: Spy, ...args: unknown[]): boolean {
  const key = JSON.stringify(args);
  return s.calls.some((c) => JSON.stringify(c) === key);
}
const s: Spy = { calls: [[1, "a"], [2, { x: 1 }]] };
console.log(calledWith(s, 1, "a"), calledWith(s, 2, { x: 1 }), calledWith(s, 2));
```

## Interview check

**Q: How does a spy work internally?**
> It is a wrapper function that records arguments and results in a list, optionally calling a real or scripted implementation.

**Q: Why might `patch("module.fn")` not work in Python?**
> You patched where it is defined, but the caller imported the name into its own namespace. Patch at the lookup site.

**Q: How does `vi.mock` beat ESM immutability?**
> The call is hoisted and the module is replaced in the loader before imports evaluate.

**Q: Why prefer an injected clock to fake timers?**
> It is explicit and needs no global patching. Fake timers help with third-party code.

**Q: Why restore spies?**
> The swap mutates a shared object, so state leaks into later tests and causes order dependence.
