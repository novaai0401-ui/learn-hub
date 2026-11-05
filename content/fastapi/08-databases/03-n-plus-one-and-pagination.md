---
title: N+1 queries and pagination
description: Detecting and fixing N+1 queries (selectinload, joinedload, batched IN), counting queries in tests, offset vs keyset (cursor) pagination, opaque cursors and total counts.
minutes: 18
objectives:
  - Detect N+1 queries and fix them with eager loading or batching
  - Implement keyset pagination with an opaque cursor
  - Explain the trade-offs of offset pagination and COUNT(*)
---

## Explain it like I'm 10

N+1 happens when you load a list with one query, then one more query per item. It is slow and easy to miss. Pagination returns results a page at a time, and the method you choose affects speed.

Think of a teacher collecting homework. N+1 is calling each child to the desk one at a time. Fixing it means collecting all the sheets in one walk around the room. For pagination, offset is "skip 1,000 sheets, then give me 10", which means counting through them; keyset is "give me the 10 after sheet 1,000", which jumps straight there.

Tiny example: 5 authors and their books makes 6 queries (1 for the list, 1 per author). Fetching all the books with one IN query makes it 2, which is what selectinload does. A cursor like "eyJpZCI6MTAwfQ" is "after id 100" wrapped in base64; clients pass it back unchanged.

**Words to know**
- **N+1**: one query plus one per item.
- **selectinload**: loads related rows in a second query using an IN list.
- **joinedload**: loads related rows in the same query with a join.
- **Offset pagination**: skip N rows, then take some.
- **Keyset (cursor) pagination**: continue after the last seen key.
- **Opaque cursor**: an encoded position the client passes back untouched.
- **Total count**: the number of all matching rows, which can be costly to compute.
- Where the picture stops working: base64 hides nothing. Anyone can decode the cursor, so sign it if tampering matters.

## N+1, made visible

`sqlite3`'s `set_trace_callback` lets us count every statement, which is the same idea as SQLAlchemy's
`echo=True` or an event listener on `before_cursor_execute` in a test.

```python run
import sqlite3
from fastapi import FastAPI

conn = sqlite3.connect(":memory:")
conn.executescript("""
CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE books (id INTEGER PRIMARY KEY, author_id INTEGER REFERENCES authors(id), title TEXT);
CREATE INDEX ix_books_author ON books(author_id);
""")
conn.executemany("INSERT INTO authors VALUES (?, ?)", [(i, f"author{i}") for i in range(1, 6)])
conn.executemany("INSERT INTO books (author_id, title) VALUES (?, ?)", [(a, f"b{a}.{k}") for a in range(1, 6) for k in range(2)])

queries = []
conn.set_trace_callback(queries.append)
app = FastAPI()

@app.get("/n-plus-one")
async def n_plus_one():
    authors = conn.execute("SELECT id, name FROM authors ORDER BY id").fetchall()
    return [{"name": n, "books": [t for (t,) in conn.execute("SELECT title FROM books WHERE author_id = ? ORDER BY id", (i,))]}
            for i, n in authors]                                  # 1 + N queries

@app.get("/batched")
async def batched():
    authors = conn.execute("SELECT id, name FROM authors ORDER BY id").fetchall()
    ids = [i for i, _ in authors]
    marks = ",".join("?" * len(ids))
    by_author = {i: [] for i in ids}
    for aid, title in conn.execute(f"SELECT author_id, title FROM books WHERE author_id IN ({marks}) ORDER BY id", ids):
        by_author[aid].append(title)                              # what selectinload does: 2 queries
    return [{"name": n, "books": by_author[i]} for i, n in authors]

async def main():
    async with client(app) as c:
        for path in ["/n-plus-one", "/batched"]:
            queries.clear()
            body = (await c.get(path)).json()
            print(path, "queries:", len(queries), "first:", body[0])

asyncio.run(main())
```

With 5 authors that is 6 queries against 2. With 100 authors per page and 2 ms of network latency per
query, it is 200 ms against 4 ms. In FastAPI the N+1 often hides in the **response model**: serializing
`author.books` triggers a lazy load per row (or `MissingGreenlet` in async).

## Fixes in SQLAlchemy 2.0

```python
from sqlalchemy.orm import selectinload, joinedload, raiseload

stmt = (select(Author)
        .options(selectinload(Author.books))          # 1 query for authors + 1 SELECT ... WHERE author_id IN (...)
        .order_by(Author.id).limit(20))
authors = (await session.scalars(stmt)).all()

stmt = select(Book).options(joinedload(Book.author))  # many-to-one: a JOIN is ideal
```

| Strategy | Use for | Watch out |
|---|---|---|
| `selectinload` | one-to-many and many-to-many collections | a second query with a big IN list (it batches in chunks of 500) |
| `joinedload` | many-to-one, one-to-one | on collections it multiplies rows and breaks `LIMIT` (needs `.unique()`) |
| `raiseload("*")` / `lazy="raise"` | making lazy loads an error in development | — |
| DataLoader-style batching | GraphQL (Strawberry) resolvers | per-request loader cache |

Guard against regressions with a test that counts queries per endpoint (an event listener on the
engine, then assert at most 3 queries).

## Offset vs keyset pagination

`LIMIT 20 OFFSET 10000` makes the database produce and throw away 10,000 rows, so deep pages get
linearly slower. And if rows are inserted or deleted between page loads, items are **skipped or
duplicated**.

**Keyset (cursor) pagination** remembers the last row's sort key and asks for rows after it:
`WHERE (created_at, id) < (:c, :id) ORDER BY created_at DESC, id DESC LIMIT 20`. With an index on
`(created_at, id)` every page costs the same, and concurrent inserts do not shift pages. Always include a
unique tie-breaker (`id`) in the sort key.

| | Offset | Keyset / cursor |
|---|---|---|
| Jump to page 37 | yes | no (next and previous only) |
| Deep page cost | O(offset) | O(page size) with an index |
| Stable under inserts | no | yes |
| Total count | often shown (`COUNT(*)` is expensive on big tables) | usually omitted, or estimated |
| Fits | admin tables, small datasets | feeds, infinite scroll, APIs, exports |

Make the cursor **opaque** (base64 of JSON) so clients cannot build or depend on it, and you can change
its contents later. Sign it if tampering matters.

```python run
import base64, json, sqlite3
from typing import Annotated
from fastapi import FastAPI, HTTPException, Query

conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE posts (id INTEGER PRIMARY KEY, created INTEGER, title TEXT)")
conn.execute("CREATE INDEX ix_posts_created_id ON posts(created, id)")
conn.executemany("INSERT INTO posts VALUES (?, ?, ?)", [(i, 100 + i // 2, f"p{i}") for i in range(1, 8)])

def enc(d: dict) -> str: return base64.urlsafe_b64encode(json.dumps(d).encode()).decode()
def dec(s: str) -> dict:
    try: return json.loads(base64.urlsafe_b64decode(s.encode()))
    except Exception: raise HTTPException(400, "bad cursor")

app = FastAPI()

@app.get("/posts")
async def posts(limit: Annotated[int, Query(ge=1, le=50)] = 3, cursor: str | None = None):
    sql, args = "SELECT id, created, title FROM posts", []
    if cursor:
        c = dec(cursor)
        sql += " WHERE (created < ?) OR (created = ? AND id < ?)"   # row-value form: (created, id) < (?, ?)
        args += [c["created"], c["created"], c["id"]]
    rows = conn.execute(sql + " ORDER BY created DESC, id DESC LIMIT ?", args + [limit + 1]).fetchall()
    page, more = rows[:limit], len(rows) > limit                  # fetch one extra to know if there is a next page
    nxt = enc({"created": page[-1][1], "id": page[-1][0]}) if more else None
    return {"items": [t for _, _, t in page], "next_cursor": nxt}

async def main():
    async with client(app) as c:
        cursor, pages = None, []
        while True:
            body = (await c.get("/posts", params={"cursor": cursor} if cursor else {})).json()
            pages.append(body["items"])
            cursor = body["next_cursor"]
            if not cursor:
                break
        print(pages)
        print((await c.get("/posts?cursor=%%%")).status_code)

asyncio.run(main())
```

## Exercise: offset drift

Show why offset pagination is unstable. Read page 1 (`LIMIT 3 OFFSET 0`, newest first), then insert a
new post, then read page 2 with offset. Then do the same with a keyset query after the last id seen.
Print both page-2 results. The offset version repeats an item.

```python exercise id=drift
import sqlite3
conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT)")
conn.executemany("INSERT INTO posts VALUES (?, ?)", [(i, f"p{i}") for i in range(1, 8)])

def offset_page(n, size=3):
    return [t for (t,) in conn.execute("SELECT title FROM posts ORDER BY id DESC LIMIT ? OFFSET ?", (size, n * size))]

def keyset_page(after_id, size=3):
    # TODO: rows with id < after_id, newest first
    return []

page1 = offset_page(0)
last_id = 5                          # id of the last row on page1 (p5)
conn.execute("INSERT INTO posts VALUES (8, 'p8')")
print(page1)
print("offset page2:", offset_page(1))
print("keyset page2:", keyset_page(last_id))
```

```text expect id=drift
['p7', 'p6', 'p5']
offset page2: ['p5', 'p4', 'p3']
keyset page2: ['p4', 'p3', 'p2']
```

```python solution id=drift
import sqlite3
conn = sqlite3.connect(":memory:")
conn.execute("CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT)")
conn.executemany("INSERT INTO posts VALUES (?, ?)", [(i, f"p{i}") for i in range(1, 8)])

def offset_page(n, size=3):
    return [t for (t,) in conn.execute("SELECT title FROM posts ORDER BY id DESC LIMIT ? OFFSET ?", (size, n * size))]

def keyset_page(after_id, size=3):
    return [t for (t,) in conn.execute("SELECT title FROM posts WHERE id < ? ORDER BY id DESC LIMIT ?", (after_id, size))]

page1 = offset_page(0)
last_id = 5                          # id of the last row on page1 (p5)
conn.execute("INSERT INTO posts VALUES (8, 'p8')")
print(page1)
print("offset page2:", offset_page(1))
print("keyset page2:", keyset_page(last_id))
```

## Interview check

**Q: What is the N+1 problem and how do you find it in a FastAPI app?**
> One query for a list, then one per row for a relationship, often triggered implicitly when the response model serializes a lazy relationship. Find it with SQL logging (`echo=True`), APM traces showing repeated statements, or tests that count queries per request. Fix with `selectinload` (collections), `joinedload` (to-one), or explicit batched queries.

**Q: `selectinload` vs `joinedload`?**
> `selectinload` issues a second `SELECT ... WHERE fk IN (...)`: best for collections, and it does not inflate rows or break LIMIT. `joinedload` uses a JOIN in the same query: best for many-to-one. On collections it multiplies rows, requires `.unique()`, and interacts badly with LIMIT.

**Q: Why prefer cursor pagination for public APIs?**
> Constant cost per page with the right index, no skipped or duplicated items when data changes, and an opaque cursor lets you change the implementation. The costs are no random page access and the need for a stable, unique sort key.

**Q: How do you implement a cursor for a sort on `created_at DESC`?**
> Sort by `(created_at DESC, id DESC)` with a composite index, encode the last row's `(created_at, id)` as an opaque base64 (optionally signed) cursor, query `WHERE (created_at, id) < (:c, :id)`, and fetch `limit + 1` rows to know whether a next page exists.

**Q: The product wants "page 3 of 12,345". Concerns?**
> `COUNT(*)` on a large filtered table is a full scan in Postgres (MVCC means no cheap exact count). Consider estimates (`pg_class.reltuples` or the `EXPLAIN` row estimate), caching the count, capping it ("10,000+"), or dropping totals for infinite scroll. Deep offsets are also slow, so cap the maximum page.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
