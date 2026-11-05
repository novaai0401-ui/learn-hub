---
title: Response models and status codes
description: response_model and return annotations, output filtering, In/Out/DB model separation, status codes, Response classes and response_model_exclude_unset.
minutes: 15
objectives:
  - Use response_model or return annotations to filter and document output
  - Separate input, output and storage models
  - Choose correct status codes and return custom Responses
---

## Explain it like I'm 10

A response model describes what your endpoint sends back. FastAPI uses it to filter out anything that should not be sent, like passwords, and to document the response. Status codes tell the client how things went.

Think of a school report. The teacher's notebook has everything, including private notes. The report sent home only has the parts meant for parents. The response model is the report template.

Tiny example: a User from the database has name, email and password_hash. With response_model=UserOut (name and email only), the hash never leaves. Creating a user returns status 201. With response_model_exclude_unset, fields the client never set are left out.

**Words to know**
- **Response model**: the shape of data an endpoint returns.
- **Output filtering**: removing fields not in the response model.
- **In / Out / DB models**: separate models for input, output and storage.
- **Status code**: a number like 200, 201 or 404 saying what happened.
- **Response class**: the kind of response, like JSON or plain text.
- **exclude_unset**: leave out fields that were not explicitly set.

## Why a response model

The response model is a **contract** and a **filter**. Whatever the handler returns (dict, ORM object,
internal model) is validated against it, and fields not in the model are dropped. This is your
defence against leaking `hashed_password`.

```python run
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class UserIn(BaseModel):
    username: str
    password: str

class UserOut(BaseModel):
    id: int
    username: str

class UserDB(UserOut):
    hashed_password: str

DB: dict[int, UserDB] = {}

@app.post("/users", response_model=UserOut, status_code=201)
async def create(u: UserIn):
    user = UserDB(id=len(DB) + 1, username=u.username, hashed_password="x" + u.password[::-1])
    DB[user.id] = user
    return user            # a UserDB, filtered down to UserOut

@app.get("/users/{uid}")
async def get(uid: int) -> UserOut:   # return annotation works the same way
    return DB[uid]

async def main():
    async with client(app) as c:
        r = await c.post("/users", json={"username": "ada", "password": "s3cret"})
        print(r.status_code, r.json())
        print((await c.get("/users/1")).json())

asyncio.run(main())
```

**Annotation vs `response_model=`.** If both are present, `response_model` wins. Use `response_model`
when the function returns something else on purpose (an ORM object or dict), so type checkers do not complain.
`response_model=None` disables generation, for example when you return a `Response` directly.

> Filtering works because FastAPI re-validates the returned value as the response model. A `UserDB`
> instance is a subclass of `UserOut`, but FastAPI still serializes through `UserOut`'s fields, so the
> extra field is dropped. Return annotations have been used as the response model since FastAPI 0.89.

## Exclude unset, defaults and None

```python run
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    description: str | None = None
    tax: float = 10.5

ITEMS = {"a": {"name": "A"}, "b": {"name": "B", "description": None, "tax": 0}}

@app.get("/full/{k}", response_model=Item)
async def full(k: str):
    return ITEMS[k]

@app.get("/sparse/{k}", response_model=Item, response_model_exclude_unset=True)
async def sparse(k: str):
    return ITEMS[k]

@app.get("/nonull/{k}", response_model=Item, response_model_exclude_none=True)
async def nonull(k: str):
    return ITEMS[k]

async def main():
    async with client(app) as c:
        for p in ["/full/a", "/sparse/a", "/sparse/b", "/nonull/b"]:
            print(p, (await c.get(p)).json())

asyncio.run(main())
```

`exclude_unset` keeps explicitly-set values even when they equal the default (`tax: 0` and
`description: None` in `b`). This is the same mechanism you use for PATCH in module 03.

## Status codes and errors

| Situation | Code |
|---|---|
| Created a resource | 201 (plus a `Location` header if you are being thorough) |
| Accepted for async processing | 202 |
| Deleted, nothing to return | 204, and the body must be empty |
| Validation error | 422 (FastAPI default) |
| Not authenticated / not allowed | 401 (with `WWW-Authenticate`) / 403 |
| Conflict (duplicate, version mismatch) | 409 / 412 |

Set the default with `status_code=` on the decorator. To change it dynamically, declare a
`response: Response` parameter and set `response.status_code`, or return a `JSONResponse`.
Returning a `Response` subclass **bypasses** the response model completely.

```python run
from fastapi import FastAPI, HTTPException, Response, status
from fastapi.responses import JSONResponse, PlainTextResponse

app = FastAPI()
STORE = {1: "lamp"}

@app.put("/items/{i}")
async def upsert(i: int, response: Response):
    created = i not in STORE
    STORE[i] = "new"
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    response.headers["X-Created"] = str(created).lower()
    return {"id": i}

@app.delete("/items/{i}", status_code=204)
async def delete(i: int):
    if STORE.pop(i, None) is None:
        raise HTTPException(status_code=404, detail="Item not found")

@app.get("/health", response_class=PlainTextResponse)
async def health():
    return "ok"

@app.get("/raw")
async def raw():
    return JSONResponse({"custom": True}, status_code=202, headers={"Retry-After": "5"})

async def main():
    async with client(app) as c:
        for m, p in [("PUT", "/items/1"), ("PUT", "/items/2"), ("DELETE", "/items/1"), ("DELETE", "/items/1"), ("GET", "/health"), ("GET", "/raw")]:
            r = await c.request(m, p)
            print(m, p, r.status_code, repr(r.text), r.headers.get("x-created"), r.headers.get("retry-after"))

asyncio.run(main())
```

## Exercise: CRUD with filtering and 404s

Implement an in-memory notes API:
* `POST /notes` takes `NoteIn{title, body, secret}` and returns `NoteOut{id, title}` with 201. Ids start at 1.
* `GET /notes/{id}` returns `NoteOut`, or 404 with `{"detail": "Note not found"}`.
* `DELETE /notes/{id}` returns 204, or 404 when missing.

```python exercise id=notes
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
NOTES: dict[int, dict] = {}

# TODO: NoteIn, NoteOut and the three endpoints

async def main():
    async with client(app) as c:
        r = await c.post("/notes", json={"title": "t1", "body": "b", "secret": "s"}); print(r.status_code, r.json())
        r = await c.get("/notes/1"); print(r.status_code, r.json())
        r = await c.get("/notes/9"); print(r.status_code, r.json())
        r = await c.delete("/notes/1"); print(r.status_code, repr(r.text))
        r = await c.delete("/notes/1"); print(r.status_code, r.json())

asyncio.run(main())
```

```text expect id=notes
201 {'id': 1, 'title': 't1'}
200 {'id': 1, 'title': 't1'}
404 {'detail': 'Note not found'}
204 ''
404 {'detail': 'Note not found'}
```

```python solution id=notes
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
NOTES: dict[int, dict] = {}

class NoteIn(BaseModel):
    title: str
    body: str
    secret: str

class NoteOut(BaseModel):
    id: int
    title: str

def get_or_404(nid: int) -> dict:
    if nid not in NOTES:
        raise HTTPException(404, "Note not found")
    return NOTES[nid]

@app.post("/notes", response_model=NoteOut, status_code=201)
async def create(n: NoteIn):
    nid = len(NOTES) + 1
    NOTES[nid] = {"id": nid, **n.model_dump()}
    return NOTES[nid]

@app.get("/notes/{nid}", response_model=NoteOut)
async def read(nid: int):
    return get_or_404(nid)

@app.delete("/notes/{nid}", status_code=204)
async def delete(nid: int):
    get_or_404(nid)
    del NOTES[nid]

async def main():
    async with client(app) as c:
        r = await c.post("/notes", json={"title": "t1", "body": "b", "secret": "s"}); print(r.status_code, r.json())
        r = await c.get("/notes/1"); print(r.status_code, r.json())
        r = await c.get("/notes/9"); print(r.status_code, r.json())
        r = await c.delete("/notes/1"); print(r.status_code, repr(r.text))
        r = await c.delete("/notes/1"); print(r.status_code, r.json())

asyncio.run(main())
```

## Interview check

**Q: What does `response_model` do besides documentation?**
> It validates and serializes the return value through that model, dropping undeclared fields. That prevents accidental leaks such as password hashes, and it converts ORM objects when `from_attributes=True`. If the output does not match, you get a server-side `ResponseValidationError` (a 500), which is a bug in your code, not the client's.

**Q: When does the response model not apply?**
> When you return a `Response` instance (JSONResponse, StreamingResponse and so on) directly. FastAPI sends it as-is, without validation, filtering or `jsonable_encoder`.

**Q: Why keep separate In, Out and DB models?**
> Input should not accept server-controlled fields (id, created_at, role), and output should not expose secrets. One model per direction keeps the OpenAPI schema honest and prevents mass-assignment bugs. Shared fields go in a base class.

**Q: How do you return 201 for create but 200 for update from one PUT endpoint?**
> Inject `response: Response` and set `response.status_code` at runtime, or return a `JSONResponse` with the code. The decorator's `status_code` is only the default (and the documented one), so add `responses={201: ...}` to document both.

**Q: What does `response_model_exclude_unset=True` do?**
> It omits fields that were not explicitly set when the returned model was created, so defaults are not echoed. This is useful for sparse resources and PATCH-like responses. Note that it relies on the returned object tracking `model_fields_set`.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
