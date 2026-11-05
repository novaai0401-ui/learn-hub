---
title: gRPC-JSON transcoding with google.api.http
description: Map REST endpoints onto gRPC methods with google.api.http annotations - path templates, body mapping and query parameters - and run them with gRPC-Gateway or Envoy, built as a mini transcoder.
minutes: 17
objectives:
  - Annotate RPCs with google.api.http rules
  - Explain how path variables, body and query parameters map onto request fields
  - Implement a small transcoder and know the production options
---

## Explain it like I'm 10

JSON transcoding lets one gRPC service also offer normal REST endpoints. Annotations in the .proto file say which URL and HTTP method map to which gRPC method, and a gateway translates between them.

Think of a translator standing at the door of a shop where the staff only speak one language. A customer says, in plain English, "GET me book 42". The translator turns it into the staff's language, "GetBook, id 42", and turns the answer back into English.

Tiny example: rpc GetBook(GetBookRequest) returns (Book) { option (google.api.http) = { get: "/v1/{name=publishers/*/books/*}" }; }. A request to GET /v1/publishers/acme/books/42 becomes GetBook with name "publishers/acme/books/42", and the Book reply is sent back as JSON. For a create, body: "book" says the JSON body fills the book field. Extra query parameters fill other fields.

Words to know:
- **Transcoding**: translating between REST/JSON and gRPC.
- **google.api.http annotation**: an option mapping a method to an HTTP route.
- **Path template**: a URL pattern with variables like {id}.
- **Body mapping**: which field the JSON request body fills.
- **Query parameter**: values after ? that fill other fields.
- **gRPC-Gateway / Envoy transcoder**: production tools that do this translation.

## Annotations

```protobuf
import "google/api/annotations.proto";

service LibraryService {
  rpc GetBook(GetBookRequest) returns (Book) {
    option (google.api.http) = { get: "/v1/{name=publishers/*/books/*}" };
  }
  rpc ListBooks(ListBooksRequest) returns (ListBooksResponse) {
    option (google.api.http) = { get: "/v1/{parent=publishers/*}/books" };
  }
  rpc CreateBook(CreateBookRequest) returns (Book) {
    option (google.api.http) = { post: "/v1/{parent=publishers/*}/books" body: "book" };
  }
  rpc UpdateBook(UpdateBookRequest) returns (Book) {
    option (google.api.http) = { patch: "/v1/{book.name=publishers/*/books/*}" body: "book" };
  }
  rpc DeleteBook(DeleteBookRequest) returns (google.protobuf.Empty) {
    option (google.api.http) = { delete: "/v1/{name=publishers/*/books/*}" };
  }
  rpc ArchiveBook(ArchiveBookRequest) returns (Book) {
    option (google.api.http) = { post: "/v1/{name=publishers/*/books/*}:archive" body: "*" };
  }
}
```

Mapping rules (`google/api/http.proto`):

1. **Path variables** bind to request fields: `{name=publishers/*/books/*}` captures that multi-segment path into
   `name`; `{parent}` alone matches one segment; nested field paths like `{book.name=...}` are allowed.
2. **body**: `"*"` maps the whole JSON body onto the request (minus path fields); `"book"` maps it onto that one
   field; no body for GET and DELETE.
3. **Query parameters** fill any remaining fields (`?page_size=10&page_token=abc`), including nested ones
   (`?filter.author=ada`) and repeated ones (`?tags=a&tags=b`).
4. JSON uses the **proto3 JSON mapping**: lowerCamelCase names (`displayName`), int64 as strings, enums as names,
   Timestamps as RFC 3339, and gRPC status codes become HTTP codes (NOT_FOUND to 404, INVALID_ARGUMENT to 400,
   UNAUTHENTICATED to 401, PERMISSION_DENIED to 403, UNAVAILABLE to 503, DEADLINE_EXCEEDED to 504...).

## Production options

* **gRPC-Gateway** (Go): `protoc-gen-grpc-gateway` generates a reverse proxy (`runtime.NewServeMux()` plus
  `RegisterLibraryServiceHandlerFromEndpoint`), and `protoc-gen-openapiv2` generates OpenAPI from the same annotations.
* **Envoy `grpc_json_transcoder`** filter: loads a descriptor set (`buf build -o api.binpb`) and transcodes in the proxy, any backend language.
* **ASP.NET Core gRPC JSON transcoding**, **Cloud Endpoints / API Gateway**, and Connect's protocol as an alternative.

```yaml
- name: envoy.filters.http.grpc_json_transcoder
  typed_config:
    "@type": type.googleapis.com/envoy.extensions.filters.http.grpc_json_transcoder.v3.GrpcJsonTranscoder
    proto_descriptor: /etc/envoy/api.binpb
    services: ["acme.library.v1.LibraryService"]
    print_options: { add_whitespace: false, always_print_primitive_fields: true, preserve_proto_field_names: false }
```

## A mini transcoder

```python run
import re, json

RULES = [
    ("GET", "/v1/{name=publishers/*/books/*}", "GetBook", None),
    ("GET", "/v1/{parent=publishers/*}/books", "ListBooks", None),
    ("POST", "/v1/{parent=publishers/*}/books", "CreateBook", "book"),
    ("POST", "/v1/{name=publishers/*/books/*}:archive", "ArchiveBook", "*"),
]

def compile_template(template):
    def var(m):
        field, pattern = m.group(1), m.group(2) or "*"
        regex = "/".join("[^/]+" if seg == "*" else (".+" if seg == "**" else re.escape(seg)) for seg in pattern.split("/"))
        return f"(?P<{field.replace('.', '__')}>{regex})"
    return re.compile("^" + re.sub(r"\{([\w.]+)(?:=([^}]+))?\}", var, template) + "$")

COMPILED = [(m, compile_template(t), rpc, body) for m, t, rpc, body in RULES]

def camel_to_snake(s): return re.sub(r"(?<!^)(?=[A-Z])", "_", s).lower()

def transcode(method, path, query="", body=""):
    for m, rx, rpc, body_field in COMPILED:
        hit = rx.match(path)
        if m == method and hit:
            req = {k.replace("__", "."): v for k, v in hit.groupdict().items()}
            for pair in filter(None, query.split("&")):
                k, _, v = pair.partition("=")
                req[camel_to_snake(k)] = int(v) if v.isdigit() else v
            if body_field == "*":
                req.update({camel_to_snake(k): v for k, v in json.loads(body or "{}").items()})
            elif body_field:
                req[body_field] = {camel_to_snake(k): v for k, v in json.loads(body).items()}
            return rpc, req
    return "404", {}

print(transcode("GET", "/v1/publishers/acme/books/42"))
print(transcode("GET", "/v1/publishers/acme/books", "pageSize=10&pageToken=abc"))
print(transcode("POST", "/v1/publishers/acme/books", body='{"title": "gRPC", "displayName": "G"}'))
print(transcode("POST", "/v1/publishers/acme/books/42:archive", body='{"reason": "old"}'))
print(transcode("DELETE", "/v1/publishers/acme/books/42"))
```

Real transcoders also validate that path variables do not conflict with body fields, URL-decode values, convert
query strings to the field's type from the descriptor, and support `additional_bindings` for several URLs per RPC.

## Exercise: status to HTTP

Implement `http_status(code_name)` with the mapping used by Google APIs and gRPC-Gateway: OK 200, INVALID_ARGUMENT,
FAILED_PRECONDITION and OUT_OF_RANGE 400, UNAUTHENTICATED 401, PERMISSION_DENIED 403, NOT_FOUND 404, ABORTED and
ALREADY_EXISTS 409, RESOURCE_EXHAUSTED 429, CANCELLED 499, UNIMPLEMENTED 501, UNAVAILABLE 503, DEADLINE_EXCEEDED 504,
and 500 for everything else (UNKNOWN, INTERNAL, DATA_LOSS).

```python exercise id=http
def http_status(code_name):
    # TODO
    return 500

for c in ["OK", "NOT_FOUND", "FAILED_PRECONDITION", "ALREADY_EXISTS", "RESOURCE_EXHAUSTED", "CANCELLED",
          "UNAVAILABLE", "DEADLINE_EXCEEDED", "DATA_LOSS", "UNIMPLEMENTED"]:
    print(c, http_status(c))
```

```text expect id=http
OK 200
NOT_FOUND 404
FAILED_PRECONDITION 400
ALREADY_EXISTS 409
RESOURCE_EXHAUSTED 429
CANCELLED 499
UNAVAILABLE 503
DEADLINE_EXCEEDED 504
DATA_LOSS 500
UNIMPLEMENTED 501
```

```python solution id=http
MAPPING = {"OK": 200, "INVALID_ARGUMENT": 400, "FAILED_PRECONDITION": 400, "OUT_OF_RANGE": 400,
           "UNAUTHENTICATED": 401, "PERMISSION_DENIED": 403, "NOT_FOUND": 404, "ABORTED": 409,
           "ALREADY_EXISTS": 409, "RESOURCE_EXHAUSTED": 429, "CANCELLED": 499, "UNIMPLEMENTED": 501,
           "UNAVAILABLE": 503, "DEADLINE_EXCEEDED": 504}

def http_status(code_name):
    return MAPPING.get(code_name, 500)

for c in ["OK", "NOT_FOUND", "FAILED_PRECONDITION", "ALREADY_EXISTS", "RESOURCE_EXHAUSTED", "CANCELLED",
          "UNAVAILABLE", "DEADLINE_EXCEEDED", "DATA_LOSS", "UNIMPLEMENTED"]:
    print(c, http_status(c))
```

## Exercise: add a PATCH rule

Add a rule so `PATCH /v1/publishers/acme/books/42?updateMask=title` with body `{"title": "New"}` transcodes to
`UpdateBook` with `book` = the body plus `name` taken from the path (the template is
`/v1/{book.name=publishers/*/books/*}` with `body: "book"`). Print the result.

```python exercise id=patch
import re, json

def compile_template(template):
    def var(m):
        field, pattern = m.group(1), m.group(2) or "*"
        regex = "/".join("[^/]+" if seg == "*" else re.escape(seg) for seg in pattern.split("/"))
        return f"(?P<{field.replace('.', '__')}>{regex})"
    return re.compile("^" + re.sub(r"\{([\w.]+)(?:=([^}]+))?\}", var, template) + "$")

def camel_to_snake(s): return re.sub(r"(?<!^)(?=[A-Z])", "_", s).lower()

def transcode_patch(path, query, body):
    rx = compile_template("/v1/{book.name=publishers/*/books/*}")
    hit = rx.match(path)
    req = {}
    # TODO: body -> req["book"]; path var book.name -> req["book"]["name"]; query -> fields
    return "UpdateBook", req

print(transcode_patch("/v1/publishers/acme/books/42", "updateMask=title", '{"title": "New"}'))
```

```text expect id=patch
('UpdateBook', {'book': {'title': 'New', 'name': 'publishers/acme/books/42'}, 'update_mask': 'title'})
```

```python solution id=patch
import re, json

def compile_template(template):
    def var(m):
        field, pattern = m.group(1), m.group(2) or "*"
        regex = "/".join("[^/]+" if seg == "*" else re.escape(seg) for seg in pattern.split("/"))
        return f"(?P<{field.replace('.', '__')}>{regex})"
    return re.compile("^" + re.sub(r"\{([\w.]+)(?:=([^}]+))?\}", var, template) + "$")

def camel_to_snake(s): return re.sub(r"(?<!^)(?=[A-Z])", "_", s).lower()

def transcode_patch(path, query, body):
    rx = compile_template("/v1/{book.name=publishers/*/books/*}")
    hit = rx.match(path)
    req = {"book": {camel_to_snake(k): v for k, v in json.loads(body).items()}}
    for key, value in hit.groupdict().items():
        parts = key.split("__")
        target = req
        for p in parts[:-1]:
            target = target.setdefault(p, {})
        target[parts[-1]] = value
    for pair in filter(None, query.split("&")):
        k, _, v = pair.partition("=")
        req[camel_to_snake(k)] = v
    return "UpdateBook", req

print(transcode_patch("/v1/publishers/acme/books/42", "updateMask=title", '{"title": "New"}'))
```

## Interview check

**Q: What is gRPC-JSON transcoding?**
> Exposing gRPC methods as REST/JSON endpoints by mapping HTTP verbs and URL templates onto RPCs with `google.api.http` annotations. A gateway (gRPC-Gateway, Envoy's transcoder, ASP.NET) converts JSON and URL parts into the protobuf request and the response and status back into JSON and HTTP codes.

**Q: How do URL, body and query parameters map to the request message?**
> Path variables bind to the named fields; `body` maps the JSON body to one field or (`*`) to the whole request; remaining fields come from query parameters. The JSON uses the proto3 JSON mapping (lowerCamelCase, int64 as strings).

**Q: gRPC-Gateway vs Envoy transcoding?**
> gRPC-Gateway is generated Go code, a separate process or in-process mux you can customize, and it also generates OpenAPI. Envoy's filter needs only a descriptor set and works for any backend language at the proxy layer, but customization is limited to its options.

**Q: What is lost when you transcode?**
> Client and bidi streaming (server streaming becomes a chunked JSON array or newline-delimited stream depending on the gateway), the efficiency of protobuf, rich error details unless the gateway maps them, and some type fidelity (int64 as strings). Trailers become headers or are dropped.

**Q: How do you map gRPC status codes to HTTP?**
> Using the standard table from `google/rpc/code.proto`: INVALID_ARGUMENT, FAILED_PRECONDITION and OUT_OF_RANGE to 400, UNAUTHENTICATED 401, PERMISSION_DENIED 403, NOT_FOUND 404, ABORTED and ALREADY_EXISTS 409, RESOURCE_EXHAUSTED 429, CANCELLED 499, UNIMPLEMENTED 501, UNAVAILABLE 503, DEADLINE_EXCEEDED 504, others 500.
