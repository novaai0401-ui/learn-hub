---
title: CPU-bound work, process pools and the event loop
description: Why threads do not help CPU-bound Python, process pools from a FastAPI app (lifespan, initializers, sizing, pickling, cancellation), cooperative yielding, load shedding and micro-batching for inference.
minutes: 18
objectives:
  - Decide between the thread pool, a process pool, a task queue and a separate service for CPU work
  - Run a ProcessPoolExecutor safely from FastAPI and size it against Uvicorn workers and pod CPU
  - Protect latency with cooperative yielding, admission control and micro-batching
---

## Explain it like I'm 10

Some work is not waiting but heavy calculating, like resizing images. Async does not help, and in Python, threads do not help much either, because only one thread runs Python code at a time. Separate processes can truly work in parallel.

Think of a classroom with one calculator that only one child may press at a time (the GIL). Adding more children (threads) does not speed up sums. Opening more classrooms, each with its own calculator (processes), does.

Tiny example: an endpoint computes a big sum taking 2 seconds. Done on the event loop, it freezes every other request. Sent to a process pool of 4 workers, 4 sums can run at once. When too many requests arrive, the app politely refuses new ones with 503 rather than falling over.

**Words to know**
- **CPU-bound**: limited by calculation, not by waiting.
- **I/O-bound**: limited by waiting for network or disk.
- **GIL**: the global interpreter lock, allowing only one thread to run Python at a time.
- **Process pool**: a group of worker processes for parallel work.
- **Pickling**: packing Python objects to send between processes.
- **Cooperative yielding**: pausing briefly so other tasks can run.
- **Load shedding**: rejecting extra work when overloaded.
- **Micro-batching**: grouping small requests to process together.

## The problem in one picture

```text
one Uvicorn worker = one process = one event loop thread
   request A: await db ......... (loop free)    request B: resize_image() ███████████ (loop busy 300 ms)
   every other request on this worker waits for B's CPU burst, including /livez
```

`async def` gives concurrency for **waiting**, not for **computing**. A CPU burst on the loop thread
stalls every connection on that worker. Moving it to the thread pool (`def` endpoint or
`run_in_threadpool`) frees the loop, but the threads still share one **GIL**: two CPU-bound threads take
turns, so throughput does not improve, and the loop thread itself competes for the GIL (the default
switch interval is 5 ms, so latency still suffers).

| Option | Use when | Cost |
|---|---|---|
| Thread pool (`def`, `run_in_threadpool`) | the library **releases the GIL** (hashlib on big buffers, `argon2-cffi`, `bcrypt`, NumPy, Pillow's heavy ops, most C extensions doing I/O) | 40-token limiter shared with every `def` endpoint |
| `ProcessPoolExecutor` from the app | short (ms to a few s) pure-Python CPU work, result needed in the response | pickling in and out, more memory, process startup |
| Task queue (Celery, ARQ, Dramatiq) | long, retryable or bursty work; the client can poll or get a webhook | infrastructure, at-least-once semantics |
| Separate service (Triton, TorchServe, vLLM, a Go/Rust service) | heavy ML inference, GPUs, independent scaling | network hop, another deployable |
| Free-threaded CPython | 3.13t was experimental; **3.14** made the free-threaded build officially supported (PEP 779). Threads then run Python code in parallel, but C extensions must declare support, so check your wheels | separate build, ecosystem still catching up |
| `InterpreterPoolExecutor` (3.14) | isolated sub-interpreters, each with its own GIL, inside one process | objects are not shared; young API |

## A process pool owned by the lifespan (static)

Process pools cannot run in the browser runtime (no processes, no threads), so this is a static fence.

```python
import asyncio, os
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from contextlib import asynccontextmanager

MODEL = None                                  # one copy per pool process, not per task

def init_worker(model_path: str):             # runs once in each child process
    global MODEL
    MODEL = load_model(model_path)

def score(features: list[float]) -> float:    # must be a module-level function: it is pickled by name
    return MODEL.predict([features])[0]

@asynccontextmanager
async def lifespan(app):
    app.state.cpu = ProcessPoolExecutor(
        max_workers=2,                        # per Uvicorn worker! see sizing below
        initializer=init_worker, initargs=("/models/v3.bin",),
        max_tasks_per_child=1000,             # 3.11+: recycle children to contain leaks
    )
    yield
    app.state.cpu.shutdown(wait=True, cancel_futures=True)

@app.post("/score")
async def score_endpoint(body: Features, request: Request):
    loop = asyncio.get_running_loop()
    try:
        result = await asyncio.wait_for(
            loop.run_in_executor(request.app.state.cpu, score, body.values), timeout=2)
    except TimeoutError:
        raise HTTPException(503, "scoring timed out")      # the child keeps running: a timeout
    except BrokenProcessPool:                               # does not kill a process task
        raise HTTPException(503, "scorer crashed")          # (rebuild the pool, alert)
    return {"score": result}
```

What interviewers probe:

* **Pickling.** Arguments and results cross a process boundary. Send ids or small arrays, not ORM
  objects or open files. Large payloads can cost more to pickle than to compute. Lambdas and closures
  cannot be submitted.
* **Start method.** On Linux the default was `fork` until Python 3.14, which switched the default to
  `forkserver`. Forking a process that already has threads (the AnyIO pool, a DB driver's threads) can
  deadlock the child. Create the pool in the lifespan before other threads start, or use
  `mp_context=multiprocessing.get_context("spawn")` / `"forkserver"`.
* **Sizing.** Uvicorn workers × pool processes must fit the pod's CPU. Four Uvicorn workers each with
  a 4-process pool on a 2-core pod is 16 CPU-hungry processes fighting for 2 cores, with CFS
  throttling on top. `os.cpu_count()` reports the **node's** cores, not the container limit; Python
  3.13 added `os.process_cpu_count()` (affinity-aware), and you should still pass the number explicitly
  from settings.
* **Cancellation.** `wait_for` gives up waiting, but the child process keeps computing. Bound the work
  itself (input size limits), and use admission control so timeouts do not pile up.
* **Memory.** Every child holds its own copy of the model. Five Uvicorn workers × 2 children × a
  1 GB model is 10 GB, which is why heavy models usually move to a dedicated inference service.

## Cooperative yielding: when you must stay on the loop

If a CPU task is made of many small steps (parsing a big file, scoring rows), you can give the loop
a chance to serve other requests by awaiting `asyncio.sleep(0)` every N steps. It does not make the
work faster; it bounds how long the loop is blocked at a time. The event log below is deterministic
because ordering, not timing, is recorded.

```python run
from fastapi import FastAPI

app = FastAPI()
events = []

def score_row(i: int) -> int:                   # pretend CPU work
    return sum(range(i * 1000)) % 7

@app.get("/batch/greedy")
async def greedy():
    total = 0
    for i in range(6):
        total += score_row(i)
    events.append("greedy done")
    return {"total": total}

@app.get("/batch/polite")
async def polite():
    total = 0
    for i in range(6):
        total += score_row(i)
        if i % 2 == 1:
            await asyncio.sleep(0)               # yield to the loop every 2 rows
    events.append("polite done")
    return {"total": total}

@app.get("/livez")
async def livez():
    events.append("livez served")
    return {"live": True}

async def main():
    async with client(app) as c:
        for kind in ["greedy", "polite"]:
            events.clear()
            await asyncio.gather(c.get(f"/batch/{kind}"), c.get("/livez"))
            print(kind, events)

asyncio.run(main())
```

With `greedy`, the health check waits until the whole batch is finished. With `polite`, `/livez` is
served in the middle of the batch. In production that is the difference between a liveness probe that
times out under load (and Kubernetes restarting healthy pods) and one that does not.

## Admission control and load shedding

A CPU-bound endpoint has a hard throughput ceiling. Queueing more work than you can finish only turns
fast failures into slow ones. Bound the in-flight work and reject the rest immediately with
`503` and `Retry-After`, so the client or load balancer retries elsewhere:

```python
cpu_slots = asyncio.Semaphore(4)                  # ≈ pool size: at most 4 scoring jobs in flight

async def admit():
    if cpu_slots.locked():                        # no free slot: shed load instead of queueing
        raise HTTPException(503, "busy", headers={"Retry-After": "1"})
    async with cpu_slots:
        yield
```

## Exercise: polite chunking

Rewrite `checksum` so that it yields to the event loop after **every 3 chunks** (`await asyncio.sleep(0)`)
without changing its result. The check runs it next to a health probe and prints the event order: the
probe must be served after the first 3 chunks.

```python exercise id=chunking
from fastapi import FastAPI

app = FastAPI()
events = []

def crunch(chunk: int) -> int:
    return (chunk * 31 + 7) % 101

@app.get("/checksum")
async def checksum():
    total = 0
    for chunk in range(7):
        total = (total + crunch(chunk)) % 1000
        events.append(f"chunk {chunk}")
        # TODO: yield to the loop after every 3 chunks
    return {"checksum": total}

@app.get("/livez")
async def livez():
    events.append("livez")
    return {}

async def main():
    async with client(app) as c:
        r, _ = await asyncio.gather(c.get("/checksum"), c.get("/livez"))
        print(r.json())
        print(events[:5])

asyncio.run(main())
```

```text expect id=chunking
{'checksum': 397}
['chunk 0', 'chunk 1', 'chunk 2', 'livez', 'chunk 3']
```

```python solution id=chunking
from fastapi import FastAPI

app = FastAPI()
events = []

def crunch(chunk: int) -> int:
    return (chunk * 31 + 7) % 101

@app.get("/checksum")
async def checksum():
    total = 0
    for chunk in range(7):
        total = (total + crunch(chunk)) % 1000
        events.append(f"chunk {chunk}")
        if chunk % 3 == 2:
            await asyncio.sleep(0)
    return {"checksum": total}

@app.get("/livez")
async def livez():
    events.append("livez")
    return {}

async def main():
    async with client(app) as c:
        r, _ = await asyncio.gather(c.get("/checksum"), c.get("/livez"))
        print(r.json())
        print(events[:5])

asyncio.run(main())
```

## Exercise: a micro-batcher for inference

Models are much cheaper per item when called on a batch. Complete `Batcher.run()`: wait for the first
queued item, then drain whatever else is **already** queued, up to `max_batch` items, call
`predict_batch` **once** for that batch, and resolve each caller's future with its own result.
`predict` (used by the endpoint) is already written.

```python exercise id=microbatch
from fastapi import FastAPI

calls = []

def predict_batch(xs: list[int]) -> list[int]:     # one model call for many inputs
    calls.append(list(xs))
    return [x * 10 for x in xs]

class Batcher:
    def __init__(self, max_batch: int):
        self.max_batch = max_batch
        self.queue: asyncio.Queue = asyncio.Queue()

    async def predict(self, x: int) -> int:
        fut = asyncio.get_running_loop().create_future()
        await self.queue.put((x, fut))
        return await fut

    async def run(self):
        while True:
            x, fut = await self.queue.get()
            # TODO: drain up to max_batch - 1 more items with get_nowait() while the queue is not empty,
            #       call predict_batch once, and set each future's result
            fut.set_result(predict_batch([x])[0])

batcher = Batcher(max_batch=3)
app = FastAPI()

@app.get("/predict/{x}")
async def predict(x: int):
    return {"y": await batcher.predict(x)}

async def main():
    worker = asyncio.create_task(batcher.run())
    async with client(app) as c:
        rs = await asyncio.gather(*(c.get(f"/predict/{i}") for i in range(7)))
    worker.cancel()
    print([r.json()["y"] for r in rs])
    print(calls)

asyncio.run(main())
```

```text expect id=microbatch
[0, 10, 20, 30, 40, 50, 60]
[[0, 1, 2], [3, 4, 5], [6]]
```

```python solution id=microbatch
from fastapi import FastAPI

calls = []

def predict_batch(xs: list[int]) -> list[int]:
    calls.append(list(xs))
    return [x * 10 for x in xs]

class Batcher:
    def __init__(self, max_batch: int):
        self.max_batch = max_batch
        self.queue: asyncio.Queue = asyncio.Queue()

    async def predict(self, x: int) -> int:
        fut = asyncio.get_running_loop().create_future()
        await self.queue.put((x, fut))
        return await fut

    async def run(self):
        while True:
            batch = [await self.queue.get()]
            while len(batch) < self.max_batch and not self.queue.empty():
                batch.append(self.queue.get_nowait())
            results = predict_batch([x for x, _ in batch])
            for (_, fut), y in zip(batch, results):
                fut.set_result(y)

batcher = Batcher(max_batch=3)
app = FastAPI()

@app.get("/predict/{x}")
async def predict(x: int):
    return {"y": await batcher.predict(x)}

async def main():
    worker = asyncio.create_task(batcher.run())
    async with client(app) as c:
        rs = await asyncio.gather(*(c.get(f"/predict/{i}") for i in range(7)))
    worker.cancel()
    print([r.json()["y"] for r in rs])
    print(calls)

asyncio.run(main())
```

Real batchers also flush on a **deadline** (for example 5 ms after the first item) so a lone request is
not delayed, and they run `predict_batch` in a process pool or on a GPU service, not on the loop.

## Interview check

**Q: Why doesn't making a CPU-heavy endpoint `def` fix its throughput?**
> `def` moves it to a thread, which frees the event loop, but CPU-bound Python threads share the GIL, so they take turns rather than run in parallel. Throughput stays at roughly one core per process, and the loop thread competes for the GIL too. It helps only when the library releases the GIL (argon2-cffi, bcrypt, NumPy, hashlib on large buffers). For pure-Python CPU work use processes, a queue or another service.

**Q: How do you run a ProcessPoolExecutor safely inside FastAPI?**
> Create it once in the lifespan (per Uvicorn worker) with an `initializer` that loads heavy state once per child, submit module-level functions with small picklable arguments via `loop.run_in_executor`, wrap the await in a timeout, handle `BrokenProcessPool`, recycle children with `max_tasks_per_child`, and shut it down in the lifespan exit. Prefer `spawn` or `forkserver` over `fork` when threads already exist.

**Q: Four Uvicorn workers, each with a 4-process pool, on a 2-CPU pod. What goes wrong?**
> Sixteen CPU-bound processes compete for two cores: context switching, CFS throttling, memory multiplied by every model copy, and p99 latency far worse than with fewer processes. Size total CPU-bound processes to the pod's CPU (from settings, not `os.cpu_count()`, which sees the node), and scale out with replicas instead.

**Q: A request times out waiting for the process pool. Is the work cancelled?**
> No. `asyncio.wait_for` stops waiting and the future is abandoned, but the child process keeps computing until the function returns. That is why you bound the input size, admit only as many jobs as the pool can run (a semaphore with a 503 when full), and move long jobs to a queue where cancellation and retries are explicit.

**Q: How would you serve a model that takes 30 ms per call but 40 ms per batch of 32?**
> Micro-batching: requests put items on an asyncio queue, a single batcher collects up to 32 items or waits a few milliseconds, runs one batched call off the loop (process pool or GPU server), and resolves each request's future. It trades a little latency for a large throughput gain, and pairs with load shedding when the queue is full and autoscaling on queue depth.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
