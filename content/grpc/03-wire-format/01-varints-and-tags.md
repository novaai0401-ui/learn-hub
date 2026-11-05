---
title: Varints, tags and wire types
description: Base-128 varints, the record tag (field_number << 3 | wire_type), the six wire types, and decoding the canonical 08 96 01 example by hand.
minutes: 16
objectives:
  - Encode and decode base-128 varints by hand and in code
  - Build a tag from a field number and wire type and take one apart
  - Explain why negative int32 values cost 10 bytes
---

## Explain it like I'm 10

On the wire, a protobuf message is a list of records. Each record starts with a tag saying which field it is and how its value is stored. Numbers are written as varints, which use fewer bytes for small numbers.

Think of writing numbers on small cards that hold 7 digits each. If a number fits on one card, you use one card. If not, you put a "more cards follow" sticker on it and carry on with the next card. Small numbers, which are most common, use just one card.

Tiny example: field 1 holding 150 is sent as the bytes 08 96 01. The 08 is the tag: field number 1 shifted left three places, combined with wire type 0 (varint). Then 150 needs two 7-bit groups: 96 (with the "more" bit set) and 01.

Field numbers 1 to 15 fit in a one-byte tag; bigger ones need more.

Words to know:
- **Wire format**: the exact bytes sent over the network.
- **Record**: one field's tag and value on the wire.
- **Tag**: the field number and wire type packed together.
- **Wire type**: how the value is stored, such as varint or length-delimited.
- **Varint**: a variable-length number using 7 bits per byte.
- **Continuation bit**: the top bit saying another byte follows.
- **Byte**: 8 bits, written as two hex digits like 96.

## A message is a list of records

A serialized message is just **records** back to back, in no required order:

```text
record = tag (varint) + payload
tag    = (field_number << 3) | wire_type
```

| id | Wire type | Used for | Payload |
|---|---|---|---|
| 0 | VARINT | int32, int64, uint32, uint64, sint32, sint64, bool, enum | a varint |
| 1 | I64 | fixed64, sfixed64, double | 8 bytes little-endian |
| 2 | LEN | string, bytes, embedded messages, packed repeated | varint length + bytes |
| 3 | SGROUP | group start (deprecated, proto2) | none |
| 4 | EGROUP | group end (deprecated) | none |
| 5 | I32 | fixed32, sfixed32, float | 4 bytes little-endian |

There is no type 6 or 7. The wire type only says **how to find the end of the payload**, which is what lets an old
parser skip fields it does not know.

## Varints

Each byte carries 7 bits of the number, least significant group **first**; the high bit (MSB) of each byte is
the **continuation bit** (1 = more bytes follow). Take the canonical example from protobuf.dev, `int32 a = 1;`
set to **150**, which encodes as `08 96 01`:

```text
08        -> tag: 0000 1000 -> field 1 (08 >> 3), wire type 0 (08 & 7)
96 01     -> 1001 0110  0000 0001
             drop MSBs:  001 0110   000 0001
             reverse groups (little-endian): 000 0001 ++ 001 0110 = 1001 0110 = 128 + 16 + 4 + 2 = 150
```

```python run
def enc_varint(n):
    if n < 0:
        n += 1 << 64                 # int32/int64 negatives: two's complement as a 64-bit value
    out = bytearray()
    while True:
        low7, n = n & 0x7F, n >> 7
        out.append(low7 | 0x80 if n else low7)
        if not n:
            return bytes(out)

def dec_varint(buf, i=0):
    value = shift = 0
    while True:
        b = buf[i]; i += 1
        value |= (b & 0x7F) << shift
        shift += 7
        if not b & 0x80:
            return value, i

for n in [1, 127, 128, 150, 300, 2**32, -1, -2]:
    b = enc_varint(n)
    print(f"{n:>11} -> {b.hex(' '):<30} ({len(b)} bytes) -> decodes to {dec_varint(b)[0]}")

tag = (1 << 3) | 0
print("int32 a = 1 = 150 :", (enc_varint(tag) + enc_varint(150)).hex(" "))
```

Checks against the spec: `150 -> 96 01`, `300 -> ac 02`, and `-2 -> fe ff ff ff ff ff ff ff ff 01` (10 bytes).
The decoder returns the **unsigned** 64-bit value for -2 (`18446744073709551614`); the schema says int32/int64,
so the reader reinterprets it as two's complement and gets -2 back. For int32 the value is truncated to 32 bits.
Varints are at most **10 bytes** for 64-bit values; a parser must reject longer ones.

## Tags for bigger field numbers

```python run
def enc_varint(n):
    out = bytearray()
    while True:
        low7, n = n & 0x7F, n >> 7
        out.append(low7 | 0x80 if n else low7)
        if not n:
            return bytes(out)

for field, wt in [(1, 0), (2, 2), (15, 2), (16, 0), (2047, 0), (2048, 0), (536870911, 5)]:
    t = enc_varint((field << 3) | wt)
    print(f"field {field:>9} wt {wt}: tag {t.hex(' '):<15} ({len(t)} byte{'s' if len(t) > 1 else ''})")
```

So fields 1-15 have 1-byte tags, 16-2047 two bytes, and the maximum field number 2^29 - 1 needs five.

## Exercise: decode tags

Write `decode_tag(buf)` that reads a varint tag from the start of `buf` and returns `(field_number, wire_type_name, bytes_used)`.

```python exercise id=tag
NAMES = {0: "VARINT", 1: "I64", 2: "LEN", 3: "SGROUP", 4: "EGROUP", 5: "I32"}

def decode_tag(buf):
    # TODO: decode the varint, then split into field number and wire type
    return (0, "?", 0)

for h in ["08", "12", "7a", "80 01", "fd ff ff ff 0f"]:
    print(h, decode_tag(bytes.fromhex(h)))
```

```text expect id=tag
08 (1, 'VARINT', 1)
12 (2, 'LEN', 1)
7a (15, 'LEN', 1)
80 01 (16, 'VARINT', 2)
fd ff ff ff 0f (536870911, 'I32', 5)
```

```python solution id=tag
NAMES = {0: "VARINT", 1: "I64", 2: "LEN", 3: "SGROUP", 4: "EGROUP", 5: "I32"}

def decode_tag(buf):
    value = shift = i = 0
    while True:
        b = buf[i]; i += 1
        value |= (b & 0x7F) << shift
        shift += 7
        if not b & 0x80:
            break
    return (value >> 3, NAMES[value & 7], i)

for h in ["08", "12", "7a", "80 01", "fd ff ff ff 0f"]:
    print(h, decode_tag(bytes.fromhex(h)))
```

Check `7a` by hand: `0111 1010` -> field `01111` = 15, type `010` = 2 (LEN).

## Exercise: encode a varint record

Write `varint_record(field, value)` returning the hex of the full record (tag + varint), handling negative values
as 64-bit two's complement.

```python exercise id=record
def varint_record(field, value):
    # TODO
    return ""

print(varint_record(1, 150))
print(varint_record(3, 300))
print(varint_record(16, 1))
print(varint_record(2, -1))
```

```text expect id=record
08 96 01
18 ac 02
80 01 01
10 ff ff ff ff ff ff ff ff ff 01
```

```python solution id=record
def enc_varint(n):
    if n < 0:
        n += 1 << 64
    out = bytearray()
    while True:
        low7, n = n & 0x7F, n >> 7
        out.append(low7 | 0x80 if n else low7)
        if not n:
            return bytes(out)

def varint_record(field, value):
    return (enc_varint(field << 3 | 0) + enc_varint(value)).hex(" ")

print(varint_record(1, 150))
print(varint_record(3, 300))
print(varint_record(16, 1))
print(varint_record(2, -1))
```

## Interview check

**Q: Walk me through how `08 96 01` decodes.**
> `08` is the tag varint: field 8 >> 3 = 1, wire type 8 & 7 = 0 (VARINT). Then `96` has the continuation bit set, so read on; `01` ends it. Payloads 0x16 and 0x01, least significant group first: 0x01 << 7 | 0x16 = 128 + 22 = 150.

**Q: Why does the wire format need a wire type at all if the schema knows the types?**
> So a parser can skip a field it does not know (an older schema, or a different message). The wire type says how long the payload is: varint until MSB 0, 8 bytes, 4 bytes, or a length prefix. That is the basis of forward compatibility.

**Q: How large can a varint be, and what does -1 cost as int32?**
> Up to 10 bytes for 64-bit values. int32 negatives are sign-extended to 64 bits so the encoding is identical to int64 (and parsers can switch between them), which makes -1 take 10 bytes. Use sint32 for mostly-negative values.

**Q: Can fields appear in any order? Can a field appear twice?**
> Yes to both. Serializers write in field-number order, but parsers must accept any order. A repeated non-packed scalar or message appears many times; for a singular scalar the last value wins; for a singular message, the occurrences are merged.

**Q: Is the binary encoding canonical/deterministic?**
> No guarantee. Field order, map ordering and unknown-field placement may differ between implementations and versions. "Deterministic serialization" options exist per language but only for the same binary and schema; never use serialized bytes as a cache key or signature without a canonical form.
