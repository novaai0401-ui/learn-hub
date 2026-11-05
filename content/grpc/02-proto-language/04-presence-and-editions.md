---
title: Field presence, optional, and Editions vs proto2/proto3
description: Implicit vs explicit presence, what proto3 optional generates, and how Editions 2023 and 2024 replace syntax versions with features.
minutes: 16
objectives:
  - Explain implicit vs explicit presence and demonstrate the difference on the wire
  - Know when to mark a proto3 field optional
  - Read an Editions file and map its features back to proto2 and proto3 behaviour
---

## Explain it like I'm 10

Presence is the question "was this field set, or is it just zero?". By default, proto3 cannot tell the difference for simple fields. This lesson shows how "optional" fixes that, and how the new Editions system replaces syntax versions with switchable features.

Think of a quiz score box. If the box says 0, did the pupil score zero, or did nobody fill it in? With implicit presence, you cannot tell. With explicit presence, there is an extra tick box: "filled in: yes".

Tiny example: int32 lives = 1; set to 0 is not sent, so the reader sees 0 and cannot know it was set. optional int32 lives = 1; set to 0 is sent, and the reader can check has_lives(), which is true.

Editions, such as 2023 and 2024, let a file pick behaviours one by one, like "fields have explicit presence", rather than choosing proto2 or proto3 as a whole.

Words to know:
- **Presence**: whether a field was explicitly set.
- **Implicit presence**: zero and unset look the same.
- **Explicit presence**: the reader can tell zero from unset.
- **optional (proto3)**: a keyword turning on explicit presence.
- **has_ method**: generated code to check presence.
- **Editions**: a newer way to version proto files using features.
- **Feature**: one named behaviour setting within an edition.

## Presence

| Field kind | Presence | Is a default value serialized? | `has_` method? |
|---|---|---|---|
| proto3 scalar, no label | **implicit** | no | no |
| proto3 `optional` scalar | **explicit** | yes, if set | yes |
| any message-typed field | explicit | n/a | yes |
| oneof member | explicit | yes | yes (via the case) |
| proto2 `optional` / `required` | explicit | yes, if set | yes |
| repeated / map | none (empty vs not) | n/a | no |

With implicit presence, `PATCH {price: 0}` and "price not mentioned" look identical on the wire. That is the
classic bug: a client means "set price to 0", the server sees "no price", and nothing changes, or worse, a
merge treats it as "reset".

`optional` in proto3 (available since protoc 3.15, 2021) is implemented as a **synthetic oneof** containing one
field. Python: `msg.HasField("price")`, `msg.ClearField("price")`. Go: the field becomes a pointer (`*int32`) and
you use `proto.Int32(0)`. Java: `hasPrice()`.

```python run

def encode_implicit(price):
    return f_varint(1, price) if price != 0 else b""   # proto3 default: zero values are skipped

def encode_explicit(price):
    return b"" if price is None else f_varint(1, price) # optional: send whenever set, even 0

for value in [None, 0, 5]:
    implicit = encode_implicit(value or 0)
    explicit = encode_explicit(value)
    print(f"{str(value):>4}: implicit={hx(implicit) or '(empty)':<8} explicit={hx(explicit) or '(empty)'}")
```

`None` and `0` collide under implicit presence; explicit presence keeps them apart (`08 00`).

## Editions: features instead of syntax versions

proto2 and proto3 hard-wired a bundle of behaviours. **Editions** (edition 2023 first supported in protobuf 27.0;
edition 2024 in protobuf 32.x; the protobuf.dev overview lists 2024 as the latest) replace `syntax = ...` with
`edition = "2023";` and individually overridable **features**, settable per file, message, field or enum.

| Feature | proto2 behaviour | proto3 behaviour | Edition 2023 default |
|---|---|---|---|
| `field_presence` | EXPLICIT | IMPLICIT | **EXPLICIT** |
| `enum_type` | CLOSED | OPEN | OPEN |
| `repeated_field_encoding` | EXPANDED | PACKED | PACKED |
| `utf8_validation` | NONE | VERIFY | VERIFY |
| `message_encoding` | LENGTH_PREFIXED (groups = DELIMITED) | LENGTH_PREFIXED | LENGTH_PREFIXED |
| `json_format` | LEGACY_BEST_EFFORT | ALLOW | ALLOW |

```protobuf
edition = "2023";
package acme.catalog.v1;

option features.field_presence = EXPLICIT;   // the 2023 default, shown for clarity

message Product {
  string sku = 1;
  int32 stock = 2 [features.field_presence = IMPLICIT];   // proto3-style for this field
  // no `optional` or `required` keywords in editions; presence is a feature:
  string legacy_id = 3 [features.field_presence = LEGACY_REQUIRED];   // what proto2 `required` becomes
}
```

proto2 groups become message fields with `[features.message_encoding = DELIMITED]`.

Edition 2024 adds symbol visibility (`export` / `local` keywords; nested symbols are local by default),
`import option` for importing only custom options, and removes `import weak`, `ctype` and `java_multiple_files`
in favour of features. Importantly, **editions do not change the wire format**: a proto3 file migrated to
`edition = "2023"` with the equivalent features (the `prototiller` tool automates this) produces identical bytes.

## Exercise: features for a syntax

Write `features_for(syntax)` returning a dict of `field_presence`, `enum_type` and `repeated_field_encoding`
for `"proto2"`, `"proto3"` and `"2023"`.

```python exercise id=features
def features_for(syntax):
    # TODO
    return {}

for s in ["proto2", "proto3", "2023"]:
    print(s, sorted(features_for(s).items()))
```

```text expect id=features
proto2 [('enum_type', 'CLOSED'), ('field_presence', 'EXPLICIT'), ('repeated_field_encoding', 'EXPANDED')]
proto3 [('enum_type', 'OPEN'), ('field_presence', 'IMPLICIT'), ('repeated_field_encoding', 'PACKED')]
2023 [('enum_type', 'OPEN'), ('field_presence', 'EXPLICIT'), ('repeated_field_encoding', 'PACKED')]
```

```python solution id=features
def features_for(syntax):
    table = {
        "proto2": ("EXPLICIT", "CLOSED", "EXPANDED"),
        "proto3": ("IMPLICIT", "OPEN", "PACKED"),
        "2023": ("EXPLICIT", "OPEN", "PACKED"),
    }
    p, e, r = table[syntax]
    return {"field_presence": p, "enum_type": e, "repeated_field_encoding": r}

for s in ["proto2", "proto3", "2023"]:
    print(s, sorted(features_for(s).items()))
```

## Exercise: migrate a proto3 message to edition 2023

What prototiller does for presence, by hand. Given proto3 fields as `(type, name, label)` with label `""` (plain
scalar), `"optional"`, `"repeated"` or `"message"` (a singular message-typed field), return the edition 2023 lines
that keep the **same** behaviour: plain scalars need `[features.field_presence = IMPLICIT]` because 2023 defaults to
explicit; `optional` simply drops the keyword (explicit is now the default); repeated and message fields are
unchanged. Field numbers are 1, 2, 3... in order.

```python exercise id=migrate
FIELDS = [("string", "sku", ""), ("int32", "stock", ""), ("int32", "discount", "optional"),
          ("string", "tags", "repeated"), ("Money", "price", "message")]

def migrate(fields):
    # TODO
    return []

print('edition = "2023";')
for line in migrate(FIELDS):
    print("  " + line)
```

```text expect id=migrate
edition = "2023";
  string sku = 1 [features.field_presence = IMPLICIT];
  int32 stock = 2 [features.field_presence = IMPLICIT];
  int32 discount = 3;
  repeated string tags = 4;
  Money price = 5;
```

```python solution id=migrate
FIELDS = [("string", "sku", ""), ("int32", "stock", ""), ("int32", "discount", "optional"),
          ("string", "tags", "repeated"), ("Money", "price", "message")]

def migrate(fields):
    out = []
    for number, (ftype, name, label) in enumerate(fields, start=1):
        if label == "":
            out.append(f"{ftype} {name} = {number} [features.field_presence = IMPLICIT];")
        elif label == "repeated":
            out.append(f"repeated {ftype} {name} = {number};")
        else:                                   # optional scalar or message: explicit is the 2023 default
            out.append(f"{ftype} {name} = {number};")
    return out

print('edition = "2023";')
for line in migrate(FIELDS):
    print("  " + line)
```

In practice prototiller often writes a file-level `option features.field_presence = IMPLICIT;` instead and marks the
formerly `optional` fields `EXPLICIT`; both spellings produce the same descriptors and the same bytes.

## Interview check

**Q: What does `optional` change in proto3?**
> It gives a scalar explicit presence: generated code gets `has`/`clear` (or a pointer in Go), and the value is serialized whenever set, even if it is zero. Internally it is a synthetic one-field oneof. The wire encoding of a set value is unchanged, so adding `optional` to an existing field is wire-compatible (a generated-code API change, though).

**Q: When should you use `optional`?**
> Whenever "unset" and "zero/empty" mean different things: partial updates, nullable business values (discount 0 vs no discount), and fields where a default could be mistaken for a choice. For enums, prefer an `_UNSPECIFIED` zero value.

**Q: What are Protobuf Editions?**
> The replacement for `syntax = "proto2"/"proto3"`: an `edition = "2023"` (or `"2024"`) file where each behaviour (presence, enum openness, packed encoding, UTF-8 checking, JSON handling) is a feature with per-edition defaults that can be overridden per file, message or field. It lets the language evolve without a "proto4" fork.

**Q: Does migrating to Editions change the bytes on the wire?**
> No. Editions describe the same behaviours proto2 and proto3 already had. A faithful migration (prototiller sets the features to reproduce the old semantics) yields identical serialization and generated APIs.

**Q: Edition 2023's default presence differs from proto3. Why does that matter?**
> 2023 defaults to EXPLICIT presence (proto2-like), so a plain field in a 2023 file behaves like proto3 `optional`. When migrating proto3 files you must set `field_presence = IMPLICIT` where you relied on implicit behaviour, or generated code and the wire behaviour for zero values change.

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
