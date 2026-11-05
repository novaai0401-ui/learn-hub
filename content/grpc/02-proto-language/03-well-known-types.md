---
title: Well-known types
description: Timestamp, Duration, Any, Struct and Value, FieldMask, Empty and the wrapper types, how they are encoded and how they map to JSON.
minutes: 15
objectives:
  - Use google.protobuf.Timestamp and Duration correctly, including their ranges and JSON form
  - Explain Any's type_url and when to use Any vs oneof
  - Know what the wrappers, Struct, Empty and FieldMask are for
---

## Explain it like I'm 10

Protocol Buffers comes with a set of ready-made message types for common needs, like a point in time, a length of time, "any message", or "nothing". Using them means every team and language agrees on the same shape.

Think of standard school forms everyone already knows: a date-of-birth box, a time box, a "see attached sheet" box, and a blank form for "no information needed". Instead of every class inventing its own date box, they all use the standard one.

Tiny example: google.protobuf.Timestamp holds seconds and nanoseconds since 1970 and turns into "2026-11-05T09:30:00Z" in JSON. Duration holds a length like "1.5s". Empty is used for "no input" or "no output". Any can hold any message plus a label saying what type it is.

Wrapper types like Int32Value let you tell "zero" apart from "not set".

Words to know:
- **Well-known types**: standard messages shipped with protobuf.
- **Timestamp / Duration**: a moment in time, and a length of time.
- **Any**: a container holding any message and its type URL.
- **Struct / Value**: messages that hold free-form JSON-like data.
- **FieldMask**: a list of field paths, used for partial updates.
- **Empty**: a message with no fields.
- **Wrapper types**: messages wrapping one scalar to show presence.

## The common ones

Imported from `google/protobuf/*.proto`, shipped with protoc and every runtime:

| Type | Fields | JSON form | Use for |
|---|---|---|---|
| `Timestamp` | `int64 seconds = 1; int32 nanos = 2;` (UTC since Unix epoch) | `"2026-10-29T12:00:00Z"` (RFC 3339) | points in time |
| `Duration` | `int64 seconds = 1; int32 nanos = 2;` (signed span) | `"1.500s"` | timeouts, intervals |
| `Any` | `string type_url = 1; bytes value = 2;` | `{"@type": "...", ...fields}` | an arbitrary message, e.g. error details |
| `Struct` / `Value` / `ListValue` | map of `Value` (null, number, string, bool, struct, list) | plain JSON object | genuinely schemaless JSON |
| `FieldMask` | `repeated string paths = 1;` | `"displayName,address.city"` (camelCase, comma-joined) | partial reads and updates |
| `Empty` | none | `{}` | `rpc Delete(...) returns (google.protobuf.Empty)` |
| wrappers: `Int32Value`, `StringValue`, `BoolValue`... | `value = 1` | the bare value or `null` | presence for scalars (largely superseded by `optional`) |

Rules worth knowing: Timestamp covers years 0001 to 9999 and `nanos` must be 0..999,999,999 (non-negative, even
for times before 1970); Duration's `seconds` and `nanos` must have the **same sign**, with a range of about +-10,000
years.

```python run
import datetime

def timestamp(dt):
    epoch = datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)
    delta = dt - epoch
    total_us = delta.days * 86400 * 10**6 + delta.seconds * 10**6 + delta.microseconds
    seconds, micros = divmod(total_us, 10**6)          # floor division keeps nanos non-negative
    msg = b""
    if seconds: msg += f_varint(1, seconds)
    if micros: msg += f_varint(2, micros * 1000)
    return seconds, micros * 1000, msg

for dt in [datetime.datetime(2026, 10, 29, 12, 0, 0, 250000, tzinfo=datetime.timezone.utc),
           datetime.datetime(1969, 12, 31, 23, 59, 59, 500000, tzinfo=datetime.timezone.utc)]:
    s, n, msg = timestamp(dt)
    print(dt.isoformat(), "->", {"seconds": s, "nanos": n}, hx(msg))
```

The second case is half a second **before** the epoch: `seconds = -1, nanos = 500000000`, not `seconds = 0,
nanos = -500000000`. The negative seconds varint costs 10 bytes, which is fine for a rare case.

In Python (protobuf runtime): `ts.FromDatetime(dt)`, `ts.ToDatetime()`, `ts.GetCurrentTime()`,
`dur.FromTimedelta(td)`. In Go: `timestamppb.Now()`, `timestamppb.New(t)`, `durationpb.New(d)`. In Java:
`com.google.protobuf.util.Timestamps.fromMillis(...)`.

## Any

```protobuf
import "google/protobuf/any.proto";
message Envelope { google.protobuf.Any payload = 1; }
```

`type_url` is `type.googleapis.com/<full.message.Name>`; the receiver looks the name up in its type registry to
unpack `value`. Python: `any_msg.Pack(user)`, `any_msg.Is(User.DESCRIPTOR)`, `any_msg.Unpack(user)`. Go:
`anypb.New(m)`, `a.UnmarshalTo(m)`.

**Any vs oneof**: oneof is a closed, compile-time set (typed, cheap, checked). Any is open-ended (plugins, error
details) but loses static typing, requires a registry for JSON, and is easy to abuse as "untyped bag". Prefer oneof
when you own all the variants.

## Exercise: encode a Duration

Implement `duration(seconds_float)` returning `(seconds, nanos)` with protobuf's rules: both have the same sign,
`|nanos| < 1e9`. Use integer nanoseconds `round(x * 1e9)` to avoid float error, then split toward zero.

```python exercise id=duration
def duration(x):
    total = round(x * 1_000_000_000)
    # TODO: split total into (seconds, nanos) with the SAME sign (truncate toward zero)
    return (0, 0)

for x in [1.5, -1.5, 0.000000001, -0.25, 3.0]:
    print(x, duration(x))
```

```text expect id=duration
1.5 (1, 500000000)
-1.5 (-1, -500000000)
1e-09 (0, 1)
-0.25 (0, -250000000)
3.0 (3, 0)
```

```python solution id=duration
def duration(x):
    total = round(x * 1_000_000_000)
    sign = -1 if total < 0 else 1
    s, n = divmod(abs(total), 1_000_000_000)
    return (sign * s, sign * n)

for x in [1.5, -1.5, 0.000000001, -0.25, 3.0]:
    print(x, duration(x))
```

Contrast with Timestamp, which uses floor division so `nanos` is always non-negative.

## Exercise: Timestamp from Unix microseconds

Write `to_timestamp(unix_micros)` returning `(seconds, nanos)` with Timestamp's rule (`0 <= nanos < 1e9`, so floor
division for negative times), and `valid(seconds, nanos)` checking the documented range: years 0001 to 9999, i.e.
`-62135596800 <= seconds <= 253402300799`.

```python exercise id=timestamp
def to_timestamp(unix_micros):
    # TODO
    return (0, 0)

def valid(seconds, nanos):
    # TODO
    return False

for us in [1_500_000, -1_500_000, -1, 0, 1793275200250000]:
    s, n = to_timestamp(us)
    print(us, (s, n), valid(s, n))
print(valid(253402300800, 0), valid(-62135596800, 0), valid(0, -1))
```

```text expect id=timestamp
1500000 (1, 500000000) True
-1500000 (-2, 500000000) True
-1 (-1, 999999000) True
0 (0, 0) True
1793275200250000 (1793275200, 250000000) True
False True False
```

```python solution id=timestamp
def to_timestamp(unix_micros):
    seconds, micros = divmod(unix_micros, 1_000_000)     # floor: micros is always >= 0
    return (seconds, micros * 1000)

def valid(seconds, nanos):
    return -62135596800 <= seconds <= 253402300799 and 0 <= nanos <= 999_999_999

for us in [1_500_000, -1_500_000, -1, 0, 1793275200250000]:
    s, n = to_timestamp(us)
    print(us, (s, n), valid(s, n))
print(valid(253402300800, 0), valid(-62135596800, 0), valid(0, -1))
```

`-1.5 s` is `(-2, 500000000)`: two seconds back, then half a second forward. A Duration of -1.5 s is
`(-1, -500000000)` instead; mixing the two rules up is a classic bug in hand-written converters.

## Interview check

**Q: Why use `Timestamp` instead of `int64 unix_millis`?**
> It is self-describing (always UTC, nanosecond precision), it maps to native time types in every language and to RFC 3339 in JSON, and everyone reading the schema knows its meaning. A raw int64 hides the unit and epoch.

**Q: How does a receiver know what is inside an `Any`?**
> The `type_url` ends with the fully qualified message name; the runtime looks it up in a type registry (descriptor pool) and parses `value`. JSON conversion requires that registry, because the fields are inlined next to `@type`.

**Q: Wrappers vs `optional`?**
> Both give presence for a scalar. Wrappers (`google.protobuf.Int32Value`) are messages, so they cost an extra length prefix and an object allocation, and were the pre-3.15 workaround. `optional` (protoc 3.15+) is the modern way; wrappers remain useful where JSON `null` must be distinguished, or for existing APIs.

**Q: What is `FieldMask` for?**
> Listing field paths for partial reads (`read_mask`) or partial updates (`update_mask`), so an update can say "only change display_name" and distinguish "set to empty" from "not mentioned". Module 6 implements it.

**Q: When is `Struct` appropriate?**
> When data is truly schemaless JSON from outside (user-defined metadata, JSON passthrough). It loses type safety and is verbose on the wire, so do not use it to avoid designing a schema.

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
