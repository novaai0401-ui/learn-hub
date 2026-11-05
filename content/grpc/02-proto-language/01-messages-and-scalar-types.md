---
title: Messages and scalar types
description: proto3 messages, field numbers, the 15 scalar types and how to choose between int32, sint32, fixed32 and friends, with their language mappings and defaults.
minutes: 15
objectives:
  - Write a proto3 message with correct field numbers and naming
  - Choose the right integer type for the data distribution
  - State the default value of every scalar type and why it matters
---

## Explain it like I'm 10

In gRPC you describe your data in a .proto file using the Protocol Buffers language. A message is like a form with numbered fields, and each field has a type, such as a whole number or text.

Think of a library form where each box has a number printed beside it: box 1 is name, box 2 is age. When the form is sent, only the box numbers and answers travel, not the box names. That is why the numbers matter so much and must never change.

Tiny example: message Pet { string name = 1; int32 age = 2; }. A pet named Rex aged 3 is sent as "field 1 = Rex, field 2 = 3". If age is 0, proto3 does not send it at all, and the reader just assumes 0.

There are 15 scalar types, and choosing between int32, sint32 and fixed32 changes how many bytes a number takes.

Words to know:
- **.proto file**: the schema file describing messages and services.
- **Message**: a structured record with fields.
- **Field number**: the permanent number that identifies a field on the wire.
- **Scalar type**: a basic type like int32, string, bool or double.
- **sint32 / fixed32**: types tuned for negative numbers, and for big or evenly spread numbers.
- **Default (zero value)**: the value assumed when a field is missing, like 0 or "".
- **proto3**: the current version of the proto language syntax.

## A message

```protobuf
syntax = "proto3";            // first non-comment line; without it protoc assumes proto2
package acme.orders.v1;

message Order {
  string order_id = 1;        // field name = field NUMBER; the number is what goes on the wire
  int64 customer_id = 2;
  double total = 3;
  bool gift = 4;
  bytes signature = 5;
  repeated string skus = 6;
}
```

* The **field number** identifies the field on the wire. The name only exists in generated code and in JSON.
  Renaming a field is wire-safe; renumbering is not (module 5).
* Valid numbers: 1 to 536,870,911 (2^29 - 1), excluding **19000-19999** (reserved for the implementation).
* Numbers **1-15** encode their tag in **one byte**; 16-2047 take two. Give hot, frequently set fields 1-15.
* Style (protobuf.dev style guide): `TitleCase` messages, `lower_snake_case` fields, `UPPER_SNAKE_CASE` enum
  values, file names `lower_snake_case.proto`.

## The scalar types

| proto | wire type | Python | Go | Java | Notes |
|---|---|---|---|---|---|
| `double` | I64 | float | float64 | double | 8 bytes always |
| `float` | I32 | float | float32 | float | 4 bytes always |
| `int32` | VARINT | int | int32 | int | negative values take **10 bytes** |
| `int64` | VARINT | int | int64 | long | same |
| `uint32` / `uint64` | VARINT | int | uint32 / uint64 | int / long (unsigned semantics) | |
| `sint32` / `sint64` | VARINT (ZigZag) | int | int32 / int64 | int / long | efficient for negative values |
| `fixed32` / `fixed64` | I32 / I64 | int | uint32 / uint64 | int / long | better than varint when values are often > 2^28 / 2^56 |
| `sfixed32` / `sfixed64` | I32 / I64 | int | int32 / int64 | int / long | signed fixed |
| `bool` | VARINT | bool | bool | boolean | |
| `string` | LEN | str | string | String | **must be valid UTF-8** |
| `bytes` | LEN | bytes | []byte | ByteString | arbitrary bytes |

In JavaScript, 64-bit integers do not fit a JS number exactly, so generated JS/TS code represents them as
strings or `bigint` depending on the generator; the proto JSON mapping writes int64 as a **string** for the same reason.

## Defaults: zero values are not sent

In proto3, a non-`optional` scalar has **implicit presence**: if it equals its default it is **not serialized**,
and a reader cannot tell "set to 0" from "never set".

| Type | Default |
|---|---|
| numbers | 0 |
| bool | false |
| string / bytes | empty |
| enum | the value numbered **0** |
| message field | not set (each language returns a default instance or null) |
| repeated / map | empty |

```python run
def size_of_varint(n):
    if n < 0:
        return 10
    size = 1
    while n >= 0x80:
        n >>= 7
        size += 1
    return size

for v in [0, 1, 127, 128, 300, 16383, 16384, 2**28, 2**31 - 1, -1]:
    print(f"int32 {v:>11}: {size_of_varint(v)} byte(s) of payload")
print("fixed32 always 4, fixed64 always 8, double always 8")
```

Rule of thumb: values usually below 2^28 → `int32/uint32`; often negative → `sint32/sint64`; hashes or ids
uniformly spread over 32/64 bits → `fixed32/fixed64`.

## Exercise: choose the type

Implement `best_int_type(values)` returning `"sint64"` if any value is negative, else `"fixed64"` if more than
half the values are at least 2^56, else `"uint64"`.

```python exercise id=bestint
def best_int_type(values):
    # TODO
    return ""

print(best_int_type([1, 5, 300]))
print(best_int_type([-3, 4, 9]))
print(best_int_type([2**60, 2**63 - 1, 7]))
print(best_int_type([2**60, 3, 7]))
```

```text expect id=bestint
uint64
sint64
fixed64
uint64
```

```python solution id=bestint
def best_int_type(values):
    if any(v < 0 for v in values):
        return "sint64"
    big = sum(1 for v in values if v >= 2**56)
    return "fixed64" if big * 2 > len(values) else "uint64"

print(best_int_type([1, 5, 300]))
print(best_int_type([-3, 4, 9]))
print(best_int_type([2**60, 2**63 - 1, 7]))
print(best_int_type([2**60, 3, 7]))
```

## Interview check

**Q: Why are field numbers, not names, important?**
> The wire format carries only `(field_number << 3) | wire_type` before each value. Names are for code and JSON. So you may rename freely for binary compatibility (it breaks JSON and reflection users), but changing or reusing a number corrupts data for old readers.

**Q: Why prefer field numbers 1-15 for frequent fields?**
> The tag is a varint of `number << 3 | type`; numbers up to 15 fit in 7 bits with the type, so the tag is one byte. 16-2047 need two bytes. Over billions of messages that matters.

**Q: Why is `int32` a bad choice for values that are often negative?**
> Negative int32 values are sign-extended to 64 bits and varint-encoded in 10 bytes. `sint32` ZigZag-encodes them, so -1 takes one byte.

**Q: What is the default of an enum field and why must value 0 exist?**
> The first value, which must be numbered 0 in proto3 (and in open enums under Editions). It is the value readers see when the field is absent, so name it `..._UNSPECIFIED` rather than giving it business meaning.

**Q: Can a proto3 reader tell "0" from "not set"?**
> Not for a plain scalar (implicit presence): zero values are not sent. Mark the field `optional` (or use a wrapper type or a message) to get explicit presence with `has_` methods. Message fields always have presence.
