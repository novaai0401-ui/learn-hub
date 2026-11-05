---
title: Naming and representation conventions
description: Plural nouns, kebab-case paths, one casing for fields, IDs as strings, ISO 8601 timestamps, money in minor units, enums as strings, and a linter that enforces them.
minutes: 13
objectives:
  - Apply consistent naming for paths, query parameters and fields
  - Choose safe representations for IDs, time, money and enums
  - Automate the rules with a linter (as Spectral does)
---

## Explain it like I'm 10

Conventions are agreed habits for naming paths and writing values. They make every part of an API feel the same, so developers can guess correctly. A linter can check them automatically.

Think of a well-labelled kitchen. Every jar uses the same label style, dates are written one way, and prices always show pennies. Once you learn the system for one shelf, you can find anything.

Tiny example: use plural nouns in lowercase with dashes, like /gift-cards/abc123. Write times as 2026-11-05T09:30:00Z. Store money as whole minor units, like 1999 for £19.99, to avoid rounding errors. Send status as "shipped", not 3. Give IDs as strings, even if they look like numbers.

Words to know:
- **Convention**: a shared habit that everyone follows.
- **kebab-case**: words joined with dashes, like gift-cards.
- **camelCase / snake_case**: field naming styles; pick one.
- **ISO 8601**: the standard way to write dates and times.
- **Minor units**: the smallest money unit, like cents or pence.
- **Enum**: a fixed set of named values.
- **Linter**: a tool that checks rules automatically.

## Paths and parameters

* Plural nouns for collections: `/orders`, `/orders/{id}`. Not `/order`, not `/getOrders`.
* Lowercase, hyphens between words in path segments: `/payment-methods`. (Underscores disappear under
  link underlines and are less conventional.)
* Query parameters and JSON fields: one casing for the whole API. `snake_case` (Stripe, GitHub) or
  `camelCase` (Google, Microsoft). Never mix.
* No file extensions for format (`/orders.json`); use `Accept`.
* No API-level verbs except agreed custom methods.

## Field values

| Thing | Do | Why |
|---|---|---|
| IDs | strings, even if numeric today | JavaScript loses precision beyond 2^53; lets you change the format later |
| Timestamps | RFC 3339 / ISO 8601 in UTC with `Z`: `2026-10-29T14:03:00Z` | unambiguous, sortable |
| Dates | `2026-10-29` | no fake midnight times |
| Durations | ISO 8601 `PT30S` or an integer with a unit in the name: `timeout_seconds` | units are where bugs live |
| Money | integer minor units + currency: `{"amount": 1999, "currency": "EUR"}` or a decimal string | floats cannot represent 0.10 exactly |
| Enums | lower-case strings: `"status": "shipped"` | readable, extensible (document that clients must tolerate unknown values) |
| Booleans | positive names: `is_active`, `has_more` | `is_not_disabled` causes double negatives |
| Nullable vs absent | define it: absent = not set / unchanged, `null` = explicitly empty | matters for PATCH (module 4) |
| Top-level JSON | an object, not an array | you can add `has_more` or metadata later without breaking clients |

```python run
import json

print(0.1 + 0.2, "<- why money is not a float")
print(json.loads('{"id": 9007199254740993}')["id"], "<- Python keeps it")
# JavaScript: JSON.parse('{"id": 9007199254740993}').id === 9007199254740992  (precision lost)
print(float(9007199254740993) == 9007199254740992.0, "<- what a JS double does to that id")

from decimal import Decimal
print(Decimal("19.99") * 3, "<- or integers: ", 1999 * 3, "cents")
```

## A linter

Teams enforce these rules with **Spectral** rulesets run on the OpenAPI document in CI (Zalando, Adidas
and Azure publish theirs). The same idea from scratch:

```python run
import re

def lint_field_names(obj, path="$"):
    problems = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            if not re.fullmatch(r"[a-z][a-z0-9]*(_[a-z0-9]+)*", k):
                problems.append(f"{path}.{k}: not snake_case")
            if k.endswith("_at") and isinstance(v, str) and not v.endswith("Z"):
                problems.append(f"{path}.{k}: timestamp not UTC (Z)")
            if k == "id" and isinstance(v, int):
                problems.append(f"{path}.{k}: id should be a string")
            if k in ("price", "amount") and isinstance(v, float):
                problems.append(f"{path}.{k}: money as float")
            problems += lint_field_names(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            problems += lint_field_names(v, f"{path}[{i}]")
    return problems

body = {"id": 7, "createdAt": "2026-10-29T10:00:00Z", "shipped_at": "2026-10-29 12:00",
        "items": [{"sku": "A", "price": 9.99}]}
for p in lint_field_names(body):
    print(p)
```

```yaml
# .spectral.yaml (real tooling): kebab-case paths rule
extends: ["spectral:oas"]
rules:
  paths-kebab-case:
    given: "$.paths[*]~"
    then: { function: pattern, functionOptions: { match: "^(/[a-z0-9-]+|/\\{[a-zA-Z_]+\\})+$" } }
    severity: error
```

## Exercise: lint paths

Write `lint_path(p)` returning a list of problems for a path template, checking in this order:
`"uppercase"` if any uppercase letter outside `{...}`; `"underscore"` if `_` outside `{...}`;
`"extension"` if it ends in `.json` or `.xml`; `"verb"` if any segment starts with `get`, `create`,
`update` or `delete`; `"trailing slash"` if it ends with `/` (and is not just `/`).

```python exercise id=lintpath
import re

def lint_path(p: str) -> list:
    problems = []
    # TODO
    return problems

for p in ["/orders/{order_id}/items", "/Orders", "/payment_methods/", "/getUsers.json", "/users/{id}/deleteAvatar"]:
    print(p, lint_path(p))
```

```text expect id=lintpath
/orders/{order_id}/items []
/Orders ['uppercase']
/payment_methods/ ['underscore', 'trailing slash']
/getUsers.json ['uppercase', 'extension', 'verb']
/users/{id}/deleteAvatar ['uppercase', 'verb']
```

```python solution id=lintpath
import re

def lint_path(p: str) -> list:
    problems = []
    literal = re.sub(r"\{[^}]*\}", "", p)
    if re.search(r"[A-Z]", literal):
        problems.append("uppercase")
    if "_" in literal:
        problems.append("underscore")
    if p.endswith((".json", ".xml")):
        problems.append("extension")
    if any(seg.lower().startswith(("get", "create", "update", "delete")) for seg in p.split("/")):
        problems.append("verb")
    if p.endswith("/") and p != "/":
        problems.append("trailing slash")
    return problems

for p in ["/orders/{order_id}/items", "/Orders", "/payment_methods/", "/getUsers.json", "/users/{id}/deleteAvatar"]:
    print(p, lint_path(p))
```

## Interview check

**Q: Why return IDs as strings?**
> JavaScript numbers are IEEE doubles; integers above 2^53 silently lose precision (snowflake IDs do). Strings also let you change the ID scheme (prefixes, UUIDs) without a breaking type change.

**Q: How do you represent money?**
> Integer minor units plus an ISO 4217 currency code (`{"amount": 1999, "currency": "EUR"}`), or a decimal string. Never a float. Beware currencies with 0 or 3 decimal places (JPY, KWD).

**Q: snake_case or camelCase?**
> Either; consistency matters more than the choice. Match the dominant client ecosystem (camelCase for JS-heavy consumers) and enforce it with a linter in CI.

**Q: Why should the top-level response be an object rather than an array?**
> You can add metadata (`has_more`, `next_cursor`, `total`) later without a breaking change. A bare array also had historical JSON-hijacking issues in old browsers.

**Q: How do you make enums evolvable?**
> Use strings, document that clients must handle unknown values (map to an "other" case), and treat adding a value as potentially breaking for strict generated clients; announce it ahead.
