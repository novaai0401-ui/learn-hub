---
title: Versioning strategies
description: URI, header, media-type and date-based versioning compared, what a version actually covers, and Stripe-style version transforms implemented from scratch.
minutes: 16
objectives:
  - Compare the four versioning mechanisms on caching, routing and DX
  - Know when you need a new version at all
  - Implement date-pinned versions with a chain of response transforms
---

## Explain it like I'm 10

APIs change over time, but existing clients must keep working. Versioning is how an API offers new behaviour without breaking old users. There are several ways to say which version you want.

Think of a board game that gets new rules. You can print "Edition 2" on the box (a version in the address), put a sticker inside (a header), or let each family keep playing by the rules from the year they bought it (date-pinned versions). The best plan is to add new things in ways old players can simply ignore, so you rarely need a new edition at all.

Tiny example: /v2/orders puts the version in the path. API-Version: 2026-11-05 picks a dated version. A Stripe-style server stores data in the newest shape and runs small "transform" steps to turn answers back into older shapes for old clients.

Words to know:
- **Version**: a named set of API behaviours.
- **Breaking change**: a change that makes existing clients fail.
- **URI versioning**: the version in the path, like /v2.
- **Header versioning**: the version in a request header.
- **Media-type versioning**: the version inside the Accept format.
- **Date-based versioning**: choosing behaviour by a release date.
- **Transform**: code that converts between version shapes.

## First: avoid needing versions

Most change can be **additive** and therefore non-breaking (next lesson). A new major version is a
cost multiplier: two code paths, two docs, migration support. Version when you must break, not as a
habit.

## The mechanisms

| Mechanism | Example | Pros | Cons |
|---|---|---|---|
| URI path | `/v1/orders` | obvious, cacheable, easy routing at the gateway, visible in logs | "the same resource" has two URIs; tempts big-bang v2 rewrites |
| Query parameter | `/orders?api-version=2024-10-21` (Azure) | easy to try | easy to forget; caching keys on query |
| Custom header | `Stripe-Version: 2026-03-25`, `X-GitHub-Api-Version: 2022-11-28` | clean URIs, fine-grained | invisible in browser and logs unless you log it; needs `Vary` if cached |
| Media type | `Accept: application/vnd.acme.order.v2+json` | most REST-pure, per-resource versions | awkward tooling, rare in practice |

**Date-based versions** (Stripe, GitHub, Azure) name a version by release date and change it in small
steps. Stripe pins each account to the version current at signup; requests may override with the header.
Internally the code runs only the **latest** version, and a chain of "version change" modules transforms
requests and responses backwards for older pins. This keeps one implementation and many compatible
contracts.

Major-version URI paths (`/v1`, `/v2`) remain the most common choice for public APIs; it is a fine
default when breaking changes are rare.

## Date-pinned transforms

```python run
LATEST = {"id": "cus_1", "full_name": "Ada Lovelace", "balance": {"amount": 1999, "currency": "EUR"},
          "tax_ids": ["GB123"]}

def rename_full_name(d):            # 2025-01-15: 'name' became 'full_name'
    d["name"] = d.pop("full_name")
    return d

def flatten_balance(d):             # 2026-03-01: 'balance' became an object
    d["balance"] = d["balance"]["amount"]
    return d

def single_tax_id(d):               # 2026-07-10: 'tax_id' (string) became 'tax_ids' (array)
    ids = d.pop("tax_ids")
    d["tax_id"] = ids[0] if ids else None
    return d

CHANGES = [("2025-01-15", rename_full_name), ("2026-03-01", flatten_balance), ("2026-07-10", single_tax_id)]

def render(resource, pinned):
    out = dict(resource)
    for date, downgrade in sorted(CHANGES, reverse=True):     # newest change first
        if pinned < date:
            out = downgrade(out)
    return out

for v in ["2024-11-01", "2026-01-01", "2026-05-01", "2026-10-01"]:
    print(v, render(LATEST, v))
```

```http
GET /v1/customers/cus_1 HTTP/1.1
Authorization: Bearer sk_test_...
Stripe-Version: 2026-03-25
```

## Rules that keep versioning sane

* Version the **whole API surface** (or Stripe-style the whole account), not each endpoint independently;
  mixing `v1` orders with `v3` customers is a matrix nobody can test.
* Default for requests without a version: the account pin or the **oldest supported** major, never
  "latest" (that silently breaks clients on every release).
* Log the effective version per request; you need it to know who to migrate.
* Webhook payloads are part of the contract: render them with the receiver's pinned version.
* Internal and BFF APIs consumed by clients you deploy together often need no versioning at all;
  coordinate with expand/contract instead.

## Exercise: version resolution

Write `resolve(headers, path, account_pin)` returning the effective version: a `/v<N>/` path prefix wins
and returns `"v<N>"`; otherwise an `api-version` header (case-insensitive) if it is in `SUPPORTED`;
an unsupported header returns `"400"`; otherwise the account pin.

```python exercise id=resolve
SUPPORTED = {"2025-01-15", "2026-03-01", "2026-07-10"}

def resolve(headers, path, account_pin):
    # TODO
    return account_pin

print(resolve({}, "/v2/orders", "2026-03-01"))
print(resolve({"Api-Version": "2026-07-10"}, "/orders", "2025-01-15"))
print(resolve({"api-version": "1999-01-01"}, "/orders", "2025-01-15"))
print(resolve({}, "/orders", "2025-01-15"))
```

```text expect id=resolve
v2
2026-07-10
400
2025-01-15
```

```python solution id=resolve
import re

SUPPORTED = {"2025-01-15", "2026-03-01", "2026-07-10"}

def resolve(headers, path, account_pin):
    m = re.match(r"^/v(\d+)/", path)
    if m:
        return f"v{m.group(1)}"
    lowered = {k.lower(): v for k, v in headers.items()}
    if "api-version" in lowered:
        v = lowered["api-version"]
        return v if v in SUPPORTED else "400"
    return account_pin

print(resolve({}, "/v2/orders", "2026-03-01"))
print(resolve({"Api-Version": "2026-07-10"}, "/orders", "2025-01-15"))
print(resolve({"api-version": "1999-01-01"}, "/orders", "2025-01-15"))
print(resolve({}, "/orders", "2025-01-15"))
```

## Exercise: upgrade old requests

Responses are transformed *backwards* (newest change first). Requests from old clients go the other way:
upgrade them *forwards* to the latest shape, **oldest change first**, before the one real implementation
sees them. Write `upgrade_request(body, pinned)` for the three changes in the cell above (for each change
whose date is after `pinned`): `name` -> `full_name`; integer `balance` -> `{"amount": n, "currency": "EUR"}`;
`tax_id` (string or `None`) -> `tax_ids` (a one-element list, or `[]`). Leave fields the client did not send
alone. Do not mutate the input.

```python exercise id=upgrade
import json

def upgrade_request(body, pinned):
    # TODO
    return body

old = {"name": "Ada", "balance": 5, "tax_id": "GB1"}
print(json.dumps(upgrade_request(old, "2024-11-01"), sort_keys=True))
print(json.dumps(upgrade_request({"full_name": "Ada", "tax_id": None}, "2026-05-01"), sort_keys=True))
print(json.dumps(upgrade_request({"name": "Bo"}, "2024-11-01"), sort_keys=True))
print(json.dumps(upgrade_request({"full_name": "Cy", "tax_ids": ["X"]}, "2026-10-01"), sort_keys=True))
print(old)
```

```text expect id=upgrade
{"balance": {"amount": 5, "currency": "EUR"}, "full_name": "Ada", "tax_ids": ["GB1"]}
{"full_name": "Ada", "tax_ids": []}
{"full_name": "Bo"}
{"full_name": "Cy", "tax_ids": ["X"]}
{'name': 'Ada', 'balance': 5, 'tax_id': 'GB1'}
```

```python solution id=upgrade
import json

def up_name(d):
    if "name" in d:
        d["full_name"] = d.pop("name")
    return d

def up_balance(d):
    if isinstance(d.get("balance"), int):
        d["balance"] = {"amount": d["balance"], "currency": "EUR"}
    return d

def up_tax(d):
    if "tax_id" in d:
        tid = d.pop("tax_id")
        d["tax_ids"] = [tid] if tid is not None else []
    return d

UPGRADES = [("2025-01-15", up_name), ("2026-03-01", up_balance), ("2026-07-10", up_tax)]

def upgrade_request(body, pinned):
    out = dict(body)
    for date, upgrade in sorted(UPGRADES):              # oldest change first
        if pinned < date:
            out = upgrade(out)
    return out

old = {"name": "Ada", "balance": 5, "tax_id": "GB1"}
print(json.dumps(upgrade_request(old, "2024-11-01"), sort_keys=True))
print(json.dumps(upgrade_request({"full_name": "Ada", "tax_id": None}, "2026-05-01"), sort_keys=True))
print(json.dumps(upgrade_request({"name": "Bo"}, "2024-11-01"), sort_keys=True))
print(json.dumps(upgrade_request({"full_name": "Cy", "tax_ids": ["X"]}, "2026-10-01"), sort_keys=True))
print(old)
```

Why the direction matters: each change module only knows "one step before me" and "me". Chaining them in
date order lets a 2024 client and a 2026 client share one handler, and adding a new version means writing
one new module, never touching the old ones. (`dict(body)` is a shallow copy, enough here because the
upgrades replace values rather than mutate nested ones.)

## Interview check

**Q: How do you version a REST API?**
> Prefer additive, non-breaking evolution so versions are rare. When breaking, choose one mechanism: URI major versions (`/v2`) for simplicity and gateway routing, or date-based header versions with account pinning (Stripe) for fine-grained evolution with one codebase. Document support windows and a deprecation process.

**Q: How does Stripe support years of versions with one codebase?**
> Each account is pinned to a version date. Code implements only the latest behaviour, and a chain of small version-change modules transforms requests and responses backwards for older pins, newest change first.

**Q: Downsides of header versioning?**
> Invisible in URLs, browser tests and many logs; caches need `Vary` on that header; some proxies strip unknown headers. You must log and surface the effective version.

**Q: What should happen when a request has no version?**
> Use the account's pinned version or the oldest supported version, never "latest", so clients do not break on deployments. GitHub defaults to its oldest supported date version for exactly this reason.

**Q: v1 to v2: what do you do with v1?**
> Run both from one implementation if possible (adapters), announce deprecation with dates, add `Deprecation` and `Sunset` headers and docs, track usage per client, contact heavy users, then return 410 after the sunset.
