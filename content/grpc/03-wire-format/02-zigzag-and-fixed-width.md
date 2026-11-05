---
title: ZigZag, fixed-width types, floats and bools
description: How sint32/sint64 ZigZag-encode, how fixed32/fixed64/float/double are laid out little-endian, and how bool and enum are encoded.
minutes: 13
objectives:
  - Compute ZigZag encodings and decodings by hand
  - Encode fixed-width and floating-point fields
  - Choose between varint, ZigZag and fixed for a given distribution
---

## Explain it like I'm 10

Varints are great for small positive numbers but terrible for negative ones, which take 10 bytes. ZigZag encoding fixes that for sint types. Other types always use a fixed number of bytes.

Think of numbering seats so that small numbers are close to the front. ZigZag puts seats in the order 0, -1, 1, -2, 2, and so on, so that small negative numbers also get small seat numbers. Fixed-width is like always using a 4-digit locker code, even for locker 7, written as 0007.

Tiny example: with ZigZag, 0 becomes 0, -1 becomes 1, 1 becomes 2, -2 becomes 3. So -1 takes one byte instead of ten. A fixed32 always uses 4 bytes, stored smallest byte first. A bool is a varint 0 or 1, and an enum is a varint of its number.

Words to know:
- **ZigZag**: maps signed numbers to unsigned ones so small negatives stay small.
- **sint32 / sint64**: signed types that use ZigZag.
- **fixed32 / fixed64**: always 4 or 8 bytes.
- **float / double**: decimal numbers in 4 or 8 bytes.
- **Little-endian**: the smallest byte is written first.
- **Signed / unsigned**: whether a number can be negative.

## ZigZag

`sint32` / `sint64` map signed integers to unsigned so small magnitudes stay small:
`(n << 1) ^ (n >> 31)` for sint32 and `(n << 1) ^ (n >> 63)` for sint64 (arithmetic shift). Positive `p` becomes
`2p`; negative `n` becomes `2|n| - 1`.

| Signed | ZigZag |
|---|---|
| 0 | 0 |
| -1 | 1 |
| 1 | 2 |
| -2 | 3 |
| 0x7fffffff | 0xfffffffe |
| -0x80000000 | 0xffffffff |

```python run

for n in [0, -1, 1, -2, 2147483647, -2147483648, -500]:
    z = zz(n, 32)
    print(f"{n:>12} -> zigzag {z:<11} varint {hx(enc_varint(z)):<16} back {unzz(z)}")
print("int32 -500 instead :", hx(enc_varint(-500)))
```

The spec's example: `-500` as sint is the varint of `999` (`e7 07`, two bytes) versus 10 bytes as int32.
**Changing `int32` to `sint32` is NOT wire compatible**: same wire type, different interpretation, so values are
silently garbled (module 5 shows it).

## Fixed-width and floating point

`fixed32`, `sfixed32` and `float` use wire type 5 (I32): 4 bytes little-endian. `fixed64`, `sfixed64` and
`double` use type 1 (I64): 8 bytes little-endian. `float`/`double` are IEEE 754.

```python run
import struct

print("fixed32 f=1 v=1      :", hx(f_fixed32(1, 1)))
print("fixed64 f=2 v=2**40  :", hx(f_fixed64(2, 2**40)))
print("float   f=3 v=1.5    :", hx(f_float(3, 1.5)))
print("double  f=4 v=0.1    :", hx(f_double(4, 0.1)))
print("sfixed32 f=5 v=-1    :", hx(key(5, I32) + struct.pack("<i", -1)))
print("bool    f=6 v=True   :", hx(f_varint(6, 1)))
print("enum    f=7 v=SHIPPED(2):", hx(f_varint(7, 2)))
```

`float 1.5` is `0x3fc00000`, so little-endian `00 00 c0 3f`. A float of `-0.0` is not equal to the default
bit pattern, so implementations serialize it even with implicit presence (proto3 compares the bits, not the value).

## Exercise: ZigZag both ways

Implement `zigzag64(n)` and `unzigzag(z)` without using the setup helpers, and print the varint byte count of each
ZigZag value.

```python exercise id=zigzag
def zigzag64(n):
    # TODO: (n << 1) ^ (n >> 63)
    return 0

def unzigzag(z):
    # TODO
    return 0

for n in [0, -1, 1, -64, 63, -65, 10**12, -(2**63)]:
    z = zigzag64(n)
    nbytes = max(1, (z.bit_length() + 6) // 7)
    print(n, z, nbytes, unzigzag(z) == n)
```

```text expect id=zigzag
0 0 1 True
-1 1 1 True
1 2 1 True
-64 127 1 True
63 126 1 True
-65 129 2 True
1000000000000 2000000000000 6 True
-9223372036854775808 18446744073709551615 10 True
```

```python solution id=zigzag
def zigzag64(n):
    return ((n << 1) ^ (n >> 63)) & 0xFFFFFFFFFFFFFFFF

def unzigzag(z):
    return (z >> 1) ^ -(z & 1)

for n in [0, -1, 1, -64, 63, -65, 10**12, -(2**63)]:
    z = zigzag64(n)
    nbytes = max(1, (z.bit_length() + 6) // 7)
    print(n, z, nbytes, unzigzag(z) == n)
```

`-64 -> 127` still fits one byte; `-65 -> 129` needs two. The mask to 64 bits matters in Python, whose ints are
unbounded; in C or Go the shift is naturally modular.

## Interview check

**Q: Explain ZigZag and why it exists.**
> It interleaves signed values onto unsigned ones (0, -1, 1, -2, 2...) via `(n << 1) ^ (n >> 63)`, so values of small magnitude produce small varints regardless of sign. Without it a negative int64 always takes 10 bytes.

**Q: When is fixed64 better than uint64?**
> When values are usually large (above about 2^56), such as hashes, random ids or bit sets, a varint would need 9-10 bytes while fixed64 is always 8 and is faster (no loop). For small counters, varints win.

**Q: Can you change `int32` to `int64`?**
> Yes, they are wire-compatible (both varints, negatives already sign-extended to 64 bits). Old 32-bit readers truncate values outside the int32 range, so it is safe only while values fit. `uint32`/`uint64`/`bool` are also in the varint-compatible family, with the same truncation caveats.

**Q: Can you change `int32` to `sint32` or `fixed32`?**
> No. sint32 has the same wire type but a different interpretation (ZigZag), so data is silently wrong. fixed32 has a different wire type, so an old parser treats the field as unknown or as a type mismatch.

**Q: How is `bool` encoded and what do parsers accept?**
> As a varint 0 or 1. Parsers treat any non-zero varint as true, which is why bool can be widened from/to int types with care, though it is not recommended.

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
