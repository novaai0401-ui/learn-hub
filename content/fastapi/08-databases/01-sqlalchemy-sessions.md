---
title: SQLAlchemy 2.0 sessions and session-per-request
description: Engine, connection pool and Session lifecycles, sync vs async sessions, async_sessionmaker with expire_on_commit=False, a session-per-request dependency with commit/rollback, and the repository pattern.
minutes: 18
objectives:
  - Explain engine, pool and session lifetimes in a FastAPI app
  - Write a session-per-request dependency that commits or rolls back
  - Choose sync or async SQLAlchemy and avoid the usual async pitfalls
---

## Explain it like I'm 10

To talk to a database from FastAPI, you usually use SQLAlchemy. An engine knows how to connect and keeps a pool of connections. A session is a short work period for one request: load, change, then commit or roll back.

Think of a library. The engine is the library building with its reading desks (the pool). A session is one visit: you borrow a desk, do your work, and leave. Each visitor gets their own visit; they do not share one.

Tiny example: a get_session dependency creates a session, yields it to the endpoint, commits if all went well, rolls back on error, and closes it. With expire_on_commit=False, objects can still be read after commit without another trip to the database. A repository class keeps queries out of endpoints.

**Words to know**
- **SQLAlchemy**: Python's most popular database toolkit and ORM.
- **Engine**: the object that knows how to connect and owns the pool.
- **Connection pool**: reusable open connections.
- **Session**: a unit of work tracking objects and transactions.
- **Async session**: a session used with await.
- **async_sessionmaker**: a factory that makes sessions with the same settings.
- **expire_on_commit**: whether objects are reloaded after commit.
- **Repository pattern**: a class that hides data access behind methods.

## Lifetimes

| Object | Lifetime | Created |
|---|---|---|
| `Engine` / `AsyncEngine` (holds the **connection pool**) | process (one per worker) | lifespan or module level |
| `sessionmaker` / `async_sessionmaker` | process | next to the engine |
| `Session` / `AsyncSession` (unit of work, identity map) | **one request** | yield dependency |
| a pooled connection | checked out while a transaction is open | by the session, lazily |

```python
# db.py: SQLAlchemy 2.0 async
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

engine = create_async_engine(
    settings.database_url,             # postgresql+asyncpg://...
    pool_size=10, max_overflow=5,      # per worker process
    pool_pre_ping=True,                # survive DB restarts and idle-killing proxies
    pool_recycle=1800,
)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)

class Base(DeclarativeBase): ...

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True)

async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise

SessionDep = Annotated[AsyncSession, Depends(get_session)]

@app.get("/users/{uid}", response_model=UserOut)
async def get_user(uid: int, session: SessionDep):
    user = await session.get(User, uid)
    if not user:
        raise HTTPException(404)
    return user
```

**Why `expire_on_commit=False`:** by default a commit expires every loaded attribute, and the next access
lazily reloads it. In async code, lazy I/O on attribute access is not allowed: you get
`MissingGreenlet` ("greenlet_spawn has not been called"). The usual trigger is FastAPI serializing the
response model **after** the dependency committed.

**Lazy loading in async:** `user.orders` on a non-loaded relationship raises `MissingGreenlet` too. Load
relationships explicitly with `selectinload()` / `joinedload()`, or use `lazy="raise"` to make mistakes
loud. You can also `await user.awaitable_attrs.orders` (2.0.13+).

**Sync or async?** Sync SQLAlchemy with `def` endpoints is perfectly fine: they run in the thread pool,
are simpler, and can lazy load. Choose async when you have high concurrency of I/O-bound requests and an
async driver (asyncpg, psycopg 3). **Never** use a sync `Session` inside `async def`, because every query
blocks the loop.

## A runnable stand-in: session per request over `sqlite3`

The same unit-of-work shape, with the standard library. A `UnitOfWork` wraps a connection, a yield
dependency commits or rolls back, and repositories receive it. (`sqlite3` calls are blocking. That is
tolerable for an in-memory demo, but in a real async app use an async driver.)

```python run
import sqlite3
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException
from pydantic import BaseModel

conn = sqlite3.connect(":memory:", isolation_level=None)      # we manage transactions explicitly
conn.row_factory = sqlite3.Row
conn.executescript("""
CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0));
INSERT INTO accounts VALUES (1, 'ada', 100), (2, 'bo', 50);
""")

class UnitOfWork:
    def __init__(self, conn): self.conn = conn
    def execute(self, sql, params=()): return self.conn.execute(sql, params)

async def get_uow():
    conn.execute("BEGIN")
    uow = UnitOfWork(conn)
    try:
        yield uow
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

class AccountRepo:
    def __init__(self, uow: UnitOfWork): self.uow = uow
    def get(self, aid: int):
        row = self.uow.execute("SELECT id, owner, balance FROM accounts WHERE id = ?", (aid,)).fetchone()
        return dict(row) if row else None
    def add(self, aid: int, delta: int):
        self.uow.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (delta, aid))

async def get_repo(uow: Annotated[UnitOfWork, Depends(get_uow)]) -> AccountRepo:
    return AccountRepo(uow)

Repo = Annotated[AccountRepo, Depends(get_repo)]
app = FastAPI()

class Transfer(BaseModel):
    src: int
    dst: int
    amount: int

@app.post("/transfers")
async def transfer(t: Transfer, repo: Repo):
    if not repo.get(t.src) or not repo.get(t.dst):
        raise HTTPException(404, "account not found")
    repo.add(t.dst, t.amount)              # credit first...
    try:
        repo.add(t.src, -t.amount)         # ...then debit: the CHECK constraint may fail here
    except sqlite3.IntegrityError:
        raise HTTPException(409, "insufficient funds")   # the dependency rolls back the credit too
    return {"src": repo.get(t.src)["balance"], "dst": repo.get(t.dst)["balance"]}

async def main():
    async with client(app) as c:
        r = await c.post("/transfers", json={"src": 1, "dst": 2, "amount": 30}); print(r.status_code, r.json())
        r = await c.post("/transfers", json={"src": 2, "dst": 1, "amount": 500}); print(r.status_code, r.json())
    print([tuple(r) for r in conn.execute("SELECT id, balance FROM accounts ORDER BY id")])

asyncio.run(main())
```

The 409 path proves the point: the credit to account 1 was applied and then **rolled back** by the
dependency, so balances are unchanged.

> **Commit-in-teardown caveat.** When the exit code runs after the response has been sent (FastAPI 0.118+
> with the default dependency scope, and also before 0.106), a commit that fails in teardown (a deferred
> constraint or a serialization failure) cannot change the response. The client already got its 200.
> Many teams therefore commit **explicitly** in the service (`await session.commit()` before returning),
> and keep only rollback and close in the dependency, or use `Depends(get_session, scope="function")`
> (0.121+).

## Pool sizing

Total connections = `(pool_size + max_overflow) * workers per pod * pods`. Ten pods with 4 workers and
`pool_size=10, max_overflow=5` can open 600 connections, beyond Postgres's default `max_connections=100`.
Options: smaller pools, fewer bigger workers, or **PgBouncer** in transaction mode. With asyncpg behind
PgBouncer in transaction mode, disable prepared-statement caching
(`connect_args={"statement_cache_size": 0}`), or use `NullPool` and let PgBouncer pool.

## Exercise: rollback on a business rule

Add `POST /accounts/{aid}/withdraw?amount=N` that **first** writes an audit row into `audit` and **then**
checks the balance. If funds are insufficient, raise 409. The audit row must disappear with the
rollback, so an insufficient withdrawal leaves `audit` empty.

```python exercise id=uow
import sqlite3
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException

conn = sqlite3.connect(":memory:", isolation_level=None)
conn.executescript("""
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
CREATE TABLE audit (id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER, amount INTEGER);
INSERT INTO accounts VALUES (1, 100);
""")

async def get_tx():
    # TODO: BEGIN, yield conn, COMMIT, or ROLLBACK and re-raise
    yield conn

app = FastAPI()

@app.post("/accounts/{aid}/withdraw")
async def withdraw(aid: int, amount: int, tx: Annotated[sqlite3.Connection, Depends(get_tx)]):
    tx.execute("INSERT INTO audit (account, amount) VALUES (?, ?)", (aid, amount))
    (balance,) = tx.execute("SELECT balance FROM accounts WHERE id = ?", (aid,)).fetchone()
    if balance < amount:
        raise HTTPException(409, "insufficient funds")
    tx.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (amount, aid))
    return {"balance": balance - amount}

async def main():
    async with client(app) as c:
        print((await c.post("/accounts/1/withdraw?amount=500")).status_code)
        print((await c.post("/accounts/1/withdraw?amount=40")).json())
    print(conn.execute("SELECT account, amount FROM audit ORDER BY id").fetchall())

asyncio.run(main())
```

```text expect id=uow
409
{'balance': 60}
[(1, 40)]
```

```python solution id=uow
import sqlite3
from typing import Annotated
from fastapi import FastAPI, Depends, HTTPException

conn = sqlite3.connect(":memory:", isolation_level=None)
conn.executescript("""
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
CREATE TABLE audit (id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER, amount INTEGER);
INSERT INTO accounts VALUES (1, 100);
""")

async def get_tx():
    conn.execute("BEGIN")
    try:
        yield conn
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise

app = FastAPI()

@app.post("/accounts/{aid}/withdraw")
async def withdraw(aid: int, amount: int, tx: Annotated[sqlite3.Connection, Depends(get_tx)]):
    tx.execute("INSERT INTO audit (account, amount) VALUES (?, ?)", (aid, amount))
    (balance,) = tx.execute("SELECT balance FROM accounts WHERE id = ?", (aid,)).fetchone()
    if balance < amount:
        raise HTTPException(409, "insufficient funds")
    tx.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (amount, aid))
    return {"balance": balance - amount}

async def main():
    async with client(app) as c:
        print((await c.post("/accounts/1/withdraw?amount=500")).status_code)
        print((await c.post("/accounts/1/withdraw?amount=40")).json())
    print(conn.execute("SELECT account, amount FROM audit ORDER BY id").fetchall())

asyncio.run(main())
```

## Interview check

**Q: How do you manage SQLAlchemy sessions in FastAPI?**
> One engine (pool) per process, created in the lifespan or at module level. One session per request through a yield dependency that commits on success, rolls back on exception, and always closes. All repositories in the request share it through dependency caching. Never share a session across requests or concurrent tasks, because `AsyncSession` is not safe for concurrent use.

**Q: What causes `MissingGreenlet` errors with async SQLAlchemy?**
> Implicit I/O in async context: lazy-loading a relationship, or accessing attributes expired after commit (fix with `expire_on_commit=False`). Load what you need eagerly with `selectinload` or `joinedload`, set `lazy="raise"` in development, and serialize inside the session's lifetime.

**Q: Sync or async SQLAlchemy for a new FastAPI service?**
> Both are valid. Sync with `def` endpoints is simpler and supports lazy loading, at the cost of thread-pool concurrency limits. Async with asyncpg scales better for many concurrent I/O-bound requests, but demands eager loading and async discipline throughout. The fatal combination is a sync session inside `async def`.

**Q: Your pods get "too many connections" after scaling out. What do you do?**
> Compute pool size times workers times pods against `max_connections`. Reduce per-process pools, add PgBouncer (transaction mode, with prepared-statement caching disabled for asyncpg), and make sure the HPA's maximum replicas is included in the calculation. Also check for leaked sessions (never closed) and long-held transactions.

**Q: Why use a repository layer over raw sessions in endpoints?**
> It keeps queries in one place, enables tenant and ownership scoping by default, and allows unit tests with fake repos through dependency overrides. It also keeps endpoints HTTP-only. Keep it thin, and don't hide SQLAlchemy behind a leaky generic abstraction.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
