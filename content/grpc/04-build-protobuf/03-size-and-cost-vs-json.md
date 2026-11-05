---
title: Payload size and encode cost vs JSON
description: Measure protobuf vs JSON size for realistic payloads, understand where the savings come from, what compression changes, and why CPU cost depends on the implementation.
minutes: 13
objectives:
  - Explain where protobuf's size advantage comes from (no field names, varints, binary numbers)
  - Measure size before and after gzip and interpret the result
  - Reason about encode/decode CPU cost instead of quoting a blanket "x times faster"
---

## Explain it like I'm 10

Protobuf messages are usually smaller than the same data in JSON. This lesson measures how much smaller, explains why, looks at what compression changes, and shows that speed depends on the library you use.

Think of sending a class list. JSON writes "name": "Ana", "age": 10 for every pupil, repeating the labels each time. Protobuf writes "1: Ana, 2: 10", using tiny numbers instead of labels and compact numbers instead of digits as text.

Tiny example: {"id": 150, "name": "Rex"} is about 24 bytes in JSON. In protobuf it is about 8 bytes. After gzip compression, the gap shrinks, because compression is good at squeezing repeated labels. CPU time depends on the implementation: a well-optimised JSON library can beat a slow protobuf one.

Words to know:
- **Payload size**: how many bytes a message takes.
- **Field name overhead**: bytes spent repeating names in JSON.
- **Compression**: shrinking data, for example with gzip.
- **CPU cost**: processor time to encode and decode.
- **Implementation**: the specific library doing the work.
- **Benchmark**: a careful measurement of speed or size.

## Where the bytes go

JSON repeats every **field name** in every object, writes numbers as decimal text, quotes strings, and needs
escaping. Protobuf writes a 1-2 byte tag per field, varints for small integers, 8 raw bytes for a double, and no
separators. Empty or default fields cost nothing in either (if JSON omits them).

```python run
import json, gzip, random

SRC = '''
syntax = "proto3";
message Reading { string sensor_id = 1; int64 ts = 2; double value = 3; int32 status = 4; repeated int32 samples = 5; }
message Batch { repeated Reading readings = 1; }
'''
schema = parse_proto(SRC)
random.seed(0)
readings = [{"sensor_id": f"s-{i % 20}", "ts": 1793275200000 + i * 1000, "value": round(random.uniform(-40, 60), 2),
             "status": random.choice([0, 0, 0, 1, 2]), "samples": [random.randint(0, 500) for _ in range(8)]}
            for i in range(500)]

pb = encode(schema, "Batch", {"readings": readings})
js = json.dumps({"readings": readings}, separators=(",", ":")).encode()
print(f"protobuf      : {len(pb):>7} bytes")
print(f"JSON (compact): {len(js):>7} bytes  ratio {len(js) / len(pb):.2f}x")
print(f"protobuf gzip : {len(gzip.compress(pb, mtime=0)):>7} bytes")
print(f"JSON gzip     : {len(gzip.compress(js, mtime=0)):>7} bytes")
one = encode(schema, "Reading", readings[0])
print("one reading   :", len(one), "bytes protobuf vs", len(json.dumps(readings[0], separators=(",", ":"))), "bytes JSON")
```

Take-aways: uncompressed, protobuf is typically 2-5x smaller for numeric data; after gzip the gap shrinks a lot
because compression removes the repeated field names. Compression costs CPU on both sides, so for internal
low-latency traffic gRPC usually runs **uncompressed** and the size win is "free".

## CPU cost

Do not quote "protobuf is 6x faster than JSON" without context. In this pure-Python toy the C-accelerated `json`
module would beat our protobuf encoder; real protobuf runtimes are generated or table-driven C++ (`upb` powers
Python's protobuf since 4.21), Go, or Java code. Real-world measurements usually show protobuf parsing several times
faster than JSON parsing for numeric-heavy messages, and close for string-heavy ones, because strings must be copied
and UTF-8-validated either way. Benchmark *your* messages:

```python
import timeit
from demo.v1 import batch_pb2
msg = batch_pb2.Batch(...)                 # real generated class
data = msg.SerializeToString()
print(timeit.timeit(lambda: batch_pb2.Batch.FromString(data), number=10_000))
print(timeit.timeit(lambda: json.loads(js), number=10_000))
```

```bash
go test -bench=. -benchmem ./...           # Go: compare proto.Marshal vs encoding/json with allocations
```

## Exercise: per-field overhead

For a message with 1 string field of `n` bytes at field number 1, the protobuf size is `1 + varint_len(n) + n`.
JSON `{"name":"..."}` is `n + 11` for `name` (plus escapes). Print, for n in [5, 100, 200], both sizes.

```python exercise id=overhead
def varint_len(n):
    # TODO
    return 1

for n in [5, 100, 200]:
    pb = 0      # TODO
    js = 0      # TODO
    print(n, pb, js)
```

```text expect id=overhead
5 7 16
100 102 111
200 203 211
```

```python solution id=overhead
def varint_len(n):
    size = 1
    while n >= 0x80:
        n >>= 7
        size += 1
    return size

for n in [5, 100, 200]:
    pb = 1 + varint_len(n) + n
    js = len('{"name":""}') + n
    print(n, pb, js)
```

For large strings the formats converge: the payload dominates. Protobuf's advantage is about numbers, structure
and names, not about blobs.

## Interview check

**Q: Why is protobuf smaller than JSON?**
> No field names (only small numeric tags), varint and binary numbers instead of decimal text, no quotes, braces or separators, and defaults omitted. For numeric data that is typically 2-5x; for large strings the difference vanishes.

**Q: Does compression make the format choice irrelevant?**
> It narrows the size gap, because gzip removes repeated keys, but costs CPU on both ends and adds latency. Parsing cost and schema guarantees remain. Internally, gRPC calls often skip compression; across slow links, enable it per call or channel.

**Q: Is protobuf always faster to parse than JSON?**
> Usually for numeric, nested data with good runtimes; much less so for string-heavy payloads. It depends on the implementation (C++ arenas, upb, Go's protoreflect, Jackson vs simdjson). Measure your payloads; also consider allocation pressure, often the real cost in Java and Go.

**Q: What does protobuf lose compared with JSON?**
> Human readability, schema-less consumption (you need the `.proto` or descriptors), easy debugging with curl, and browser-native tooling. Mitigations: the canonical JSON mapping, grpcurl with reflection, and transcoding.

**Q: You must ship 50 MB images through gRPC. What do you do?**
> Do not put them in a single message (4 MiB default receive limit, memory spikes). Stream them in chunks (for example 64 KiB to 1 MiB per message) with client streaming, or upload to object storage and pass a URL or reference in the RPC.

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
