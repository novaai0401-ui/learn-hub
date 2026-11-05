---
title: Packages, imports and code generation
description: Packages and versioned package names, imports and import public, language options, protoc and grpcio-tools, buf generate, and what the generated code contains.
minutes: 15
objectives:
  - Lay out a versioned proto repository with packages that match directories
  - Generate Python, Go, Java and TypeScript code with protoc, grpcio-tools and buf
  - Explain how fully qualified names are resolved
---

## Explain it like I'm 10

Real projects have many .proto files. Packages give names a home so they do not clash, imports let one file use types from another, and code generation turns the .proto files into real code for each language.

Think of a big school. Two pupils called Sam are told apart as "Sam in class 4A" and "Sam in class 5B" (packages). A teacher can borrow a worksheet from another class (import). A photocopier turns one master worksheet into copies in several languages (code generation).

Tiny example: package shop.orders.v1; gives the full name shop.orders.v1.Order. import "shop/common/v1/money.proto"; lets you use Money. Running protoc or buf generate creates Python, Go or Java files with classes for each message and stubs for each service.

Putting a version like v1 in the package name makes future changes easier.

Words to know:
- **Package**: a namespace for proto names.
- **Import**: using definitions from another .proto file.
- **import public**: re-exports an import to files that import you.
- **Language options**: settings like go_package that control generated code.
- **protoc**: the official protobuf compiler.
- **grpcio-tools**: the Python package that runs protoc for gRPC.
- **buf generate**: a modern tool that runs code generation from a config file.

## Packages and layout

```text
proto/
  acme/
    orders/v1/orders.proto        package acme.orders.v1;
    orders/v1/order_service.proto
    common/v1/money.proto         package acme.common.v1;
buf.yaml
buf.gen.yaml
```

* Put a **major version in the package** (`acme.orders.v1`). A breaking change becomes `v2` side by side, never an
  in-place edit. Directory = package is a buf lint rule (`PACKAGE_DIRECTORY_MATCH`).
* The package prefixes every name: the service is `acme.orders.v1.OrderService`, and its method path is
  `/acme.orders.v1.OrderService/CreateOrder`. Renaming a package is therefore a **breaking change** for gRPC even
  though message bytes do not change.

## Imports and name resolution

```protobuf
syntax = "proto3";
package acme.orders.v1;

import "acme/common/v1/money.proto";       // path relative to an include root (-I / buf module root)
import "google/protobuf/timestamp.proto";

option go_package = "github.com/acme/apis/gen/go/acme/orders/v1;ordersv1";
option java_package = "com.acme.orders.v1";
option java_multiple_files = true;          // proto2/proto3 only; removed in edition 2024 (use a feature)
option csharp_namespace = "Acme.Orders.V1";

message Order {
  string name = 1;
  acme.common.v1.Money total = 2;           // fully qualified
  google.protobuf.Timestamp create_time = 3;
}
```

Relative names resolve C++-style from the innermost scope outwards: inside `acme.orders.v1`, `common.v1.Money`
is tried as `acme.orders.v1.common.v1.Money`, then `acme.orders.common.v1.Money`, and so on. A leading dot
(`.acme.common.v1.Money`) means fully qualified. `import public` re-exports a dependency, used when moving a
file without breaking its importers.

```python run
def resolve(name, scope, known):
    if name.startswith("."):
        return name[1:] if name[1:] in known else None
    parts = scope.split(".")
    for i in range(len(parts), -1, -1):
        candidate = ".".join(parts[:i] + [name]) if i else name
        if candidate in known:
            return candidate
    return None

known = {"acme.common.v1.Money", "acme.orders.v1.Order", "google.protobuf.Timestamp"}
for n in ["Order", "common.v1.Money", "google.protobuf.Timestamp", ".acme.common.v1.Money", "Money"]:
    print(f"{n:<28} -> {resolve(n, 'acme.orders.v1', known)}")
```

## Generating code

```bash
# Python: grpcio-tools bundles protoc
python -m pip install grpcio grpcio-tools
python -m grpc_tools.protoc -I proto \
  --python_out=gen --pyi_out=gen --grpc_python_out=gen \
  proto/acme/orders/v1/order_service.proto
# -> order_service_pb2.py (messages), order_service_pb2.pyi (types), order_service_pb2_grpc.py (stub + servicer)

# Go
go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
protoc -I proto --go_out=gen/go --go_opt=paths=source_relative \
  --go-grpc_out=gen/go --go-grpc_opt=paths=source_relative proto/acme/orders/v1/*.proto
```

With buf, one config replaces long protoc invocations:

```yaml
# buf.gen.yaml
version: v2
managed:
  enabled: true
  override:
    - file_option: go_package_prefix
      value: github.com/acme/apis/gen/go
plugins:
  - remote: buf.build/protocolbuffers/go
    out: gen/go
    opt: paths=source_relative
  - remote: buf.build/grpc/go
    out: gen/go
    opt: paths=source_relative
  - remote: buf.build/protocolbuffers/python
    out: gen/python
  - remote: buf.build/grpc/python
    out: gen/python
  - remote: buf.build/bufbuild/es       # TypeScript messages (protobuf-es)
    out: gen/ts
```

```bash
buf generate          # runs every plugin
```

For Node, `@grpc/grpc-js` can also load `.proto` files **at runtime** with `@grpc/proto-loader` (no codegen step),
or use generated code from `ts-proto` or protobuf-es with Connect. Java usually uses the `protobuf-maven-plugin`
or the Gradle `com.google.protobuf` plugin with the `protoc-gen-grpc-java` plugin.

What is generated: message classes (fields, builders in Java, `SerializeToString`/`ParseFromString` in Python),
a **descriptor** (the schema embedded as a serialized `FileDescriptorProto`, used for reflection and JSON),
a client **stub** class per service, and a server **base class / interface** (`OrderServiceServicer` in Python,
`OrderServiceServer` in Go with `UnimplementedOrderServiceServer` to embed for forward compatibility).

## Exercise: method paths for a file

Given a package and a dict of `service -> [methods]`, return all method paths sorted.

```python exercise id=paths
def all_paths(package, services):
    # TODO
    return []

for p in all_paths("acme.orders.v1", {"OrderService": ["GetOrder", "CreateOrder"], "AdminService": ["Purge"]}):
    print(p)
```

```text expect id=paths
/acme.orders.v1.AdminService/Purge
/acme.orders.v1.OrderService/CreateOrder
/acme.orders.v1.OrderService/GetOrder
```

```python solution id=paths
def all_paths(package, services):
    return sorted(f"/{package}.{svc}/{m}" for svc, methods in services.items() for m in methods)

for p in all_paths("acme.orders.v1", {"OrderService": ["GetOrder", "CreateOrder"], "AdminService": ["Purge"]}):
    print(p)
```

## Interview check

**Q: Why put the version in the package name?**
> It makes breaking changes explicit: `v2` is a new package with new method paths that can be served alongside `v1` while clients migrate. Without it you are tempted into in-place breaking edits.

**Q: Is renaming a package or service breaking?**
> For gRPC yes: the method path `/pkg.Service/Method` changes, so old clients get UNIMPLEMENTED. For `Any` type URLs and JSON with `@type` too. Message bytes themselves are unaffected.

**Q: What does `go_package` do and why does buf managed mode exist?**
> It sets the Go import path and package name of generated code. Every language has such options, and hard-coding them in shared protos couples the API to one repo layout; buf managed mode injects them at generation time instead.

**Q: What does the generated Python gRPC code contain?**
> `_pb2.py` with message classes and the embedded descriptor, optional `.pyi` type stubs, and `_pb2_grpc.py` with the `XStub` client class, the `XServicer` base class, and `add_XServicer_to_server`.

**Q: Why embed `UnimplementedXServer` in Go servers?**
> So adding a new RPC to the proto does not break compilation of existing servers: the embedded struct provides methods returning UNIMPLEMENTED. protoc-gen-go-grpc requires it by default (`require_unimplemented_servers`).
