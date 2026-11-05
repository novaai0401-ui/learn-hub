---
title: A tiny .proto parser
description: Tokenize and parse a proto3 subset (package, enums, messages, oneof, maps, reserved, services with streaming) into a schema dictionary, and see what protoc's descriptors hold.
minutes: 15
objectives:
  - Describe what protoc does with a .proto file (parse, link, emit descriptors, run plugins)
  - Use a small recursive-descent parser to turn a .proto into a schema
  - Validate a schema the way protoc does (duplicate numbers, reserved conflicts, the 19000-19999 range)
---

## Explain it like I'm 10

To really understand protobuf, this lesson builds a small parser that reads a .proto file and turns it into a data structure describing the schema. That is a simplified version of what the real compiler, protoc, does first.

Think of reading a recipe aloud to a robot. First you split the text into words and symbols (tokens). Then you work out the structure: "this is the ingredients list, this is step 3". Finally you check for mistakes, like two steps with the same number.

Tiny example: the text message Pet { string name = 1; } becomes tokens message, Pet, {, string, name, =, 1, ;, }. The parser turns that into {"Pet": {"fields": [{"name": "name", "type": "string", "number": 1}]}}. A validator then complains if two fields share number 1.

Real protoc produces "descriptors", a standard description of every message and service.

Words to know:
- **Parser**: a program that reads text and builds a structure from it.
- **Tokenize**: split text into words and symbols.
- **Schema**: the description of messages, fields and services.
- **Descriptor**: protoc's standard data structure for a schema.
- **reserved**: field numbers or names that may not be reused.
- **Validation**: checking the schema for errors like duplicate numbers.

## What protoc actually does

1. **Parse** each `.proto` into a `FileDescriptorProto` (itself a protobuf message, defined in
   `google/protobuf/descriptor.proto`).
2. **Link**: resolve imports and type names, check field numbers, reserved ranges, enum zero values.
3. **Emit** a `CodeGeneratorRequest` (all descriptors) to each plugin (`protoc-gen-go`, `grpc_python_plugin`...)
   over stdin; the plugin answers with a `CodeGeneratorResponse` listing files to write.

That plugin protocol is why anyone can write a generator, and why buf can run the same plugins remotely. The
descriptor is also what gets embedded in generated code and served by **server reflection**.

## A parser in ~100 lines

The setup of this lesson defines `parse_proto(text)` (a proto3 subset: package, imports and options skipped,
enums, top-level messages with `optional`, `repeated`, `map<,>`, `oneof`, `reserved`, and services with `stream`).
It is a tokenizer plus a recursive-descent loop. Its real limitations compared with protoc: no nested message
declarations, no extensions, no editions features, no name resolution across files.

```python run
SRC = '''
syntax = "proto3";
package acme.orders.v1;
import "google/protobuf/timestamp.proto";

enum OrderStatus {
  ORDER_STATUS_UNSPECIFIED = 0;
  ORDER_STATUS_PENDING = 1;
  ORDER_STATUS_SHIPPED = 2;
}

message LineItem {
  string sku = 1;
  int32 quantity = 2;
}

message Order {
  string name = 1;                  // "orders/123"
  repeated LineItem items = 2;
  OrderStatus status = 3;
  map<string, string> labels = 4;
  optional int64 discount_cents = 5;
  oneof payment {
    string card_token = 6;
    string iban = 7;
  }
  reserved 8, 9;
  reserved "legacy_total";
}

message GetOrderRequest { string name = 1; }

service OrderService {
  rpc GetOrder(GetOrderRequest) returns (Order);
  rpc WatchOrders(GetOrderRequest) returns (stream Order);
  rpc UploadItems(stream LineItem) returns (Order);
  rpc Chat(stream LineItem) returns (stream LineItem);
}
'''
schema = parse_proto(SRC)
print("package:", schema["package"])
print("enums  :", schema["enums"])
for f in schema["messages"]["Order"]["fields"]:
    print(f"  {f['number']:>2} {str(f['label'] or ''):<9} {str(f['type']):<28} {f['name']:<15} oneof={f['oneof']}")
print("reserved:", schema["messages"]["Order"]["reserved"])
for name, rpc in schema["services"]["OrderService"].items():
    kind = {(False, False): "unary", (False, True): "server streaming", (True, False): "client streaming", (True, True): "bidi"}
    print(f"  rpc {name:<12} {kind[(rpc['client_streaming'], rpc['server_streaming'])]}")
```

## Validation like protoc

protoc rejects: duplicate field numbers, numbers in `reserved`, names in `reserved`, numbers outside
1..536870911, and 19000-19999. A proto3 enum must have its first value equal to 0.

## Exercise: lint a schema

Write `check(schema)` returning a sorted list of error strings in the form `"<Message>.<field>: <problem>"` for:
`"duplicate number N"` (report on the later field), `"reserved number N"`, `"reserved name"`,
`"number N in implementation range"` (19000-19999). Also `"<Enum>: first value must be 0"` for enums.

```python exercise id=lint
BAD = '''
syntax = "proto3";
enum Kind { KIND_A = 1; KIND_B = 2; }
message User {
  string id = 1;
  string email = 2;
  string phone = 2;
  int32 age = 4;
  string nickname = 19500;
  string legacy = 7;
  reserved 4, 5;
  reserved "legacy";
}
'''

def check(schema):
    errors = []
    # TODO
    return sorted(errors)

for e in check(parse_proto(BAD)):
    print(e)
```

```text expect id=lint
Kind: first value must be 0
User.age: reserved number 4
User.legacy: reserved name
User.nickname: number 19500 in implementation range
User.phone: duplicate number 2
```

```python solution id=lint
BAD = '''
syntax = "proto3";
enum Kind { KIND_A = 1; KIND_B = 2; }
message User {
  string id = 1;
  string email = 2;
  string phone = 2;
  int32 age = 4;
  string nickname = 19500;
  string legacy = 7;
  reserved 4, 5;
  reserved "legacy";
}
'''

def check(schema):
    errors = []
    for ename, values in schema["enums"].items():
        if not values or list(values.values())[0] != 0:
            errors.append(f"{ename}: first value must be 0")
    for mname, msg in schema["messages"].items():
        seen = set()
        reserved_nums = {r for r in msg["reserved"] if isinstance(r, int)}
        reserved_names = {r for r in msg["reserved"] if isinstance(r, str)}
        for f in msg["fields"]:
            n, where = f["number"], f"{mname}.{f['name']}"
            if n in seen:
                errors.append(f"{where}: duplicate number {n}")
            seen.add(n)
            if n in reserved_nums:
                errors.append(f"{where}: reserved number {n}")
            if f["name"] in reserved_names:
                errors.append(f"{where}: reserved name")
            if 19000 <= n <= 19999:
                errors.append(f"{where}: number {n} in implementation range")
    return sorted(errors)

for e in check(parse_proto(BAD)):
    print(e)
```

## Production equivalent

```bash
protoc -I proto --descriptor_set_out=api.binpb --include_imports proto/acme/orders/v1/*.proto
buf build -o api.binpb          # same FileDescriptorSet, used by grpcurl, Envoy transcoding and breaking checks
buf lint                        # style and correctness rules (module 5)
```

## Interview check

**Q: What is a FileDescriptorProto and who uses it?**
> The parsed, linked schema of one `.proto` file, itself a protobuf message. Generated code embeds it; reflection serves it; dynamic tools (grpcurl, Envoy's gRPC-JSON transcoder, `buf breaking`) load descriptor sets to understand messages without generated code.

**Q: How does a protoc plugin work?**
> protoc runs `protoc-gen-<name>` as a subprocess, writes a serialized `CodeGeneratorRequest` (file descriptors plus parameters) to its stdin, and reads a `CodeGeneratorResponse` of files from its stdout. Any language can implement a generator this way.

**Q: Why are 19000-19999 forbidden?**
> They are reserved for the protobuf implementation's internal use. protoc rejects them.

**Q: What does `reserved` protect against?**
> Someone later reusing a deleted field's number or name. Reusing a number would make old data or old clients misinterpret bytes; reusing a name breaks JSON and text-format compatibility. With `reserved`, protoc refuses the reuse.

**Q: Can you decode a protobuf message without generated code?**
> Yes, with a descriptor: dynamic messages (`google.protobuf.message_factory` in Python, `dynamicpb` in Go, `DynamicMessage` in Java). Without any schema you can only do a raw decode of numbers and wire types.

```python setup
# --- tiny .proto parser + protobuf codec (stdlib only; proto3 subset) ---
import re, struct
def _enc_varint(n):
    if n < 0: n += 1 << 64
    out = bytearray()
    while True:
        b, n = n & 0x7F, n >> 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)
def _dec_varint(buf, i):
    r = s = 0
    while True:
        b = buf[i]; i += 1; r |= (b & 0x7F) << s; s += 7
        if not b & 0x80: return r, i
SCALAR_WT = {"int32": 0, "int64": 0, "uint32": 0, "uint64": 0, "sint32": 0, "sint64": 0, "bool": 0,
             "fixed64": 1, "sfixed64": 1, "double": 1, "string": 2, "bytes": 2, "fixed32": 5, "sfixed32": 5, "float": 5}
DEFAULTS = {"string": "", "bytes": b"", "bool": False, "double": 0.0, "float": 0.0}
def parse_proto(text):
    text = re.sub(r"//[^\n]*", "", text)
    toks = re.findall(r'"[^"]*"|[A-Za-z_][\w.]*|-?\d+|[{}=;<>,()\[\]]', text)
    schema = {"package": "", "messages": {}, "enums": {}, "services": {}}
    i = 0
    def expect(t):
        nonlocal i
        if toks[i] != t: raise SyntaxError(f"expected {t!r} got {toks[i]!r} at token {i}")
        i += 1
    while i < len(toks):
        t = toks[i]
        if t in ("syntax", "edition"):
            i += 3; expect(";")
        elif t == "package":
            schema["package"] = toks[i + 1]; i += 2; expect(";")
        elif t in ("import", "option"):
            while toks[i] != ";": i += 1
            i += 1
        elif t == "enum":
            name = toks[i + 1]; i += 2; expect("{"); values = {}
            while toks[i] != "}":
                if toks[i] in ("option", "reserved"):
                    while toks[i] != ";": i += 1
                    i += 1; continue
                values[toks[i]] = int(toks[i + 2]); i += 3; expect(";")
            i += 1; schema["enums"][name] = values
        elif t == "message":
            name = toks[i + 1]; i += 2; expect("{")
            msg = {"fields": [], "reserved": []}; oneof = None
            while True:
                t = toks[i]
                if t == "}":
                    i += 1
                    if oneof is None: break
                    oneof = None; continue
                if t == "oneof":
                    oneof = toks[i + 1]; i += 2; expect("{"); continue
                if t == "reserved":
                    i += 1
                    while toks[i] != ";":
                        if toks[i] != ",": msg["reserved"].append(toks[i].strip('"') if toks[i].startswith('"') else int(toks[i]))
                        i += 1
                    i += 1; continue
                label = None
                if t in ("optional", "repeated"):
                    label = t; i += 1
                if toks[i] == "map":
                    ktype, vtype = toks[i + 2], toks[i + 4]; i += 6
                    ftype, label = ("map", ktype, vtype), "map"
                else:
                    ftype = toks[i]; i += 1
                fname = toks[i]; i += 1; expect("="); num = int(toks[i]); i += 1
                if toks[i] == "[":
                    while toks[i] != "]": i += 1
                    i += 1
                expect(";")
                msg["fields"].append({"name": fname, "number": num, "type": ftype, "label": label, "oneof": oneof})
            schema["messages"][name] = msg
        elif t == "service":
            name = toks[i + 1]; i += 2; expect("{"); rpcs = {}
            while toks[i] != "}":
                expect("rpc"); rname = toks[i]; i += 1; expect("(")
                cs = toks[i] == "stream"; i += cs; req = toks[i]; i += 1; expect(")"); expect("returns"); expect("(")
                ss = toks[i] == "stream"; i += ss; resp = toks[i]; i += 1; expect(")")
                if toks[i] == "{":
                    depth = 0
                    while True:
                        depth += toks[i] == "{"; depth -= toks[i] == "}"; i += 1
                        if depth == 0: break
                else: expect(";")
                rpcs[rname] = {"request": req, "response": resp, "client_streaming": cs, "server_streaming": ss}
            i += 1; schema["services"][name] = rpcs
        else:
            raise SyntaxError(f"unexpected token {t!r}")
    return schema
def _scalar_bytes(ftype, v):
    if ftype in ("sint32", "sint64"): return _enc_varint((v << 1) ^ (v >> 63))
    if ftype == "bool": return _enc_varint(1 if v else 0)
    if ftype in ("int32", "int64", "uint32", "uint64"): return _enc_varint(v)
    if ftype == "double": return struct.pack("<d", v)
    if ftype == "float": return struct.pack("<f", v)
    if ftype == "fixed32": return struct.pack("<I", v)
    if ftype == "sfixed32": return struct.pack("<i", v)
    if ftype == "fixed64": return struct.pack("<Q", v)
    if ftype == "sfixed64": return struct.pack("<q", v)
    if ftype == "string": v = v.encode()
    return _enc_varint(len(v)) + v
def encode(schema, mname, value):
    out = b""
    for f in sorted(schema["messages"][mname]["fields"], key=lambda f: f["number"]):
        if f["name"] not in value: continue
        v, t, num = value[f["name"]], f["type"], f["number"]
        if f["label"] == "map":
            entry_fields = [{"name": "key", "number": 1, "type": t[1], "label": None, "oneof": None},
                            {"name": "value", "number": 2, "type": t[2], "label": None, "oneof": None}]
            schema["messages"]["__entry"] = {"fields": entry_fields, "reserved": []}
            for k in v:
                e = encode(schema, "__entry", {"key": k, "value": v[k]}) if True else b""
                out += _enc_varint(num << 3 | 2) + _enc_varint(len(e)) + e
            continue
        items = v if f["label"] == "repeated" else [v]
        if f["label"] == "repeated" and (t in SCALAR_WT and SCALAR_WT[t] != 2 or t in schema["enums"]):
            if not v: continue
            body = b"".join(_scalar_bytes(t, x) if t in SCALAR_WT else _enc_varint(_enum_num(schema, t, x)) for x in v)
            out += _enc_varint(num << 3 | 2) + _enc_varint(len(body)) + body
            continue
        explicit = f["label"] in ("optional", "repeated") or f["oneof"] is not None or t in schema["messages"]
        for x in items:
            if t in schema["enums"]:
                n = _enum_num(schema, t, x)
                if n == 0 and not explicit: continue
                out += _enc_varint(num << 3) + _enc_varint(n)
            elif t in schema["messages"]:
                body = encode(schema, t, x)
                out += _enc_varint(num << 3 | 2) + _enc_varint(len(body)) + body
            else:
                if not explicit and x == DEFAULTS.get(t, 0): continue
                out += _enc_varint(num << 3 | SCALAR_WT[t]) + _scalar_bytes(t, x)
    return out
def _enum_num(schema, t, x): return schema["enums"][t][x] if isinstance(x, str) else x
def _read_scalar(t, wt, raw):
    if t == "sint32": raw &= 0xFFFFFFFF
    if t in ("sint32", "sint64"): return (raw >> 1) ^ -(raw & 1)
    if t == "bool": return bool(raw)
    if t in ("int32", "int64"):
        raw &= (1 << 64) - 1
        if raw >= 1 << 63: raw -= 1 << 64
        if t == "int32":
            raw &= 0xFFFFFFFF
            if raw >= 1 << 31: raw -= 1 << 32
        return raw
    if t == "uint32": return raw & 0xFFFFFFFF
    if t == "uint64": return raw
    fmt = {"double": "<d", "float": "<f", "fixed32": "<I", "sfixed32": "<i", "fixed64": "<Q", "sfixed64": "<q"}
    if t in fmt: return struct.unpack(fmt[t], raw)[0]
    if t == "string": return raw.decode("utf-8")
    return bytes(raw)
def decode(schema, mname, buf):
    fields = {f["number"]: f for f in schema["messages"][mname]["fields"]}
    out, unknown, i = {}, [], 0
    while i < len(buf):
        k, i = _dec_varint(buf, i); num, wt = k >> 3, k & 7
        if wt == 0: raw, i = _dec_varint(buf, i)
        elif wt == 1: raw, i = buf[i:i + 8], i + 8
        elif wt == 5: raw, i = buf[i:i + 4], i + 4
        elif wt == 2:
            n, i = _dec_varint(buf, i); raw, i = buf[i:i + n], i + n
        else: raise ValueError("bad wire type %d" % wt)
        f = fields.get(num)
        t = f["type"] if f else None
        if f is not None:
            want = 2 if (f["label"] == "map" or t in schema["messages"]) else (0 if t in schema["enums"] else SCALAR_WT[t])
            if wt != want and not (wt == 2 and f["label"] == "repeated" and want != 2):
                f = None                       # wire-type mismatch: real parsers treat it as an unknown field
        if f is None: unknown.append((num, wt)); continue
        if f["label"] == "map":
            schema["messages"]["__entry"] = {"fields": [{"name": "key", "number": 1, "type": t[1], "label": None, "oneof": None},
                                                         {"name": "value", "number": 2, "type": t[2], "label": None, "oneof": None}], "reserved": []}
            e = decode(schema, "__entry", raw)
            out.setdefault(f["name"], {})[e.get("key", DEFAULTS.get(t[1], 0))] = e.get("value", DEFAULTS.get(t[2], 0))
            continue
        if t in schema["messages"]: val = decode(schema, t, raw); vals = [val]
        elif t in schema["enums"] or SCALAR_WT.get(t) == 0:
            if wt == 2:
                vals, j = [], 0
                while j < len(raw):
                    x, j = _dec_varint(raw, j); vals.append(x)
            else: vals = [raw]
            if t in schema["enums"]:
                names = {v: k for k, v in schema["enums"][t].items()}
                vals = [names.get(x, x) for x in vals]
            else: vals = [_read_scalar(t, 0, x) for x in vals]
        else: vals = [_read_scalar(t, wt, raw)]
        if f["label"] == "repeated": out.setdefault(f["name"], []).extend(vals)
        else:
            if f["oneof"]:
                for other in fields.values():
                    if other["oneof"] == f["oneof"]: out.pop(other["name"], None)
            out[f["name"]] = vals[-1]
    if unknown: out["_unknown"] = unknown
    return out
```
