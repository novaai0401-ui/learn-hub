---
title: Binary-safe strings — APPEND, STRLEN, GETRANGE
description: Strings are byte arrays up to 512 MB; use them for logs, serialized blobs and bit-level tricks.
minutes: 8
objectives:
  - Use APPEND, STRLEN and GETRANGE and predict their replies
  - Explain what binary-safe means and the 512 MB limit
  - Know when a string blob beats a hash and when it does not
---

## Explain it like I'm 10

A Redis string is really a box of bytes, up to 512 MB. It can hold text, a number, a picture or a packed-up object. You can add to the end, measure it, or read just a slice.

Think of a long strip of paper tape. You can stick more tape on the end (APPEND), measure how long it is (STRLEN), read letters 3 to 6 (GETRANGE), or overwrite a few letters in the middle (SETRANGE).

Tiny example: SET log "hi". APPEND log " there" makes it "hi there". STRLEN gives 8. GETRANGE log 0 1 gives "hi". Storing a user as one JSON string is simple, but changing one field means rewriting the whole string; a hash lets you change one field.

**Words to know**
- **Byte array**: a sequence of raw bytes.
- **APPEND**: add bytes to the end of a string.
- **STRLEN**: the length in bytes, not letters.
- **GETRANGE / SETRANGE**: read or overwrite part of a string by position.
- **Serialized blob**: an object packed into bytes, such as JSON.
- **Hash**: a Redis map of fields, covered later.
- Where the picture stops working: STRLEN counts bytes, so an accented letter can count as 2.

## Strings are byte arrays

A Redis string is an arbitrary byte sequence, not text — binary-safe means `\0` and any encoding are
fine. Common contents: counters, JSON/Protobuf blobs, serialized sessions, images (rarely), and
bitmaps. The maximum size is 512 MB, though anything over a few KB per value starts to hurt latency
because the single thread copies it on every access.

```redis run
SET log:req1 "GET /home"
APPEND log:req1 " 200"
APPEND log:req1 " 12ms"
GET log:req1
STRLEN log:req1
APPEND brand-new "x"
```

`APPEND` returns the **new length**, and on a missing key behaves like `SET`. It is amortized O(1)
because Redis over-allocates the buffer (SDS, simple dynamic strings), so appending to a log-like
string is cheap.

## GETRANGE and SETRANGE

`GETRANGE key start end` returns a substring with **inclusive** indices; negative indices count from
the end (`-1` is the last byte). `SETRANGE` (not emulated) overwrites bytes at an offset, zero-padding
if needed — the basis for fixed-width record storage and bitmaps.

```redis run
SET iso 2026-10-25T09:30:00Z
GETRANGE iso 0 3
GETRANGE iso 5 6
GETRANGE iso -1 -1
GETRANGE iso 0 -1
```

## JSON blob vs hash

A frequent design question. Storing a user as one JSON string:

| | JSON string | Hash |
|---|---|---|
| Read whole object | 1 `GET`, 1 parse | `HGETALL` |
| Read one field | fetch + parse everything | `HGET field` |
| Update one field | read, parse, mutate, serialize, `SET` (race!) | `HSET field` atomic |
| Atomic counters inside | impossible | `HINCRBY` |
| TTL per field | no | no (per key only; Redis 7.4 adds HEXPIRE) |
| Memory for small objects | compact | compact (listpack encoding) |
| Nested data | natural | flat only |

Rule: if you always read/write the whole object, a string is fine. If you touch individual fields or
need atomic field updates, use a hash (next module).

## Exercise: build a CSV line

Build the key `row` by appending `"id,name"`, then `",plan"` in two APPEND calls, then output its
length and the first two characters.

```redis exercise id=append-csv
# TODO: two APPENDs, STRLEN, GETRANGE 0 1
```

```text expect id=append-csv
(integer) 7
(integer) 12
(integer) 12
"id"
```

```redis solution id=append-csv
APPEND row "id,name"
APPEND row ",plan"
STRLEN row
GETRANGE row 0 1
```

## Interview check

- **What does "binary-safe" mean for Redis strings?**
  > Values and keys are length-prefixed byte arrays, so they may contain any bytes including NUL; Redis never interprets them as C strings. You can store serialized protobuf, compressed data or images.
- **Why is APPEND amortized O(1)?**
  > Redis strings (SDS) keep a length and free space and over-allocate on growth (doubling up to 1 MB, then +1 MB), so most appends do not reallocate.
- **Would you store a user profile as a JSON string or a hash?**
  > Depends on access pattern: whole-object read/write favours a JSON string; field-level reads, partial updates and counters favour a hash because HSET/HINCRBY are atomic and avoid read-modify-write races.
- **What is the maximum size of a Redis string and why would you never approach it?**
  > 512 MB. Large values monopolize the single thread while being copied to the socket and dominate replication/persistence; keep values small (KBs), or split them.
