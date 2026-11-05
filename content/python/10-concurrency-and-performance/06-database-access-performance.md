---
title: "Database access performance: N+1, sessions and pooling"
description: The N+1 query problem and how to fix it with joins, IN queries and eager loading, SQLAlchemy session lifecycle, connection pooling and async drivers.
minutes: 14
objectives:
  - Recognize and fix an N+1 query pattern
  - Explain SQLAlchemy session/unit-of-work and eager loading options
  - Size connection pools and know the async pooling pitfalls
---

## Explain it like I'm 10

Programs fetch data from databases, and every trip takes time. A common mistake, N+1, is one trip for a list and then an extra trip for each item. This lesson shows how to spot it, fetch everything in one or two trips, and reuse connections.

Think of party shopping. The N+1 way is one trip for the guest list, then one trip per guest for their snack: 11 trips for 10 guests. The smart way is the list trip plus one trip with everyone's snacks: 2 trips. A connection pool is keeping the car warmed up in the driveway instead of building a car for every trip.

Tiny example: 3 authors and their books. Authors, then books author by author, makes 4 queries. Authors, then all their books at once with an "IN" list, makes 2 queries with the same answer.

Words to know:
- **Query**: one request to the database.
- **N+1 problem**: one query for a list, plus one per item.
- **JOIN / IN**: combine tables / ask for many ids at once.
- **ORM**: lets you use rows as Python objects.
- **Eager loading**: fetching related data up front (selectinload, joinedload).
- **Session**: one unit of work, per request or task.
- **Connection pool**: open connections kept ready.
- **Async driver**: a database library that does not block asyncio.

## The N+1 problem

Load N parents with one query, then lazily load each parent's children with one query each:
N+1 round trips. ORMs make it invisible because `author.books` looks like an attribute.

The browser runtime has no database driver here, so this fake connection counts queries; the
pattern is identical with `sqlite3` or an ORM.

```python run
AUTHORS = {1: "Le Guin", 2: "Herbert", 3: "Banks"}
BOOKS = [(1, "Earthsea"), (2, "Dune"), (1, "Dispossessed"), (3, "Excession")]

class FakeDB:
    def __init__(self):
        self.queries = 0
    def authors(self):
        self.queries += 1
        return list(AUTHORS.items())
    def books_for(self, author_id):
        self.queries += 1
        return [t for a, t in BOOKS if a == author_id]
    def books_for_many(self, ids):           # SELECT ... WHERE author_id IN (...)
        self.queries += 1
        return [(a, t) for a, t in BOOKS if a in ids]

db = FakeDB()
n_plus_1 = {name: db.books_for(aid) for aid, name in db.authors()}
print("N+1 queries:", db.queries)

db = FakeDB()
authors = db.authors()
by_author = {}
for a, t in db.books_for_many({aid for aid, _ in authors}):
    by_author.setdefault(a, []).append(t)
batched = {name: by_author.get(aid, []) for aid, name in authors}
print("batched queries:", db.queries, batched == n_plus_1)
```

With real `sqlite3`, always use placeholders, and batch with `IN` or a `JOIN`:

```python
import sqlite3
conn = sqlite3.connect("app.db")
rows = conn.execute(
    "SELECT a.name, b.title FROM authors a JOIN books b ON b.author_id = a.id WHERE a.country = ?",
    (country,),
).fetchall()
```

## SQLAlchemy: sessions and loading strategies

```python
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload, joinedload

with Session(engine) as session, session.begin():         # one unit of work, commit on exit
    authors = session.scalars(
        select(Author).options(selectinload(Author.books))  # 2 queries total, not N+1
    ).all()
```

* `selectinload`: second query with `WHERE id IN (...)`; best for collections.
* `joinedload`: one query with a JOIN; best for many-to-one; can multiply rows for collections.
* `lazy="raise"` on relationships turns accidental lazy loads into errors in tests.
* A **Session** is a unit of work plus identity map: one per request/task, never shared across
  threads or concurrent asyncio tasks; close it so its connection returns to the pool.
* Detect N+1 with SQL logging (`echo=True`), query-count assertions in tests, or APM traces.

## Connection pooling

Opening a DB connection costs a TCP + auth handshake. Pools keep connections open.

* `create_engine(url, pool_size=5, max_overflow=10, pool_pre_ping=True, pool_recycle=1800)`.
* Total connections = pods x workers x (pool_size + max_overflow); keep it under the DB limit
  (or put PgBouncer in front).
* Async (`create_async_engine` with asyncpg): one `AsyncSession` per task; a blocking driver call
  inside a coroutine stalls the whole event loop; lazy loading is not allowed implicitly, so use
  eager loading.

## Exercise 1: remove the N+1

`orders_with_items` makes one query per order. Rewrite it to use `db.items_for_many(ids)` so it
makes exactly 2 queries and returns the same result.

```python exercise id=nplus1
ORDERS = [10, 11, 12]
ITEMS = [(10, "pen"), (12, "ink"), (10, "pad")]

class DB:
    queries = 0
    def orders(self):
        DB.queries += 1
        return list(ORDERS)
    def items_for(self, oid):
        DB.queries += 1
        return [i for o, i in ITEMS if o == oid]
    def items_for_many(self, ids):
        DB.queries += 1
        return [(o, i) for o, i in ITEMS if o in ids]

def orders_with_items(db):
    return {oid: db.items_for(oid) for oid in db.orders()}   # TODO: batch

print(orders_with_items(DB()), DB.queries)
```

```text expect id=nplus1
{10: ['pen', 'pad'], 11: [], 12: ['ink']} 2
```

```python solution id=nplus1
ORDERS = [10, 11, 12]
ITEMS = [(10, "pen"), (12, "ink"), (10, "pad")]

class DB:
    queries = 0
    def orders(self):
        DB.queries += 1
        return list(ORDERS)
    def items_for(self, oid):
        DB.queries += 1
        return [i for o, i in ITEMS if o == oid]
    def items_for_many(self, ids):
        DB.queries += 1
        return [(o, i) for o, i in ITEMS if o in ids]

def orders_with_items(db):
    oids = db.orders()
    result = {oid: [] for oid in oids}
    for o, i in db.items_for_many(set(oids)):
        result[o].append(i)
    return result

print(orders_with_items(DB()), DB.queries)
```

## Interview check

- **What is the N+1 problem?**
  > One query for a list plus one per row for a related entity. It scales round trips with data size; fix with a JOIN, an IN batch, or ORM eager loading (`selectinload`/`joinedload`).
- **selectinload vs joinedload?**
  > selectinload issues a second `IN` query and suits collections; joinedload uses one JOIN query and suits many-to-one, but duplicates parent rows for one-to-many.
- **What is a SQLAlchemy Session and its scope?**
  > A unit of work with an identity map that tracks changes and flushes them in a transaction. Scope it to one request or task, never share across threads or concurrent coroutines, and always close it.
- **How do you size a connection pool?**
  > Based on DB max connections divided across all processes and replicas, plus overflow headroom; use pre-ping/recycle against stale connections and PgBouncer when many pods connect.
- **Async DB pitfalls?**
  > Blocking drivers block the event loop; implicit lazy loads fail under asyncio; sharing one AsyncSession across `gather`ed tasks corrupts state. Use async drivers, eager loading and a session per task.
