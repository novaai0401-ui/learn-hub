---
title: asyncio fundamentals
description: Coroutines, the event loop, gather, create_task, TaskGroup, timeouts, cancellation, queues and semaphores.
minutes: 15
objectives:
  - Run coroutines concurrently with gather, tasks and TaskGroup
  - Apply timeouts, cancellation and Semaphore limits
  - Avoid blocking the event loop
---

## Explain it like I'm 10

asyncio lets one worker juggle many tasks that mostly wait. Instead of standing still while one task waits, it switches to another that is ready, then comes back. It never calculates two things at once; it just never wastes time waiting.

Think of a restaurant waiter. They take table 1's order, and while the kitchen cooks it they take table 2's, then carry out table 1's food. One waiter, many tables. "await" is the waiter saying "this will take a while, I will help someone else". If the waiter stops to cook a meal themselves (a blocking call), every table waits.

Tiny example: task a waits 0.02 seconds and b waits 0.01. Run together, both start, b finishes first, and gather still returns results in the order asked: A, B. A semaphore of 2 means at most 2 downloads at once, even if you start 6.

Words to know:
- **Coroutine**: an async def function that can pause and resume.
- **await**: pause here, letting others run.
- **Event loop**: decides which coroutine runs next.
- **Task**: a coroutine scheduled on the loop.
- **gather**: run several together; results in order.
- **TaskGroup**: runs tasks and cancels the rest if one fails.
- **Timeout / cancellation**: give up after a limit / stop a task early.
- **Semaphore**: caps how many run at once.
- **Blocking call**: freezes the whole loop.

## Coroutines and the event loop

`async def` defines a coroutine function; calling it creates a coroutine object that does
nothing until awaited or scheduled. `await` suspends the coroutine, letting the **single-threaded
event loop** run something else. Concurrency comes from overlapping waits, not parallel CPU.

```python run
import asyncio

async def work(name, delay):
    print(f"start {name}")
    await asyncio.sleep(delay)          # yields to the loop
    print(f"end {name}")
    return name.upper()

async def main():
    results = await asyncio.gather(work("a", 0.02), work("b", 0.01))
    print(results)                      # gather keeps argument order

asyncio.run(main())
```

Both start before either ends; `b` finishes first but results come back in call order.

## Tasks

`asyncio.create_task` schedules a coroutine immediately. Keep a reference, or it may be
garbage-collected.

```python run
import asyncio

async def tick(n):
    await asyncio.sleep(0.01 * n)
    return n * n

async def main():
    t1 = asyncio.create_task(tick(2))
    t2 = asyncio.create_task(tick(1))
    print("tasks scheduled")
    print(await t1, await t2, t1.done())

    async with asyncio.TaskGroup() as tg:          # 3.11+: structured concurrency
        ts = [tg.create_task(tick(i)) for i in range(4)]
    print([t.result() for t in ts])

asyncio.run(main())
```

`TaskGroup` cancels the remaining tasks if one fails and raises an `ExceptionGroup`.
`gather(..., return_exceptions=True)` instead returns exceptions as values.

## Timeouts and cancellation

```python run
import asyncio

async def slow():
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print("slow: cleaning up")
        raise                          # always re-raise CancelledError

async def main():
    try:
        await asyncio.wait_for(slow(), timeout=0.01)
    except TimeoutError:
        print("timed out")

    res = await asyncio.gather(asyncio.sleep(0, "ok"), asyncio.sleep(-1, None),
                               return_exceptions=True)
    print(res)

asyncio.run(main())
```

## Limiting concurrency and producer/consumer

```python run
import asyncio

async def fetch(i, sem, active, peak):
    async with sem:                    # at most 2 at a time
        active[0] += 1
        peak[0] = max(peak[0], active[0])
        await asyncio.sleep(0.01)
        active[0] -= 1
        return i

async def producer(q):
    for i in range(3):
        await q.put(i)
    await q.put(None)                  # sentinel

async def consumer(q, out):
    while (item := await q.get()) is not None:
        out.append(item * 10)

async def main():
    sem, active, peak = asyncio.Semaphore(2), [0], [0]
    print(await asyncio.gather(*(fetch(i, sem, active, peak) for i in range(5))), "peak", peak[0])
    q, out = asyncio.Queue(), []
    await asyncio.gather(producer(q), consumer(q, out))
    print(out)

asyncio.run(main())
```

## Don't block the loop

`time.sleep`, CPU-heavy loops and blocking I/O freeze **every** coroutine. Offload blocking
calls with `await asyncio.to_thread(fn, ...)` (needs threads, so not in the browser) or
`loop.run_in_executor`, and use async libraries (aiohttp/httpx, asyncpg).

## Exercise 1: gather with ordering

Write `double_later(x)` that sleeps `0.01 * (5 - x)` seconds and returns `x * 2`. Run it for
`x in range(5)` concurrently and print the results list and the completion order.

```python exercise id=gather
import asyncio

finished = []

async def double_later(x):
    # TODO
    return x

async def main():
    # TODO
    pass

asyncio.run(main())
```

```text expect id=gather
[0, 2, 4, 6, 8]
[4, 3, 2, 1, 0]
```

```python solution id=gather
import asyncio

finished = []

async def double_later(x):
    await asyncio.sleep(0.01 * (5 - x))
    finished.append(x)
    return x * 2

async def main():
    print(await asyncio.gather(*(double_later(x) for x in range(5))))
    print(finished)

asyncio.run(main())
```

## Exercise 2: retry with timeout

Write `with_retry(make_coro, attempts, timeout)` that calls `make_coro()` and awaits it with
`asyncio.wait_for`; on `TimeoutError` it retries, returning `"gave up"` after `attempts` tries.
`flaky` takes 0.05s for the first two calls and 0s afterwards.

```python exercise id=retry
import asyncio

calls = 0
async def flaky():
    global calls
    calls += 1
    await asyncio.sleep(0.05 if calls <= 2 else 0)
    return f"ok after {calls}"

async def with_retry(make_coro, attempts, timeout):
    # TODO
    return "gave up"

async def main():
    print(await with_retry(flaky, 2, 0.01))
    print(await with_retry(flaky, 3, 0.01))

asyncio.run(main())
```

```text expect id=retry
gave up
ok after 3
```

```python solution id=retry
import asyncio

calls = 0
async def flaky():
    global calls
    calls += 1
    await asyncio.sleep(0.05 if calls <= 2 else 0)
    return f"ok after {calls}"

async def with_retry(make_coro, attempts, timeout):
    for _ in range(attempts):
        try:
            return await asyncio.wait_for(make_coro(), timeout)
        except TimeoutError:
            continue
    return "gave up"

async def main():
    print(await with_retry(flaky, 2, 0.01))
    print(await with_retry(flaky, 3, 0.01))

asyncio.run(main())
```

## Exercise 3: a bounded async downloader

This is the asyncio half. `download_all(urls, limit)` must keep at most `limit` fetches in
flight with an `asyncio.Semaphore`. It returns results in input order, with failures replaced by
the exception class name, and the peak concurrency. Use
`gather(..., return_exceptions=True)` so one bad URL does not lose the others.

```python exercise id=boundeddl
import asyncio

async def fetch(url, state):
    state["active"] += 1
    state["peak"] = max(state["peak"], state["active"])
    try:
        await asyncio.sleep(0.01)
        if url.startswith("bad"):
            raise ConnectionError(url)
        return len(url)
    finally:
        state["active"] -= 1

async def download_all(urls, limit):
    state = {"active": 0, "peak": 0}
    # TODO: bound concurrency with asyncio.Semaphore(limit); gather with
    # return_exceptions=True so one failure does not cancel the rest
    results = [await fetch(u, state) for u in urls]
    return [r if not isinstance(r, Exception) else type(r).__name__ for r in results], state["peak"]

urls = ["a.io", "bad.io", "ccc.io", "dd.io", "e.io", "ffff.io"]
print(asyncio.run(download_all(urls, 2)))
print(asyncio.run(download_all(urls, 10)))
```

```text expect id=boundeddl
([4, 'ConnectionError', 6, 5, 4, 7], 2)
([4, 'ConnectionError', 6, 5, 4, 7], 6)
```

```python solution id=boundeddl
import asyncio

async def fetch(url, state):
    state["active"] += 1
    state["peak"] = max(state["peak"], state["active"])
    try:
        await asyncio.sleep(0.01)
        if url.startswith("bad"):
            raise ConnectionError(url)
        return len(url)
    finally:
        state["active"] -= 1

async def download_all(urls, limit):
    sem = asyncio.Semaphore(limit)
    state = {"active": 0, "peak": 0}
    async def one(u):
        async with sem:
            return await fetch(u, state)
    results = await asyncio.gather(*(one(u) for u in urls), return_exceptions=True)
    return [r if not isinstance(r, Exception) else type(r).__name__ for r in results], state["peak"]

urls = ["a.io", "bad.io", "ccc.io", "dd.io", "e.io", "ffff.io"]
print(asyncio.run(download_all(urls, 2)))
print(asyncio.run(download_all(urls, 10)))
```

## Interview check

- **Is asyncio parallel?**
  > No. One thread, one event loop; coroutines interleave only at `await` points. It overlaps I/O waits, which is why it scales to thousands of connections.
- **What happens if you call `time.sleep(1)` inside a coroutine?**
  > The entire loop blocks for a second; no other task runs. Use `await asyncio.sleep` or offload with `to_thread`.
- **gather vs TaskGroup?**
  > Both run awaitables concurrently. TaskGroup gives structured concurrency: on failure it cancels siblings and raises an ExceptionGroup. gather by default propagates the first exception without cancelling others.
- **Why must you re-raise CancelledError?**
  > Cancellation is delivered as that exception; swallowing it makes the task look completed and breaks timeouts and TaskGroup shutdown.
- **What's the difference between a coroutine and a task?**
  > A coroutine object runs only when awaited; a Task wraps it and schedules it on the loop immediately, running concurrently with the caller.
