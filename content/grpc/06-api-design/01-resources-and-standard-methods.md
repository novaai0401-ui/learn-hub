---
title: Resource names and standard methods
description: Google's API Improvement Proposals for gRPC APIs - resource-oriented design, resource names, the standard methods Get, List, Create, Update and Delete, custom methods, and idempotent creation with request_id.
minutes: 16
objectives:
  - Design a resource-oriented gRPC API following AIP-121, AIP-122 and AIP-131 to AIP-135
  - Parse and validate hierarchical resource names
  - Make Create idempotent and choose between standard and custom methods
---

## Explain it like I'm 10

Google publishes API Improvement Proposals (AIPs), a set of rules for designing good gRPC APIs. The main idea is to organise an API around resources, give each one a clear name, and offer a small set of standard methods.

Think of a library catalogue. Each book has a full address like "shelves/fiction/books/42". Every shelf supports the same five actions: look at one book, list books, add a book, update a book, remove a book. Anything special, like "send this book for repair", is a clearly named extra action.

Tiny example: resource name "publishers/penguin/books/42". Methods GetBook, ListBooks, CreateBook, UpdateBook and DeleteBook. A custom method like ArchiveBook. To make CreateBook safe to retry, the client sends a request_id; if the same request_id arrives twice, the server returns the first book instead of making two.

Words to know:
- **AIP**: API Improvement Proposal, Google's API design guidance.
- **Resource-oriented design**: building an API around named things.
- **Resource name**: a path-like unique name such as publishers/penguin/books/42.
- **Standard methods**: Get, List, Create, Update and Delete.
- **Custom method**: an extra, named operation beyond the standard five.
- **request_id**: a client-chosen ID that makes creation idempotent.

## Resource-oriented design (AIP-121)

Model the API as **resources** (nouns) arranged in a hierarchy, manipulated by a small set of **standard methods**,
with **custom methods** only when needed. This is how Google Cloud APIs are designed, and the guidance at
`google.aip.dev` is the de facto style guide for gRPC APIs.

## Resource names (AIP-122)

A resource name is a path of collection ids and resource ids: `publishers/acme/books/1234`. It is a `string name = 1;`
field on the resource and the only identifier clients pass. A full name across services adds the service:
`//library.googleapis.com/publishers/acme/books/1234`.

```protobuf
import "google/api/resource.proto";
import "google/api/field_behavior.proto";
import "google/api/client.proto";
import "google/protobuf/field_mask.proto";
import "google/protobuf/empty.proto";

message Book {
  option (google.api.resource) = {
    type: "library.example.com/Book"
    pattern: "publishers/{publisher}/books/{book}"
  };
  string name = 1 [(google.api.field_behavior) = IDENTIFIER];
  string title = 2 [(google.api.field_behavior) = REQUIRED];
  google.protobuf.Timestamp create_time = 3 [(google.api.field_behavior) = OUTPUT_ONLY];
  string etag = 4;                                    // optimistic concurrency (AIP-154)
}

service LibraryService {
  rpc GetBook(GetBookRequest) returns (Book) {                       // AIP-131
    option (google.api.method_signature) = "name";
  }
  rpc ListBooks(ListBooksRequest) returns (ListBooksResponse);       // AIP-132
  rpc CreateBook(CreateBookRequest) returns (Book);                  // AIP-133
  rpc UpdateBook(UpdateBookRequest) returns (Book);                  // AIP-134
  rpc DeleteBook(DeleteBookRequest) returns (google.protobuf.Empty); // AIP-135
  rpc ArchiveBook(ArchiveBookRequest) returns (Book);                // custom method (AIP-136): POST .../books/*:archive
}

message GetBookRequest { string name = 1 [(google.api.field_behavior) = REQUIRED]; }
message CreateBookRequest {
  string parent = 1;              // "publishers/acme"
  string book_id = 2;             // client-chosen id, optional
  Book book = 3;
  string request_id = 4;          // idempotency key (AIP-155)
}
message UpdateBookRequest {
  Book book = 1;
  google.protobuf.FieldMask update_mask = 2;
}
message DeleteBookRequest { string name = 1; string etag = 2; }
```

Conventions that interviewers probe:

* Requests and responses are **unique per method** (`GetBookRequest`), so they evolve independently.
* `Get` and `Delete` take a `name`; `List` and `Create` take a `parent`.
* `Create` returns the resource; `Delete` returns `Empty` (or the resource if soft delete).
* `field_behavior` annotations (`REQUIRED`, `OUTPUT_ONLY`, `IMMUTABLE`, `IDENTIFIER`) document intent and drive
  client generators and linters (`api-linter`).
* Errors use canonical codes: NOT_FOUND for missing resources, ALREADY_EXISTS for duplicate ids,
  FAILED_PRECONDITION or ABORTED for etag mismatches, INVALID_ARGUMENT for bad input.

```python run
import re

PATTERN = "publishers/{publisher}/books/{book}"

def compile_pattern(pattern):
    regex = re.sub(r"\{(\w+)\}", r"(?P<\1>[a-z0-9][a-z0-9-]{0,62})", pattern)
    return re.compile("^" + regex + "$")

rx = compile_pattern(PATTERN)
for name in ["publishers/acme/books/1234", "publishers/acme/books/", "publishers/ACME/books/1",
             "publishers/acme/authors/9", "publishers/o-reilly/books/learning-grpc"]:
    m = rx.match(name)
    print(f"{name:<42} -> {m.groupdict() if m else 'INVALID_ARGUMENT'}")
```

## Idempotent Create (AIP-155)

Retries of `Create` after a timeout can create duplicates. Two fixes: let the client pick the id (`book_id`), so a
retry gets ALREADY_EXISTS (or the same resource); or accept a client-generated `request_id` (a UUID) and store it
with the result, returning the original result on a replay.

## Exercise: an idempotent CreateBook

Implement `create_book(parent, book_id, title, request_id)` on an in-memory store. Return `("OK", name)` for a new
book; if the same `request_id` was seen before return the original result again (even if the arguments differ,
a real API would reject a mismatched replay; keep it simple); if the name exists under a different request id
return `("ALREADY_EXISTS", name)`; if `title` is empty return `("INVALID_ARGUMENT", "title is required")`.

```python exercise id=create
books, requests = {}, {}

def create_book(parent, book_id, title, request_id):
    # TODO
    return ("?", "")

print(create_book("publishers/acme", "b1", "gRPC", "req-1"))
print(create_book("publishers/acme", "b1", "gRPC", "req-1"))   # retry after a timeout
print(create_book("publishers/acme", "b1", "Other", "req-2"))  # a different client
print(create_book("publishers/acme", "b2", "", "req-3"))
print(sorted(books))
```

```text expect id=create
('OK', 'publishers/acme/books/b1')
('OK', 'publishers/acme/books/b1')
('ALREADY_EXISTS', 'publishers/acme/books/b1')
('INVALID_ARGUMENT', 'title is required')
['publishers/acme/books/b1']
```

```python solution id=create
books, requests = {}, {}

def create_book(parent, book_id, title, request_id):
    if request_id in requests:
        return requests[request_id]
    if not title:
        return ("INVALID_ARGUMENT", "title is required")
    name = f"{parent}/books/{book_id}"
    if name in books:
        return ("ALREADY_EXISTS", name)
    books[name] = {"name": name, "title": title}
    requests[request_id] = ("OK", name)
    return requests[request_id]

print(create_book("publishers/acme", "b1", "gRPC", "req-1"))
print(create_book("publishers/acme", "b1", "gRPC", "req-1"))   # retry after a timeout
print(create_book("publishers/acme", "b1", "Other", "req-2"))  # a different client
print(create_book("publishers/acme", "b2", "", "req-3"))
print(sorted(books))
```

## Interview check

**Q: What is resource-oriented design?**
> Modelling an API as a hierarchy of named resources with a small, uniform set of standard methods (Get, List, Create, Update, Delete) plus rare custom methods. It makes APIs predictable, easy to map to REST via transcoding, and easy to generate clients and policy (IAM per resource) for.

**Q: Why use string resource names instead of numeric ids?**
> Names encode the hierarchy (`publishers/acme/books/1`), so authorization, routing and sharding can work from the name alone; they are stable across services, map directly to REST URLs, and avoid leaking database ids.

**Q: How do you make Create safe to retry?**
> Client-chosen ids (retry yields ALREADY_EXISTS or returns the same resource) or a `request_id` idempotency key stored with the outcome so a replay returns the original response. Without either, a timeout plus retry may create duplicates.

**Q: When is a custom method appropriate?**
> When an operation does not map cleanly onto a standard method: state transitions with side effects (`:archive`, `:cancel`, `:undelete`), batch operations, or computations. Avoid turning every verb into a custom method; prefer updating a field when the change is just state.

**Q: How do you handle concurrent updates?**
> Optimistic concurrency with an `etag` on the resource (AIP-154): clients send the etag they read; the server rejects a mismatched one with ABORTED or FAILED_PRECONDITION, and the client re-reads and retries.
