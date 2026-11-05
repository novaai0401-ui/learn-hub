---
title: File uploads, downloads and range requests
description: Multipart vs raw bodies vs presigned URLs, resumable uploads, upload security, and byte-range downloads with 206 Partial Content, Content-Range, 416 and If-Range, implemented and parsed from scratch.
minutes: 18
objectives:
  - Choose between multipart, raw-body, presigned and resumable uploads
  - Serve byte ranges correctly (206, Content-Range, 416, If-Range)
  - Sign and verify an expiring upload URL
---

## Explain it like I'm 10

APIs often need to accept files and send them back. Uploads can be sent in several ways, and big downloads can be fetched in pieces, so a broken download can resume where it stopped.

Think of moving house. You can carry a box together with a form in one trip (multipart), carry just the box (raw body), or get a key to the storage unit and drop the box there yourself (presigned URL). Downloading in ranges is like asking "send me pages 101 to 200 of the book" when you already have the first 100.

Tiny example: a 1,000-byte file. The client sends Range: bytes=500-999 and the server replies 206 Partial Content with Content-Range: bytes 500-999/1000. Asking for bytes 2000-2100 gets 416, because that range does not exist.

Uploads also need safety checks on size and file type.

Words to know:
- **Multipart**: a body with several parts, such as a file plus form fields.
- **Raw body**: the file bytes as the whole request body.
- **Presigned URL**: a temporary address allowing a direct upload to storage.
- **Resumable upload**: an upload that can continue after a break.
- **Range request**: asking for only part of a file.
- **206 / 416**: partial content, and range not satisfiable.
- **If-Range**: only send a range if the file has not changed.

## Three ways to accept a file

| Approach | Request | Good for | Costs |
|---|---|---|---|
| `multipart/form-data` | `POST /avatars` with a file part plus fields | browser forms, small files with metadata | the API server streams every byte; needs a multipart parser |
| Raw body | `PUT /documents/d1/content` with `Content-Type: application/pdf` | one file, idempotent replace, simple clients | metadata goes in headers or a separate call |
| **Presigned URL** | `POST /uploads` returns a short-lived signed URL; the client `PUT`s straight to object storage (S3, GCS, Azure Blob) | large files, mobile, high volume | two steps plus a completion callback or storage event |

For anything beyond a few megabytes the senior answer is the presigned pattern: the API authorises the
upload and records an `upload` resource, but the bytes never pass through your pods (no timeouts, no
memory pressure, no paying twice for egress).

```text
POST /v1/uploads {"filename": "scan.pdf", "content_type": "application/pdf", "size": 48213377}
  -> 201 {"id": "up_1", "url": "https://bucket.s3.amazonaws.com/u/up_1?X-Amz-Expires=900&X-Amz-Signature=...",
          "method": "PUT", "expires_at": "2026-10-29T10:15:00Z"}
PUT  <url>  (bytes)                               -> 200 from the storage service
POST /v1/uploads/up_1/complete   (or an S3 event) -> 200 {"status": "scanning"} -> later "ready"
```

**Resumable uploads** for unreliable networks: the client creates an upload session, then sends chunks
with their offsets and can ask "how much did you get?" after a disconnect. Real protocols: S3 multipart
upload (parts of at least 5 MiB, except the last, then `CompleteMultipartUpload`), the GCS resumable
upload API, and the open **tus** protocol (`Upload-Offset`, `PATCH` with
`Content-Type: application/offset+octet-stream`). The IETF HTTP working group is also standardising
resumable uploads (`draft-ietf-httpbis-resumable-upload`).

Upload security (OWASP API4 and API8):
* Enforce a maximum size before reading the body (`413 Content Too Large`); with presigned URLs, sign the
  `Content-Length` range and content type into the policy.
* Never trust the client's filename or `Content-Type`: generate storage keys yourself, sniff the real type,
  and serve downloads with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
* Scan files asynchronously before marking them `ready`; store them outside anything that executes code.

```python
# FastAPI multipart (needs python-multipart installed); stream to storage, do not read() a 2 GB file
@app.post("/avatars", status_code=201)
async def upload(file: UploadFile, request: Request):
    if int(request.headers.get("content-length", 0)) > 5_000_000:
        raise HTTPException(413)
    key = f"avatars/{uuid4()}"                        # never file.filename
    await storage.put_stream(key, file.file, content_type=sniff(file))
    return {"id": key}
```

## Range requests (RFC 9110 section 14)

Downloads of large files, video seeking and resumed downloads use byte ranges:

```text
GET /files/f1                      -> 200, Accept-Ranges: bytes, Content-Length: 26, ETag: "v3"
GET /files/f1  Range: bytes=0-4    -> 206 Partial Content, Content-Range: bytes 0-4/26, 5 bytes
GET /files/f1  Range: bytes=-3     -> 206, Content-Range: bytes 23-25/26 (the last 3 bytes)
GET /files/f1  Range: bytes=99-    -> 416 Range Not Satisfiable, Content-Range: bytes */26
GET /files/f1  Range: bytes=0-4  If-Range: "v2"   -> 200 with the whole file (it changed: start over)
```

Rules worth knowing: ranges are **inclusive** (`0-4` is five bytes); a last position past the end is
clipped; a syntactically invalid `Range` header is **ignored** (send 200 with everything), but a valid one
that matches nothing gets 416; several ranges produce a `multipart/byteranges` body; `If-Range` carries a
**strong** ETag (or a date) and means "send the range only if it is still this version, otherwise the
whole thing", which protects a resumed download from stitching together two versions.

```python run
from fastapi import FastAPI, Header, Response

app = FastAPI()
FILES = {"f1": (b"abcdefghijklmnopqrstuvwxyz", '"v3"')}

@app.get("/files/{fid}")
async def download(fid: str, range: str | None = Header(default=None), if_range: str | None = Header(default=None)):
    data, etag = FILES[fid]
    size = len(data)
    full = {"Accept-Ranges": "bytes", "ETag": etag}
    if range is None or (if_range is not None and if_range != etag):
        return Response(data, headers=full, media_type="application/octet-stream")
    unit, _, spec = range.partition("=")
    first, _, last = spec.partition("-")
    if first == "":                                       # suffix range: the last N bytes
        start, end = max(0, size - int(last)), size - 1
    else:
        start, end = int(first), min(int(last), size - 1) if last else size - 1
    if start >= size:
        return Response(status_code=416, headers={"Content-Range": f"bytes */{size}"})
    return Response(data[start:end + 1], status_code=206, media_type="application/octet-stream",
                    headers={**full, "Content-Range": f"bytes {start}-{end}/{size}"})

async def main():
    async with client(app) as c:
        for h in [{}, {"Range": "bytes=0-4"}, {"Range": "bytes=-3"}, {"Range": "bytes=20-99"},
                  {"Range": "bytes=99-"}, {"Range": "bytes=0-4", "If-Range": '"v2"'}]:
            r = await c.get("/files/f1", headers=h)
            print(r.status_code, r.headers.get("content-range"), r.content)

asyncio.run(main())
```

(The cell handles one range only and trusts the syntax; the exercise below does the parsing properly.)

## Exercise: parse a Range header

Write `parse_range(header, size)` following RFC 9110: return `"ignore"` when the unit is not `bytes` or any
range is syntactically invalid (non-digits, missing both numbers, last < first); otherwise compute every
satisfiable range as an inclusive `(start, end)` tuple, clipping `end` to `size - 1`. A range is
unsatisfiable when `start >= size`, and a suffix range `-N` is unsatisfiable when `N == 0`; a suffix longer
than the file means the whole file. Return `416` if no range is satisfiable.

```python exercise id=range
def parse_range(header, size):
    # TODO
    return "ignore"

for h in ["bytes=0-499", "bytes=500-", "bytes=-200", "bytes=900-2000", "bytes=0-0, -1", "bytes=1000-",
          "bytes=5-2", "items=0-5", "bytes=-0", "bytes=-2000", "bytes=abc", "bytes=1000-1100, 0-9"]:
    print(h, parse_range(h, 1000))
```

```text expect id=range
bytes=0-499 [(0, 499)]
bytes=500- [(500, 999)]
bytes=-200 [(800, 999)]
bytes=900-2000 [(900, 999)]
bytes=0-0, -1 [(0, 0), (999, 999)]
bytes=1000- 416
bytes=5-2 ignore
items=0-5 ignore
bytes=-0 416
bytes=-2000 [(0, 999)]
bytes=abc ignore
bytes=1000-1100, 0-9 [(0, 9)]
```

```python solution id=range
def parse_range(header, size):
    unit, sep, spec = header.partition("=")
    if unit.strip().lower() != "bytes" or not sep:
        return "ignore"
    ranges = []
    for part in spec.split(","):
        first, dash, last = part.strip().partition("-")
        if not dash or (first and not first.isdigit()) or (last and not last.isdigit()) or (not first and not last):
            return "ignore"
        if first:
            start = int(first)
            end = int(last) if last else size - 1
            if last and end < start:
                return "ignore"
            if start < size:
                ranges.append((start, min(end, size - 1)))
        else:
            n = int(last)
            if n > 0:
                ranges.append((max(0, size - n), size - 1))
    return ranges if ranges else 416

for h in ["bytes=0-499", "bytes=500-", "bytes=-200", "bytes=900-2000", "bytes=0-0, -1", "bytes=1000-",
          "bytes=5-2", "items=0-5", "bytes=-0", "bytes=-2000", "bytes=abc", "bytes=1000-1100, 0-9"]:
    print(h, parse_range(h, 1000))
```

The last case is the subtle one: one range is unsatisfiable and one is fine, so the answer is 206 with only
the satisfiable part, not 416. Servers may also coalesce overlapping ranges or refuse very many small
ranges (a cheap denial-of-service vector), answering with the whole representation instead.

## Exercise: an expiring presigned URL

Write `presign(method, path, expires, key)` returning `path?expires=<n>&sig=<hex>` where `sig` is
HMAC-SHA256 over `f"{method}\n{path}\n{expires}"`, and `verify(method, url, now, key)` returning `200`,
`(403, "expired")` when `now > expires`, or `(403, "bad signature")` (constant-time compare). The method
is part of the signature, so a URL signed for `GET` cannot be used to `PUT`.

```python exercise id=presign
import hashlib, hmac
from urllib.parse import urlsplit, parse_qs

KEY = b"storage-signing-key"

def presign(method, path, expires, key=KEY):
    # TODO
    return path

def verify(method, url, now, key=KEY):
    # TODO
    return 200

u = presign("PUT", "/bucket/up_1", expires=1000)
print(u.startswith("/bucket/up_1?expires=1000&sig="), len(u.split("sig=")[1]))
print(verify("PUT", u, now=900))
print(verify("PUT", u, now=1001))
print(verify("GET", u, now=900))
print(verify("PUT", u.replace("expires=1000", "expires=9999"), now=900))
print(verify("PUT", u.replace("/up_1", "/up_2"), now=900))
```

```text expect id=presign
True 64
200
(403, 'expired')
(403, 'bad signature')
(403, 'bad signature')
(403, 'bad signature')
```

```python solution id=presign
import hashlib, hmac
from urllib.parse import urlsplit, parse_qs

KEY = b"storage-signing-key"

def _sig(method, path, expires, key):
    return hmac.new(key, f"{method}\n{path}\n{expires}".encode(), hashlib.sha256).hexdigest()

def presign(method, path, expires, key=KEY):
    return f"{path}?expires={expires}&sig={_sig(method, path, expires, key)}"

def verify(method, url, now, key=KEY):
    parts = urlsplit(url)
    q = {k: v[0] for k, v in parse_qs(parts.query).items()}
    expires = int(q.get("expires", "0"))
    if not hmac.compare_digest(_sig(method, parts.path, expires, key), q.get("sig", "")):
        return (403, "bad signature")
    if now > expires:
        return (403, "expired")
    return 200

u = presign("PUT", "/bucket/up_1", expires=1000)
print(u.startswith("/bucket/up_1?expires=1000&sig="), len(u.split("sig=")[1]))
print(verify("PUT", u, now=900))
print(verify("PUT", u, now=1001))
print(verify("GET", u, now=900))
print(verify("PUT", u.replace("expires=1000", "expires=9999"), now=900))
print(verify("PUT", u.replace("/up_1", "/up_2"), now=900))
```

Extending the expiry or swapping the object key breaks the signature because both are signed. This is
the shape of AWS Signature V4 query signing (`X-Amz-Expires`, `X-Amz-Signature`), minus the canonical
request and the derived signing key. Note the signature is checked *before* the expiry, so an attacker
learns nothing from the error about URLs they forged.

## Interview check

**Q: How would you design upload of 2 GB videos from a mobile app?**
> A resumable, direct-to-storage flow: `POST /uploads` authorises and returns a presigned or resumable session URL (S3 multipart, GCS resumable, or tus); the app uploads chunks straight to storage and resumes from the last confirmed offset; completion is signalled by a call or a storage event; the API marks the upload `processing`, scans and transcodes asynchronously, then `ready`, and notifies by webhook or push.

**Q: multipart/form-data or a raw body?**
> Multipart when a browser form sends a file plus fields in one request. A raw body (`PUT /docs/d1/content` with the real `Content-Type`) for programmatic clients: simpler, idempotent, no parser. For large files, neither: presigned URLs keep bytes off the API servers.

**Q: What does 206 mean and which headers come with it?**
> Partial Content in answer to a `Range` request: `Content-Range: bytes start-end/size` (inclusive positions) and the requested bytes, or a `multipart/byteranges` body for several ranges. Servers advertise support with `Accept-Ranges: bytes`. A range that cannot be satisfied gets 416 with `Content-Range: bytes */size`.

**Q: What is `If-Range` for?**
> Safe resumption. The client sends the validator of the version it partially has; if the file is unchanged the server sends the range (206), otherwise the full new representation (200), so a download is never stitched from two versions. It requires a strong ETag or a Last-Modified date.

**Q: How do you secure file uploads?**
> Size limits before reading (413) and in the signed policy, server-generated storage keys (never the client filename), content sniffing instead of trusting `Content-Type`, malware scanning before the file becomes available, downloads served with `Content-Disposition: attachment` and `nosniff` from a separate domain, short-lived presigned URLs scoped to one object and method, and authorization on the upload resource like any other object (BOLA).

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
