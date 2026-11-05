---
title: Unknown fields, defaults and presence on the wire
description: How parsers skip and preserve unknown fields, what an old service in the middle does to new data, and how defaults and presence look in bytes.
minutes: 14
objectives:
  - Write a parser that skips unknown fields by wire type and preserves them for re-serialization
  - Explain why a proxy service built against an old schema still passes new fields through
  - Show that an empty message is zero bytes and what that implies
---

## Explain it like I'm 10

If a reader sees a field number it does not know, it skips it safely, and often keeps it so it can send it on unchanged. This is what lets old and new versions of a service talk to each other.

Think of a postman who gets a letter in a language he cannot read. He does not tear it up; he keeps it in the bag and delivers it to the next house as it was. Because every record says how big it is, he knows exactly how much to carry.

Tiny example: a new client sends field 5, "nickname". An old service in the middle only knows fields 1 to 4. It keeps field 5 as unknown bytes and forwards it, so the new service at the end still sees nickname. But if the middle service copies data into a new object by hand, the unknown field can be lost.

An empty message, where every field is its default, is zero bytes long.

Words to know:
- **Unknown field**: a field the reader's schema does not define.
- **Skip**: jump over a record using its wire type and length.
- **Preserve**: keep unknown bytes so they are re-sent.
- **Forward compatibility**: old code coping with data from newer code.
- **Default value**: the value used when a field is not on the wire.
- **Empty message**: a message encoded as zero bytes.

## Unknown fields

A parser that meets a field number not in its schema uses the wire type to skip the payload and, in all
mainstream runtimes since protobuf 3.5, **keeps the raw bytes** in an unknown-field set. When the message is
re-serialized the unknown bytes are written back out. So a v1 middle service that receives a v2 message and
forwards it does **not** lose the v2-only fields.

Ways to **lose** unknown fields: converting to JSON (JSON has no place for them; the JSON printer drops them),
copying field by field into a new message, or old runtimes (proto3 before 3.5 discarded them).

```python run

V1_FIELDS = {1: "id", 2: "name"}          # the old schema of a middle service

def parse_v1(buf):
    known, unknown = {}, b""
    i = 0
    while i < len(buf):
        start = i
        k, i = dec_varint(buf, i)
        field, wt = k >> 3, k & 7
        if wt == VARINT: v, i = dec_varint(buf, i)
        elif wt == LEN:
            n, i = dec_varint(buf, i); v, i = buf[i:i + n], i + n
        elif wt == I32: v, i = buf[i:i + 4], i + 4
        elif wt == I64: v, i = buf[i:i + 8], i + 8
        if field in V1_FIELDS:
            known[V1_FIELDS[field]] = v
        else:
            unknown += buf[start:i]          # keep the raw record bytes
    return known, unknown

def serialize_v1(known, unknown):
    out = f_varint(1, known["id"]) + f_len(2, known["name"])
    return out + unknown                     # unknown fields are written back

v2_message = f_varint(1, 7) + f_len(2, b"ada") + f_len(3, b"ada@example.com") + f_fixed32(4, 99)
known, unknown = parse_v1(v2_message)
print("v1 sees     :", known)
print("unknown raw :", hx(unknown))
print("round trip identical:", serialize_v1(known, unknown) == v2_message)
```

## Defaults and the empty message

With implicit presence, a message whose fields are all default encodes to **zero bytes**. So:

* An empty request is valid and common; `google.protobuf.Empty` is literally `b""`.
* A server cannot distinguish "client sent id = 0" from "client forgot the id": validate required business fields
  explicitly and return `INVALID_ARGUMENT`.
* Adding a field later means old writers simply never send it, and new readers see its default. Choose defaults
  (and enum zero values) that mean "unknown/unspecified", never a dangerous action.

```python run

def encode_user(id=0, name="", admin=False):
    out = b""
    if id: out += f_varint(1, id)
    if name: out += f_len(2, name)
    if admin: out += f_varint(3, 1)
    return out

print("all defaults ->", repr(encode_user()), len(encode_user()), "bytes")
print("id only      ->", hx(encode_user(id=1)))
print("admin=False is invisible:", encode_user(id=1, admin=False) == encode_user(id=1))
```

## Exercise: skip unknown fields of every wire type

Write `known_only(buf, known_fields)` returning the bytes with all records whose field number is not in
`known_fields` removed, handling VARINT, I64, LEN and I32 records.

```python exercise id=strip

def known_only(buf, known_fields):
    # TODO: walk records, keep the raw bytes of known ones
    return b""

msg = f_varint(1, 7) + f_double(9, 2.5) + f_len(2, "x") + f_fixed32(10, 1) + f_varint(11, 300)
print(hx(known_only(msg, {1, 2})))
print(hx(known_only(msg, {9, 11})))
print(len(known_only(msg, set())))
```

```text expect id=strip
08 07 12 01 78
49 00 00 00 00 00 00 04 40 58 ac 02
0
```

```python solution id=strip

def known_only(buf, known_fields):
    out, i = b"", 0
    while i < len(buf):
        start = i
        k, i = dec_varint(buf, i)
        field, wt = k >> 3, k & 7
        if wt == VARINT:
            _, i = dec_varint(buf, i)
        elif wt == I64:
            i += 8
        elif wt == I32:
            i += 4
        elif wt == LEN:
            n, i = dec_varint(buf, i)
            i += n
        else:
            raise ValueError("groups not supported")
        if field in known_fields:
            out += buf[start:i]
    return out

msg = f_varint(1, 7) + f_double(9, 2.5) + f_len(2, "x") + f_fixed32(10, 1) + f_varint(11, 300)
print(hx(known_only(msg, {1, 2})))
print(hx(known_only(msg, {9, 11})))
print(len(known_only(msg, set())))
```

## Interview check

**Q: What happens to fields a reader does not know?**
> The parser skips them using the wire type and stores the raw bytes as unknown fields; re-serializing writes them back. That is what makes adding fields forward compatible even through intermediaries built on old schemas.

**Q: When do unknown fields get lost?**
> When converting to JSON or text and back, when code copies known fields into a fresh message, with field masks that only copy known paths, or with very old proto3 runtimes (before 3.5). Proxies that must preserve data should forward the parsed message or the raw bytes, not a rebuilt object.

**Q: What does an all-defaults proto3 message serialize to?**
> Zero bytes. That is why you cannot rely on presence of plain scalars, and why validation of required business fields belongs in your handler.

**Q: How should you choose default values when adding a field?**
> Old writers never set it, so new readers see the default for all old data. The default must be a safe "unspecified" meaning: an enum `_UNSPECIFIED`, false for an opt-in flag (never `disable_safety = false` style inversions that default to dangerous), and `optional` if zero is a real value.

**Q: A team says "protobuf is self-describing". Correct them.**
> The binary format carries only field numbers and wire types, no names or full types. You need the schema (descriptors) to interpret it; that is why gRPC server reflection, `Any` type URLs and schema registries exist.

```python setup
# --- tiny protobuf wire-format toolkit (stdlib only), used by the cells in this lesson ---
import struct
VARINT, I64, LEN, SGROUP, EGROUP, I32 = 0, 1, 2, 3, 4, 5
WT_NAME = {0: "VARINT", 1: "I64", 2: "LEN", 3: "SGROUP", 4: "EGROUP", 5: "I32"}
def hx(b): return b.hex(" ")
def enc_varint(n):
    if n < 0: n += 1 << 64            # int32/int64 negatives are sign-extended to 64 bits: 10 bytes
    out = bytearray()
    while True:
        b, n = n & 0x7F, n >> 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)
def dec_varint(buf, i=0):
    result = shift = 0
    while True:
        if i >= len(buf): raise ValueError("truncated varint")
        b = buf[i]; i += 1
        result |= (b & 0x7F) << shift; shift += 7
        if not b & 0x80: return result, i
        if shift >= 70: raise ValueError("varint longer than 10 bytes")
def zz(n, bits=64): return (n << 1) ^ (n >> (bits - 1))
def unzz(z): return (z >> 1) ^ -(z & 1)
def key(field, wt): return enc_varint((field << 3) | wt)
def f_varint(field, v): return key(field, VARINT) + enc_varint(v)
def f_len(field, data):
    data = data.encode() if isinstance(data, str) else data
    return key(field, LEN) + enc_varint(len(data)) + data
def f_fixed32(field, v): return key(field, I32) + struct.pack("<I", v)
def f_fixed64(field, v): return key(field, I64) + struct.pack("<Q", v)
def f_float(field, v): return key(field, I32) + struct.pack("<f", v)
def f_double(field, v): return key(field, I64) + struct.pack("<d", v)
def as_signed(v, bits=64): return v - (1 << bits) if v >= 1 << (bits - 1) else v
def parse_raw(buf):
    """Schema-less decode: list of (field, wire_type, raw_value). This is what `protoc --decode_raw` does."""
    out, i = [], 0
    while i < len(buf):
        k, i = dec_varint(buf, i)
        field, wt = k >> 3, k & 7
        if field == 0: raise ValueError("field number 0 is illegal")
        if wt == VARINT: v, i = dec_varint(buf, i)
        elif wt == I64: v, i = buf[i:i+8], i + 8
        elif wt == I32: v, i = buf[i:i+4], i + 4
        elif wt == LEN:
            n, i = dec_varint(buf, i)
            if i + n > len(buf): raise ValueError("truncated LEN field")
            v, i = buf[i:i+n], i + n
        else: raise ValueError(f"unsupported wire type {wt}")
        out.append((field, wt, v))
    return out
```
