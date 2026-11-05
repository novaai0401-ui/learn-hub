---
title: A schema-driven encoder and decoder
description: Encode and decode messages from the parsed schema with presence rules, packed repeated fields, maps, enums, oneofs and nested messages, and compare with what grpcio's protobuf runtime does.
minutes: 16
objectives:
  - Turn a schema plus a value into bytes that match protoc's output
  - Decode bytes back with the schema, including unknown fields and oneof last-wins
  - Map the toy API to the real protobuf Python, Go and Java APIs
---

## Explain it like I'm 10

With a parsed schema, you can write an encoder that turns messages into protobuf bytes and a decoder that turns bytes back into messages. Building one by hand shows exactly how presence, lists, maps, enums, oneofs and nested messages are handled.

Think of packing and unpacking a suitcase using a checklist. Packing: go through the list, put each item in the right pocket and label it. Unpacking: read each label and put the item back where it belongs. Skip anything not on your list but keep it safe.

Tiny example: encoding {"name": "Rex", "age": 3} with the Pet schema gives tag for field 1, length 3, "Rex", then tag for field 2 and the varint 3. Decoding those bytes gives back the same dictionary. If age is 0 and has implicit presence, the encoder leaves it out.

The real protobuf runtime does the same jobs, much faster.

Words to know:
- **Encoder**: turns a message into bytes.
- **Decoder**: turns bytes back into a message.
- **Codec**: an encoder and decoder together.
- **Presence rules**: decide whether a default value is written.
- **Runtime**: the library code that runs inside your program.
- **Round trip**: encoding then decoding to get the original back.

## The codec

The setup defines `encode(schema, message_name, dict)` and `decode(schema, message_name, bytes)`. Rules it
implements (all from the encoding guide):

* fields are written in field-number order (what protoc's serializers do; parsers accept any order);
* implicit-presence scalars and enums equal to their default are skipped; `optional`, oneof members and
  message fields are written whenever present;
* repeated numeric scalars and enums are packed; strings, bytes and messages are one record per element;
* a map is a repeated entry message (`key = 1`, `value = 2`);
* sint uses ZigZag; int32 negatives are 10-byte varints;
* the decoder keeps unknown field numbers, and for a oneof keeps the last member seen.

Simplification: a duplicated singular embedded message replaces instead of merging.

```python run
SRC = '''
syntax = "proto3";
package demo.v1;
enum Status { STATUS_UNSPECIFIED = 0; STATUS_ACTIVE = 1; STATUS_BANNED = 2; }
message Address { string city = 1; string zip = 2; }
message User {
  int64 id = 1;
  string name = 2;
  Status status = 3;
  repeated int32 scores = 4;
  Address address = 5;
  map<string, int32> quota = 6;
  optional bool verified = 7;
  sint32 balance = 8;
}
'''
schema = parse_proto(SRC)
user = {"id": 42, "name": "Ada", "status": "STATUS_ACTIVE", "scores": [10, 300],
        "address": {"city": "London"}, "quota": {"cpu": 4}, "verified": False, "balance": -3}
wire = encode(schema, "User", user)
print(wire.hex(" "))
print(len(wire), "bytes")
print(decode(schema, "User", wire))
print("defaults only:", encode(schema, "User", {"id": 0, "name": "", "status": "STATUS_UNSPECIFIED"}) == b"")
```

Reading the bytes by hand: `08 2a` id = 42; `12 03 41 64 61` name; `18 01` status ACTIVE; `22 03 0a ac 02` packed
scores [10, 300]; `2a 08 0a 06 4c 6f 6e 64 6f 6e` address; `32 07 0a 03 63 70 75 10 04` one map entry; `38 00`
verified = false (present, because optional); `40 05` balance -3 ZigZag = 5.

## The real APIs

```python
# Python: protobuf runtime (generated user_pb2.py)
from demo.v1 import user_pb2
u = user_pb2.User(id=42, name="Ada", status=user_pb2.STATUS_ACTIVE, scores=[10, 300])
u.address.city = "London"            # sub-messages are created on write
u.quota["cpu"] = 4
u.verified = False                   # optional: HasField("verified") is now True
data = u.SerializeToString()
back = user_pb2.User.FromString(data)        # or User().ParseFromString(data)
print(back.HasField("address"), back.HasField("verified"))   # True True

from google.protobuf import json_format
json_format.MessageToJson(back)               # {"id": "42", "name": "Ada", ...}  int64 -> string
```

```go
// Go: google.golang.org/protobuf
u := &demov1.User{Id: 42, Name: "Ada", Status: demov1.Status_STATUS_ACTIVE, Verified: proto.Bool(false)}
b, err := proto.Marshal(u)
var back demov1.User
err = proto.Unmarshal(b, &back)
js, _ := protojson.Marshal(&back)
```

```java
// Java: com.google.protobuf
User u = User.newBuilder().setId(42).setName("Ada").setStatus(Status.STATUS_ACTIVE)
    .addAllScores(List.of(10, 300)).setVerified(false).build();   // messages are immutable
byte[] b = u.toByteArray();
User back = User.parseFrom(b);
String json = JsonFormat.printer().print(back);
```

## Exercise: decode a message you did not encode

The bytes below were produced by a newer writer that knows fields this schema does not. Decode them and print
the dict; then answer in code: which unknown field numbers were seen?

```python exercise id=decode
SRC = '''
syntax = "proto3";
message Event {
  string id = 1;
  int32 attempt = 2;
  repeated string tags = 3;
  oneof target { string user = 4; string group = 5; }
}
'''
schema = parse_proto(SRC)
wire = bytes.fromhex("0a 03 65 2d 31 10 03 1a 01 61 1a 01 62 22 02 75 31 2a 02 67 37 30 01 3a 01 7a")

# TODO: decode, print the known fields (without "_unknown"), then the sorted unknown field numbers
```

```text expect id=decode
{'id': 'e-1', 'attempt': 3, 'tags': ['a', 'b'], 'group': 'g7'}
[6, 7]
```

```python solution id=decode
SRC = '''
syntax = "proto3";
message Event {
  string id = 1;
  int32 attempt = 2;
  repeated string tags = 3;
  oneof target { string user = 4; string group = 5; }
}
'''
schema = parse_proto(SRC)
wire = bytes.fromhex("0a 03 65 2d 31 10 03 1a 01 61 1a 01 62 22 02 75 31 2a 02 67 37 30 01 3a 01 7a")

msg = decode(schema, "Event", wire)
unknown = msg.pop("_unknown", [])
print(msg)
print(sorted({n for n, wt in unknown}))
```

`user` (field 4) arrived first and `group` (field 5) later, so the oneof holds `group`. Fields 6 (`30 01`) and 7
(`3a 01 7a`) are unknown here but were skipped safely thanks to their wire types.

## Exercise: encode with presence rules

Encode `Event{id: "", attempt: 0, tags: [], user: ""}` and `Event{id: "x", attempt: -1}` and print both hex strings.
Predict them first: what survives when every value is a default?

```python exercise id=encode
SRC = '''
syntax = "proto3";
message Event {
  string id = 1;
  int32 attempt = 2;
  repeated string tags = 3;
  oneof target { string user = 4; string group = 5; }
}
'''
schema = parse_proto(SRC)
# TODO: print encode(...).hex(" ") for both values
```

```text expect id=encode
22 00
0a 01 78 10 ff ff ff ff ff ff ff ff ff 01
```

```python solution id=encode
SRC = '''
syntax = "proto3";
message Event {
  string id = 1;
  int32 attempt = 2;
  repeated string tags = 3;
  oneof target { string user = 4; string group = 5; }
}
'''
schema = parse_proto(SRC)
print(encode(schema, "Event", {"id": "", "attempt": 0, "tags": [], "user": ""}).hex(" "))
print(encode(schema, "Event", {"id": "x", "attempt": -1}).hex(" "))
```

Only the oneof member survives: oneof members have explicit presence, so an empty `user` is still sent (`22 00`).

## Interview check

**Q: Why does the encoder need sizes before writing a nested message?**
> The LEN prefix comes before the payload. Real implementations do a size pass (`ByteSizeLong`, cached sizes) and then write in one pass, avoiding copies; naive implementations serialize the child first and then copy.

**Q: In Python, how do you check whether a sub-message is set?**
> `msg.HasField("address")`. Reading `msg.address` returns a default instance without setting it; writing a field inside it (`msg.address.city = "x"`) sets it. For proto3 plain scalars, `HasField` raises because they have no presence (unless `optional`).

**Q: What does protobuf's JSON mapping do to int64 and enums?**
> int64/uint64/fixed64 become JSON strings (JS numbers lose precision above 2^53); enums become their names; field names become lowerCamelCase (`json_name`); bytes become base64; default values are omitted unless you ask to include them. Parsers accept both the original and camelCase names.

**Q: Are protobuf messages mutable?**
> Depends on the language: Java messages are immutable with builders; Go and Python messages are mutable structs or objects; C++ is mutable with arenas for allocation. Sharing mutable messages across goroutines or threads needs care.

**Q: Why should you not compare messages by their serialized bytes?**
> Serialization is not canonical: map order, unknown fields and field order can differ. Compare with `==` (Python), `proto.Equal` (Go) or `equals` (Java), which compare field by field.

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
