---
title: The gRPC lab - a real server and client
description: Run workbench/grpc-lab locally with grpcio, compare the real bytes with this track's from-scratch encoder, and explore with grpcurl, debug tracing and deliberate breakages.
minutes: 15
objectives:
  - Generate code with grpcio-tools and run a real grpcio server and client
  - Predict the bytes grpcio produces using the from-scratch codec
  - Use the lab to reproduce deadline, streaming and schema-evolution behaviour for real
---

## Explain it like I'm 10

This lesson points you to a hands-on lab you can run on your own computer with real gRPC. You compare the real bytes with the encoder you built earlier, explore the server with command-line tools, and break things on purpose to see what happens.

Think of a science class. You have learned the theory of magnets from the textbook. Now you go to the lab, use real magnets, predict what will happen, test it, and try breaking the rules to see what goes wrong.

Tiny example: before running the lab, you predict that GetItemRequest(sku="apple") encodes to 0a 05 61 70 70 6c 65. Then client.py prints the real bytes from grpcio and you check they match. You can call methods with grpcurl, turn on debug tracing, or stop the server and watch the client retry and finally report UNAVAILABLE.

Words to know:
- **Lab**: a real, runnable project for experiments.
- **workbench/grpc-lab**: the folder in this project containing the lab.
- **grpcurl**: a command-line tool for calling gRPC servers.
- **Debug tracing**: detailed internal logs from the gRPC library.
- **Deliberate breakage**: causing a failure on purpose to learn from it.
- **Prediction**: writing down what you expect before you run it.

## What is in the lab

`workbench/grpc-lab/` (run it on your machine, not in the browser):

| File | Contents |
|---|---|
| `proto/inventory/v1/inventory.proto` | `InventoryService` with `GetItem` (unary), `ListItems` (server streaming), `UploadCounts` (client streaming), `Sync` (bidi) |
| `server.py` | grpcio sync server: a logging interceptor, `context.abort`, trailing metadata, `is_active()` checks, health service, reflection, keepalive and `max_connection_age` options, graceful shutdown |
| `client.py` | one reused channel, a service config with a retry policy, deadlines, metadata, `with_call` for trailers, error handling, all four call types |
| `requirements.txt` | grpcio, grpcio-tools, grpcio-health-checking, grpcio-reflection, grpcio-status |

```bash
cd workbench/grpc-lab
pip install -r requirements.txt
mkdir -p gen
python -m grpc_tools.protoc -I proto --python_out=gen --pyi_out=gen --grpc_python_out=gen proto/inventory/v1/inventory.proto
python server.py                       # terminal 1
python client.py                       # terminal 2
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext -d '{"sku":"apple"}' localhost:50051 inventory.v1.InventoryService/GetItem
grpcurl -plaintext -d '{"service":"inventory.v1.InventoryService"}' localhost:50051 grpc.health.v1.Health/Check
```

## Predict the bytes before you run it

`client.py` prints the serialized `GetItemRequest(sku="apple")`. The from-scratch codec from module 4 produces the
same bytes, because both follow the encoding spec:

```python run
schema = parse_proto(open_lab_proto())
req = encode(schema, "GetItemRequest", {"sku": "apple"})
print("GetItemRequest :", req.hex(" "))
print("gRPC frame     :", (bytes([0]) + len(req).to_bytes(4, "big") + req).hex(" "))
item = encode(schema, "Item", {"sku": "apple", "title": "Apple", "stock": 10})
print("Item           :", item.hex(" "))
print("decoded back   :", decode(schema, "Item", item))
```

(`open_lab_proto()` in the hidden setup returns the lab's proto without the Timestamp import, which this toy parser
does not resolve.) Run the lab and compare: `0a 05 61 70 70 6c 65` should match exactly.

## Experiments to run for real

1. **Deadline on a stream**: `ListItems` sleeps 0.2 s per item and the client uses `timeout=0.3`, so it receives one
   or two items and then `DEADLINE_EXCEEDED`. Raise it to 2 s.
2. **Retries**: stop the server and run the client; with `GRPC_VERBOSITY=debug GRPC_TRACE=retry` you see attempts
   and the final UNAVAILABLE.
3. **Schema evolution**: change `int32 stock = 3;` to `string stock = 3;` in a copy of the proto, regenerate only the
   client, and watch the field silently become empty (wire type mismatch, module 5).
4. **ZigZag**: `StockDelta.delta` is `sint32`; print `StockDelta(sku="apple", delta=-3).SerializeToString().hex()`.
5. **Health and shutdown**: Ctrl+C the server; it reports NOT_SERVING via `enter_graceful_shutdown()` and stops with a 5 s grace.

## Exercise: predict StockDelta bytes

Encode `StockDelta(sku="apple", delta=-3)` and `StockDelta(sku="banana", delta=2)` with the toy codec and print
their hex, then wrap both in gRPC frames back to back as a client-streaming request body would carry them.

```python exercise id=delta
schema = parse_proto(open_lab_proto())
# TODO: encode both, print each hex, then print the two 5-byte-prefixed frames concatenated
```

```text expect id=delta
0a 05 61 70 70 6c 65 10 05
0a 06 62 61 6e 61 6e 61 10 04
00 00 00 00 09 0a 05 61 70 70 6c 65 10 05 00 00 00 00 0a 0a 06 62 61 6e 61 6e 61 10 04
```

```python solution id=delta
schema = parse_proto(open_lab_proto())
a = encode(schema, "StockDelta", {"sku": "apple", "delta": -3})
b = encode(schema, "StockDelta", {"sku": "banana", "delta": 2})
print(a.hex(" "))
print(b.hex(" "))
frame = lambda m: bytes([0]) + len(m).to_bytes(4, "big") + m
print((frame(a) + frame(b)).hex(" "))
```

By hand: `-3` ZigZag is `5`, `+2` is `4`; field 2 varint tag is `10`.

## Interview check

**Q: What files does `grpc_tools.protoc` generate for Python and what is in each?**
> `_pb2.py` (message classes and the serialized descriptor), `_pb2.pyi` (type hints, with `--pyi_out`), and `_pb2_grpc.py` (the `Stub` client class, the `Servicer` base class and `add_..._to_server`).

**Q: How do you see what grpcio is doing on the wire?**
> `GRPC_VERBOSITY=debug` with `GRPC_TRACE` flags (`http`, `connectivity_state`, `retry`, `round_robin`...), channelz, grpcurl with `-v` to see headers and trailers, and Wireshark with the HTTP/2 dissector (with TLS keys or plaintext).

**Q: Why does the client in the lab call `channel_ready_future`?**
> To fail fast with a clear error if the server is not reachable at startup instead of failing on the first RPC; in production you usually rely on lazy connection plus wait-for-ready or retries.

**Q: How would you make this lab production-ready?**
> TLS or mTLS credentials, authentication interceptor, input validation with error details, an async server or a sized pool, OpenTelemetry, persistent storage with optimistic concurrency, a buf module with lint and breaking checks, containerization with gRPC probes, and a load-balancing strategy.

**Q: Why does `ListItems` check `context.is_active()`?**
> So the server stops producing items as soon as the client cancels or the deadline passes, instead of doing work nobody will read. In grpcio the generator would otherwise keep running until its next yield fails.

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

def open_lab_proto():
    return '''
syntax = "proto3";
package inventory.v1;
message Item { string sku = 1; string title = 2; int32 stock = 3; }
message GetItemRequest { string sku = 1; }
message ListItemsRequest { string prefix = 1; }
message StockDelta { string sku = 1; sint32 delta = 2; }
message UploadCountsResponse { int32 accepted = 1; int32 rejected = 2; }
message StockLevel { string sku = 1; int32 stock = 2; }
'''
```
