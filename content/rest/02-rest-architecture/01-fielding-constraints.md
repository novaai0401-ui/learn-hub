---
title: Fielding's REST constraints
description: The six constraints from Fielding's dissertation, the property each one buys, and which ones typical "REST APIs" actually honour.
minutes: 14
objectives:
  - Name the six constraints and the property each one induces
  - Explain the four sub-constraints of the uniform interface
  - Judge an API against the constraints honestly
---

## Explain it like I'm 10

REST is not a file format or a library. It is a set of six rules, described by Roy Fielding, for building large networked systems. Each rule gives a benefit, such as easier caching or easier scaling.

Think of the rules for a big public library. Readers and librarians have separate jobs. Every request slip must contain everything needed, so any librarian can help you. Some books can be copied for home. Every book uses the same catalogue system. There may be several desks between you and the shelves. Sometimes the library lends you a small gadget to help you read.

Tiny example: "stateless" means each request carries all it needs. If a request says "page 2 of orders for user 42", any server can answer it, so you can add servers easily. If it just says "next page", only the server that remembers you can answer.

Words to know:
- **Constraint**: a design rule that restricts choices to gain a benefit.
- **Client-server**: separating the user side from the data side.
- **Stateless**: the server keeps no memory of earlier requests between them.
- **Cacheable**: responses say whether they may be reused.
- **Uniform interface**: everything is accessed the same standard way.
- **Layered system**: helpers like proxies can sit in between.
- **Code on demand**: the server may send code to run on the client; optional.

## REST is a set of constraints

Roy Fielding (co-author of HTTP/1.1) defined REST in chapter 5 of his 2000 dissertation by starting from
"no constraints" and adding them one by one, each buying a property for Web-scale systems.

| Constraint | What it says | Property it buys |
|---|---|---|
| **Client-server** | separate UI concerns from data storage | independent evolution, portability |
| **Stateless** | each request contains everything needed to understand it; no session state on the server | visibility, reliability, horizontal scalability |
| **Cache** | responses label themselves cacheable or not | efficiency, latency, scalability |
| **Uniform interface** | one generic interface for all resources | simplicity, visibility, decoupled evolution |
| **Layered system** | a client cannot tell whether it talks to the origin or an intermediary | proxies, gateways, CDNs, load balancers |
| **Code on demand** (optional) | servers may send executable code (JavaScript) | extensibility |

The **uniform interface** has four sub-constraints:
1. **Identification of resources**: every resource has a URI.
2. **Manipulation through representations**: clients change state by sending representations (JSON) of the desired state.
3. **Self-descriptive messages**: each message carries enough metadata (method, `Content-Type`, cache headers) for any intermediary to process it.
4. **Hypermedia as the engine of application state (HATEOAS)**: clients move through the application by following links in responses, not by building URIs from out-of-band knowledge.

## Stateless, by experiment

"Stateless" means no **client session** state on the server between requests. Resource state (the
database) is fine. The experiment below shows why: a stateful server breaks when a load balancer sends
the next request to another instance.

```python run
class StatefulServer:
    def __init__(self): self.sessions = {}
    def handle(self, req):
        if req["path"] == "/login":
            self.sessions[req["cookie"]] = req["user"]
            return 200, "logged in"
        user = self.sessions.get(req["cookie"])
        return (200, f"orders of {user}") if user else (401, "who are you?")

SECRET_USERS = {"tok-ada": "ada"}                 # stands in for verifying a signed token
class StatelessServer:
    def handle(self, req):
        user = SECRET_USERS.get(req.get("authorization"))
        return (200, f"orders of {user}") if user else (401, "who are you?")

def round_robin(servers, reqs):
    return [servers[i % len(servers)].handle(r) for i, r in enumerate(reqs)]

stateful = [StatefulServer(), StatefulServer()]
print(round_robin(stateful, [{"path": "/login", "cookie": "c1", "user": "ada"},
                             {"path": "/orders", "cookie": "c1"}]))

stateless = [StatelessServer(), StatelessServer()]
print(round_robin(stateless, [{"path": "/orders", "authorization": "tok-ada"},
                              {"path": "/orders", "authorization": "tok-ada"}]))
```

The stateful pair needs sticky sessions or a shared session store (which is just moving state into a
database). The stateless pair scales by adding boxes.

## Honest assessment

Most "REST APIs" are client-server, stateless, cacheable (in theory), and layered. They honour resource
identification and representations, partly honour self-descriptive messages (custom JSON without a
registered media type is not fully self-descriptive), and skip HATEOAS entirely. Fielding himself wrote
in 2008 that an API that is not hypertext-driven "cannot be RESTful". In interviews, say "HTTP API in the
REST style" and know which constraints you are dropping and why.

## Exercise: which constraint is violated?

For each design smell, return the constraint name it violates (one of `stateless`, `cache`,
`uniform interface`, `layered system`, `client-server`).

```python exercise id=violations
def violated(smell: str) -> str:
    # TODO: return the constraint
    return "?"

smells = [
    "server keeps a 'current page' cursor per user between calls",
    "every response says Cache-Control: no-store even for public catalog data",
    "POST /getUser and POST /deleteUser for everything",
    "client checks the response IP to decide if it reached the origin",
    "the server renders the mobile app's screen layout and the app cannot change it",
]
for s in smells:
    print(violated(s))
```

```text expect id=violations
stateless
cache
uniform interface
layered system
client-server
```

```python solution id=violations
def violated(smell: str) -> str:
    if "between calls" in smell:
        return "stateless"
    if "Cache-Control" in smell:
        return "cache"
    if "POST /" in smell:
        return "uniform interface"
    if "origin" in smell:
        return "layered system"
    return "client-server"

smells = [
    "server keeps a 'current page' cursor per user between calls",
    "every response says Cache-Control: no-store even for public catalog data",
    "POST /getUser and POST /deleteUser for everything",
    "client checks the response IP to decide if it reached the origin",
    "the server renders the mobile app's screen layout and the app cannot change it",
]
for s in smells:
    print(violated(s))
```

(The last one is debatable: server-driven UI is a deliberate trade-off. In an interview, say so.)

## Interview check

**Q: List the REST constraints.**
> Client-server, stateless, cache, uniform interface (resource identification, manipulation through representations, self-descriptive messages, HATEOAS), layered system, and optional code on demand.

**Q: Does "stateless" mean the server has no database?**
> No. It means no per-client conversational (session) state between requests; each request is self-contained. Resource state lives in the database. Authentication via a token sent on every request is stateless; a server-side session keyed by cookie is not (strictly), though it is common and fine with a shared store.

**Q: What does the layered-system constraint enable?**
> Intermediaries (CDNs, gateways, load balancers, caches) can be inserted transparently because clients cannot tell and messages are self-descriptive. It is also why you must not rely on client IPs without `Forwarded` handling.

**Q: Is your API RESTful?**
> Honest answer: it follows most constraints except HATEOAS, so by Fielding's definition it is not fully REST; it is a resource-oriented HTTP API (Richardson level 2). State which constraints you keep and the reasons.

**Q: Why does the uniform interface matter so much?**
> Generic semantics (GET is safe, PUT is idempotent, 304 means use your cache) let intermediaries and generic clients work without knowing your API. That is what makes caching, retries and tooling free. The price is efficiency: a generic interface is not optimised for any specific need.
