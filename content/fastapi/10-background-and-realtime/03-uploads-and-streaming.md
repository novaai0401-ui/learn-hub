---
title: File uploads and streaming responses
description: UploadFile and multipart internals, size limits and content validation, streaming request bodies, presigned object-storage uploads, and StreamingResponse for large exports.
minutes: 15
objectives:
  - Accept uploads safely with size and type limits
  - Stream request and response bodies without loading them in memory
  - Know when to bypass the API with presigned URLs
---

## Explain it like I'm 10

Uploading and downloading files needs care. Big files should not be loaded fully into memory, should be checked for size and type, and are often best sent straight to cloud storage.

Think of moving a huge pile of sand. You do not lift it all at once; you carry it in buckets (streaming). You check it is sand, not rocks. For really big loads, you give the delivery truck the address of the storage yard so it drives there directly, rather than through your house.

Tiny example: UploadFile gives you a file that spills to disk if large. You reject files over 10 MB and check the first bytes really look like a PNG. A presigned URL lets the browser upload a 2 GB video directly to storage. A CSV export of 1 million rows is streamed row by row with StreamingResponse.

**Words to know**
- **UploadFile**: FastAPI's object for uploaded files.
- **Multipart**: the request format used for file uploads.
- **python-multipart**: the package FastAPI needs to parse uploads.
- **Size limit**: the largest file you accept.
- **Content validation**: checking a file's real type, not just its name.
- **Streaming**: sending or reading data in chunks.
- **Presigned URL**: a temporary link allowing a direct upload to object storage.
- **Object storage**: services like S3 that store files.

## `UploadFile` (static: needs python-multipart)

```python
from fastapi import File, Form, UploadFile

@app.post("/avatars")
async def upload_avatar(file: UploadFile, user_id: Annotated[int, Form()]):
    # file.filename, file.content_type (client-supplied! do not trust), file.size (0.100+)
    head = await file.read(2048)                 # sniff magic bytes, e.g. PNG = b"\x89PNG"
    await file.seek(0)
    ...

@app.post("/docs")
async def many(files: Annotated[list[UploadFile], File(description="PDFs")]): ...
```

* `UploadFile` wraps a `SpooledTemporaryFile`: the data stays in memory up to about 1 MB, then spills to disk. Async `read`, `write` and `seek` run in the thread pool once the file has spilled to disk.
* By the time your handler runs, Starlette has already **parsed the whole multipart body**. Limits must be enforced **before** that: the ingress or proxy (`client_max_body_size`, an OpenShift Route or router setting), Starlette's `max_part_size` / `max_files` (on `request.form(...)`), or reading `request.stream()` yourself.
* `bytes = File()` loads everything into memory. That is fine only for small files.
* Validate the **content**, not the extension or `content_type`. Strip paths from `filename` (`../../etc/passwd`), generate your own storage names, scan for malware if users share files, and serve user uploads from a separate domain.

## Streaming a raw request body

For large or binary uploads (`Content-Type: application/octet-stream`), read the ASGI stream chunk by
chunk. Memory stays flat, and you can stop at the limit.

```python run
import hashlib
from fastapi import FastAPI, HTTPException, Request

app = FastAPI()
MAX = 1024 * 10                                  # 10 KiB for the demo

@app.put("/blobs/{name}")
async def put_blob(name: str, request: Request):
    declared = request.headers.get("content-length")
    if declared and int(declared) > MAX:
        raise HTTPException(413, "too large (declared)")          # cheap early reject
    sha, size = hashlib.sha256(), 0
    async for chunk in request.stream():                          # chunks as they arrive
        size += len(chunk)
        if size > MAX:
            raise HTTPException(413, "too large")                 # chunked bodies have no Content-Length
        sha.update(chunk)                                         # real code: write to S3 multipart / disk
    return {"name": name, "bytes": size, "sha256": sha.hexdigest()[:12]}

async def chunks(n, size):
    for _ in range(n):
        yield b"x" * size

async def main():
    async with client(app) as c:
        r = await c.put("/blobs/a.bin", content=b"hello world"); print(r.status_code, r.json())
        r = await c.put("/blobs/b.bin", content=chunks(4, 1024)); print(r.status_code, r.json())     # chunked
        r = await c.put("/blobs/c.bin", content=chunks(20, 1024)); print(r.status_code, r.json())
        r = await c.put("/blobs/d.bin", content=b"x" * (MAX + 1)); print(r.status_code, r.json())

asyncio.run(main())
```

## Presigned uploads: keep big files off the API

For user-generated media, the scalable pattern is:

```text
1. SPA  ──POST /uploads {name, size, type}──►  API: authorise, validate, create a record (pending)
2. API  ──returns presigned PUT URL (S3 / GCS / MinIO / ODF on OpenShift), expires in 5 min
3. SPA  ──PUT bytes directly──► object storage            (API pods never see the bytes)
4. storage event / SPA ──POST /uploads/{id}/complete──► API verifies size and checksum, marks ready
```

API pods stay small and fast, uploads don't count against request timeouts or memory limits, and storage
handles retries and multipart transfer.

## Streaming responses

`StreamingResponse` sends chunks as your generator yields them. Use it for exports, proxies and SSE. Use an
**async** generator, because a sync iterator is iterated in the thread pool. Response models do not
apply, so you serialize each chunk yourself.

```python run
import csv, io, sqlite3
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE sales (id INTEGER PRIMARY KEY, region TEXT, amount INTEGER)")
db.executemany("INSERT INTO sales (region, amount) VALUES (?, ?)", [("eu", 10), ("us", 25), ("eu", 7), ("apac", 3)])

app = FastAPI()

async def csv_rows(batch=2):
    buf = io.StringIO(); w = csv.writer(buf)
    w.writerow(["id", "region", "amount"]); yield buf.getvalue()
    last = 0
    while True:                                              # keyset batches: bounded memory
        rows = db.execute("SELECT id, region, amount FROM sales WHERE id > ? ORDER BY id LIMIT ?", (last, batch)).fetchall()
        if not rows:
            break
        buf = io.StringIO(); w = csv.writer(buf); w.writerows(rows)
        yield buf.getvalue()
        last = rows[-1][0]

@app.get("/exports/sales.csv")
async def export():
    return StreamingResponse(csv_rows(), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="sales.csv"'})

async def main():
    async with client(app) as c:
        async with c.stream("GET", "/exports/sales.csv") as r:
            parts = [p async for p in r.aiter_text()]
        print(r.headers["content-disposition"])
        print("".join(parts).replace("\r\n", "\n"), end="")

asyncio.run(main())
```

For files on disk, `FileResponse(path)` sets `Content-Length`, `ETag` and `Last-Modified`, and newer
Starlette versions also support `Range` requests. In production a CDN or object storage serves static
files, not Python.

## Exercise: a streamed line counter

`POST /count-lines` receives a raw text body, possibly chunked, and must count newline-separated
**non-empty** lines while streaming, without `await request.body()`. Lines may be split across chunk
boundaries. Return `{"lines": n}`.

```python exercise id=lines
from fastapi import FastAPI, Request

app = FastAPI()

@app.post("/count-lines")
async def count_lines(request: Request):
    n = 0
    # TODO: iterate request.stream(), keep the partial last line between chunks
    return {"lines": n}

async def body(parts):
    for p in parts:
        yield p

async def main():
    async with client(app) as c:
        for parts in [[b"a\nb\nc\n"], [b"hel", b"lo\nwor", b"ld\n\n", b"tail"], [b"\n\n"]]:
            r = await c.post("/count-lines", content=body(parts))
            print(r.json())

asyncio.run(main())
```

```text expect id=lines
{'lines': 3}
{'lines': 3}
{'lines': 0}
```

```python solution id=lines
from fastapi import FastAPI, Request

app = FastAPI()

@app.post("/count-lines")
async def count_lines(request: Request):
    n, pending = 0, b""
    async for chunk in request.stream():
        pending += chunk
        *complete, pending = pending.split(b"\n")
        n += sum(1 for line in complete if line.strip())
    if pending.strip():
        n += 1
    return {"lines": n}

async def body(parts):
    for p in parts:
        yield p

async def main():
    async with client(app) as c:
        for parts in [[b"a\nb\nc\n"], [b"hel", b"lo\nwor", b"ld\n\n", b"tail"], [b"\n\n"]]:
            r = await c.post("/count-lines", content=body(parts))
            print(r.json())

asyncio.run(main())
```

## Interview check

**Q: How do you limit upload size in FastAPI?**
> Primarily at the edge (ingress or proxy body-size limits), because multipart parsing happens before your handler runs. In the app, check `Content-Length` early and enforce a running byte count when streaming `request.stream()`, returning 413. Starlette's form parser also takes `max_files`, `max_fields` and `max_part_size`.

**Q: What does `UploadFile` give you over `bytes`?**
> A spooled temporary file (in memory up to about 1 MB, then on disk), async file methods, and metadata (`filename`, `content_type`, `size`), without loading the whole file into memory. `bytes = File()` reads it all into RAM.

**Q: How should a SPA upload a 2 GB video?**
> Directly to object storage with a presigned (multipart) URL issued by the API after authorisation and validation. Then the API confirms completion and processes the file asynchronously (a queue for transcoding). Streaming 2 GB through API pods ties up workers and memory, and hits timeouts.

**Q: How do you return a large CSV export without exhausting memory?**
> `StreamingResponse` with an async generator that pages through the DB with keyset batches and yields encoded chunks, plus a `Content-Disposition` header. For very large or slow exports, generate the file asynchronously into object storage and return a link.

**Q: Which upload security checks do you insist on?**
> Size limits, content sniffing (magic bytes) rather than trusting `content_type` or the extension, sanitised server-generated names, storage outside the web root, malware scanning for shared files, image re-encoding to strip payloads and metadata, and serving from a separate cookie-less domain with `Content-Disposition: attachment` where appropriate.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
