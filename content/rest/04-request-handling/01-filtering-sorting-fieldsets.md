---
title: Filtering, sorting and sparse fieldsets
description: Query-string conventions for filters with operators, multi-key sorting, sparse fieldsets and expansion, with an allow-listing parser that is safe against injection and expensive queries.
minutes: 15
objectives:
  - Design filter, sort and fields parameters that compose
  - Implement them with allow-lists, not string concatenation
  - Recognise the performance and security limits
---

## Explain it like I'm 10

Clients often want only some items, in a certain order, with only some fields. Query strings, the part after "?" in a URL, carry those wishes. The server must accept only the options it allows, to stay safe and fast.

Think of a library search form. You can tick "author: Dahl", "sort by newest", and "show only title and year". The librarian only accepts boxes on the official form. If someone scribbles "and give me everyone's library card numbers", the librarian ignores it.

Tiny example: GET /books?author=dahl&year[gte]=1980&sort=-year,title&fields=title,year. That means: books by Dahl from 1980 onwards, newest first, then by title, showing only title and year. Unknown fields or operators get a clear 400 error.

Words to know:
- **Query string**: key and value pairs after ? in a URL.
- **Filter**: a rule keeping only matching items.
- **Operator**: a comparison like eq, gte or in.
- **Sort key**: a field to order by, with - for descending.
- **Sparse fieldset**: asking for only certain fields.
- **Expansion**: including related resources inline.
- **Allow-list**: a list of the only options accepted.
- **Injection**: smuggling harmful commands into a query.

## Conventions

| Need | Common forms |
|---|---|
| Equality | `?status=paid`, multiple values `?status=paid,shipped` or `?status=paid&status=shipped` |
| Operators | `?total[gte]=100` (Stripe/JSON:API style), `?total_gte=100`, `?created_after=...`, OData `$filter=total ge 100` |
| Sort | `?sort=-created_at,id` (JSON:API: `-` means descending) or `?order_by=created_at desc` (Google AIP-132) |
| Sparse fieldsets | `?fields=id,total` (JSON:API: `fields[orders]=id,total`), Google `fields=` partial response |
| Expansion | `?expand=customer` (Stripe), `?include=customer` (JSON:API) |
| Full-text | `?q=blue shirt` |

Whatever syntax you pick, the server must:
* **Allow-list** filterable and sortable fields (each needs an index, otherwise one query string can
  scan the whole table).
* **Validate and type** values (400/422 on unknown fields or bad operators; do not silently ignore,
  or a typo returns everything).
* **Never** concatenate input into SQL. Map to parameterised queries or an ORM.
* Always append a **unique tie-breaker** to the sort (usually `id`) so pagination is deterministic.

## A parser and executor

```python run
from urllib.parse import parse_qsl

ROWS = [
    {"id": "o1", "status": "paid",    "total": 120, "created_at": "2026-10-01"},
    {"id": "o2", "status": "shipped", "total": 80,  "created_at": "2026-10-03"},
    {"id": "o3", "status": "paid",    "total": 300, "created_at": "2026-10-03"},
    {"id": "o4", "status": "pending", "total": 50,  "created_at": "2026-10-02"},
]
FILTERABLE = {"status": str, "total": int, "created_at": str}
OPS = {"eq": lambda a, b: a == b, "gte": lambda a, b: a >= b, "lte": lambda a, b: a <= b,
       "in": lambda a, b: a in b}
SORTABLE = {"created_at", "total", "id"}

def parse(qs):
    filters, sort, fields = [], [], None
    for key, value in parse_qsl(qs):
        if key == "sort":
            for part in value.split(","):
                desc = part.startswith("-")
                name = part.lstrip("-")
                if name not in SORTABLE:
                    raise ValueError(f"cannot sort by {name}")
                sort.append((name, desc))
        elif key == "fields":
            fields = value.split(",")
        else:
            name, _, op = key.partition("[")
            op = op.rstrip("]") or "eq"
            if name not in FILTERABLE or op not in OPS:
                raise ValueError(f"unsupported filter {key}")
            cast = FILTERABLE[name]
            val = [cast(v) for v in value.split(",")] if op == "in" else cast(value)
            filters.append((name, op, val))
    if "id" not in {n for n, _ in sort}:
        sort.append(("id", False))                       # tie-breaker
    return filters, sort, fields

def execute(qs):
    filters, sort, fields = parse(qs)
    rows = [r for r in ROWS if all(OPS[op](r[n], v) for n, op, v in filters)]
    for name, desc in reversed(sort):                   # stable sort, least significant key first
        rows.sort(key=lambda r: r[name], reverse=desc)
    if fields:
        rows = [{k: r[k] for k in ["id", *fields] if k in r} for r in rows]
    return rows

print(execute("status=paid&total[gte]=100&sort=-total"))
print(execute("status[in]=paid,shipped&sort=-created_at&fields=total"))
for bad in ["password=x", "sort=secret_score", "total[regex]=.*"]:
    try:
        execute(bad)
    except ValueError as e:
        print("400:", e)
```

The production equivalent builds a parameterised query from the same allow-lists:

```python
stmt = select(Order)
for name, op, val in filters:
    col = getattr(Order, name)                      # name came from the allow-list
    stmt = stmt.where({"eq": col == val, "gte": col >= val, "lte": col <= val, "in": col.in_(val)}[op])
stmt = stmt.order_by(*[(getattr(Order, n).desc() if d else getattr(Order, n)) for n, d in sort])
```

## Sparse fieldsets and expansion

`fields` cuts payload size and lets mobile clients ask for less; `expand` saves round trips (module 12).
Both complicate caching (each combination is a separate cache key) and must respect authorization per
field (do not let `fields=ssn` bypass a field-level permission). Cap expansion depth (Stripe allows four
levels).

## Exercise: multi-key sort

Implement `sort_rows(rows, spec)` for a JSON:API-style `spec` like `"-created_at,total"`, always adding
`id` ascending as the final tie-breaker, and print the ids.

```python exercise id=sort
ROWS = [
    {"id": "o1", "status": "paid",    "total": 120, "created_at": "2026-10-01"},
    {"id": "o2", "status": "shipped", "total": 80,  "created_at": "2026-10-03"},
    {"id": "o3", "status": "paid",    "total": 300, "created_at": "2026-10-03"},
    {"id": "o4", "status": "pending", "total": 80,  "created_at": "2026-10-02"},
]

def sort_rows(rows, spec):
    # TODO
    return rows

for spec in ["-created_at,total", "total", "-total", "status,-total"]:
    print(spec, [r["id"] for r in sort_rows(ROWS, spec)])
```

```text expect id=sort
-created_at,total ['o2', 'o3', 'o4', 'o1']
total ['o2', 'o4', 'o1', 'o3']
-total ['o3', 'o1', 'o2', 'o4']
status,-total ['o3', 'o1', 'o4', 'o2']
```

```python solution id=sort
ROWS = [
    {"id": "o1", "status": "paid",    "total": 120, "created_at": "2026-10-01"},
    {"id": "o2", "status": "shipped", "total": 80,  "created_at": "2026-10-03"},
    {"id": "o3", "status": "paid",    "total": 300, "created_at": "2026-10-03"},
    {"id": "o4", "status": "pending", "total": 80,  "created_at": "2026-10-02"},
]

def sort_rows(rows, spec):
    keys = [(p.lstrip("-"), p.startswith("-")) for p in spec.split(",")] + [("id", False)]
    out = list(rows)
    for name, desc in reversed(keys):
        out.sort(key=lambda r: r[name], reverse=desc)
    return out

for spec in ["-created_at,total", "total", "-total", "status,-total"]:
    print(spec, [r["id"] for r in sort_rows(ROWS, spec)])
```

Check `-total` by hand: 300 (o3), 120 (o1), then the tie at 80 broken by id ascending: o2, o4. Python's
sort is stable and `reverse=True` keeps equal elements in their original order, which is why the
least-significant-key-first trick works.

## Exercise: a typed, allow-listed filter parser

Write `parse_filters(qs)` returning a list of `(field, op, value)` for keys like `status`, `total[gte]`,
`status[in]` (operator defaults to `eq`). Skip the non-filter parameters in `RESERVED`. Validate in this
order and return the **string** `"400: ..."` on the first problem: unknown field -> `unknown filter <field>`;
operator not allowed *for that field* -> `unknown operator <op>`; value that does not cast ->
`<field> must be <type name>`. `in` splits on commas and casts each value.

```python exercise id=filters
from urllib.parse import parse_qsl

FIELDS = {"status": (str, {"eq", "in"}), "total": (int, {"eq", "gte", "lte"}), "created_at": (str, {"gte", "lte"})}
RESERVED = {"limit", "cursor", "sort", "fields"}

def parse_filters(qs):
    # TODO
    return []

for qs in ["status=paid&total[gte]=100", "status[in]=paid,shipped", "total[gte]=abc", "password=x",
           "total[regex]=1", "status[gte]=a", "total[lte]=5&limit=10&sort=-total", "total[in]=1,2"]:
    print(qs, "->", parse_filters(qs))
```

```text expect id=filters
status=paid&total[gte]=100 -> [('status', 'eq', 'paid'), ('total', 'gte', 100)]
status[in]=paid,shipped -> [('status', 'in', ['paid', 'shipped'])]
total[gte]=abc -> 400: total must be int
password=x -> 400: unknown filter password
total[regex]=1 -> 400: unknown operator regex
status[gte]=a -> 400: unknown operator gte
total[lte]=5&limit=10&sort=-total -> [('total', 'lte', 5)]
total[in]=1,2 -> 400: unknown operator in
```

```python solution id=filters
from urllib.parse import parse_qsl

FIELDS = {"status": (str, {"eq", "in"}), "total": (int, {"eq", "gte", "lte"}), "created_at": (str, {"gte", "lte"})}
RESERVED = {"limit", "cursor", "sort", "fields"}

def parse_filters(qs):
    out = []
    for key, raw in parse_qsl(qs):
        if key in RESERVED:
            continue
        name, _, op = key.partition("[")
        op = op.rstrip("]") or "eq"
        if name not in FIELDS:
            return f"400: unknown filter {name}"
        cast, ops = FIELDS[name]
        if op not in ops:
            return f"400: unknown operator {op}"
        try:
            value = [cast(v) for v in raw.split(",")] if op == "in" else cast(raw)
        except ValueError:
            return f"400: {name} must be {cast.__name__}"
        out.append((name, op, value))
    return out

for qs in ["status=paid&total[gte]=100", "status[in]=paid,shipped", "total[gte]=abc", "password=x",
           "total[regex]=1", "status[gte]=a", "total[lte]=5&limit=10&sort=-total", "total[in]=1,2"]:
    print(qs, "->", parse_filters(qs))
```

Per-field operator lists matter: `gte` on a free-text status or `in` on a money column may be meaningless
or unindexed. The allow-list is also your documentation: generate the OpenAPI parameters from it.

## Interview check

**Q: How would you design filtering for a list endpoint?**
> Explicit, documented parameters for supported fields and operators (`status=paid`, `total[gte]=100`), validated against an allow-list backed by indexes, rejected with 400 when unknown, translated to parameterised queries. For very rich querying, consider a search endpoint or a dedicated search service.

**Q: Why always add a tie-breaker to sort?**
> Without a unique final key, rows with equal sort values come back in arbitrary order, so pages can duplicate or skip rows, and cursor pagination cannot encode a position.

**Q: Should unknown query parameters be ignored or rejected?**
> For filters, reject (400): silently ignoring a misspelled filter returns the unfiltered collection, which can be expensive and dangerous (a bulk delete over "filtered" results). Unknown non-filter params can be tolerated for forward compatibility; document the rule.

**Q: What are the risks of `?expand=` and `?fields=`?**
> Cache fragmentation, unbounded work (deep expansion becomes N+1 or huge joins), and authorization bypass if field-level permissions are not applied to expanded or selected fields. Cap depth and count, and authorize every field.

**Q: Arbitrary filter expressions like OData `$filter`: good idea?**
> Powerful but costly: you must support and index every combination, and you have effectively built a query language with injection and denial-of-service risks. Offer it only with a parser, an allow-list of fields/operators, complexity limits and query timeouts.
