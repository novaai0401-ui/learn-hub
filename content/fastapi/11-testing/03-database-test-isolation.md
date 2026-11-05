---
title: Database tests and isolation
description: Real databases in tests with Testcontainers, transaction-per-test rollback with savepoints, truncation, testing migrations, and running API tests in CI pipelines.
minutes: 15
objectives:
  - Isolate DB state per test with rollback or truncation
  - Choose between SQLite, a real Postgres container, and fakes
  - Wire DB-backed API tests into a CI pipeline
---

## Explain it like I'm 10

Tests that use a database must not affect each other. Each test should start clean. This lesson covers using a real database in tests, undoing each test's changes, and testing migrations in a pipeline.

Think of a whiteboard shared by a class. Each pupil writes their answer, and before the next pupil steps up, the board is wiped. A savepoint is like writing in pencil so you can rub out just your part.

Tiny example: Testcontainers starts a real Postgres for the test run. Each test runs inside a transaction that is rolled back at the end, so a user inserted in test 1 is gone in test 2. Code that commits inside a test uses a savepoint, which is rolled back too. A migration test upgrades an empty database to the latest version, then downgrades it.

**Words to know**
- **Test isolation**: tests do not affect each other.
- **Testcontainers**: starts real services in Docker for tests.
- **Rollback per test**: undoing all changes after each test.
- **Savepoint**: a point inside a transaction you can roll back to.
- **Truncation**: emptying tables between tests.
- **Migration test**: checking schema scripts run correctly.
- **CI pipeline**: automated steps that run tests on every change.

## Which database in tests?

| Option | Speed | Fidelity | Use |
|---|---|---|---|
| Fake repository (in memory) | fastest | logic only | service unit tests |
| SQLite in memory | fast | **different SQL dialect**: no `JSONB`, different locking and types, no `ON CONFLICT` nuances | small apps that also run SQLite in production |
| Real Postgres (Testcontainers, CI service container) | slower startup, fast per test | production-like | repositories, migrations, API tests |

A senior answer: "Postgres in a container for anything that touches SQL, with one container per test
session and isolation per test."

```python
# conftest.py (pytest + SQLAlchemy async + testcontainers)
@pytest.fixture(scope="session")
def pg_url():
    with PostgresContainer("postgres:16-alpine") as pg:
        url = pg.get_connection_url().replace("psycopg2", "asyncpg")
        alembic_upgrade(url)                        # schema from migrations: tests the migrations too
        yield url

@pytest.fixture
async def session(pg_url):
    engine = create_async_engine(pg_url)
    async with engine.connect() as conn:
        trans = await conn.begin()                  # outer transaction
        s = AsyncSession(bind=conn, join_transaction_mode="create_savepoint")
        try:
            yield s                                 # app commits only release savepoints
        finally:
            await s.close()
            await trans.rollback()                  # everything the test did disappears
    await engine.dispose()

@pytest.fixture
def app(session):
    app = create_app()
    async def override():
        yield session
    app.dependency_overrides[get_session] = override
    return app
```

`join_transaction_mode="create_savepoint"` (SQLAlchemy 2.0) lets application code call `commit()`. It only
releases a SAVEPOINT inside the outer transaction, which the fixture rolls back. Caveats: code that opens
its **own** connection (a background task, another engine) does not see the uncommitted data. For those
tests use **truncation** (`TRUNCATE ... RESTART IDENTITY CASCADE` after each test), or a database per
worker with `pytest-xdist`.

## Runnable: rollback-per-test with savepoints in sqlite3

```python run
import sqlite3
from typing import Annotated
from fastapi import Depends, FastAPI

conn = sqlite3.connect(":memory:", isolation_level=None)
conn.executescript("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL);")

async def get_db():                       # production dependency: commit per request
    conn.execute("SAVEPOINT request")
    try:
        yield conn
        conn.execute("RELEASE request")   # "commit"
    except Exception:
        conn.execute("ROLLBACK TO request"); conn.execute("RELEASE request")
        raise

app = FastAPI()

@app.post("/users", status_code=201)
async def create(email: str, db: Annotated[sqlite3.Connection, Depends(get_db)]):
    cur = db.execute("INSERT INTO users (email) VALUES (?)", (email,))
    return {"id": cur.lastrowid}

@app.get("/users/count")
async def count(db: Annotated[sqlite3.Connection, Depends(get_db)]):
    return {"n": db.execute("SELECT COUNT(*) FROM users").fetchone()[0]}

async def run_isolated(test):
    conn.execute("BEGIN")                 # outer transaction owned by the test fixture
    try:
        async with client(app) as c:
            await test(c)
    finally:
        conn.execute("ROLLBACK")          # undo everything, including "committed" requests

async def test_create(c):
    assert (await c.post("/users", params={"email": "a@x.io"})).status_code == 201
    assert (await c.get("/users/count")).json() == {"n": 1}
    print("test_create sees", (await c.get("/users/count")).json())

async def test_starts_empty(c):
    print("test_starts_empty sees", (await c.get("/users/count")).json())

async def main():
    await run_isolated(test_create)
    await run_isolated(test_starts_empty)
    await run_isolated(test_create)       # re-running works: the unique email is gone again

asyncio.run(main())
```

## Testing migrations

* Build the test schema **from Alembic migrations** (`alembic upgrade head`), not `Base.metadata.create_all()`, so migration bugs fail CI.
* Add a "stairway" test: upgrade one revision, downgrade, upgrade again, for every revision.
* Check that `alembic check` (1.9+) reports no drift between models and migrations.

## In the pipeline

```yaml
# Tekton-style step (or a GitHub/Harness equivalent) with a Postgres sidecar
steps:
  - name: test
    image: python:3.12-slim
    env:
      - { name: APP_DATABASE_URL, value: "postgresql+asyncpg://postgres:pw@localhost:5432/test" }
    script: |
      pip install -r requirements-dev.txt
      alembic upgrade head
      pytest -n auto --cov=app --cov-report=xml --junitxml=report.xml
sidecars:
  - name: postgres
    image: postgres:16-alpine
    env: [{ name: POSTGRES_PASSWORD, value: pw }, { name: POSTGRES_DB, value: test }]
```

## Exercise: a unique-email test

Using `run_isolated` and the app above (re-created for you), write `test_duplicate_email_conflict`. Make
the endpoint return **409** `{"detail": "email taken"}` on a duplicate by catching `sqlite3.IntegrityError`,
and assert that the count stays 1. Run the test twice to prove isolation.

```python exercise id=dupemail
import sqlite3
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException

conn = sqlite3.connect(":memory:", isolation_level=None)
conn.executescript("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL);")

async def get_db():
    conn.execute("SAVEPOINT request")
    try:
        yield conn
        conn.execute("RELEASE request")
    except Exception:
        conn.execute("ROLLBACK TO request"); conn.execute("RELEASE request")
        raise

app = FastAPI()

@app.post("/users", status_code=201)
async def create(email: str, db: Annotated[sqlite3.Connection, Depends(get_db)]):
    cur = db.execute("INSERT INTO users (email) VALUES (?)", (email,))   # TODO: 409 on duplicate
    return {"id": cur.lastrowid}

@app.get("/users/count")
async def count(db: Annotated[sqlite3.Connection, Depends(get_db)]):
    return {"n": db.execute("SELECT COUNT(*) FROM users").fetchone()[0]}

async def run_isolated(test):
    conn.execute("BEGIN")
    try:
        async with client(app) as c:
            await test(c)
    finally:
        conn.execute("ROLLBACK")

async def test_duplicate_email_conflict(c):
    first = await c.post("/users", params={"email": "a@x.io"})
    second = await c.post("/users", params={"email": "a@x.io"})
    print(first.status_code, second.status_code, second.json(), (await c.get("/users/count")).json())

async def main():
    for _ in range(2):
        try:
            await run_isolated(test_duplicate_email_conflict)
        except sqlite3.IntegrityError:
            print("unhandled IntegrityError")

asyncio.run(main())
```

```text expect id=dupemail
201 409 {'detail': 'email taken'} {'n': 1}
201 409 {'detail': 'email taken'} {'n': 1}
```

```python solution id=dupemail
import sqlite3
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException

conn = sqlite3.connect(":memory:", isolation_level=None)
conn.executescript("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL);")

async def get_db():
    conn.execute("SAVEPOINT request")
    try:
        yield conn
        conn.execute("RELEASE request")
    except Exception:
        conn.execute("ROLLBACK TO request"); conn.execute("RELEASE request")
        raise

app = FastAPI()

@app.post("/users", status_code=201)
async def create(email: str, db: Annotated[sqlite3.Connection, Depends(get_db)]):
    try:
        cur = db.execute("INSERT INTO users (email) VALUES (?)", (email,))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "email taken")
    return {"id": cur.lastrowid}

@app.get("/users/count")
async def count(db: Annotated[sqlite3.Connection, Depends(get_db)]):
    return {"n": db.execute("SELECT COUNT(*) FROM users").fetchone()[0]}

async def run_isolated(test):
    conn.execute("BEGIN")
    try:
        async with client(app) as c:
            await test(c)
    finally:
        conn.execute("ROLLBACK")

async def test_duplicate_email_conflict(c):
    first = await c.post("/users", params={"email": "a@x.io"})
    second = await c.post("/users", params={"email": "a@x.io"})
    print(first.status_code, second.status_code, second.json(), (await c.get("/users/count")).json())

async def main():
    for _ in range(2):
        try:
            await run_isolated(test_duplicate_email_conflict)
        except sqlite3.IntegrityError:
            print("unhandled IntegrityError")

asyncio.run(main())
```

In Postgres, a unique violation **aborts the transaction**, so you must roll back (to a savepoint) before
running more statements. Catching the error and continuing gives "current transaction is aborted". The
yield dependency's rollback handles that for you.

## Interview check

**Q: How do you isolate database state between tests?**
> Wrap each test in an outer transaction and roll it back at the end, with the app's session joined through savepoints (`join_transaction_mode="create_savepoint"`) so app commits do not escape. Where code uses separate connections (background tasks), truncate tables after each test, or give each xdist worker its own database.

**Q: SQLite for tests when production is Postgres: good idea?**
> Only for logic that does not depend on SQL behaviour. The dialects differ in types, JSON operators, upserts, locking, constraint enforcement and case sensitivity, so bugs slip through. Testcontainers Postgres per session is fast enough and catches real issues.

**Q: How do you test Alembic migrations?**
> Build the test DB with `alembic upgrade head`, run a stairway test (up, down, up per revision) and `alembic check` for model/migration drift, and test data migrations with seeded fixtures.

**Q: Your test suite is slow because each test recreates the schema. Fix?**
> Create the schema once per session (container plus migrations), isolate with per-test transactions, run in parallel with `pytest-xdist` (a database or schema per worker), and keep most business-logic tests as DB-free unit tests with fakes.

**Q: Why does catching `IntegrityError` and continuing break in Postgres?**
> After an error, Postgres marks the transaction as aborted, and every later statement fails until a rollback. Use a savepoint (`session.begin_nested()`) around the risky insert, or let the request-level rollback happen and return 409.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
