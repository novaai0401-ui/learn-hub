---
title: Dependencies with yield
description: Setup and teardown with yield dependencies, commit/rollback on errors, the rule to re-raise, teardown order, and how the timing of exit code changed across FastAPI versions.
minutes: 16
objectives:
  - Write a yield dependency with correct commit, rollback and close
  - Explain teardown order and exception propagation into dependencies
  - Know the version differences in when exit code runs
---

## Explain it like I'm 10

Some dependencies need to clean up after themselves, like closing a database session. A dependency with yield does setup, hands over the value, waits for the endpoint to finish, then runs the cleanup.

Think of borrowing a library book. The librarian gives it to you (setup), you read it (your endpoint), and you must give it back (cleanup), even if you spilled juice on it. If you did spill juice, you must tell the librarian rather than hide it.

Tiny example: get_db opens a session, yields it, then commits if all went well or rolls back if an error happened. If your cleanup code catches an error, it must raise it again, or FastAPI would think everything was fine. When exactly the cleanup runs (before or after the response is sent) has changed between FastAPI versions, so never let a background task use the request's session.

**Words to know**
- **yield dependency**: a dependency function that uses yield for setup and teardown.
- **Setup / teardown**: work before using a resource, and cleanup after.
- **Commit / rollback**: save database changes, or undo them.
- **Re-raise**: throw an error again after handling part of it.
- **Teardown order**: cleanups run in the reverse order of setup.
- **Context manager**: a Python construct for setup and cleanup.

## The shape

```python
async def get_session():
    session = SessionLocal()
    try:
        yield session            # value injected into the endpoint
        await session.commit()   # endpoint succeeded
    except Exception:
        await session.rollback() # endpoint (or a later dependency) raised
        raise                    # re-raise! (required since 0.110)
    finally:
        await session.close()
```

FastAPI wraps each yield dependency in an (async) context manager on an `AsyncExitStack` that lives for
the request. Teardown runs in **reverse order** of setup, so a dependency's teardown runs before the
teardown of anything it depends on.

```python run
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException

app = FastAPI()
events = []

class FakeSession:
    def __init__(self): events.append("session.open")
    async def commit(self): events.append("commit")
    async def rollback(self): events.append("rollback")
    async def close(self): events.append("session.close")

async def get_session():
    s = FakeSession()
    try:
        yield s
        await s.commit()
    except Exception as exc:
        events.append(f"saw {type(exc).__name__}")
        await s.rollback()
        raise
    finally:
        await s.close()

async def get_repo(s: Annotated[FakeSession, Depends(get_session)]):
    events.append("repo.open")
    yield s
    events.append("repo.close")

@app.post("/ok")
async def ok(repo: Annotated[FakeSession, Depends(get_repo)]):
    events.append("handler")
    return {"ok": True}

@app.post("/fail")
async def fail(repo: Annotated[FakeSession, Depends(get_repo)]):
    events.append("handler")
    raise HTTPException(409, "conflict")

async def main():
    async with client(app) as c:
        for path in ["/ok", "/fail"]:
            events.clear()
            r = await c.post(path)
            print(path, r.status_code, events)

asyncio.run(main())
```

Notice the failure path: `get_repo` has no `try`, so the exception propagates through it (its
`repo.close` line is skipped), then reaches `get_session`, which rolls back and re-raises. Your
exception handlers still produce the 409.

## Must you re-raise?

Since **0.110.0**, if a yield dependency catches an exception and does **not** re-raise it, FastAPI
can no longer turn the original exception into a response. You get a 500 or a "no response returned"
error, and the real cause is hidden. Always `raise` (or raise a different `HTTPException`) in `except`.
Since 0.106 you can raise `HTTPException` from the exit code too.

## When does the exit code run? (a version-history question)

| FastAPI | Exit code after `yield` runs |
|---|---|
| < 0.106 | **after** the response is sent. It could not raise HTTPException, but background tasks could still use the session |
| 0.106 to 0.117 | **before** the response is sent, so resources are freed early. A `StreamingResponse` or background task that uses the session sees it closed |
| 0.118+ | **after** the response is sent again (so streaming works with yielded resources) |
| 0.121+ | `Depends(dep, scope="function")` opts into exiting right after the handler returns. The default is `scope="request"` |

> The cells here run on 0.115 in the browser and 0.13x in the verifier, so they only print things that
> do not depend on that timing. In code review, the practical rule is: **don't use a request-scoped DB
> session inside a background task**. Open a new session inside the task.

## Sync yield dependencies

A plain `def` generator dependency runs its setup and teardown in the thread pool, like a `def`
endpoint. That is fine for a sync SQLAlchemy `Session`. Do not use an `async def` dependency to wrap
blocking code, because that blocks the event loop.

## Exercise: a timing span

Write a yield dependency `span(name)` factory that appends `"start <name>"` before yielding and
`"end <name>"` in a `finally`. If an exception passes through, it should append `"error <name>"` before
re-raising. Use two spans on `GET /work`: `outer` as a router-level dependency and `inner` as a
parameter. The query `?boom=1` makes the handler raise HTTPException(500).

```python exercise id=span
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException

log = []

def span(name: str):
    async def dep():
        # TODO: start, yield, error + re-raise on exception, end in finally
        yield
    return dep

app = FastAPI(dependencies=[Depends(span("outer"))])

@app.get("/work")
async def work(_: Annotated[None, Depends(span("inner"))], boom: int = 0):
    log.append("work")
    if boom:
        raise HTTPException(500, "boom")
    return {"ok": True}

async def main():
    async with client(app) as c:
        for url in ["/work", "/work?boom=1"]:
            log.clear()
            r = await c.get(url)
            print(r.status_code, log)

asyncio.run(main())
```

```text expect id=span
200 ['start outer', 'start inner', 'work', 'end inner', 'end outer']
500 ['start outer', 'start inner', 'work', 'error inner', 'end inner', 'error outer', 'end outer']
```

```python solution id=span
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException

log = []

def span(name: str):
    async def dep():
        log.append(f"start {name}")
        try:
            yield
        except Exception:
            log.append(f"error {name}")
            raise
        finally:
            log.append(f"end {name}")
    return dep

app = FastAPI(dependencies=[Depends(span("outer"))])

@app.get("/work")
async def work(_: Annotated[None, Depends(span("inner"))], boom: int = 0):
    log.append("work")
    if boom:
        raise HTTPException(500, "boom")
    return {"ok": True}

async def main():
    async with client(app) as c:
        for url in ["/work", "/work?boom=1"]:
            log.clear()
            r = await c.get(url)
            print(r.status_code, log)

asyncio.run(main())
```

## Interview check

**Q: How do you implement a transaction-per-request DB session?**
> A yield dependency: create the session, `yield` it, commit after the yield, roll back in `except` and re-raise, and close in `finally`. Every repository in the request depends on it, so they share one session through per-request caching.

**Q: In what order do yield dependencies tear down?**
> Reverse order of setup (LIFO), because they are entered on one `AsyncExitStack`. A dependency that depends on the session tears down before the session closes.

**Q: Why did a background task fail with "session is closed" after an upgrade?**
> Between 0.106 and 0.117, yield dependencies exited before the response was sent, and so before background tasks ran. A task that captured the request's session got a closed one. Since 0.118, exit runs after the response again. Either way, the robust fix is for the task to open its own session.

**Q: What happens if a yield dependency catches an exception and swallows it?**
> Since 0.110 the exception is not converted to its intended response. The client gets a 500, or the server logs a "no response returned" error. Always re-raise, or raise a new `HTTPException`.

**Q: Can you raise `HTTPException` after `yield`?**
> FastAPI has allowed it since 0.106, but whether it can still change the response depends on when the exit code runs in your version (see the table). Once the response has been sent, an exception in teardown can only be logged. Validate in the setup part or in the handler, and keep teardown for cleanup.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
