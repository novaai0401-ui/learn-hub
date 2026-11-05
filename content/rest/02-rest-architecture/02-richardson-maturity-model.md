---
title: The Richardson maturity model
description: Levels 0 to 3 (the swamp of POX, resources, HTTP verbs, hypermedia), the same operation at each level, and how to score a real API.
minutes: 11
objectives:
  - Describe each level with an example
  - Score an API by its request log
  - Explain what level 2 buys you over level 1
---

## Explain it like I'm 10

The Richardson Maturity Model is a simple ladder for describing how "RESTful" an API is, from level 0 to level 3. Each step uses more of the web's built-in ideas.

Think of a school office. At level 0, there is one letterbox and every note says inside what you want. At level 1, each department has its own letterbox. At level 2, notes use standard stamps like "please read", "please change", "please remove". At level 3, every reply also lists what you can do next, like "you may now collect your form at desk 3".

Tiny example: level 0 is POST /api with {"action":"getOrder","id":7}. Level 1 is POST /orders/7. Level 2 is GET /orders/7 with a 404 if missing. Level 3 adds links such as "cancel": "/orders/7/cancellation" in the reply.

Words to know:
- **Maturity model**: a ladder of levels describing progress.
- **POX**: Plain Old XML, sending everything to one endpoint.
- **Resource**: a thing with its own address, like /orders/7.
- **HTTP verbs**: using GET, POST, PUT and DELETE for their real meanings.
- **Hypermedia**: responses containing links to possible next actions.

## The four levels

Leonard Richardson's model (popularised by Martin Fowler, 2010) grades how much of the web an API uses.

| Level | Name | Looks like |
|---|---|---|
| 0 | Swamp of POX | one endpoint, one method: `POST /api` with `{"action": "getOrder", "id": 7}` |
| 1 | Resources | many URIs, still one verb: `POST /orders/7` with `{"action": "cancel"}` |
| 2 | HTTP verbs | `GET /orders/7`, `DELETE /orders/7`, proper status codes, caching works |
| 3 | Hypermedia controls | responses contain links telling the client what it can do next |

SOAP and JSON-RPC sit at level 0 *by design*; that is not a flaw for an RPC protocol. Most good public
APIs (Stripe, GitHub) are level 2 with a sprinkling of links.

```text
Level 0:  POST /api              {"method":"order.cancel","params":{"id":7}}   -> 200 {"error":"already shipped"}
Level 1:  POST /orders/7         {"action":"cancel"}                            -> 200 {"error":"already shipped"}
Level 2:  POST /orders/7/cancellation                                           -> 409 {"type":".../already-shipped"}
Level 3:  GET  /orders/7 -> {"status":"paid","_links":{"cancel":{"href":"/orders/7/cancellation","method":"POST"}}}
```

What level 2 buys: GETs are cacheable and safely retryable, errors are visible to every intermediary,
and generic tools (curl, gateways, monitoring) understand your traffic.

## Score an API from its log

```python run
import re

def level(log):
    paths = {p for _, p, _ in log}
    methods = {m for m, _, _ in log}
    if len(paths) == 1:
        return 0
    if methods == {"POST"}:
        return 1
    return 2

level0 = [("POST", "/rpc", 200), ("POST", "/rpc", 200)]
level1 = [("POST", "/orders/7", 200), ("POST", "/users/3", 200)]
level2 = [("GET", "/orders/7", 200), ("DELETE", "/orders/7", 204), ("POST", "/orders", 201)]
for name, log in [("level0", level0), ("level1", level1), ("level2", level2)]:
    print(name, "->", level(log))
```

## Exercise: a better scorer

Write `score(log)` where each entry is `(method, path, status, body)`. Return:
0 if one distinct path; 1 if several paths but only POST; 2 if several methods; 3 if additionally at
least one body contains a `"_links"` key (bodies are dicts). Also return 1 instead of 2 when every
status is 200 even though verbs vary (errors hidden in 200s are not level 2).

```python exercise id=score
def score(log):
    # TODO
    return 0

logs = {
    "rpc":       [("POST", "/api", 200, {}), ("POST", "/api", 200, {"error": "x"})],
    "resources": [("POST", "/orders/1", 200, {}), ("POST", "/users/2", 200, {})],
    "all200":    [("GET", "/orders/1", 200, {}), ("DELETE", "/orders/2", 200, {"error": "nope"})],
    "verbs":     [("GET", "/orders/1", 200, {}), ("POST", "/orders", 201, {}), ("GET", "/orders/9", 404, {})],
    "hyper":     [("GET", "/orders/1", 200, {"_links": {"self": "/orders/1"}}), ("DELETE", "/orders/2", 204, {})],
}
for name, log in logs.items():
    print(name, score(log))
```

```text expect id=score
rpc 0
resources 1
all200 1
verbs 2
hyper 3
```

```python solution id=score
def score(log):
    paths = {p for _, p, _, _ in log}
    methods = {m for m, _, _, _ in log}
    statuses = {s for _, _, s, _ in log}
    if len(paths) == 1:
        return 0
    if methods == {"POST"} or statuses == {200}:
        return 1
    if any("_links" in body for *_, body in log):
        return 3
    return 2

logs = {
    "rpc":       [("POST", "/api", 200, {}), ("POST", "/api", 200, {"error": "x"})],
    "resources": [("POST", "/orders/1", 200, {}), ("POST", "/users/2", 200, {})],
    "all200":    [("GET", "/orders/1", 200, {}), ("DELETE", "/orders/2", 200, {"error": "nope"})],
    "verbs":     [("GET", "/orders/1", 200, {}), ("POST", "/orders", 201, {}), ("GET", "/orders/9", 404, {})],
    "hyper":     [("GET", "/orders/1", 200, {"_links": {"self": "/orders/1"}}), ("DELETE", "/orders/2", 204, {})],
}
for name, log in logs.items():
    print(name, score(log))
```

## Interview check

**Q: Describe the Richardson maturity model.**
> Level 0: one URI, one method, RPC tunnelled over HTTP. Level 1: individual resources with URIs. Level 2: correct use of HTTP methods and status codes. Level 3: hypermedia controls, the client discovers actions through links.

**Q: Is level 3 always the goal?**
> No. It is a model for understanding, not a ladder you must climb. Level 2 gives most of the practical benefits (caching, retries, tooling). Level 3 pays off when clients must survive server-driven workflow changes, which is rare for first-party clients.

**Q: Where does gRPC or GraphQL sit?**
> Not on the scale; they are different styles. GraphQL is typically one URI with POST (level 0 shape) but a strongly typed schema. gRPC is RPC over HTTP/2. The model only grades how much of HTTP's REST semantics you use.

**Q: What breaks if you return 200 for errors?**
> You fall back to level 1 in practice: caches store errors, monitors miss them, clients cannot distinguish retryable from permanent failures without parsing bodies.

**Q: How do you model a non-CRUD action like "cancel" at level 2?**
> Either as a state change (`PATCH /orders/7 {"status":"cancelled"}`) when it is a simple transition, or as a sub-resource noun (`POST /orders/7/cancellation`) when it has its own data, rules or audit. Avoid verbs in paths like `/cancelOrder`.
