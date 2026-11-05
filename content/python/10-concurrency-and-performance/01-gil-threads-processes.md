---
title: The GIL, threads and processes
description: What the GIL protects, I/O-bound vs CPU-bound work, threading, multiprocessing and concurrent.futures, and race conditions.
minutes: 14
objectives:
  - Explain the GIL and when it does and doesn't matter
  - Pick threading, multiprocessing or asyncio for a workload
  - Reason about race conditions and locks
---

## Explain it like I'm 10

Sometimes you want many jobs done at once. Threads are workers sharing one workspace; processes are separate workers with their own workspaces. In standard Python a rule called the GIL lets only one thread run Python code at a time, which decides which tool fits.

Think of a kitchen with one special stirring spoon, and only the cook holding it may stir. If jobs are mostly waiting (water boiling, a delivery), several cooks in one kitchen work well: whoever waits hands the spoon over. If every job needs constant stirring, extra cooks do not help; you need separate kitchens, each with its own spoon. Those are processes.

Tiny example: fetching 50 web pages is mostly waiting, so threads or asyncio suit it. Resizing 10,000 images in pure Python is all stirring, so use processes. Two threads adding 1 to a counter of 0 can both read 0 and both write 1; a lock fixes it.

Words to know:
- **Thread / process**: a worker sharing memory / a separate program.
- **GIL**: one thread runs Python code at a time.
- **I/O-bound / CPU-bound**: mostly waiting / mostly calculating.
- **Thread / process pool**: a ready-made team of workers.
- **Pickling**: packing data to send to another process.
- **Race condition**: the result depends on who goes first.
- **Lock**: lets one worker in at a time.
- **Free-threaded build**: an optional Python without the GIL.

> **Browser note.** This course runs on Pyodide (WebAssembly), which cannot start OS threads or
> processes. Threading and multiprocessing code below is shown as static snippets; runnable cells
> simulate the ideas deterministically.

## The GIL in one paragraph

CPython has a **Global Interpreter Lock**: only one thread executes Python bytecode at a time.
It makes reference counting and the object model cheap and safe. Threads still help for
**I/O-bound** work because blocking calls (sockets, files, `time.sleep`) release the GIL. For
**CPU-bound** pure-Python work, threads give no speedup; use processes (each has its own
interpreter and GIL) or native code (NumPy, C extensions release the GIL). Python 3.13 added an
experimental free-threaded build (PEP 703); since 3.14 it is officially supported (PEP 779), but the default build still has the GIL.

**Free-threading and sub-interpreters in more depth.** The free-threaded build (`python3.13t`,
PEP 703) removes the GIL using biased reference counting, per-object locks and immortal objects;
single-threaded code is somewhat slower, and C extensions must be rebuilt and declare support
(otherwise the GIL is re-enabled at import). PEP 779 (3.14) moved it from experimental to
officially supported, but it is still an opt-in build. **Sub-interpreters** take another route:
PEP 684 (3.12) gives each interpreter its own GIL, and PEP 734 (3.14) exposes them in the stdlib
as `concurrent.interpreters` plus `InterpreterPoolExecutor`: process-like isolation (no shared
objects, data passed via queues) with lower overhead than processes. Extensions using global
state must support multi-phase init to load in them.
| Workload | Best tool | Why |
|---|---|---|
| Many slow network calls | `asyncio` or threads | Waiting dominates; GIL released while blocked |
| Blocking libraries (no async API) | `ThreadPoolExecutor` | Simple, shared memory |
| CPU-heavy pure Python | `ProcessPoolExecutor` / `multiprocessing` | Bypasses the GIL; true parallelism |
| Numeric arrays | NumPy (vectorize) | C loops, GIL released |

## threading and concurrent.futures

```python
from concurrent.futures import ThreadPoolExecutor, as_completed
import urllib.request

def fetch(url):
    with urllib.request.urlopen(url, timeout=5) as r:
        return url, r.status

urls = ["https://example.com", "https://python.org"]
with ThreadPoolExecutor(max_workers=8) as pool:
    futures = [pool.submit(fetch, u) for u in urls]
    for f in as_completed(futures):          # completion order, not submit order
        print(f.result())
    # pool.map(fetch, urls) returns results in input order
```

## multiprocessing

```python
from concurrent.futures import ProcessPoolExecutor

def cpu_heavy(n):
    return sum(i * i for i in range(n))

if __name__ == "__main__":          # required: children re-import this module (spawn)
    with ProcessPoolExecutor() as pool:
        print(list(pool.map(cpu_heavy, [10**6] * 4)))
```

Costs: process startup, and arguments/results must be **pickled** across process boundaries
(lambdas and local functions can't be pickled). Share state with `Queue`, `Pipe`, `Manager`, or
`shared_memory`, not globals.

## Race conditions

`counter += 1` is not atomic: it is load, add, store. The GIL can switch threads between those
bytecodes, so two threads can read the same old value and lose an update.

```python run
import dis
def incr():
    global counter
    counter += 1
ops = [i.opname for i in dis.get_instructions(incr)]
print([o for o in ops if o.startswith(("LOAD", "STORE", "BINARY"))])
```

Simulating two threads interleaving those steps (deterministically):

```python run
counter = 0
def thread_steps(name, log):
    global counter
    local = counter          # LOAD
    yield
    local += 1               # ADD
    yield
    counter = local          # STORE
    log.append(f"{name} stored {local}")
    yield

log = []
a, b = thread_steps("A", log), thread_steps("B", log)
for step in range(3):        # scheduler alternates A, B at each step
    next(a); next(b)
print(log, "final counter:", counter, "(expected 2)")
```

The fix is a lock around the read-modify-write:

```python
import threading
lock = threading.Lock()
def safe_incr():
    global counter
    with lock:
        counter += 1
```

Other tools: `queue.Queue` (thread-safe producer/consumer), `threading.Event`, `Semaphore`,
`RLock` (re-entrant), and avoiding shared mutable state altogether.

## Exercise 1: choose the tool

Classify each workload by printing `name: tool` with tool one of `asyncio`, `threads`,
`processes`.

```python exercise id=choose
workloads = {
    "scrape 500 pages with an async http client": None,
    "resize 10k images in pure python": None,
    "call a blocking SDK 50 times": None,
}
# TODO: fill in and print
for name, tool in workloads.items():
    print(f"{name}: {tool}")
```

```text expect id=choose
scrape 500 pages with an async http client: asyncio
resize 10k images in pure python: processes
call a blocking SDK 50 times: threads
```

```python solution id=choose
workloads = {
    "scrape 500 pages with an async http client": "asyncio",
    "resize 10k images in pure python": "processes",
    "call a blocking SDK 50 times": "threads",
}
for name, tool in workloads.items():
    print(f"{name}: {tool}")
```

## Exercise 2: simulate a lock

Re-run the interleaving simulation, but give each "thread" a lock: a thread may only start its
read-modify-write when `lock_owner` is `None`, and it waits (yields without progress) otherwise.
The final counter must be 2.

```python exercise id=simlock
counter = 0
lock_owner = None

def thread_steps(name):
    global counter, lock_owner
    # TODO: acquire (spin with yield while held), LOAD/yield, ADD/yield, STORE, release
    yield

a, b = thread_steps("A"), thread_steps("B")
alive = [a, b]
while alive:
    for t in list(alive):
        try:
            next(t)
        except StopIteration:
            alive.remove(t)
print("final counter:", counter)
```

```text expect id=simlock
final counter: 2
```

```python solution id=simlock
counter = 0
lock_owner = None

def thread_steps(name):
    global counter, lock_owner
    while lock_owner is not None:
        yield                      # blocked waiting for the lock
    lock_owner = name
    local = counter
    yield
    local += 1
    yield
    counter = local
    lock_owner = None
    yield

a, b = thread_steps("A"), thread_steps("B")
alive = [a, b]
while alive:
    for t in list(alive):
        try:
            next(t)
        except StopIteration:
            alive.remove(t)
print("final counter:", counter)
```

## Exercise 3: a pool-based downloader

This is the `ThreadPoolExecutor` half of the concurrent downloader. Write
`download_all(urls, executor)`. Submit one `fetch` per URL, keep a `future -> url` dict, and
consume the futures with `as_completed`. Put each result into `ok` or `failed`. `f.result()`
re-raises the worker's exception. The browser cannot start threads, so `InlineExecutor` is a
tiny `Executor` subclass that runs each task on submit. In real code you pass
`ThreadPoolExecutor(max_workers=8)` and nothing else changes. `as_completed` yields in
completion order, so the output is sorted.

```python exercise id=pooldl
from concurrent.futures import Executor, Future, as_completed

class InlineExecutor(Executor):
    """Stand-in for ThreadPoolExecutor: Pyodide cannot start threads."""
    def submit(self, fn, *args, **kwargs):
        f = Future()
        try:
            f.set_result(fn(*args, **kwargs))
        except BaseException as e:
            f.set_exception(e)
        return f

PAGES = {"a.com": "<a>", "b.com": "<bb>", "d.com": "<dddd>"}
def fetch(url):
    if url not in PAGES:
        raise ConnectionError(f"{url} unreachable")
    return len(PAGES[url])

def download_all(urls, executor):
    ok, failed = {}, {}
    # TODO: submit every url, map future -> url, walk as_completed, and sort
    # results into ok[url] (size) or failed[url] (error message)
    return dict(sorted(ok.items())), failed

print(download_all(["b.com", "a.com", "c.com", "d.com"], InlineExecutor()))
```

```text expect id=pooldl
({'a.com': 3, 'b.com': 4, 'd.com': 6}, {'c.com': 'c.com unreachable'})
```

```python solution id=pooldl
from concurrent.futures import Executor, Future, as_completed

class InlineExecutor(Executor):
    """Stand-in for ThreadPoolExecutor: Pyodide cannot start threads."""
    def submit(self, fn, *args, **kwargs):
        f = Future()
        try:
            f.set_result(fn(*args, **kwargs))
        except BaseException as e:
            f.set_exception(e)
        return f

PAGES = {"a.com": "<a>", "b.com": "<bb>", "d.com": "<dddd>"}
def fetch(url):
    if url not in PAGES:
        raise ConnectionError(f"{url} unreachable")
    return len(PAGES[url])

def download_all(urls, executor):
    ok, failed = {}, {}
    with executor as pool:
        futures = {pool.submit(fetch, u): u for u in urls}
        for f in as_completed(futures):
            url = futures[f]
            try:
                ok[url] = f.result()
            except ConnectionError as e:
                failed[url] = str(e)
    return dict(sorted(ok.items())), failed

print(download_all(["b.com", "a.com", "c.com", "d.com"], InlineExecutor()))
```

## Interview check

- **What is the GIL and why does CPython have it?**
  > A mutex letting only one thread run bytecode at a time. It keeps reference counting and internals simple and fast for single-threaded code and C extensions.
- **Do threads help with CPU-bound Python code?**
  > No, they serialize on the GIL (and add switching overhead). Use processes or native code that releases the GIL.
- **Then why does Python need locks at all?**
  > The GIL makes individual bytecodes atomic, not your operations: `x += 1` or check-then-act spans several bytecodes and can interleave.
- **What are the costs of multiprocessing?**
  > Process startup, memory duplication, and pickling arguments/results; unpicklable objects (lambdas, open sockets) can't be sent.
- **`pool.map` vs `as_completed`?**
  > `map` yields results in input order (waiting on slow early items); `as_completed` yields futures as they finish.
