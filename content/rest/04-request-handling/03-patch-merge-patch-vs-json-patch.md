---
title: PATCH, JSON Merge Patch vs JSON Patch
description: PUT vs PATCH, RFC 7396 merge patch and its null and array limits, RFC 6902 operations with JSON Pointer, atomicity, error codes and Accept-Patch, with both appliers written from scratch.
minutes: 20
objectives:
  - Implement RFC 7396 and RFC 6902 appliers
  - Explain what merge patch cannot express
  - Make PATCH safe with atomic application and If-Match
---

## Explain it like I'm 10

PATCH changes part of a resource instead of replacing all of it. But the server needs to know how to read your change. Two standard formats exist: merge patch, which is simple, and JSON Patch, which is a precise list of steps.

Think of correcting a form. Merge patch is handing back a sticky note with only the boxes you want changed: "phone: 0123". To clear a box, you write "null". JSON Patch is a numbered instruction list: "1. replace phone with 0123. 2. remove the second email. 3. check the name is still Ana". If any step fails, none of them happen.

Tiny example: the profile {"name":"Ana","pets":["cat","dog"]}. Merge patch {"pets":["fish"]} replaces the whole pets list. JSON Patch [{"op":"add","path":"/pets/-","value":"fish"}] adds one fish to the end.

Words to know:
- **PATCH**: an HTTP method for partial changes.
- **Merge patch (RFC 7396)**: a JSON object of fields to set, with null to remove.
- **JSON Patch (RFC 6902)**: a list of operations like add, remove, replace, move, copy and test.
- **JSON Pointer**: a path into a JSON document, like /pets/0.
- **Atomic**: all changes happen, or none do.
- **Accept-Patch**: a header listing patch formats a server supports.

## Why PATCH needs a format

`PUT` replaces the whole representation; a client that omits a field it did not know about deletes it
(the "lost field" problem with old clients). `PATCH` (RFC 5789) sends a **patch document** describing
changes, and its media type says how to interpret it. Two standards:

| | JSON Merge Patch (RFC 7396) | JSON Patch (RFC 6902) |
|---|---|---|
| Media type | `application/merge-patch+json` | `application/json-patch+json` |
| Looks like | a partial copy of the resource | a list of operations |
| Example | `{"name": "Ada", "phone": null}` | `[{"op": "replace", "path": "/name", "value": "Ada"}]` |
| Delete a field | `null` | `remove` |
| Set a field to null | **impossible** | `replace` with `null` |
| Change one array element | **impossible**: arrays are replaced wholesale | `/tags/2`, `/tags/-` to append |
| Conditions | none | `test` op, applied atomically |
| Readability | excellent | verbose |

Servers advertise support with `Accept-Patch: application/merge-patch+json, application/json-patch+json`
(in an OPTIONS response or a 415). Error codes from RFC 5789: **415** unsupported patch type, **422** the
patch is valid but cannot be applied (e.g. invalid result), **409** conflict with state (failed `test`).
A plain `application/json` body to PATCH is usually treated as merge-patch semantics in practice; say so
in your docs.

## Merge patch, from scratch

```python run
import copy, json

def merge_patch(target, patch):
    if not isinstance(patch, dict):
        return copy.deepcopy(patch)                   # non-object patch replaces the target
    result = copy.deepcopy(target) if isinstance(target, dict) else {}
    for key, value in patch.items():
        if value is None:
            result.pop(key, None)                     # null means delete
        else:
            result[key] = merge_patch(result.get(key), value)
    return result

# The example from RFC 7396 section 3
target = {"title": "Goodbye!", "author": {"givenName": "John", "familyName": "Doe"},
          "tags": ["example", "sample"], "content": "This will be unchanged"}
patch = {"title": "Hello!", "phoneNumber": "+01-123-456-7890", "author": {"familyName": None}, "tags": ["example"]}
print(json.dumps(merge_patch(target, patch), indent=1))
```

## JSON Patch, from scratch

A path is a **JSON Pointer** (RFC 6901): `/a/b/0`, with `~1` for `/` and `~0` for `~`, and `-` meaning
"after the last array element". Operations run in order, and the whole patch is **atomic**: if any
operation fails (including `test`), nothing is applied.

```python run
import copy

def parse_pointer(p):
    if p == "":
        return []
    return [t.replace("~1", "/").replace("~0", "~") for t in p.split("/")[1:]]

def resolve_parent(doc, tokens):
    node = doc
    for t in tokens[:-1]:
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node, tokens[-1]

def get(doc, path):
    node = doc
    for t in parse_pointer(path):
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node

def add(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent.insert(len(parent) if key == "-" else int(key), value)
    else:
        parent[key] = value

def remove(doc, path):
    parent, key = resolve_parent(doc, parse_pointer(path))
    return parent.pop(int(key) if isinstance(parent, list) else key)

def replace(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent[int(key)] = value
    else:
        if key not in parent:
            raise ValueError(f"replace target {path} does not exist")
        parent[key] = value

def apply_patch(doc, ops):
    doc = copy.deepcopy(doc)                         # atomic: work on a copy
    for op in ops:
        kind = op["op"]
        if kind == "add":       add(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "remove":  remove(doc, op["path"])
        elif kind == "replace": replace(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "move":    add(doc, op["path"], remove(doc, op["from"]))
        elif kind == "copy":    add(doc, op["path"], copy.deepcopy(get(doc, op["from"])))
        elif kind == "test":
            if get(doc, op["path"]) != op["value"]:
                raise ValueError(f"test failed at {op['path']}")
        else:
            raise ValueError(f"unknown op {kind}")
    return doc

doc = {"name": "Ada", "tags": ["a", "b"], "a/b": 1}
print(apply_patch(doc, [{"op": "add", "path": "/tags/-", "value": "c"},
                        {"op": "replace", "path": "/a~1b", "value": None}]))
try:
    apply_patch(doc, [{"op": "replace", "path": "/name", "value": "X"},
                      {"op": "test", "path": "/name", "value": "Ada"}])
except ValueError as e:
    print("409:", e, "| original untouched:", doc["name"])
```

`replace` requires the target to exist (unlike `add`, which creates or overwrites object members).

## Production

```python
# FastAPI: merge-patch via Pydantic, the common approach
@app.patch("/users/{uid}")
async def patch_user(uid: str, body: UserPatch, if_match: str = Header()):
    changes = body.model_dump(exclude_unset=True)       # absent != null
    ...
```

```java
// Spring: jakarta.json supports both
JsonMergePatch mp = Json.createMergePatch(Json.createReader(req.getInputStream()).readValue());
JsonPatch jp = Json.createPatch(jsonArray);
```

Libraries: Python `jsonpatch` / `json-merge-patch`, JS `fast-json-patch`, Java `jakarta.json`. Always
validate the **result** against your schema and authorize the touched fields (mass assignment, module 9),
and combine PATCH with `If-Match` (module 7) so concurrent patches do not silently interleave.

## Exercise 1: merge patch

Implement `merge_patch(target, patch)`.

```python exercise id=merge
def merge_patch(target, patch):
    # TODO
    return target

print(merge_patch({"a": 1, "b": {"c": 2, "d": 3}}, {"b": {"c": None, "e": 4}, "f": 5}))
print(merge_patch({"a": [1, 2]}, {"a": [3]}))
print(merge_patch({"a": 1}, [1]))
print(merge_patch({"a": {"b": 1}}, {"a": "x"}))
print(merge_patch({"a": "x"}, {"a": {"b": None, "c": 1}}))
```

```text expect id=merge
{'a': 1, 'b': {'d': 3, 'e': 4}, 'f': 5}
{'a': [3]}
[1]
{'a': 'x'}
{'a': {'c': 1}}
```

```python solution id=merge
import copy

def merge_patch(target, patch):
    if not isinstance(patch, dict):
        return copy.deepcopy(patch)
    result = copy.deepcopy(target) if isinstance(target, dict) else {}
    for key, value in patch.items():
        if value is None:
            result.pop(key, None)
        else:
            result[key] = merge_patch(result.get(key), value)
    return result

print(merge_patch({"a": 1, "b": {"c": 2, "d": 3}}, {"b": {"c": None, "e": 4}, "f": 5}))
print(merge_patch({"a": [1, 2]}, {"a": [3]}))
print(merge_patch({"a": 1}, [1]))
print(merge_patch({"a": {"b": 1}}, {"a": "x"}))
print(merge_patch({"a": "x"}, {"a": {"b": None, "c": 1}}))
```

## Exercise 2: predict a JSON Patch

Using the `apply_patch` from above (it is included), print the result of this patch. Work it out on paper
first.

```python exercise id=jsonpatch
import copy

def parse_pointer(p):
    return [] if p == "" else [t.replace("~1", "/").replace("~0", "~") for t in p.split("/")[1:]]

def resolve_parent(doc, tokens):
    node = doc
    for t in tokens[:-1]:
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node, tokens[-1]

def get(doc, path):
    node = doc
    for t in parse_pointer(path):
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node

def add(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent.insert(len(parent) if key == "-" else int(key), value)
    else:
        parent[key] = value

def remove(doc, path):
    parent, key = resolve_parent(doc, parse_pointer(path))
    return parent.pop(int(key) if isinstance(parent, list) else key)

def replace(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent[int(key)] = value
    else:
        if key not in parent:
            raise ValueError(f"replace target {path} does not exist")
        parent[key] = value

def apply_patch(doc, ops):
    doc = copy.deepcopy(doc)
    for op in ops:
        kind = op["op"]
        if kind == "add":       add(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "remove":  remove(doc, op["path"])
        elif kind == "replace": replace(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "move":    add(doc, op["path"], remove(doc, op["from"]))
        elif kind == "copy":    add(doc, op["path"], copy.deepcopy(get(doc, op["from"])))
        elif kind == "test":
            if get(doc, op["path"]) != op["value"]:
                raise ValueError(f"test failed at {op['path']}")
    return doc

doc = {"name": "Ada", "tags": ["a", "b"], "meta": {"v": 1}}
ops = [
    {"op": "test", "path": "/meta/v", "value": 1},
    {"op": "replace", "path": "/name", "value": "Ada L"},
    {"op": "add", "path": "/tags/-", "value": "c"},
    {"op": "add", "path": "/tags/0", "value": "z"},
    {"op": "remove", "path": "/tags/2"},
    {"op": "move", "from": "/meta/v", "path": "/version"},
    {"op": "copy", "from": "/name", "path": "/display"},
]
# TODO: print the patched document, then try a patch whose second op is
# {"op": "test", "path": "/meta/v", "value": 2} after a replace of /name, and print
# "conflict: <message>" and the unchanged name.
```

```text expect id=jsonpatch
{'name': 'Ada L', 'tags': ['z', 'a', 'c'], 'meta': {}, 'version': 1, 'display': 'Ada L'}
conflict: test failed at /meta/v
Ada
```

```python solution id=jsonpatch
import copy

def parse_pointer(p):
    return [] if p == "" else [t.replace("~1", "/").replace("~0", "~") for t in p.split("/")[1:]]

def resolve_parent(doc, tokens):
    node = doc
    for t in tokens[:-1]:
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node, tokens[-1]

def get(doc, path):
    node = doc
    for t in parse_pointer(path):
        node = node[int(t)] if isinstance(node, list) else node[t]
    return node

def add(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent.insert(len(parent) if key == "-" else int(key), value)
    else:
        parent[key] = value

def remove(doc, path):
    parent, key = resolve_parent(doc, parse_pointer(path))
    return parent.pop(int(key) if isinstance(parent, list) else key)

def replace(doc, path, value):
    parent, key = resolve_parent(doc, parse_pointer(path))
    if isinstance(parent, list):
        parent[int(key)] = value
    else:
        if key not in parent:
            raise ValueError(f"replace target {path} does not exist")
        parent[key] = value

def apply_patch(doc, ops):
    doc = copy.deepcopy(doc)
    for op in ops:
        kind = op["op"]
        if kind == "add":       add(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "remove":  remove(doc, op["path"])
        elif kind == "replace": replace(doc, op["path"], copy.deepcopy(op["value"]))
        elif kind == "move":    add(doc, op["path"], remove(doc, op["from"]))
        elif kind == "copy":    add(doc, op["path"], copy.deepcopy(get(doc, op["from"])))
        elif kind == "test":
            if get(doc, op["path"]) != op["value"]:
                raise ValueError(f"test failed at {op['path']}")
    return doc

doc = {"name": "Ada", "tags": ["a", "b"], "meta": {"v": 1}}
ops = [
    {"op": "test", "path": "/meta/v", "value": 1},
    {"op": "replace", "path": "/name", "value": "Ada L"},
    {"op": "add", "path": "/tags/-", "value": "c"},
    {"op": "add", "path": "/tags/0", "value": "z"},
    {"op": "remove", "path": "/tags/2"},
    {"op": "move", "from": "/meta/v", "path": "/version"},
    {"op": "copy", "from": "/name", "path": "/display"},
]
print(apply_patch(doc, ops))
try:
    apply_patch(doc, [{"op": "replace", "path": "/name", "value": "X"},
                      {"op": "test", "path": "/meta/v", "value": 2}])
except ValueError as e:
    print("conflict:", e)
print(doc["name"])
```

Trace it: `test` passes; `name` becomes "Ada L"; tags `[a, b, c]`, then insert `z` at 0 gives
`[z, a, b, c]`, then remove index 2 (`b`) gives `[z, a, c]`; `move` takes `v` out of `meta` (leaving `{}`)
and adds `version`; `copy` duplicates `name` into `display`. The failing patch throws before returning, and
because we patched a deep copy the original document is untouched: that is what "atomic" means.

## Interview check

**Q: PUT vs PATCH?**
> PUT replaces the whole representation at the URI (idempotent; omitted fields are removed). PATCH applies a patch document describing partial changes; its semantics depend on the patch media type, and it is not idempotent by definition.

**Q: JSON Merge Patch vs JSON Patch: when do you use which?**
> Merge patch for simple field updates on object-shaped resources: readable and matches the resource shape. JSON Patch when you need to set explicit nulls, edit array elements, move/copy, or make changes conditional with `test`, at the cost of verbosity.

**Q: What can JSON Merge Patch not express?**
> Setting a value to `null` (null means delete), and changing part of an array (arrays are replaced wholesale). It also has no conditional or ordered semantics.

**Q: How do you make PATCH safe under concurrency?**
> Require `If-Match` with the ETag you read; the server applies the patch only if the current ETag matches, else 412 (and 428 if the header is missing). JSON Patch `test` operations add field-level preconditions inside the patch.

**Q: Which status codes does a PATCH endpoint return?**
> 200 with the updated resource (or 204), 415 with `Accept-Patch` for an unsupported patch type, 400 for a malformed patch, 422 when it cannot be applied or the result fails validation, 409 for a state conflict or failed `test`, 412 for a failed `If-Match`.
