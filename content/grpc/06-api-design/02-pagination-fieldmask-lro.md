---
title: Pagination, FieldMask updates and long-running operations
description: AIP-158 page tokens, AIP-134 update masks with FieldMask semantics, and AIP-151 long-running operations with google.longrunning.Operation.
minutes: 17
objectives:
  - Implement opaque page-token pagination that is stable under inserts
  - Apply a FieldMask update correctly, including clearing fields and the "*" mask
  - Design long-running operations clients can poll, wait on and cancel
---

## Explain it like I'm 10

This lesson covers three common gRPC API patterns: page tokens for long lists, field masks for updating only some fields, and long-running operations for slow jobs.

Think of three helpers at a library. The page helper gives you 20 books and a bookmark slip; hand the slip back to get the next 20. The update helper takes a note saying "change only the cover and the title" so nothing else is touched. The repair helper takes a big job and gives you a ticket to check on later.

Tiny example: ListBooks(page_size=20) returns books and next_page_token "abc". ListBooks(page_token="abc") gets the next 20. UpdateBook with update_mask paths ["title"] changes only the title. A big ExportLibrary call returns an Operation with name "operations/9" and done false; later done becomes true with the result inside.

Words to know:
- **Page token**: an opaque bookmark for the next page.
- **page_size**: how many items to return per page.
- **FieldMask / update_mask**: the list of fields to change.
- **Partial update**: changing only some fields.
- **Long-running operation (LRO)**: a job that returns an Operation to poll.
- **google.longrunning.Operation**: the standard message for an LRO's status and result.

## Pagination (AIP-158)

```protobuf
message ListBooksRequest {
  string parent = 1;
  int32 page_size = 2;      // server may return fewer; 0 means server default; cap it (e.g. 1000)
  string page_token = 3;    // opaque, from the previous response
  string filter = 4;        // AIP-160
  string order_by = 5;      // AIP-132
}
message ListBooksResponse {
  repeated Book books = 1;
  string next_page_token = 2;   // empty means no more pages
}
```

Rules: page tokens are **opaque** (base64 of a cursor, often signed or encrypted so clients cannot forge them),
bound to the query that produced them (changing the filter with an old token is INVALID_ARGUMENT), and encode a
**cursor** (the last key returned), not an offset, so inserts do not cause skips or duplicates. Add pagination
from day one: adding it later is a breaking behaviour change for clients that expect everything in one response.

## FieldMask partial updates (AIP-134)

`UpdateBook(book, update_mask)`: only the paths in the mask are changed. Path `title` replaces the field;
a path for a field that is **absent** in `book` **clears** it; `*` means full replacement; an empty mask means
"update every field that is set in the request" (an AIP convention, implemented as "non-default fields" for proto3).
Unknown paths are INVALID_ARGUMENT; `OUTPUT_ONLY` fields in the mask are ignored or rejected. In Python,
`google.protobuf.field_mask_pb2.FieldMask` has `MergeMessage(source, destination)`; in Go, `fieldmaskpb` plus
the `fieldmask-utils` style helpers; in Java, `FieldMaskUtil.merge`.

```python run
import copy

def apply_mask(resource, patch, paths, output_only=("name", "create_time")):
    result = copy.deepcopy(resource)
    if paths == ["*"]:
        keep = {k: result[k] for k in output_only if k in result}
        return {**{k: v for k, v in patch.items() if k not in output_only}, **keep}
    for path in paths:
        if path in output_only:
            continue
        *parents, leaf = path.split(".")
        src, dst = patch, result
        for p in parents:
            src = src.get(p, {})
            dst = dst.setdefault(p, {})
        if leaf in src:
            dst[leaf] = copy.deepcopy(src[leaf])
        else:
            dst.pop(leaf, None)          # in the mask but absent in the patch: clear
    return result

book = {"name": "publishers/acme/books/1", "title": "Old", "isbn": "123",
        "author": {"display_name": "Ada", "email": "ada@x.io"}, "create_time": "2026-01-01T00:00:00Z"}
patch = {"title": "New", "author": {"display_name": "Grace"}, "name": "hacker/books/9"}
print(apply_mask(book, patch, ["title", "author.display_name"]))
print(apply_mask(book, patch, ["isbn"]))          # clears isbn
print(apply_mask(book, patch, ["*"]))             # replace all but OUTPUT_ONLY
```

Without a mask, a client built against an older schema would send a `Book` without the new fields, and a naive
"replace everything" update would **wipe** them. FieldMask makes partial updates safe across versions.

## Long-running operations (AIP-151)

For work that takes longer than a reasonable deadline (provisioning, exports, video transcodes), return a
`google.longrunning.Operation` immediately:

```protobuf
import "google/longrunning/operations.proto";

service LibraryService {
  rpc ExportBooks(ExportBooksRequest) returns (google.longrunning.Operation) {
    option (google.longrunning.operation_info) = {
      response_type: "ExportBooksResponse"
      metadata_type: "ExportBooksMetadata"     // progress, e.g. percent_complete
    };
  }
}
// The Operations service: GetOperation, ListOperations, CancelOperation, DeleteOperation, WaitOperation.
// Operation { string name; Any metadata; bool done; oneof result { google.rpc.Status error; Any response; } }
```

Clients poll `GetOperation(name)` with backoff (or `WaitOperation`), cancel with `CancelOperation`, and the result
is either an `error` (`google.rpc.Status`) or a `response` packed in `Any`. Generated Google clients wrap this as
`operation.result(timeout=...)`.

## Exercise: cursor pagination

Implement `list_books(page_size, page_token)` over the sorted `BOOKS` list. The token is the base64 of
`"after:<last id>"`; an empty token starts at the beginning; `page_size` 0 means 2 and anything above 3 is capped
at 3; `next_page_token` is empty on the last page. A book inserted between calls must not be duplicated or skipped
if it sorts after the cursor.

```python exercise id=pages
import base64
BOOKS = ["b01", "b03", "b05", "b07", "b09"]

def list_books(page_size, page_token):
    # TODO: decode the cursor, take items with id > cursor, encode next token
    return [], ""

items, tok = list_books(0, "")
print(items, bool(tok))
BOOKS.append("b02"); BOOKS.sort()            # inserted before the cursor: must not appear later
BOOKS.append("b06"); BOOKS.sort()            # inserted after the cursor: must appear
items, tok = list_books(10, tok)
print(items, bool(tok))
items, tok = list_books(3, tok)
print(items, repr(tok))
```

```text expect id=pages
['b01', 'b03'] True
['b05', 'b06', 'b07'] True
['b09'] ''
```

```python solution id=pages
import base64
BOOKS = ["b01", "b03", "b05", "b07", "b09"]

def list_books(page_size, page_token):
    size = 2 if page_size == 0 else min(page_size, 3)
    after = base64.urlsafe_b64decode(page_token).decode().split(":", 1)[1] if page_token else ""
    remaining = [b for b in BOOKS if b > after]
    page = remaining[:size]
    more = len(remaining) > size
    token = base64.urlsafe_b64encode(f"after:{page[-1]}".encode()).decode() if more else ""
    return page, token

items, tok = list_books(0, "")
print(items, bool(tok))
BOOKS.append("b02"); BOOKS.sort()            # inserted before the cursor: must not appear later
BOOKS.append("b06"); BOOKS.sort()            # inserted after the cursor: must appear
items, tok = list_books(10, tok)
print(items, bool(tok))
items, tok = list_books(3, tok)
print(items, repr(tok))
```

## Exercise: validate an update mask

Write `validate_mask(paths)` for the `Book` resource with fields `name` (OUTPUT_ONLY/IDENTIFIER), `title`, `isbn`
(IMMUTABLE), `author.display_name`, `author.email`. Return `"OK"`, or the first error as
`"INVALID_ARGUMENT: unknown path X"` / `"INVALID_ARGUMENT: X is immutable"`, ignoring `name`. `"*"` is OK.

```python exercise id=mask
FIELDS = {"name": "OUTPUT_ONLY", "title": "", "isbn": "IMMUTABLE", "author.display_name": "", "author.email": ""}

def validate_mask(paths):
    # TODO
    return "OK"

print(validate_mask(["title", "author.email"]))
print(validate_mask(["name", "title"]))
print(validate_mask(["isbn"]))
print(validate_mask(["title", "author.phone"]))
print(validate_mask(["*"]))
```

```text expect id=mask
OK
OK
INVALID_ARGUMENT: isbn is immutable
INVALID_ARGUMENT: unknown path author.phone
OK
```

```python solution id=mask
FIELDS = {"name": "OUTPUT_ONLY", "title": "", "isbn": "IMMUTABLE", "author.display_name": "", "author.email": ""}

def validate_mask(paths):
    if paths == ["*"]:
        return "OK"
    for p in paths:
        if p not in FIELDS:
            return f"INVALID_ARGUMENT: unknown path {p}"
        if FIELDS[p] == "IMMUTABLE":
            return f"INVALID_ARGUMENT: {p} is immutable"
    return "OK"

print(validate_mask(["title", "author.email"]))
print(validate_mask(["name", "title"]))
print(validate_mask(["isbn"]))
print(validate_mask(["title", "author.phone"]))
print(validate_mask(["*"]))
```

## Interview check

**Q: Why page tokens instead of offset/limit?**
> Offsets skip or duplicate items when data changes between pages and get slow on large offsets. An opaque token holding a cursor (last key, plus query hash) is stable and efficient, and being opaque lets the server change its implementation without breaking clients.

**Q: How does a FieldMask update work and why does it matter for compatibility?**
> The mask lists the paths to change; listed paths present in the request are set, listed paths absent are cleared, unlisted fields are untouched. Old clients that do not know new fields cannot accidentally wipe them, which a full replace would do.

**Q: What does an empty update mask mean?**
> By AIP-134 convention, update the fields that are set (non-default) in the request, which cannot clear fields. `*` means replace the whole resource. Document which your API supports.

**Q: When do you use a long-running operation?**
> When the work may exceed a reasonable RPC deadline (seconds to hours). Return an Operation immediately with a name; the client polls or waits, can cancel, and gets the result or a `google.rpc.Status` error. This decouples work duration from connection lifetime and survives client restarts.

**Q: Why should `page_size` be capped and tokens bound to the query?**
> Capping protects the server from unbounded responses (memory, 4 MiB message limit, latency). Binding tokens to the query (filter, order) prevents nonsense combinations; a mismatch returns INVALID_ARGUMENT.
