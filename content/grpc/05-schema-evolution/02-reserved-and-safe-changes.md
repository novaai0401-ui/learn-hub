---
title: Reserved fields and a safe-change playbook
description: reserved numbers and names, deprecation, expand/contract migrations for type changes, enum evolution, and a mini breaking-change detector.
minutes: 16
objectives:
  - Delete fields safely with reserved and [deprecated = true]
  - Run a multi-step migration to change a field's type without breaking anyone
  - Implement the core of a breaking-change detector
---

## Explain it like I'm 10

When you remove a field, you must mark its number and name as reserved so nobody reuses them. Bigger changes, like changing a type, are done in safe steps. Enums and services have their own rules for changing safely.

Think of a retired football shirt number. When a famous player leaves, the club hangs the number up so nobody else wears it and causes confusion. To swap a player's position, the club first adds the new position, lets everyone get used to it, then removes the old one.

Tiny example: deleting field 4, "fax", means writing reserved 4; reserved "fax";. To change string price = 4 into a Money message: add Money price_v2 = 7, write both for a while, move readers over, stop writing price, then reserve 4 and "price". A small detector compares old and new schemas and flags dangerous changes.

Words to know:
- **reserved**: marks field numbers or names as permanently unusable.
- **Deprecation**: marking a field as going away, with [deprecated = true].
- **Expand and contract**: add the new field, migrate, then remove the old one.
- **Enum evolution**: safely adding or retiring enum values.
- **Breaking-change detector**: a tool that compares schema versions for unsafe edits.

## Deleting a field correctly

```protobuf
message Account {
  string id = 1;
  reserved 2, 15, 9 to 11;            // numbers that must never be reused
  reserved "balance_cents";           // the name too: protects JSON and text format
  int64 loyalty_points = 3;
}
```

Before deleting, mark it `[deprecated = true]` (generated code emits deprecation warnings in Java, Go comments,
C# `[Obsolete]`) and give consumers time to stop reading and writing it. Then delete and reserve in the same
change. Editions and proto3 both support `reserved`, with one syntax difference: proto2/proto3 write reserved
names as string literals (`reserved "balance_cents";`), while editions files write them as bare identifiers
(`reserved balance_cents;`) and reject the quoted form.

## Changing a type: expand and contract

You cannot change `string price = 4;` into a `Money` message in place. Do it in steps, each deployable alone:

1. **Expand**: add `Money price_v2 = 7;`. Writers fill **both** fields; readers prefer `price_v2` when present.
2. **Migrate** stored data and wait until every reader understands `price_v2` (all clients upgraded).
3. **Contract**: writers stop setting `price`; mark it deprecated.
4. **Delete** `price` and `reserved 4; reserved "price";`.

Here are the expand phase's three populations of readers and writers coexisting:

```python run
V1 = 'syntax = "proto3"; message Money { int64 units = 1; string currency = 2; } message Item { string sku = 1; string price = 4; }'
V2 = ('syntax = "proto3"; message Money { int64 units = 1; string currency = 2; } '
      'message Item { string sku = 1; string price = 4; Money price_v2 = 7; }')
s1, s2 = parse_proto(V1), parse_proto(V2)

def write_v2(sku, units, currency):                 # expand: dual-write
    return encode(s2, "Item", {"sku": sku, "price": f"{units} {currency}", "price_v2": {"units": units, "currency": currency}})

def read_v2(data):                                   # prefer the new field, fall back to the old one
    m = decode(s2, "Item", data)
    if "price_v2" in m:
        return m["price_v2"]["units"], m["price_v2"]["currency"], "from price_v2"
    units, cur = m["price"].split()
    return int(units), cur, "from legacy price"

old_record = encode(s1, "Item", {"sku": "a", "price": "500 EUR"})
new_record = write_v2("b", 700, "USD")
print("v2 reads old record:", read_v2(old_record))
print("v2 reads new record:", read_v2(new_record))
print("v1 reads new record:", decode(s1, "Item", new_record))
```

The old reader still gets `price` and silently keeps `price_v2` as an unknown field; nobody breaks.

The same pattern applies to splitting a field, moving a field into a oneof, or changing semantics. Changing the
*meaning* of a field (cents to dollars) without changing its type is the worst break: no tool can detect it.

## Evolving enums

* Adding a value is wire safe, but old clients see an unknown value: proto3 keeps the number, and code must have a
  default branch. Removing a value: `reserved 4; reserved "ORDER_STATUS_LOST";`.
* Never renumber values and never change the zero value's meaning.
* Adding a value to a **closed** (proto2) enum is more dangerous: old readers put it in unknown fields, so the
  field looks unset.

## Services evolve too

| Change | Effect |
|---|---|
| Add an RPC | safe (old servers return UNIMPLEMENTED for it) |
| Remove or rename an RPC, service or package | breaking: method path changes, old clients get UNIMPLEMENTED |
| Change request/response message type | breaking unless the new type is wire compatible |
| Unary to streaming (or back) | breaking: different call semantics and framing expectations |

## Exercise: a mini breaking-change detector

Write `breaking(old_src, new_src)` returning sorted messages for: a field number that disappeared without being
reserved (`"M: field 2 deleted without reserve"`), a field whose type changed (`"M.name: type a -> b"`), a field
number reused by a different name (`"M: field 3 renamed x -> y"`, which is binary-safe but breaks JSON; report it),
and a removed message (`"M: message removed"`).

```python exercise id=breaking
OLD = '''syntax = "proto3";
message Account { string id = 1; int64 balance_cents = 2; string nickname = 3; int32 tier = 4; }
message Legacy { string x = 1; }'''
NEW = '''syntax = "proto3";
message Account { string id = 1; string nick = 3; int64 tier = 4; int64 points = 5; }'''

def breaking(old_src, new_src):
    old, new = parse_proto(old_src), parse_proto(new_src)
    problems = []
    # TODO
    return sorted(problems)

for p in breaking(OLD, NEW):
    print(p)
print("fixed:", breaking(OLD.replace("message Legacy { string x = 1; }", ""),
                         NEW.replace("int64 points = 5;", "int64 points = 5; reserved 2;")
                            .replace("int64 tier", "int32 tier").replace("nick =", "nickname =")))
```

```text expect id=breaking
Account.tier: type int32 -> int64
Account: field 2 deleted without reserve
Account: field 3 renamed nickname -> nick
Legacy: message removed
fixed: []
```

```python solution id=breaking
OLD = '''syntax = "proto3";
message Account { string id = 1; int64 balance_cents = 2; string nickname = 3; int32 tier = 4; }
message Legacy { string x = 1; }'''
NEW = '''syntax = "proto3";
message Account { string id = 1; string nick = 3; int64 tier = 4; int64 points = 5; }'''

def breaking(old_src, new_src):
    old, new = parse_proto(old_src), parse_proto(new_src)
    problems = []
    for mname, omsg in old["messages"].items():
        if mname not in new["messages"]:
            problems.append(f"{mname}: message removed")
            continue
        nmsg = new["messages"][mname]
        nfields = {f["number"]: f for f in nmsg["fields"]}
        for f in omsg["fields"]:
            g = nfields.get(f["number"])
            if g is None:
                if f["number"] not in nmsg["reserved"]:
                    problems.append(f"{mname}: field {f['number']} deleted without reserve")
                continue
            if g["type"] != f["type"]:
                problems.append(f"{mname}.{g['name']}: type {f['type']} -> {g['type']}")
            if g["name"] != f["name"]:
                problems.append(f"{mname}: field {f['number']} renamed {f['name']} -> {g['name']}")
    return sorted(problems)

for p in breaking(OLD, NEW):
    print(p)
print("fixed:", breaking(OLD.replace("message Legacy { string x = 1; }", ""),
                         NEW.replace("int64 points = 5;", "int64 points = 5; reserved 2;")
                            .replace("int64 tier", "int32 tier").replace("nick =", "nickname =")))
```

Real `buf breaking` has categories: `FILE` (strictest, also generated-code compatibility), `PACKAGE`, `WIRE_JSON`
and `WIRE`. Under `WIRE`, the int32 to int64 change and the rename would be allowed; under `FILE`, both are breaking.

## Interview check

**Q: How do you delete a field safely?**
> Deprecate it, wait until no reader or writer depends on it, then delete it and add both its number and name to `reserved`. The number protects binary data and old clients; the name protects JSON, text format and field masks.

**Q: How do you change a field from string to a message?**
> Expand and contract: add a new field with a new number, dual-write, migrate readers to prefer the new field, backfill stored data, stop writing the old one, then delete and reserve it. Never change the type in place.

**Q: Is adding an enum value backward compatible?**
> On the wire yes. Semantically, old clients see a value they do not know: open enums keep the integer, closed enums drop it into unknown fields. Clients must handle unknown values, and servers should not send new values to clients that cannot handle them if it matters (gate by client version or capability).

**Q: What changes can no tool detect?**
> Semantic changes with an unchanged schema: units (cents to dollars), meaning of an enum value, a field becoming required in practice, ordering guarantees, or new validation rules. Those need versioning discipline, documentation and contract tests.

**Q: Is adding a new RPC to a service breaking?**
> No. Old servers return UNIMPLEMENTED if a new client calls it, so clients should handle that during rollout. Removing or renaming an RPC, service or package is breaking because the method path changes.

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
