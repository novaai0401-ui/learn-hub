---
title: What an API is
description: APIs as contracts between independently deployed programs, what makes a web API different from a library API, and where REST fits.
minutes: 10
objectives:
  - Define an API as a contract, not as code
  - Distinguish the interface from the implementation
  - Place REST among API styles
---

## Explain it like I'm 10

An API is an agreement about how two programs talk to each other. One program offers a service, and the other uses it, without either needing to know how the other is built inside.

Think of ordering at a restaurant. The menu is the agreement: you can ask for these dishes, in these sizes, and this is what arrives. You do not need to know the kitchen's recipes, and the kitchen can change its ovens as long as the dishes still match the menu. But if the waiter always brings the chips first, some customers start to rely on that too, even though the menu never promised it.

Tiny example: a weather app asks a weather service "GET /forecast?city=Leeds" and gets back {"temp": 12}. The two programs were built by different teams and can be updated separately.

Words to know:
- **API**: Application Programming Interface, the agreed way programs talk.
- **Contract**: the promises an API makes about requests and responses.
- **Web API**: an API used over the network, usually with HTTP.
- **Library API**: an API used by code inside the same program.
- **REST**: one popular style for designing web APIs.
- **Hyrum's law**: with enough users, every visible behaviour becomes something someone depends on.

## An API is a contract

An **Application Programming Interface** is the set of promises one program makes to another: which
operations exist, what inputs they take, what they return, and how they fail. The code behind it can
change daily; the contract cannot, because somebody you do not control depends on it.

That is the core of API design. A library API is compiled against: when you break it the build fails.
A **web API** is called over a network by programs that were deployed months ago, on phones that never
update, by partners on a different release train. When you break it nothing fails at build time. It fails
in production, in someone else's system.

| | Library API | Web API |
|---|---|---|
| Transport | in-process function call | network message (usually HTTP) |
| Failure modes | exceptions | timeouts, partial failure, retries, duplicates |
| Upgrade | consumer recompiles | consumers upgrade on their own schedule, or never |
| Latency | nanoseconds | milliseconds to seconds |
| Trust | same process | the caller may be hostile |

Those last three rows explain most of this track: idempotency, versioning, caching and security all
exist because a network sits between the two parties.

## Styles of web API

* **RPC** (JSON-RPC, gRPC, SOAP): the contract is a set of procedures: `createOrder(...)`.
* **REST**: the contract is a set of **resources** identified by URIs and manipulated through a small
  uniform set of methods (`GET /orders/42`). It is an architectural style defined by Roy Fielding, not a
  protocol or a standard.
* **Query languages** (GraphQL): one endpoint, the client describes the shape it wants.
* **Event/async APIs** (webhooks, Kafka topics, AsyncAPI): the server pushes messages.

The rest of this lesson is a tiny experiment showing the difference between an interface and an
implementation. Two implementations, one contract, and a consumer that cannot tell them apart.

```python run
import json

# The contract: GET /users/{id} -> 200 {"id", "name"} or 404 {"error"}
def contract_check(handler):
    ok = handler("GET", "/users/1")
    missing = handler("GET", "/users/999")
    assert ok[0] == 200 and set(json.loads(ok[1])) == {"id", "name"}
    assert missing[0] == 404
    return "contract satisfied"

USERS = {1: "Ada"}

def impl_dict(method, path):                 # implementation 1: a dict
    uid = int(path.rsplit("/", 1)[1])
    if uid in USERS:
        return 200, json.dumps({"id": uid, "name": USERS[uid]})
    return 404, json.dumps({"error": "not found"})

ROWS = [(1, "Ada")]
def impl_rows(method, path):                 # implementation 2: a "table" scan
    uid = int(path.split("/")[-1])
    for rid, name in ROWS:
        if rid == uid:
            return 200, json.dumps({"name": name, "id": rid})   # key order differs: still fine
    return 404, json.dumps({"error": "no such user"})

print(contract_check(impl_dict))
print(contract_check(impl_rows))
```

The consumer depends on **status codes and field names**, not on key order or error wording. Deciding
precisely what is part of the contract (and documenting it) is the first job of an API designer.

## What counts as part of the contract (Hyrum's law)

"With a sufficient number of users of an API, all observable behaviours of your system will be depended
on by somebody." Key order, error message text, the default sort order, timing, even the length of IDs.
Senior designers make those explicit: document what is guaranteed and deliberately randomise or vary
what is not (some APIs shuffle unordered results in sandbox mode for exactly this reason).

## Exercise: write a contract checker

Write `check(handler)` returning a list of violations (strings) for this contract:
* `GET /items/{id}` for an existing id returns `200` with a JSON object that has an integer `id` and a string `title`.
* an unknown id returns `404`.

Print the violations for the two handlers provided.

```python exercise id=contract
import json

def good(method, path):
    i = int(path.split("/")[-1])
    if i == 1:
        return 200, json.dumps({"id": 1, "title": "Pen"})
    return 404, "{}"

def bad(method, path):
    i = int(path.split("/")[-1])
    if i == 1:
        return 200, json.dumps({"id": "1", "name": "Pen"})
    return 200, "null"

def check(handler):
    violations = []
    # TODO: call handler("GET", "/items/1") and handler("GET", "/items/2")
    return violations

print(check(good))
print(check(bad))
```

```text expect id=contract
[]
['id must be int', 'title must be str', 'unknown id must be 404']
```

```python solution id=contract
import json

def good(method, path):
    i = int(path.split("/")[-1])
    if i == 1:
        return 200, json.dumps({"id": 1, "title": "Pen"})
    return 404, "{}"

def bad(method, path):
    i = int(path.split("/")[-1])
    if i == 1:
        return 200, json.dumps({"id": "1", "name": "Pen"})
    return 200, "null"

def check(handler):
    violations = []
    status, body = handler("GET", "/items/1")
    if status != 200:
        violations.append("existing id must be 200")
    else:
        data = json.loads(body)
        if not isinstance(data.get("id"), int):
            violations.append("id must be int")
        if not isinstance(data.get("title"), str):
            violations.append("title must be str")
    status, _ = handler("GET", "/items/2")
    if status != 404:
        violations.append("unknown id must be 404")
    return violations

print(check(good))
print(check(bad))
```

This is a **consumer-driven contract test** in miniature; module 11 does it properly with OpenAPI.

## Interview check

**Q: What is an API, in one sentence a staff engineer would accept?**
> A versioned contract describing the operations, data shapes, error semantics and non-functional guarantees (auth, limits, latency) that one system offers to others, independent of how it is implemented.

**Q: Why is breaking a web API worse than breaking a library API?**
> Nothing fails at build time. Old clients (mobile apps, partner integrations) keep sending the old shape and break at runtime, on their schedule, often without you finding out until support tickets arrive. You cannot force them to upgrade.

**Q: Is REST a protocol?**
> No. REST is an architectural style (a set of constraints) described in Fielding's 2000 dissertation. HTTP is the protocol most REST APIs use; you can use HTTP without being RESTful, and most "REST APIs" are really HTTP+JSON RPC to some degree.

**Q: What is Hyrum's law and how does it change design?**
> Every observable behaviour will be depended on by someone. So you specify guarantees explicitly (ordering, error codes, ID formats), keep machine-readable error codes rather than parsing messages, and avoid leaking accidental behaviour you might want to change.

**Q: What non-functional properties belong in an API contract?**
> Authentication and scopes, rate limits, pagination limits, idempotency guarantees, consistency (read-your-writes or eventual), latency SLOs, deprecation policy and support windows.
