---
title: What breaks, byte by byte
description: Write with one schema and read with another to see exactly what renumbering a field, changing its type, or reusing a field number does to data.
minutes: 18
objectives:
  - Define backward and forward compatibility precisely for protobuf
  - Demonstrate silent corruption from renumbering, int32 to sint32, and field-number reuse
  - Distinguish wire-incompatible, silently-wrong and source-incompatible changes
---

## Explain it like I'm 10

Schemas change over time. Some changes are safe, and some silently corrupt data. This lesson writes data with one schema and reads it with another to show exactly what happens at the byte level.

Think of numbered lockers at school. Renaming the label on locker 3 from "Sam" to "Samuel" changes nothing: the stuff is still in locker 3. But if you decide locker 3 now belongs to someone else, they open it and find Sam's things. Field numbers are the lockers, names are just labels.

Tiny example: renaming field 2 from age to years is safe. Moving age from number 2 to number 5 breaks old readers, who no longer find it. Changing age from int32 to string makes old bytes unreadable or wrong. Reusing number 2 for a new field "score" makes old data appear as a score.

Words to know:
- **Schema evolution**: changing a schema while keeping old data and clients working.
- **Writer / reader schema**: the schema used to encode, and the one used to decode.
- **Safe change**: one that old and new code both handle correctly.
- **Renumbering**: changing a field's number, which breaks compatibility.
- **Type change**: changing a field's type, which is often unsafe.
- **Field number reuse**: giving an old number to a new field, which corrupts meaning.

## Two directions

* **Backward compatible**: new code can read data written by old code (new server, old clients).
* **Forward compatible**: old code can read data written by new code (old clients, new server; or a rollback).

In a fleet you have both at once during every rollout, plus stored data (Kafka topics, caches, databases)
written months ago. The only thing on the wire is `field number + wire type + payload`, so the question is always
"what does a reader with schema B do with bytes written by schema A?".

The helper `cross_read(writer_src, reader_src, message, value)` in the setup encodes with one schema and decodes
with another.

## Safe: add a field, rename a field

```python run
V1 = 'syntax = "proto3"; message User { int64 id = 1; string name = 2; }'
V2 = 'syntax = "proto3"; message User { int64 id = 1; string full_name = 2; string email = 3; }'

print("old writer, new reader:", cross_read(V1, V2, "User", {"id": 7, "name": "Ada"}))
print("new writer, old reader:", cross_read(V2, V1, "User", {"id": 7, "full_name": "Ada", "email": "a@x.io"}))
```

The rename is invisible in binary (only numbers travel), the new field defaults for old data, and the old reader
keeps `email` as an unknown field (number 3, LEN). Caveat: the **rename breaks JSON** and anything using field
names (field masks, text format, reflection-based code).

## Broken: renumber a field

```python run
V1 = 'syntax = "proto3"; message Price { int64 amount_cents = 1; int64 tax_cents = 2; }'
V2 = 'syntax = "proto3"; message Price { int64 tax_cents = 1; int64 amount_cents = 2; }'   # "tidied up"
print(cross_read(V1, V2, "Price", {"amount_cents": 1999, "tax_cents": 400}))
```

No error, no warning: the reader swaps amount and tax. Renumbering is the most dangerous change because both fields
keep the same wire type, so nothing detects it at runtime.

## Broken: change a type

```python run
V1 = 'syntax = "proto3"; message Temp { int32 celsius = 1; }'
for new_type in ["int64", "uint32", "sint32", "fixed32", "string"]:
    V2 = f'syntax = "proto3"; message Temp {{ {new_type} celsius = 1; }}'
    print(f"int32 -> {new_type:<8}:", cross_read(V1, V2, "Temp", {"celsius": -5}))
```

| Change | What happened | Verdict |
|---|---|---|
| int32 -> int64 | same varint, negatives already 64-bit | compatible |
| int32 -> uint32 | same varint, reinterpreted unsigned: -5 becomes 4294967291 | silently wrong for negatives |
| int32 -> sint32 | same wire type, ZigZag reinterpretation: -5 reads as a huge negative number | silently wrong |
| int32 -> fixed32 | wire type 0 vs 5: field becomes unknown, reads as default 0 | data lost |
| int32 -> string | wire type 0 vs 2: unknown, reads as "" | data lost |

The official compatible groups: `int32, uint32, int64, uint64, bool` (varint, with truncation), `sint32, sint64`,
`fixed32, sfixed32`, `fixed64, sfixed64`, `string, bytes` (if valid UTF-8), and `bytes` with an embedded message
(if the bytes are a valid encoding). An `enum` is compatible with `int32/uint32/int64/uint64` on the wire, but
generated code may treat unknown values differently. Changing `optional` to/from `repeated` works for scalars only
in limited ways (a repeated reader sees one element; a singular reader takes the last), and is a source break.

## Broken: reuse a field number

```python run
V1 = 'syntax = "proto3"; message Account { string id = 1; int64 balance_cents = 2; }'
V2 = 'syntax = "proto3"; message Account { string id = 1; int64 loyalty_points = 2; }'   # balance removed, 2 reused
old_data = {"id": "acc-1", "balance_cents": 1250000}
print("stored v1 record read by v2:", cross_read(V1, V2, "Account", old_data))
```

Every stored v1 record, and every old client still running, now reports a balance of 12,500.00 as loyalty points.
This is why deleted fields must be `reserved`.

## Exercise: classify a change

Write `classify(old_type, new_type)` returning `"compatible"`, `"silently-wrong"` or `"lost"` by using
`cross_read` on the value -5 for signed types (or 5 when the old type is unsigned) and comparing the result with
the original. Rules: same value read back is `"compatible"`; the field missing from the result is `"lost"`; any
other value is `"silently-wrong"`.

```python exercise id=classify
def classify(old_type, new_type):
    value = 5 if old_type.startswith("uint") or old_type.startswith("fixed") else -5
    w = f'syntax = "proto3"; message M {{ {old_type} f = 1; }}'
    r = f'syntax = "proto3"; message M {{ {new_type} f = 1; }}'
    got = cross_read(w, r, "M", {"f": value})
    # TODO
    return "?"

for old, new in [("int32", "int64"), ("int64", "sint64"), ("sint32", "sint64"), ("fixed32", "sfixed32"),
                 ("uint32", "uint64"), ("int32", "double"), ("sfixed64", "fixed64")]:
    print(f"{old} -> {new}: {classify(old, new)}")
```

```text expect id=classify
int32 -> int64: compatible
int64 -> sint64: silently-wrong
sint32 -> sint64: compatible
fixed32 -> sfixed32: compatible
uint32 -> uint64: compatible
int32 -> double: lost
sfixed64 -> fixed64: silently-wrong
```

```python solution id=classify
def classify(old_type, new_type):
    value = 5 if old_type.startswith("uint") or old_type.startswith("fixed") else -5
    w = f'syntax = "proto3"; message M {{ {old_type} f = 1; }}'
    r = f'syntax = "proto3"; message M {{ {new_type} f = 1; }}'
    got = cross_read(w, r, "M", {"f": value})
    if "f" not in got:
        return "lost"
    return "compatible" if got["f"] == value else "silently-wrong"

for old, new in [("int32", "int64"), ("int64", "sint64"), ("sint32", "sint64"), ("fixed32", "sfixed32"),
                 ("uint32", "uint64"), ("int32", "double"), ("sfixed64", "fixed64")]:
    print(f"{old} -> {new}: {classify(old, new)}")
```

Note that a test with one value can only prove incompatibility: `fixed32 -> sfixed32` looks compatible for 5 but
values above 2^31 flip sign. Compatibility rules come from the spec; experiments only illustrate them.

## Interview check

**Q: Which changes are safe in protobuf?**
> Adding fields (old readers skip them; new readers default them), removing fields if the number and name are reserved, renaming fields (binary only; it breaks JSON and field masks), switching between compatible types within a group (int32/int64/uint32/uint64/bool with truncation caveats, sint32/sint64, fixed32/sfixed32 with sign caveats, string/bytes), and packed vs expanded for repeated scalars.

**Q: Why is renumbering a field so dangerous?**
> Readers map numbers to fields. Swapping or changing a number keeps the same wire type, so parsers silently assign values to the wrong fields with no error. Data is corrupted, not rejected.

**Q: What happens if you change a field's type to an incompatible wire type?**
> The reader sees a known field number with an unexpected wire type and treats the record as unknown, so the field reads as its default. Data is effectively lost for that reader (though preserved as unknown bytes if re-serialized).

**Q: A field was deleted last year and someone adds a new field with the same number. What goes wrong?**
> Old clients still send the old meaning, and stored data (logs, queues, caches, DB blobs) contains the old values, which new code reads as the new field. `reserved` prevents it at compile time, and `buf breaking` catches the deletion without reservation.

**Q: Is changing `int32` to `int64` fully safe?**
> Wire-safe in both directions while values fit in 32 bits. An old int32 reader truncates larger values written by the new int64 writer. Generated code types change, a source-level break for consumers.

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

def cross_read(writer_src, reader_src, message, value):
    """Encode with the writer's schema, decode with the reader's schema."""
    data = encode(parse_proto(writer_src), message, value)
    return decode(parse_proto(reader_src), message, data)
```
