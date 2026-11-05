---
title: Clean concurrency
description: Shared state, races in async code, cancellation, and structured concurrency.
minutes: 12
objectives:
  - Show a race in single-threaded async code
  - Limit shared state and own it clearly
  - Apply timeouts, cancellation and bounded parallelism
---

## Explain it like I'm 10

Concurrency means several tasks are in progress at the same time. Even JavaScript, which runs one thing at a time, can have races when tasks pause with `await` and another task changes shared data meanwhile. Clean concurrency means limiting shared state and controlling how many tasks run at once.

Think of two siblings both reading the fridge note "1 milk left", both deciding to take it, and both pouring. One gets an empty glass. Nobody was in the kitchen at the exact same moment, yet the plan still clashed.

Tiny example: two requests both read a stock of 1, both pause, both write 0 and sell. You sold 2 items you had 1 of. Also, firing 1,000 network calls at once can overload a server; allowing only 5 at a time is kinder.

Words to know:
- **Race condition**: the result depends on the timing of tasks.
- **Shared mutable state**: data many tasks can change.
- **`await`**: a pause point where other tasks may run.
- **Bounded parallelism**: capping how many tasks run at once.
- **Cancellation**: a way to tell a running task to stop.

## Single thread does not mean no races

JS has no parallel shared memory by default, but every `await` is a point where others may run.

```typescript run
let balance = 100;
const tick = () => new Promise((r) => setTimeout(r, 0));
async function withdrawBad(n: number) {
  const seen = balance;
  await tick();
  balance = seen - n;
}
await Promise.all([withdrawBad(30), withdrawBad(30)]);
console.log("lost update:", balance);

// Serialise through one queue: a single owner of the state
balance = 100;
let tail: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>) => (tail = tail.then(job)) as Promise<T>;
await Promise.all([serial(() => withdrawBad(30)), serial(() => withdrawBad(30))]);
console.log("serialised:", balance);
```

## Rules

- **Minimise shared mutable state**. Prefer immutable messages, or give state one owner.
- **Keep critical sections small**; never call unknown code or I/O with a lock held.
- **Consistent lock order** prevents deadlock.
- **Keep concurrency at the edge**: pure logic plus thin scheduling.
- **Always have timeouts and cancellation** (`AbortSignal`, context in Go, `CancellationToken`).
- **Bound parallelism**, as unbounded `Promise.all` over 100k items is a self-inflicted outage.
- **Structured concurrency**: child tasks finish within the parent's scope (Python `asyncio.TaskGroup`, Java `StructuredTaskScope`, still a preview API in JDK 26 under JEP 525, so it needs `--enable-preview`).

```python
import asyncio

async def job(n):
    await asyncio.sleep(0)
    return n * 2

async def main():
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(job(i)) for i in range(3)]
    print([t.result() for t in tasks])

asyncio.run(main())
```

```java run
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws Exception {
        AtomicInteger hits = new AtomicInteger();
        Thread[] ts = new Thread[4];
        for (int i = 0; i < 4; i++) {
            ts[i] = new Thread(() -> { for (int j = 0; j < 1000; j++) hits.incrementAndGet(); });
            ts[i].start();
        }
        for (Thread t : ts) t.join();
        System.out.println(hits.get());
    }
}
```

## Exercise: bounded parallelism

Implement `mapLimit` with at most `limit` running, keeping result order.

```typescript exercise id=limit
let running = 0, peak = 0;
const work = async (n: number) => {
  peak = Math.max(peak, ++running);
  await new Promise((r) => setTimeout(r, 1));
  running--;
  return n * 10;
};
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  return Promise.all(items.map(fn)); // TODO: honour limit
}
const out = await mapLimit([1, 2, 3, 4, 5], 2, work);
console.log(out.join(), peak);
```

```text expect id=limit
10,20,30,40,50 2
```

```typescript solution id=limit
let running = 0, peak = 0;
const work = async (n: number) => {
  peak = Math.max(peak, ++running);
  await new Promise((r) => setTimeout(r, 1));
  running--;
  return n * 10;
};
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}
const out = await mapLimit([1, 2, 3, 4, 5], 2, work);
console.log(out.join(), peak);
```

## Interview check

**Q: How can single-threaded JS race?**
> State read before an `await` may be stale after it.

**Q: What is structured concurrency?**
> Tasks are scoped to a block, so failure and cancellation propagate, with no orphans.

**Q: How do you prevent deadlock?**
> Global lock order, short sections, timeouts, or no locks at all.

**Q: Why is `next++` safe in your `mapLimit`?**
> There is no await between read and increment, and JS runs it atomically on one thread.

**Q: Why not unbounded `Promise.all`?**
> It overloads downstream and memory. Use a limit plus backpressure.
