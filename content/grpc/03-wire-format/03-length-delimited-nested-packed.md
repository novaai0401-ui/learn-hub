---
title: Length-delimited fields, nested messages and packed repeated
description: Strings, bytes and embedded messages as LEN records, repeated fields packed and expanded, and the merge rules that follow from the encoding.
minutes: 16
objectives:
  - Encode strings and nested messages and decode them with the spec's examples
  - Encode a packed repeated field and parse both packed and expanded forms
  - Explain why string, bytes and an embedded message are interchangeable on the wire
---

## Explain it like I'm 10

Text, raw bytes, nested messages and packed lists are all sent as "length-delimited" records: a tag, then how many bytes follow, then those bytes. This shape leads to some interesting rules about merging messages.

Think of parcels inside parcels. A label says "the next 5 boxes belong to this parcel". Inside might be a smaller parcel with its own label. A packed list is a single parcel of numbers sent together, rather than each number in its own envelope.

Tiny example: a string field 2 holding "hi" is 12 02 68 69: tag, length 2, then the letters h and i. A repeated int32 holding 1, 2 and 3 can be packed as one record: tag, length 3, then 01 02 03. If the same nested message field appears twice, the reader merges the two.

Words to know:
- **Length-delimited (LEN)**: a record with a length followed by that many bytes.
- **Embedded message**: a message stored inside another as a LEN record.
- **bytes / string**: raw byte data, and UTF-8 text.
- **Packed repeated**: list values sent together in one LEN record.
- **Expanded repeated**: each list value sent as its own record.
- **Merge**: combining two encoded messages; scalars take the last value, lists append.

## LEN records

`tag + varint length + bytes`. The spec's example: `string b = 2;` set to `"testing"` is
`12 07 74 65 73 74 69 6e 67`: tag `12` = field 2, type 2; length 7; UTF-8 bytes.

An **embedded message** is the same: its serialized bytes are the payload. The spec's example:

```protobuf
message Test1 { int32 a = 1; }
message Test3 { Test1 c = 3; }
```

`Test3 { c { a: 150 } }` is `1a 03 08 96 01`: tag `1a` = field 3, LEN; length 3; then Test1's own bytes.

```python run

test1 = f_varint(1, 150)
print("Test1        :", hx(test1))
print("Test3        :", hx(f_len(3, test1)))
print("string b=2   :", hx(f_len(2, "testing")))
print("string e-acute:", hx(f_len(2, "\u00e9")), "(U+00E9 is 2 UTF-8 bytes)")
for f, wt, v in parse_raw(f_len(3, test1)):
    print("decode_raw   :", f, WT_NAME[wt], parse_raw(v))
```

Because string, bytes and messages all look like LEN, a schema-less tool (`protoc --decode_raw`, or `parse_raw`
here) must **guess** whether a LEN payload is a nested message. This is also why `bytes` and an embedded message
are wire-compatible if the bytes are a valid encoding of that message, and why string and bytes are compatible if
the bytes are valid UTF-8.

## Repeated fields: packed vs expanded

In proto3 (and Edition 2023 by default) repeated **scalar numeric** fields are **packed**: one LEN record holding
the payloads concatenated. The spec's example: `string d = 4; repeated int32 e = 5;` with `d = "hello"`,
`e = [1, 2, 3]` is `22 05 68 65 6c 6c 6f 2a 03 01 02 03`.

The older **expanded** form repeats the tag for every element (`28 01 28 02 28 03`). Parsers **must accept both
forms** for packable fields, which makes switching between packed and expanded wire compatible. Strings, bytes
and messages are never packed.

```python run

packed = f_len(4, "hello") + f_len(5, enc_varint(1) + enc_varint(2) + enc_varint(3))
expanded = f_len(4, "hello") + f_varint(5, 1) + f_varint(5, 2) + f_varint(5, 3)
print("packed  :", hx(packed), f"({len(packed)} bytes)")
print("expanded:", hx(expanded), f"({len(expanded)} bytes)")
big = list(range(1000))
pk = f_len(5, b"".join(enc_varint(v) for v in big))
ex = b"".join(f_varint(5, v) for v in big)
print("1000 ints packed vs expanded:", len(pk), "vs", len(ex))
```

## Merging

Concatenating two serialized messages and parsing the result is the same as parsing both and **merging**: last
value wins for singular scalars, embedded messages merge recursively, repeated fields append. This is a defined
part of the format, and it is how some systems apply patches cheaply. It also means a duplicated singular
embedded message is merged, not replaced.

## Exercise: decode a packed field (either form)

`Test5 { repeated int32 e = 5; }`. Write `read_e(buf)` that returns the list of values whether field 5 arrives
packed (LEN), expanded (VARINT), or a mix of both, and ignores other fields.

```python exercise id=packed

def read_e(buf):
    values = []
    # TODO: use parse_raw; for LEN payloads decode consecutive varints; for VARINT append
    return values

print(read_e(bytes.fromhex("2a 03 01 02 03")))
print(read_e(bytes.fromhex("28 01 28 02 28 03")))
print(read_e(bytes.fromhex("22 05 68 65 6c 6c 6f 2a 02 96 01 28 07 2a 01 00")))
```

```text expect id=packed
[1, 2, 3]
[1, 2, 3]
[150, 7, 0]
```

```python solution id=packed

def read_e(buf):
    values = []
    for f, wt, v in parse_raw(buf):
        if f != 5:
            continue
        if wt == LEN:
            i = 0
            while i < len(v):
                n, i = dec_varint(v, i)
                values.append(n)
        elif wt == VARINT:
            values.append(v)
    return values

print(read_e(bytes.fromhex("2a 03 01 02 03")))
print(read_e(bytes.fromhex("28 01 28 02 28 03")))
print(read_e(bytes.fromhex("22 05 68 65 6c 6c 6f 2a 02 96 01 28 07 2a 01 00")))
```

## Exercise: encode a nested message

`message Item { string sku = 1; int32 qty = 2; }` and `message Cart { repeated Item items = 1; string user = 2; }`.
Encode `Cart{items=[{sku:"a", qty:2}, {sku:"bb", qty:0}], user:"u"}` with proto3 implicit presence (skip zero qty).

```python exercise id=cart

def encode_item(sku, qty):
    # TODO
    return b""

def encode_cart(items, user):
    # TODO
    return b""

print(hx(encode_cart([("a", 2), ("bb", 0)], "u")))
```

```text expect id=cart
0a 05 0a 01 61 10 02 0a 04 0a 02 62 62 12 01 75
```

```python solution id=cart

def encode_item(sku, qty):
    out = f_len(1, sku) if sku else b""
    if qty:
        out += f_varint(2, qty)
    return out

def encode_cart(items, user):
    out = b"".join(f_len(1, encode_item(s, q)) for s, q in items)
    return out + (f_len(2, user) if user else b"")

print(hx(encode_cart([("a", 2), ("bb", 0)], "u")))
```

Worked by hand: item 1 is `0a 01 61 10 02` (5 bytes), wrapped as `0a 05 ...`; item 2 is `0a 02 62 62` (4 bytes),
wrapped as `0a 04 ...`; user is `12 01 75`.

## Interview check

**Q: How is an embedded message encoded?**
> As a LEN record: tag with wire type 2, a varint byte length, then the nested message's own serialization. That is why the writer must know the nested size first (implementations compute sizes in a first pass and cache them).

**Q: What is packed encoding and is switching to it compatible?**
> Repeated numeric scalars stored as one LEN record of concatenated payloads instead of one tagged record per element, saving a tag per element. Parsers must accept both forms for packable fields, so switching is wire compatible.

**Q: How can a decoder without the schema distinguish a string from a nested message?**
> It cannot with certainty; both are LEN. `--decode_raw` tries to parse the bytes as a message and falls back to a string. That ambiguity is why you need descriptors for reliable decoding, and why bytes and messages are interchangeable when the bytes are a valid encoding.

**Q: What happens if a singular message field appears twice?**
> The two occurrences are merged: scalar fields inside take the last value, nested messages merge recursively, repeated fields append. Parsing a concatenation equals merging the two messages.

**Q: Why are there size limits on messages?**
> Lengths are varints interpreted as int32, so a string or bytes field must be under 2 GB and a whole serialized message under 2 GiB. In practice gRPC limits received messages to 4 MiB by default, and large blobs should be streamed in chunks or stored elsewhere.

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
