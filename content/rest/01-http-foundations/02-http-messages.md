---
title: HTTP/1.1 messages from bytes
description: Build an HTTP/1.1 request and response parser from scratch, including Content-Length and chunked framing, to see exactly what goes over the wire.
minutes: 16
objectives:
  - Read a raw HTTP/1.1 message line by line
  - Explain how the body is framed (Content-Length vs chunked)
  - Spot the parsing ambiguities behind request smuggling
---

## Explain it like I'm 10

HTTP is the language web browsers and servers use. Every exchange is a request followed by a response, and both are just text lines plus an optional body. This lesson builds a small reader for those messages to show exactly what travels over the wire.

Think of a letter. The envelope has a first line saying what you want ("please send the forecast"), then labelled notes like "reply in English", then a blank line, then the letter itself. The reply has a first line like "200 OK", its own notes, a blank line, and the content.

Tiny example: a request is "GET /hello HTTP/1.1", then "Host: example.com", then a blank line. A response is "HTTP/1.1 200 OK", "Content-Length: 5", a blank line, then "hello". Content-Length tells the reader how many bytes to expect; "chunked" sends the body in labelled pieces instead.

Words to know:
- **Request / response**: the message sent, and the message that answers it.
- **Request line**: method, path and version, like GET /hello HTTP/1.1.
- **Status line**: version, code and reason, like HTTP/1.1 200 OK.
- **Header**: a "Name: value" line carrying extra information.
- **Body**: the content after the blank line.
- **Framing**: how the reader knows where the body ends.
- **Chunked encoding**: sending a body as a series of sized pieces.

## The wire format

An HTTP/1.1 message is text up to the end of the headers, then raw bytes:

```text
POST /orders?dry_run=true HTTP/1.1\r\n        <- request line: method SP target SP version
Host: api.example.com\r\n                    <- header fields: name ":" OWS value OWS
Content-Type: application/json\r\n
Content-Length: 18\r\n
\r\n                                         <- empty line ends the header section
{"sku":"A1","q":2}                           <- body: exactly Content-Length bytes
```

A response swaps the first line for a **status line**: `HTTP/1.1 201 Created`. The reason phrase is
informational; clients must use the number.

Rules a parser must obey (RFC 9112):
* Lines end with CRLF. Header names are **case-insensitive**. Values have optional whitespace trimmed.
* `Host` is mandatory in HTTP/1.1 requests.
* A field may repeat; for most fields repeats are equivalent to one comma-separated list (`Set-Cookie` is the famous exception).
* The body length is decided by, in order: `Transfer-Encoding: chunked`, else `Content-Length`, else (responses only) read until the connection closes.
* If both `Transfer-Encoding` and `Content-Length` arrive, the message is suspicious. Disagreement on this between a proxy and a server is **HTTP request smuggling**.

## A parser

```python run
def parse_headers(lines):
    headers = {}
    for line in lines:
        name, sep, value = line.partition(":")
        if not sep or name != name.strip():
            raise ValueError(f"bad header line: {line!r}")     # whitespace before ':' is forbidden
        key = name.lower()
        value = value.strip()
        headers[key] = f"{headers[key]}, {value}" if key in headers else value
    return headers

def decode_chunked(data: bytes) -> bytes:
    out, i = b"", 0
    while True:
        j = data.index(b"\r\n", i)
        size = int(data[i:j].split(b";")[0], 16)                # chunk-size [; ext]
        i = j + 2
        if size == 0:
            return out
        out += data[i:i + size]
        i += size + 2                                           # skip the chunk's CRLF

def parse_message(raw: bytes):
    head, _, rest = raw.partition(b"\r\n\r\n")
    lines = head.decode("iso-8859-1").split("\r\n")
    start = lines[0].split(" ", 2)
    headers = parse_headers(lines[1:])
    if "transfer-encoding" in headers and "content-length" in headers:
        raise ValueError("both Transfer-Encoding and Content-Length: reject (smuggling risk)")
    if headers.get("transfer-encoding", "").lower().endswith("chunked"):
        body = decode_chunked(rest)
    else:
        body = rest[: int(headers.get("content-length", "0"))]
    return start, headers, body

req = (b"POST /orders?dry_run=true HTTP/1.1\r\nHost: api.example.com\r\n"
       b"Content-Type: application/json\r\nAccept: application/json\r\naccept: text/plain\r\n"
       b"Content-Length: 18\r\n\r\n{\"sku\":\"A1\",\"q\":2}EXTRA")
start, headers, body = parse_message(req)
print(start)
print(headers)
print(body)                           # EXTRA is NOT part of this message: it would be the next request

resp = (b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nContent-Type: text/plain\r\n\r\n"
        b"5\r\nHello\r\n7;ext=1\r\n, world\r\n0\r\n\r\n")
start, headers, body = parse_message(resp)
print(start, int(start[1]), body)

try:
    parse_message(b"POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 3\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n")
except ValueError as e:
    print("rejected:", e)
```

Note the two `Accept` lines merged into one list and the trailing `EXTRA` bytes left on the connection:
with keep-alive, the bytes after the body are the start of the next request. That is why framing matters.

## Real servers

You never hand-write this in production. `h11` (Python), `llhttp` (Node.js), Netty's codec (Java) and
nginx do it, and they are strict about the corner cases above.

```bash
# See the raw exchange yourself
curl -v https://api.github.com/zen
# > GET /zen HTTP/2            (curl negotiated HTTP/2 via ALPN, so it shows pseudo-headers)
curl -v --http1.1 https://api.github.com/zen
printf 'GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n' | nc example.com 80
```

## Exercise: parse a request

Write `parse_request(raw)` returning a dict with `method`, `path`, `query` (dict of the query string,
use `urllib.parse.parse_qs` and take the first value), `headers` (lower-cased names) and `body`
(decoded text, `Content-Length` bytes). Raise `ValueError("missing Host")` when Host is absent.

```python exercise id=parse
from urllib.parse import urlsplit, parse_qs

def parse_request(raw: bytes) -> dict:
    # TODO
    return {}

r = parse_request(b"PUT /users/7?notify=yes&x=1 HTTP/1.1\r\nHost: a\r\nContent-Type: application/json\r\nContent-Length: 13\r\n\r\n{\"name\":\"Al\"}")
print(r.get("method"), r.get("path"), r.get("query"))
print(r.get("headers"))
print(r.get("body"))
try:
    parse_request(b"GET / HTTP/1.1\r\nAccept: */*\r\n\r\n")
    print("accepted")
except ValueError as e:
    print(e)
```

```text expect id=parse
PUT /users/7 {'notify': 'yes', 'x': '1'}
{'host': 'a', 'content-type': 'application/json', 'content-length': '13'}
{"name":"Al"}
missing Host
```

```python solution id=parse
from urllib.parse import urlsplit, parse_qs

def parse_request(raw: bytes) -> dict:
    head, _, rest = raw.partition(b"\r\n\r\n")
    lines = head.decode("iso-8859-1").split("\r\n")
    method, target, version = lines[0].split(" ", 2)
    headers = {}
    for line in lines[1:]:
        name, _, value = line.partition(":")
        headers[name.lower()] = value.strip()
    if "host" not in headers:
        raise ValueError("missing Host")
    parts = urlsplit(target)
    query = {k: v[0] for k, v in parse_qs(parts.query).items()}
    body = rest[: int(headers.get("content-length", "0"))].decode("utf-8")
    return {"method": method, "path": parts.path, "query": query, "headers": headers, "body": body}

r = parse_request(b"PUT /users/7?notify=yes&x=1 HTTP/1.1\r\nHost: a\r\nContent-Type: application/json\r\nContent-Length: 13\r\n\r\n{\"name\":\"Al\"}")
print(r.get("method"), r.get("path"), r.get("query"))
print(r.get("headers"))
print(r.get("body"))
try:
    parse_request(b"GET / HTTP/1.1\r\nAccept: */*\r\n\r\n")
    print("accepted")
except ValueError as e:
    print(e)
```

## Exercise: chunked decoding with trailers

A chunked body is `size-in-hex[;extensions] CRLF data CRLF`, repeated, ended by a `0` chunk, then
optional **trailer fields** (headers sent after the body, e.g. a checksum, or gRPC's `grpc-status`), then
an empty line. Write `decode_chunked(data)` returning `(body, trailers)` with lower-cased trailer names.
Raise `ValueError("bad chunk size")` when a size is not valid hex: lenient size parsing is one of the
smuggling vectors.

```python exercise id=chunked
def decode_chunked(data: bytes):
    # TODO
    return b"", {}

print(decode_chunked(b"4\r\nWiki\r\n6\r\npedia \r\nE\r\nin \r\n\r\nchunks.\r\n0\r\n\r\n"))
print(decode_chunked(b"3;name=x\r\nabc\r\n0\r\nExpires: never\r\nX-Checksum: 900150983cd2\r\n\r\n"))
try:
    decode_chunked(b"zz\r\nabc\r\n0\r\n\r\n")
except ValueError as e:
    print(e)
```

```text expect id=chunked
(b'Wikipedia in \r\n\r\nchunks.', {})
(b'abc', {'expires': 'never', 'x-checksum': '900150983cd2'})
bad chunk size
```

```python solution id=chunked
import string

def decode_chunked(data: bytes):
    body, i = b"", 0
    while True:
        j = data.index(b"\r\n", i)
        size_text = data[i:j].split(b";")[0].decode("ascii")
        if not size_text or any(c not in string.hexdigits for c in size_text):
            raise ValueError("bad chunk size")
        size = int(size_text, 16)
        i = j + 2
        if size == 0:
            break
        body += data[i:i + size]
        i += size + 2
    trailers = {}
    while True:
        j = data.index(b"\r\n", i)
        line = data[i:j].decode("iso-8859-1")
        i = j + 2
        if line == "":
            return body, trailers
        name, _, value = line.partition(":")
        trailers[name.lower()] = value.strip()

print(decode_chunked(b"4\r\nWiki\r\n6\r\npedia \r\nE\r\nin \r\n\r\nchunks.\r\n0\r\n\r\n"))
print(decode_chunked(b"3;name=x\r\nabc\r\n0\r\nExpires: never\r\nX-Checksum: 900150983cd2\r\n\r\n"))
try:
    decode_chunked(b"zz\r\nabc\r\n0\r\n\r\n")
except ValueError as e:
    print(e)
```

The first case is worth tracing: the third chunk (`E` = 14 bytes) itself contains CRLFs. The decoder never
searches for CRLF inside data; it counts bytes. A parser that splits the body on CRLF would be wrong.
`int("0x5", 16)` and `int(" 5 ", 16)` both succeed in Python, which is why the solution validates the
characters itself instead of trusting `int()`.

## Interview check

**Q: How does an HTTP/1.1 receiver know where the body ends?**
> `Transfer-Encoding: chunked` (read chunks until a zero-size chunk) takes precedence; otherwise `Content-Length`; for responses with neither, read until the connection closes. Requests without either have no body.

**Q: What is HTTP request smuggling?**
> A front-end proxy and a back-end server disagree about message boundaries (classically one honours `Content-Length`, the other `Transfer-Encoding`), so bytes the proxy thinks are body are parsed by the back end as a second request, bypassing proxy controls. Fixes: reject messages with both headers, normalise at the edge, use HTTP/2 end-to-end.

**Q: Are header names case-sensitive?**
> No, names are case-insensitive (HTTP/2 and HTTP/3 even require lowercase on the wire). Values may be case-sensitive depending on the field.

**Q: Why is `Host` mandatory in HTTP/1.1?**
> It enables virtual hosting: many sites on one IP. Without it the server cannot tell which site the target path belongs to. A request missing it gets 400.

**Q: What does chunked encoding enable?**
> Streaming a body whose length is unknown when headers are sent (generated output, proxies relaying streams) while keeping the connection reusable. HTTP/2 and 3 do not use it; they have their own framing.
