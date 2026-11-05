---
title: Enums, oneof, maps and repeated
description: Enum rules (zero value, aliases, open vs closed), oneof semantics and its last-one-wins wire behaviour, maps as repeated entry messages, and repeated fields.
minutes: 16
objectives:
  - Define enums safely with an UNSPECIFIED zero value and prefixed names
  - Explain oneof semantics on the wire and in generated code
  - Show that a map is exactly a repeated key/value entry message
---

## Explain it like I'm 10

Beyond simple fields, proto messages can have enums (a fixed list of choices), oneof (only one of several fields may be set), maps (key and value pairs) and repeated fields (lists).

Think of a lunch order form. An enum is a tick box: "size: small, medium, large". A oneof is "choose ONE: sandwich or soup or salad"; if you tick two, the last one ticked wins. A map is a table "child name to allergy". Repeated is a list of extra toppings.

Tiny example: enum Size { SIZE_UNSPECIFIED = 0; SMALL = 1; LARGE = 2; }. The first enum value must be zero and should mean "not set". oneof meal { string sandwich = 3; string soup = 4; }. map<string, string> allergies = 5;. repeated string toppings = 6;.

Words to know:
- **Enum**: a named list of number values.
- **Zero value rule**: every enum must start with a value 0, used as the default.
- **Open vs closed enum**: whether unknown numbers are kept or rejected.
- **oneof**: a group where at most one field is set.
- **Last-one-wins**: if several oneof fields arrive, the last one is kept.
- **map**: key to value pairs, sent as a list of small entry messages.
- **repeated**: a field that holds a list.

## Enums

```protobuf
enum OrderStatus {
  ORDER_STATUS_UNSPECIFIED = 0;   // required zero value, the default when absent
  ORDER_STATUS_PENDING = 1;
  ORDER_STATUS_SHIPPED = 2;
  ORDER_STATUS_CANCELLED = 3;
  reserved 4;                     // a removed value: never reuse the number
  reserved "ORDER_STATUS_LOST";
}

enum Mode {
  option allow_alias = true;      // two names, one number
  MODE_UNSPECIFIED = 0;
  MODE_FAST = 1;
  MODE_QUICK = 1;
}
```

* Enum values are **siblings of the enum in scope** (C++ rules), so two enums in one package cannot both have
  `UNKNOWN`. That is why the style guide prefixes values with the enum name.
* Encoded as a varint of the number (negative enum values cost 10 bytes; avoid them).
* **Open vs closed**: proto3 enums are *open*: an unknown number (from a newer writer) is kept in the field as
  an integer. proto2 enums are *closed*: an unknown number is moved to the unknown-field set and the field looks
  unset. Editions controls this with `features.enum_type = OPEN | CLOSED`. Java and some other languages have
  historically not fully conformed for closed enums; protobuf.dev documents the exceptions.

## oneof

```protobuf
message Payment {
  string id = 1;
  oneof method {          // at most one of these is set
    Card card = 2;
    string iban = 3;
    bool cash = 4;
  }
}
```

* Setting one member clears the others. Generated code gives a case accessor (`WhichOneof("method")` in Python,
  `getMethodCase()` in Java, a type switch on an interface in Go).
* On the wire a oneof is nothing special: just the member fields. If a parser sees **two** members, the **last one
  wins**. Members cannot be `repeated` or `map`; a member set to its default value **is still serialized**
  (oneof members have explicit presence).
* Moving an existing field into or out of a oneof is risky: it changes presence semantics and can lose data when
  old and new writers disagree.

## Maps

`map<string, int32> stock = 7;` is wire-identical to:

```protobuf
message StockEntry {      // generated implicitly
  string key = 1;
  int32 value = 2;
}
repeated StockEntry stock = 7;
```

Keys: any integral or string type (not float, bytes, enum or message). Values: anything except another map.
Map iteration order is **undefined**, and wire order is not guaranteed, so never depend on it (and never hash
serialized bytes of a message with a map and expect stability: serialization is not canonical).

```python run

def map_field(field, d):
    out = b""
    for k, v in d.items():
        entry = f_len(1, k) + f_varint(2, v)       # key = 1, value = 2
        out += f_len(field, entry)
    return out

stock = {"apple": 3, "pear": 0}
wire = map_field(7, stock)
print(hx(wire))
for f, wt, v in parse_raw(wire):
    print(f, WT_NAME[wt], parse_raw(v))
```

`3a` is field 7 with wire type LEN (`7 << 3 | 2 = 58`), `09` the entry length, `0a 05 apple` the key and
`10 03` the value. For `pear: 0` this encoder writes `10 00` explicitly: the reference C++ implementation always
writes both key and value of a map entry, but a parser must also accept an entry with either one missing and use
the default (an empty string key, a zero value).

## repeated

`repeated` fields keep order. Scalars numeric types are **packed** by default in proto3 (one LEN record holding all
the varints); strings, bytes and messages are always one record per element. Module 3 shows the bytes.

## Exercise: decode a oneof with last-wins

A `Payment` buffer may contain several oneof members (a buggy writer, or two messages concatenated: proto parsing
**merges** concatenated messages). Return `(case_name, value)` for the member that wins. Fields: 2 = card (LEN),
3 = iban (LEN, a string), 4 = cash (VARINT, bool).

```python exercise id=oneof
NAMES = {2: "card", 3: "iban", 4: "cash"}

def which_method(buf):
    # TODO: parse_raw, keep the LAST field that is a oneof member; decode iban as str, cash as bool
    return (None, None)

a = f_len(1, "p-1") + f_len(3, "DE89 3704") + f_varint(4, 1)
b = f_varint(4, 1) + f_len(3, "FR76 3000")
print(which_method(a))
print(which_method(b))
print(which_method(a + b))    # concatenation = merge
print(which_method(f_len(1, "p-2")))
```

```text expect id=oneof
('cash', True)
('iban', 'FR76 3000')
('iban', 'FR76 3000')
(None, None)
```

```python solution id=oneof
NAMES = {2: "card", 3: "iban", 4: "cash"}

def which_method(buf):
    case = (None, None)
    for f, wt, v in parse_raw(buf):
        if f == 3:
            case = ("iban", v.decode())
        elif f == 4:
            case = ("cash", bool(v))
        elif f == 2:
            case = ("card", v)
    return case

a = f_len(1, "p-1") + f_len(3, "DE89 3704") + f_varint(4, 1)
b = f_varint(4, 1) + f_len(3, "FR76 3000")
print(which_method(a))
print(which_method(b))
print(which_method(a + b))    # concatenation = merge
print(which_method(f_len(1, "p-2")))
```

## Exercise: encode and decode a map

Encode `map<string, int32> stock = 7;` **deterministically** (entries sorted by key, value written even when 0, as
the reference implementations do), then write the decoder a robust reader needs: an entry may omit the key (use `""`)
or the value (use `0`), and a later entry with the same key wins.

```python exercise id=mapenc
def encode_map(field, d):
    # TODO: one LEN record per entry, sorted by key; entry = key (field 1, LEN) + value (field 2, VARINT)
    return b""

def decode_map(buf, field):
    # TODO: parse_raw the outer records, then each entry; defaults for missing key/value
    return {}

print(hx(encode_map(7, {"pear": 0, "apple": 3})))
odd = (f_len(7, f_varint(2, 5)) + f_len(7, f_len(1, "kiwi")) + f_len(7, f_len(1, "fig") + f_varint(2, 1))
       + f_len(7, f_len(1, "fig") + f_varint(2, 9)))
print(decode_map(odd, 7))
```

```text expect id=mapenc
3a 09 0a 05 61 70 70 6c 65 10 03 3a 08 0a 04 70 65 61 72 10 00
{'': 5, 'kiwi': 0, 'fig': 9}
```

```python solution id=mapenc
def encode_map(field, d):
    return b"".join(f_len(field, f_len(1, k) + f_varint(2, v)) for k, v in sorted(d.items()))

def decode_map(buf, field):
    out = {}
    for f, wt, entry in parse_raw(buf):
        if f != field:
            continue
        key, value = "", 0
        for ef, _, ev in parse_raw(entry):
            if ef == 1:
                key = ev.decode()
            elif ef == 2:
                value = ev
        out[key] = value
    return out

print(hx(encode_map(7, {"pear": 0, "apple": 3})))
odd = (f_len(7, f_varint(2, 5)) + f_len(7, f_len(1, "kiwi")) + f_len(7, f_len(1, "fig") + f_varint(2, 1))
       + f_len(7, f_len(1, "fig") + f_varint(2, 9)))
print(decode_map(odd, 7))
```

By hand: the apple entry is `0a 05 61 70 70 6c 65` (key) + `10 03` (value) = 9 bytes, so `3a 09`; pear is 6 + 2 = 8
bytes, so `3a 08`. The real upb runtime writes `pear` first for the same dict, which is exactly why map bytes are not
canonical.

## Interview check

**Q: Why must every proto3 enum start with a 0 value, and what should it be called?**
> Zero is the default when the field is absent, so readers must have a name for it. Call it `<ENUM>_UNSPECIFIED` so "not set" is never confused with a real business state.

**Q: What happens when an old client receives an enum value it does not know?**
> For open (proto3) enums the integer is preserved in the field; code sees an unrecognized value (e.g. `UNRECOGNIZED` in Java) and re-serializes it intact. For closed (proto2) enums it goes to unknown fields and the field reads as unset. Clients must handle unknown values, typically with a default branch.

**Q: How is a oneof encoded and what if two members appear?**
> As ordinary fields; the oneof is a code-generation construct. If two members appear, the last one parsed wins and clears the others, which also follows from the merge semantics of concatenated messages.

**Q: How is a map encoded and what are its limits?**
> As a repeated entry message with `key = 1` and `value = 2`. Keys must be integral or string types; values cannot be maps; there is no order guarantee and serialization is not deterministic across implementations, so do not hash or compare serialized bytes.

**Q: Why prefix enum values with the enum name?**
> Enum values share the enclosing scope (C++ scoping rules), so `UNKNOWN` in two enums in the same package collides. Prefixing (`ORDER_STATUS_UNKNOWN`) avoids that and is what buf lint's `ENUM_VALUE_PREFIX` rule enforces.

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
