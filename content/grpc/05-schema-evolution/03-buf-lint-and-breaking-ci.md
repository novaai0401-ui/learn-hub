---
title: buf lint, breaking-change detection and CI
description: Configure buf v2 for linting, formatting, breaking-change checks against main, the Buf Schema Registry, and a CI pipeline that blocks incompatible schema changes.
minutes: 15
objectives:
  - Write buf.yaml with lint and breaking rules
  - Run buf lint, buf format and buf breaking locally and in CI
  - Implement a few lint rules to understand what they enforce
---

## Explain it like I'm 10

buf is a popular tool for working with .proto files. It checks style (lint), formats files, and compares your changes against the main branch to catch breaking changes before they are merged.

Think of a teacher who marks homework against two lists: a style guide ("use full sentences") and a "do not change past answers" rule. If you rewrite an answer that someone else already relies on, the teacher stops it before it goes on the wall.

Tiny example: buf.yaml says version: v2, lint uses STANDARD rules, breaking uses FILE rules. Running buf lint warns that a field should be snake_case. Running buf breaking --against main fails because field 3 changed type. In CI, that failure blocks the pull request.

The Buf Schema Registry stores and shares schemas between teams.

Words to know:
- **buf**: a command-line tool for protobuf linting, formatting, breaking checks and code generation.
- **Lint**: checking for style and best-practice problems.
- **buf.yaml**: buf's configuration file.
- **Breaking check**: comparing against an earlier version to find incompatible changes.
- **CI pipeline**: automated checks that run on every change.
- **Buf Schema Registry (BSR)**: a hosted store for proto schemas.

## buf.yaml (v2)

```yaml
# buf.yaml at the repository root
version: v2
modules:
  - path: proto
    name: buf.build/acme/apis        # optional: push to the Buf Schema Registry (BSR)
deps:
  - buf.build/googleapis/googleapis  # google/api/annotations.proto, google/rpc/status.proto...
lint:
  use:
    - STANDARD                       # the default rule set (formerly DEFAULT)
  except:
    - RPC_REQUEST_STANDARD_NAME      # example of opting out of one rule
breaking:
  use:
    - FILE                           # strictest: wire + JSON + generated source compatibility
```

```bash
buf dep update                       # resolve deps into buf.lock
buf lint                             # style and correctness rules
buf format -w                        # canonical formatting, like gofmt
buf breaking --against '.git#branch=main'                    # compare with main
buf breaking --against 'buf.build/acme/apis'                 # or with the latest BSR version
buf push                             # publish the module to the BSR
```

Some STANDARD lint rules: `PACKAGE_DIRECTORY_MATCH`, `PACKAGE_VERSION_SUFFIX` (package ends in `v1`, `v1beta1`...),
`ENUM_ZERO_VALUE_SUFFIX` (`_UNSPECIFIED`), `ENUM_VALUE_PREFIX`, `FIELD_LOWER_SNAKE_CASE`, `SERVICE_SUFFIX`
(`...Service`), `RPC_REQUEST_STANDARD_NAME` / `RPC_RESPONSE_STANDARD_NAME` (`GetUserRequest` / `GetUserResponse`),
and `RPC_REQUEST_RESPONSE_UNIQUE` (no sharing one message across RPCs, so each can evolve independently).

A lint rule is just a check over the parsed descriptors. Here is `PACKAGE_VERSION_SUFFIX`:

```python run
import re

def package_version_suffix(pkg):
    last = pkg.split(".")[-1]
    return bool(re.fullmatch(r"v\d+((alpha|beta)\d*)?|v\d+test.*", last))

for pkg in ["acme.orders.v1", "acme.orders.v1beta1", "acme.orders.v2alpha", "acme.orders", "acme.v1.orders"]:
    print(f"{pkg:<22} {'ok' if package_version_suffix(pkg) else 'PACKAGE_VERSION_SUFFIX violation'}")
```

Breaking categories, from strictest to loosest: `FILE`, `PACKAGE` (allows moving types between files in a
package), `WIRE_JSON` (only wire and JSON compatibility), `WIRE` (only binary wire compatibility). `FILE` is the
default when `breaking.use` is omitted, and buf calls `WIRE_JSON` the recommended minimum. Two subtleties
interviewers like: under `WIRE_JSON` a field rename **breaks** (JSON uses the name), and so does int32 to int64
(the JSON mapping writes int64 as a string but int32 as a number), whereas int32 to uint32 passes `WIRE_JSON`
(both are JSON numbers) and is only flagged by `PACKAGE`/`FILE`, which require the identical type.

## Exercise: which category catches it?

`BREAKS_FROM` records the **loosest** category that flags each change (every stricter category flags it too).
Write `verdict(change, category)` returning `"break"` or `"ok"`, and print the row for each change across
`WIRE`, `WIRE_JSON`, `PACKAGE`, `FILE`.

```python exercise id=categories
ORDER = ["WIRE", "WIRE_JSON", "PACKAGE", "FILE"]          # loosest to strictest
BREAKS_FROM = {
    "delete_field_unreserved": "WIRE",
    "rename_field": "WIRE_JSON",
    "int32_to_int64": "WIRE_JSON",
    "int32_to_uint32": "PACKAGE",
    "move_message_to_other_file": "FILE",
}
def verdict(change, category):
    # TODO: "break" if category is at least as strict as BREAKS_FROM[change]
    return "?"

for change in BREAKS_FROM:
    print(f"{change:<28}", [verdict(change, c) for c in ORDER])
```

```text expect id=categories
delete_field_unreserved      ['break', 'break', 'break', 'break']
rename_field                 ['ok', 'break', 'break', 'break']
int32_to_int64               ['ok', 'break', 'break', 'break']
int32_to_uint32              ['ok', 'ok', 'break', 'break']
move_message_to_other_file   ['ok', 'ok', 'ok', 'break']
```

```python solution id=categories
ORDER = ["WIRE", "WIRE_JSON", "PACKAGE", "FILE"]          # loosest to strictest
BREAKS_FROM = {
    "delete_field_unreserved": "WIRE",
    "rename_field": "WIRE_JSON",
    "int32_to_int64": "WIRE_JSON",
    "int32_to_uint32": "PACKAGE",
    "move_message_to_other_file": "FILE",
}
def verdict(change, category):
    return "break" if ORDER.index(category) >= ORDER.index(BREAKS_FROM[change]) else "ok"

for change in BREAKS_FROM:
    print(f"{change:<28}", [verdict(change, c) for c in ORDER])
```

The table is the point: choose `WIRE` only for binary-only consumers you control, `WIRE_JSON` as soon as anyone uses
the JSON mapping (transcoding, Connect JSON, logs), and `PACKAGE`/`FILE` when generated code is shared as a library.

## CI

```yaml
# .github/workflows/buf.yaml
name: buf
on: [pull_request]
jobs:
  buf:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: bufbuild/buf-action@v1
        with:
          lint: true
          format: true
          breaking: true                 # compares against the PR base branch
          breaking_against: ${{ github.event.repository.clone_url }}#format=git,branch=main
```

Teams typically allow an explicit override (a label like `buf skip breaking`) for pre-release `v1alpha1` packages,
where breaking changes are expected. Pair it with a rule that `v1` packages can never be broken: create `v2`.

## Exercise: implement four lint rules

Write `lint(src)` for a schema returning sorted messages:
* enum zero value must end with `_UNSPECIFIED`: `"Enum E: zero value V should end with _UNSPECIFIED"`;
* enum values must start with the enum name in UPPER_SNAKE: `"Enum E: value V should be prefixed with P_"`;
* field names must be lower_snake_case: `"Field M.f: not lower_snake_case"`;
* service names must end with `Service`: `"Service S: should end with Service"`.

```python exercise id=lint
import re
SRC = '''syntax = "proto3";
enum OrderStatus { UNKNOWN = 0; ORDER_STATUS_PAID = 1; SHIPPED = 2; }
enum Color { COLOR_UNSPECIFIED = 0; COLOR_RED = 1; }
message Order { string orderId = 1; string customer_name = 2; int32 Total = 3; }
service Orders { rpc Get(Order) returns (Order); }
service PaymentService { rpc Pay(Order) returns (Order); }
'''

def upper_snake(name):
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).upper()

def lint(src):
    s = parse_proto(src)
    out = []
    # TODO
    return sorted(out)

for line in lint(SRC):
    print(line)
```

```text expect id=lint
Enum OrderStatus: value SHIPPED should be prefixed with ORDER_STATUS_
Enum OrderStatus: value UNKNOWN should be prefixed with ORDER_STATUS_
Enum OrderStatus: zero value UNKNOWN should end with _UNSPECIFIED
Field Order.Total: not lower_snake_case
Field Order.orderId: not lower_snake_case
Service Orders: should end with Service
```

```python solution id=lint
import re
SRC = '''syntax = "proto3";
enum OrderStatus { UNKNOWN = 0; ORDER_STATUS_PAID = 1; SHIPPED = 2; }
enum Color { COLOR_UNSPECIFIED = 0; COLOR_RED = 1; }
message Order { string orderId = 1; string customer_name = 2; int32 Total = 3; }
service Orders { rpc Get(Order) returns (Order); }
service PaymentService { rpc Pay(Order) returns (Order); }
'''

def upper_snake(name):
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).upper()

def lint(src):
    s = parse_proto(src)
    out = []
    for ename, values in s["enums"].items():
        prefix = upper_snake(ename) + "_"
        for vname, num in values.items():
            if num == 0 and not vname.endswith("_UNSPECIFIED"):
                out.append(f"Enum {ename}: zero value {vname} should end with _UNSPECIFIED")
            if not vname.startswith(prefix):
                out.append(f"Enum {ename}: value {vname} should be prefixed with {prefix}")
    for mname, msg in s["messages"].items():
        for f in msg["fields"]:
            if not re.fullmatch(r"[a-z][a-z0-9_]*", f["name"]):
                out.append(f"Field {mname}.{f['name']}: not lower_snake_case")
    for sname in s["services"]:
        if not sname.endswith("Service"):
            out.append(f"Service {sname}: should end with Service")
    return sorted(out)

for line in lint(SRC):
    print(line)
```

(Real buf would also flag both RPCs for sharing `Order` as request and response, under `RPC_REQUEST_STANDARD_NAME`
and `RPC_REQUEST_RESPONSE_UNIQUE`.)

## Interview check

**Q: How do you prevent breaking proto changes from reaching production?**
> `buf breaking` in CI against the main branch or the published BSR module, with a strict category (FILE or PACKAGE for shared APIs, WIRE_JSON at minimum), plus `buf lint` and reviews of semantic changes. Breaking changes require a new major package version.

**Q: Why does buf want unique request and response messages per RPC?**
> So each RPC's input and output can evolve independently: adding a field to `GetUserRequest` should not affect `ListUsers`. Sharing `User` as a request type also invites clients to send server-owned fields.

**Q: What is the Buf Schema Registry for?**
> Publishing versioned proto modules with dependency management (`buf.lock`), generated SDKs that consumers install with their package manager, documentation, and a baseline for breaking-change checks across repositories.

**Q: What is the difference between buf's WIRE and FILE breaking categories?**
> WIRE checks only binary compatibility (renames allowed, compatible type changes allowed). FILE also protects JSON and generated source code: renaming a field, moving a message between files or changing `go_package` breaks it. Use the strictest category your consumers need.

**Q: Your team keeps a monorepo of protos used by 40 services. How do you organize it?**
> One buf module (or a few), versioned packages per domain, ownership via CODEOWNERS, lint and breaking checks in CI, generated code published as packages per language (or BSR generated SDKs) rather than every service running protoc, and a documented deprecation policy.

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
