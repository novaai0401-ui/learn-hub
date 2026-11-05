---
title: Optimistic concurrency with If-Match
description: The lost-update problem, If-Match with strong ETags, 412 Precondition Failed and 428 Precondition Required, atomic compare-and-set in SQL, and the alternatives (version fields, If-Unmodified-Since).
minutes: 15
objectives:
  - Reproduce a lost update and fix it with If-Match
  - Implement compare-and-set at the database level
  - Choose between 412, 428 and 409
---

## Explain it like I'm 10

When two people edit the same thing at once, one person's change can silently wipe out the other's. Optimistic concurrency stops this: each update says which version it was based on, and the server refuses if the version has moved on.

Think of two classmates editing one poster. Both take a photo of version 3 and go to make changes. Ana returns first and saves version 4. When Leo returns saying "my change is based on version 3", the teacher says "the poster has changed since then; look again first". Without that check, Leo would erase Ana's work.

Tiny example: GET /docs/1 returns ETag: "3". PUT /docs/1 with If-Match: "3" succeeds only if the ETag is still 3. Otherwise the server sends 412 Precondition Failed. If a client forgets If-Match, the server can demand it with 428.

The check and the save must happen as one step in the database.

Words to know:
- **Lost update**: a change overwritten by another without anyone noticing.
- **Optimistic concurrency**: assume no clash, but check on save.
- **If-Match**: "only do this if the ETag still matches".
- **412 Precondition Failed**: the condition was not met.
- **428 Precondition Required**: the server insists on a condition.
- **Compare-and-set**: update only if the current value equals the expected one, in one atomic step.

## Lost updates

Alice and Bob both GET a document at version 7. Alice PUTs her edit; Bob PUTs his a second later and
silently overwrites Alice's work. Nothing failed; data was lost. Locks over HTTP are impractical (clients
disappear), so HTTP uses **optimistic concurrency**: send the validator you based your edit on, and let the
server reject the write if the resource changed.

```text
GET  /docs/1                 -> 200 ETag: "v7"
PUT  /docs/1  If-Match: "v7" -> 200 ETag: "v8"        (Alice)
PUT  /docs/1  If-Match: "v7" -> 412 Precondition Failed (Bob: re-fetch, merge, retry)
PUT  /docs/1  (no If-Match)  -> 428 Precondition Required (if the API requires it)
```

`If-Match` uses **strong** comparison. `If-Match: *` means "only if it exists" (avoid creating by
accident); `If-None-Match: *` on PUT means "only if it does **not** exist" (create-only, prevents two
clients both creating the same URI).

```python run
from fastapi import FastAPI, Header, HTTPException, Response
from pydantic import BaseModel

app = FastAPI()
DOCS = {1: {"text": "hello", "version": 7}}

class Doc(BaseModel):
    text: str

def strong_etag(d):
    return f'"v{d["version"]}"'

@app.get("/docs/{did}")
async def read(did: int, response: Response):
    d = DOCS[did]
    response.headers["ETag"] = strong_etag(d)
    return {"text": d["text"]}

@app.put("/docs/{did}")
async def write(did: int, body: Doc, response: Response, if_match: str | None = Header(default=None)):
    if if_match is None:
        raise HTTPException(428, "this endpoint requires If-Match")
    d = DOCS[did]
    tags = [t.strip() for t in if_match.split(",")]
    if if_match.strip() != "*" and strong_etag(d) not in tags:      # weak tags never match strongly
        raise HTTPException(412, f"resource is at {strong_etag(d)}")
    d.update(text=body.text, version=d["version"] + 1)
    response.headers["ETag"] = strong_etag(d)
    return {"text": d["text"]}

async def main():
    async with client(app) as c:
        etag = (await c.get("/docs/1")).headers["etag"]            # Alice and Bob both read "v7"
        a = await c.put("/docs/1", json={"text": "alice"}, headers={"If-Match": etag})
        b = await c.put("/docs/1", json={"text": "bob"}, headers={"If-Match": etag})
        n = await c.put("/docs/1", json={"text": "nobody"})
        w = await c.put("/docs/1", json={"text": "weak"}, headers={"If-Match": 'W/"v8"'})
        for name, r in [("alice", a), ("bob", b), ("no header", n), ("weak tag", w)]:
            print(f"{name:9}", r.status_code, r.headers.get("etag"), r.json())

asyncio.run(main())
```

## Make the check atomic

The check-then-write above is safe only because the cell is single-threaded. With two workers, both
could pass the check before either writes. Do the comparison **in the write**:

```sql
UPDATE docs SET text = :text, version = version + 1
WHERE id = :id AND version = :expected_version;      -- 0 rows updated -> 412 (or 404 if missing)
```

JPA's `@Version` and Hibernate generate exactly this and throw `OptimisticLockException`; map it to 412
(if the version came from `If-Match`) or 409 (if it came in the body).

```python run
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE docs (id INTEGER PRIMARY KEY, text TEXT, version INTEGER)")
db.execute("INSERT INTO docs VALUES (1, 'hello', 7)")

def cas_update(doc_id, text, expected):
    cur = db.execute("UPDATE docs SET text = ?, version = version + 1 WHERE id = ? AND version = ?",
                     (text, doc_id, expected))
    return 200 if cur.rowcount == 1 else 412

print("alice:", cas_update(1, "alice", 7))
print("bob  :", cas_update(1, "bob", 7))
print(db.execute("SELECT text, version FROM docs").fetchone())
```

## Exercise: evaluate a conditional write

Implement `conditional_write(current_etag, headers, require=True)` returning the status the server should
send *before* performing the write: `428` if `require` and neither `If-Match` nor `If-None-Match` is
present; for `If-Match`: `*` passes if the resource exists (`current_etag` not None), else strong
comparison against the listed tags, failing with `412`; for `If-None-Match: *`: `412` if the resource
exists. Return `None` when the write may proceed. A missing resource with `If-Match` is `412`.

```python exercise id=cwrite
def conditional_write(current_etag, headers, require=True):
    # TODO
    return None

cases = [('"v1"', {}), ('"v1"', {"if-match": '"v1"'}), ('"v2"', {"if-match": '"v1"'}),
         ('"v1"', {"if-match": 'W/"v1"'}), ('"v1"', {"if-match": '"v0", "v1"'}), (None, {"if-match": "*"}),
         ('"v1"', {"if-match": "*"}), (None, {"if-none-match": "*"}), ('"v1"', {"if-none-match": "*"}),
         ('"v1"', {})]
print([conditional_write(e, h, require=(i != 9)) for i, (e, h) in enumerate(cases)])
```

```text expect id=cwrite
[428, None, 412, 412, None, 412, None, None, 412, None]
```

```python solution id=cwrite
def conditional_write(current_etag, headers, require=True):
    if "if-match" in headers:
        value = headers["if-match"].strip()
        if current_etag is None:
            return 412
        if value == "*":
            return None
        tags = [t.strip() for t in value.split(",")]
        return None if current_etag in tags and not current_etag.startswith("W/") else 412
    if "if-none-match" in headers:
        if headers["if-none-match"].strip() == "*" and current_etag is not None:
            return 412
        return None
    return 428 if require else None

cases = [('"v1"', {}), ('"v1"', {"if-match": '"v1"'}), ('"v2"', {"if-match": '"v1"'}),
         ('"v1"', {"if-match": 'W/"v1"'}), ('"v1"', {"if-match": '"v0", "v1"'}), (None, {"if-match": "*"}),
         ('"v1"', {"if-match": "*"}), (None, {"if-none-match": "*"}), ('"v1"', {"if-none-match": "*"}),
         ('"v1"', {})]
print([conditional_write(e, h, require=(i != 9)) for i, (e, h) in enumerate(cases)])
```

## Interview check

**Q: How do you prevent lost updates in a REST API?**
> Optimistic concurrency: return a strong ETag on reads, require `If-Match` on writes, perform an atomic compare-and-set (`UPDATE ... WHERE version = ?`), return 412 when it fails and 428 when the header is missing. The client re-reads, merges and retries.

**Q: 412 vs 409?**
> 412 when a conditional request header (`If-Match`, `If-Unmodified-Since`) evaluated false. 409 for conflicts detected by business logic or a version number carried in the body.

**Q: Why must the version check happen in the UPDATE statement?**
> A separate read-then-write has a race: two requests can both pass the check. Putting the predicate in the `UPDATE ... WHERE version = ?` (or using `@Version`) makes the check and write atomic.

**Q: How do you prevent two clients from both creating the same resource with PUT?**
> `If-None-Match: *`: the server applies the PUT only if no current representation exists, otherwise 412. A unique constraint backs it up.

**Q: Why are weak ETags not allowed in If-Match?**
> A weak match only promises semantic equivalence; for writes you need to know the client's base is exactly the current state, so RFC 9110 requires strong comparison.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
