---
title: Pagination, offset vs cursor, measured
description: Offset/limit, page numbers, keyset and opaque cursors; measure rows scanned and page drift under concurrent inserts; response shapes, Link headers and total counts.
minutes: 18
objectives:
  - Measure the cost of OFFSET against keyset seeks
  - Show duplicates and skips when data changes during offset paging
  - Build opaque, tamper-evident cursors with a tie-breaker
---

## Explain it like I'm 10

When a list is long, the API returns it in pages. There are several ways to say "the next page", and they behave very differently when the list is huge or changing while you read it.

Think of reading a very long class register. "Skip the first 40 names and read 20" works, but if a new pupil joins at the top while you read, everyone shifts and you see someone twice. "Read 20 names after Mia" uses a bookmark, so new arrivals do not disturb you, and it is faster because you do not count from the start.

Tiny example: offset style is ?offset=40&limit=20. Keyset style is ?after_id=123&limit=20. A cursor is an opaque token like ?cursor=abc, which the server can decode but the client just passes back.

Words to know:
- **Pagination**: splitting a list into pages.
- **Offset / limit**: skip N items and return the next M.
- **Keyset pagination**: continue after the last seen key.
- **Cursor**: an opaque token that marks a position.
- **Opaque**: not meant to be read or built by the client.
- **Page drift**: items skipped or repeated because the list changed.
- **Total count**: the number of all items, which can be costly to compute.

## Three styles

| Style | Request | Pros | Cons |
|---|---|---|---|
| Offset | `?offset=40&limit=20` | jump to any page, simple, easy totals | cost grows with offset; drifts when rows are inserted or deleted |
| Page number | `?page=3&per_page=20` | same as offset, friendlier for UIs | same |
| Keyset / cursor | `?limit=20&cursor=eyJ...` | constant cost per page (index seek), stable under writes | no random access, needs a unique sort key, cursor tied to sort order |

SQL makes the cost obvious:

```sql
-- offset: the database must produce and discard 100000 rows
SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;
-- keyset: seek straight into the (created_at, id) index
SELECT * FROM orders
WHERE (created_at, id) < ('2026-10-01T10:00:00Z', 'o_981')
ORDER BY created_at DESC, id DESC LIMIT 20;
```

## Measure it

We simulate an index as a sorted list and count rows the "database" touches.

```python run
import bisect

N = 100_000
rows = [(i // 3, i) for i in range(N)]            # (created_at, id): duplicate timestamps on purpose
keys = rows                                       # already sorted ascending

def offset_page(offset, limit):
    scanned = offset + limit                      # rows produced, offset of them thrown away
    return rows[offset:offset + limit], scanned

def keyset_page(after, limit):
    start = 0 if after is None else bisect.bisect_right(keys, after)   # index seek: O(log n)
    page = rows[start:start + limit]
    return page, len(page)

for page_no in [1, 100, 1000, 5000]:
    _, scanned = offset_page((page_no - 1) * 20, 20)
    print(f"offset page {page_no:5}: scanned {scanned:6} rows")

after, total_scanned = None, 0
for _ in range(5):
    page, scanned = keyset_page(after, 20)
    total_scanned += scanned
    after = page[-1]
print("keyset: 20 rows scanned per page, first 5 pages ->", total_scanned)
```

Page 5000 by offset touches 100,000 rows; by keyset it touches 20, for every page.

## Drift under writes

```python run
def offset_walk(data, limit, inserts_after_first_page):
    data = sorted(data, reverse=True)
    seen, offset = [], 0
    while True:
        page = data[offset:offset + limit]
        if not page:
            return seen
        seen += page
        offset += limit
        if inserts_after_first_page and offset == limit:
            data = sorted(data + inserts_after_first_page, reverse=True)   # new rows arrive at the top
            inserts_after_first_page = None

def keyset_walk(data, limit, inserts_after_first_page):
    data = sorted(data, reverse=True)
    seen, last = [], None
    while True:
        page = [r for r in data if last is None or r < last][:limit]
        if not page:
            return seen
        seen += page
        last = page[-1]
        if inserts_after_first_page:
            data = sorted(data + inserts_after_first_page, reverse=True)
            inserts_after_first_page = None

data = list(range(1, 11))                         # ids 1..10, newest first
o = offset_walk(data, 3, [11, 12])
k = keyset_walk(data, 3, [11, 12])
print("offset :", o, "duplicates:", sorted({x for x in o if o.count(x) > 1}))
print("keyset :", k, "duplicates:", sorted({x for x in k if k.count(x) > 1}))
```

Two inserts at the top shifted every offset by two, so the offset walk saw 8 and 9 twice. Deletes cause
the opposite: silently skipped rows. The keyset walk is stable (it simply does not see rows inserted
"behind" it, which is the expected semantics for a feed).

## Opaque cursors

Encode the position, not a page number, and make it opaque so clients do not parse it (you can then
change the format). Sign it (HMAC) if tampering matters, and include the sort and filter so a cursor
cannot be replayed with different parameters.

```json
{
  "data": [ ... ],
  "has_more": true,
  "next_cursor": "eyJrIjpbIjIwMjYtMTAtMDEiLCJvXzk4MSJdfQ"
}
```

or headers: `Link: <https://api.example.com/orders?cursor=eyJ...&limit=20>; rel="next"` (GitHub).

**Totals.** `COUNT(*)` over a big filtered set can cost more than the page. Options: omit it and return
`has_more` (fetch `limit + 1` rows to know), return an estimate, or make it opt-in (`?include=total_count`).

## Exercise: keyset pagination with cursors

Implement `encode(position)` / `decode(cursor)` with URL-safe base64 JSON (strip `=` padding and add it
back), and `list_page(cursor, limit)` that returns `(ids, next_cursor_or_None)` over `ROWS` sorted by
`(created_at DESC, id DESC)`. Use `limit + 1` to decide `has_more`.

```python exercise id=cursor
import base64, json

ROWS = [{"id": f"o{i}", "created_at": f"2026-10-{(i + 1) // 2:02d}"} for i in range(1, 8)]
# o1..o7 with created_at 01,01,02,02,03,03,04

def encode(position) -> str:
    # TODO
    return ""

def decode(cursor: str):
    # TODO
    return None

def list_page(cursor, limit):
    # TODO
    return [], None

cursor, pages = None, []
while True:
    ids, cursor = list_page(cursor, 3)
    pages.append(ids)
    if cursor is None:
        break
print(pages)
print(encode(["2026-10-02", "o4"]))
print(decode(encode(["2026-10-02", "o4"])))
```

```text expect id=cursor
[['o7', 'o6', 'o5'], ['o4', 'o3', 'o2'], ['o1']]
WyIyMDI2LTEwLTAyIiwibzQiXQ
['2026-10-02', 'o4']
```

```python solution id=cursor
import base64, json

ROWS = [{"id": f"o{i}", "created_at": f"2026-10-{(i + 1) // 2:02d}"} for i in range(1, 8)]

def encode(position) -> str:
    raw = json.dumps(position, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")

def decode(cursor: str):
    pad = "=" * (-len(cursor) % 4)
    return json.loads(base64.urlsafe_b64decode(cursor + pad))

def list_page(cursor, limit):
    ordered = sorted(ROWS, key=lambda r: (r["created_at"], r["id"]), reverse=True)
    if cursor:
        after = tuple(decode(cursor))
        ordered = [r for r in ordered if (r["created_at"], r["id"]) < after]
    chunk = ordered[: limit + 1]
    page = chunk[:limit]
    next_cursor = encode([page[-1]["created_at"], page[-1]["id"]]) if len(chunk) > limit else None
    return [r["id"] for r in page], next_cursor

cursor, pages = None, []
while True:
    ids, cursor = list_page(cursor, 3)
    pages.append(ids)
    if cursor is None:
        break
print(pages)
print(encode(["2026-10-02", "o4"]))
print(decode(encode(["2026-10-02", "o4"])))
```

Watch out: `"o10" < "o9"` as strings. Real IDs need a sortable form (zero-padded, UUIDv7, or integers).

## Exercise: a signed cursor bound to its query

Base64 is encoding, not protection: a client can decode the cursor, edit the position, or replay it with a
different filter. Write `make_cursor(position, query)` producing `<payload>.<sig>` where the payload is
base64url JSON of `{"p": position, "q": query}` (compact separators, sorted keys, no padding) and `sig` is
the first 16 hex characters of HMAC-SHA256 over the payload string with `KEY`. Write
`read_cursor(cursor, query)` returning the position, or raising `ValueError("tampered")` for a bad
signature (compare in constant time) and `ValueError("query changed")` when the cursor was issued for a
different query.

```python exercise id=signedcursor
import base64, hashlib, hmac, json

KEY = b"cursor-signing-key"

def make_cursor(position, query) -> str:
    # TODO
    return ""

def read_cursor(cursor, query):
    # TODO
    return None

c = make_cursor(["2026-10-02", "o4"], "status=paid")
print(c)
print(read_cursor(c, "status=paid"))
payload, sig = c.split(".")
forged = base64.urlsafe_b64encode(b'{"p":["2026-10-09","o9"],"q":"status=paid"}').decode().rstrip("=")
for cur, q in [(forged + "." + sig, "status=paid"), (c, "status=shipped")]:
    try:
        read_cursor(cur, q)
    except ValueError as e:
        print("400:", e)
```

```text expect id=signedcursor
eyJwIjpbIjIwMjYtMTAtMDIiLCJvNCJdLCJxIjoic3RhdHVzPXBhaWQifQ.0b5f421e69aa8a2e
['2026-10-02', 'o4']
400: tampered
400: query changed
```

```python solution id=signedcursor
import base64, hashlib, hmac, json

KEY = b"cursor-signing-key"

def _sig(payload: str) -> str:
    return hmac.new(KEY, payload.encode(), hashlib.sha256).hexdigest()[:16]

def make_cursor(position, query) -> str:
    raw = json.dumps({"p": position, "q": query}, separators=(",", ":"), sort_keys=True).encode()
    payload = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    return f"{payload}.{_sig(payload)}"

def read_cursor(cursor, query):
    payload, _, sig = cursor.partition(".")
    if not hmac.compare_digest(_sig(payload), sig):
        raise ValueError("tampered")
    data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    if data["q"] != query:
        raise ValueError("query changed")
    return data["p"]

c = make_cursor(["2026-10-02", "o4"], "status=paid")
print(c)
print(read_cursor(c, "status=paid"))
payload, sig = c.split(".")
forged = base64.urlsafe_b64encode(b'{"p":["2026-10-09","o9"],"q":"status=paid"}').decode().rstrip("=")
for cur, q in [(forged + "." + sig, "status=paid"), (c, "status=shipped")]:
    try:
        read_cursor(cur, q)
    except ValueError as e:
        print("400:", e)
```

Check the order of checks: verify the signature **before** decoding and trusting anything inside, exactly
as with a JWT. A truncated 64-bit tag is plenty for a cursor (it guards integrity, not a secret), and you
can rotate `KEY` by accepting the old key for one cursor lifetime.

## Interview check

**Q: Offset vs cursor pagination?**
> Offset is simple and supports jumping to page N and totals, but each page costs O(offset + limit) and pages drift when rows are inserted or deleted. Keyset/cursor seeks an index from the last seen sort key: O(limit) per page and stable under writes, but only next/previous navigation and the sort must include a unique tie-breaker.

**Q: Why must the cursor be opaque?**
> So you can change its contents (add a sort key, a shard id, a signature) without breaking clients, and so clients do not construct positions you never issued. Encode it (base64url JSON), and sign or encrypt it if it carries anything sensitive.

**Q: How do you implement `has_more` without COUNT?**
> Fetch `limit + 1` rows; if you got more than `limit`, there is another page. Return the first `limit` and a cursor from the last returned row.

**Q: Users want "page 57 of 200" in an admin UI. What do you do?**
> Offset pagination is acceptable for bounded, admin-sized data with an index on the sort; cap the maximum offset. For huge sets, offer filters and search instead, or keyset with "jump to date" seeks.

**Q: What breaks if the sort key is not unique?**
> Rows sharing the last key of a page are either repeated or skipped depending on `<` vs `<=`. Always add the primary key as the final sort column and include it in the cursor.
