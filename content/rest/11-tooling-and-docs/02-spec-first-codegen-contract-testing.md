---
title: Spec-first vs code-first, codegen and contract testing
description: Design-first and code-first workflows, generating clients and servers, mock servers, consumer-driven contracts (Pact), schema-driven fuzzing (Schemathesis), breaking-change gates, and a from-scratch schema validator used as a contract test against a FastAPI app.
minutes: 18
objectives:
  - Choose spec-first or code-first and wire it into CI
  - Explain the kinds of contract tests and what each catches
  - Validate real responses against the OpenAPI schema
---

## Explain it like I'm 10

There are two ways to build an API: write the description first and build to match (design-first), or write code first and generate the description (code-first). Contract tests then check that the real API still matches what clients expect.

Think of building a doll's house. Design-first is drawing the plans and agreeing them with the family before cutting wood. Code-first is building and then drawing the plans from what you built. A contract test is the inspector who checks that every door in the house is where the plans say.

Tiny example: from an OpenAPI file you can generate a client library and a mock server that returns sample data. A consumer-driven contract says "the mobile app needs GET /me to return name and email". A test runs against the real server and fails if email disappears.

Fuzzing sends many generated requests to find crashes the plans did not expect.

Words to know:
- **Design-first / code-first**: write the spec first, or generate it from code.
- **Code generation (codegen)**: making client or server code from a spec.
- **Mock server**: a fake server that answers from the spec.
- **Contract test**: checks the API matches an agreed contract.
- **Consumer-driven contract (Pact)**: contracts written from what clients need.
- **Schema-driven fuzzing (Schemathesis)**: generating many requests from the spec to find bugs.
- **Breaking-change gate**: a CI check that blocks incompatible spec changes.

## Two workflows

| | Spec-first (design-first) | Code-first |
|---|---|---|
| Source of truth | the OpenAPI file, reviewed like code | annotations / types in the server (FastAPI, springdoc, NestJS Swagger) |
| Strengths | API review before code, parallel frontend work against mocks, language-neutral | spec never drifts from code, less duplication |
| Risks | implementation drifts unless validated | design happens implicitly in code; accidental contract changes |
| Fits | public/partner APIs, many consumers, API governance | internal services, fast iteration, single team |

Either way, the **spec in CI** is the contract: lint it (Spectral), diff it against main (`oasdiff breaking`),
generate clients from it, and test the implementation against it.

```bash
# Spec-first toolchain
npx @stoplight/spectral-cli lint openapi.yaml
oasdiff breaking origin/main:openapi.yaml openapi.yaml --fail-on ERR
npx @stoplight/prism-cli mock openapi.yaml            # mock server for frontend work
npx openapi-typescript openapi.yaml -o src/api/schema.d.ts
openapi-generator-cli generate -i openapi.yaml -g java -o sdk-java      # or -g spring for server stubs
schemathesis run openapi.yaml --url http://localhost:8000 --checks all  # property-based API fuzzing
```

## Kinds of contract tests

* **Provider schema tests**: every response the server produces validates against the spec (below;
  Schemathesis generates the requests for you, including edge cases that find 500s).
* **Consumer-driven contracts (Pact)**: each consumer records the interactions it relies on ("GET /orders/1
  returns `id` and `status`"); the provider's CI replays them. It catches breaking *only what is used*,
  so providers can change unused fields freely.
* **Breaking-change diffs**: static comparison of two spec versions.

```javascript
// Pact consumer test (JS), sketch
await provider.addInteraction({
  states: [{ description: "order o1 exists" }],
  uponReceiving: "get order o1",
  withRequest: { method: "GET", path: "/orders/o1" },
  willRespondWith: { status: 200, body: { id: like("o1"), status: regex("paid|pending", "paid") } },
}).executeTest(async (mock) => expect((await getOrder(mock.url, "o1")).status).toBe("paid"));
```

## A provider contract test from scratch

```python run
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Order(BaseModel):
    id: str
    status: str
    total: int

@app.get("/orders/{oid}", response_model=Order)
async def good(oid: str):
    return {"id": oid, "status": "paid", "total": 100}

@app.get("/legacy/{oid}")                       # no response_model: the spec says nothing useful
async def legacy(oid: str):
    return {"id": 1, "state": "paid"}

def resolve(schema, spec):
    while "$ref" in schema:
        name = schema["$ref"].split("/")[-1]
        schema = spec["components"]["schemas"][name]
    return schema

def mini_validate(value, schema, spec, path="$"):
    schema = resolve(schema, spec)
    errs = []
    t = schema.get("type")
    if t == "object":
        if not isinstance(value, dict):
            return [f"{path}: expected object"]
        errs += [f"{path}: missing {k}" for k in schema.get("required", []) if k not in value]
        for k, sub in schema.get("properties", {}).items():
            if k in value:
                errs += mini_validate(value[k], sub, spec, f"{path}.{k}")
    elif t == "string" and not isinstance(value, str):
        errs.append(f"{path}: expected string")
    elif t == "integer" and (not isinstance(value, int) or isinstance(value, bool)):
        errs.append(f"{path}: expected integer")
    return errs

async def main():
    spec = app.openapi()
    async with client(app) as c:
        for path in ["/orders/o1", "/legacy/o1"]:
            template = "/orders/{oid}" if path.startswith("/orders") else "/legacy/{oid}"
            schema = spec["paths"][template]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
            body = (await c.get(path)).json()
            print(path, "schema:", schema, "->", mini_validate(body, schema, spec) or "valid")

asyncio.run(main())
```

The legacy endpoint "passes" because its schema is empty: a contract test is only as good as the spec.
Lint for operations without response schemas.

## Exercise: a JSON Schema subset validator

Implement `validate(v, schema, path="$")` returning a list of errors, supporting: `type` (a string or a
list; `integer` excludes booleans), `enum`, `minimum`, `maxLength`, `required` (in schema order),
`properties` (in schema order), `additionalProperties: false` (in instance order), and `items`. When the
type check fails, report it and skip other checks for that value.

```python exercise id=schema
TYPES = {"string": lambda v: isinstance(v, str), "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
         "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool), "boolean": lambda v: isinstance(v, bool),
         "object": lambda v: isinstance(v, dict), "array": lambda v: isinstance(v, list), "null": lambda v: v is None}

def validate(v, schema, path="$"):
    errors = []
    # TODO
    return errors

schema = {"type": "object", "required": ["id", "status", "total"], "additionalProperties": False,
          "properties": {"id": {"type": "string"}, "status": {"enum": ["pending", "paid"]},
                         "total": {"type": "integer", "minimum": 0},
                         "tags": {"type": "array", "items": {"type": "string", "maxLength": 3}},
                         "note": {"type": ["string", "null"]}}}
print(validate({"id": "o1", "status": "paid", "total": 5, "note": None}, schema))
print(validate({"id": 1, "status": "lost", "total": -1}, schema))
print(validate({"id": "o1", "total": True, "tags": ["ab", "abcd", 7], "extra": 1}, schema))
```

```text expect id=schema
[]
['$.id: expected string', '$.status: not in enum', '$.total: below minimum 0']
['$: missing status', '$.total: expected integer', '$.tags[1]: longer than 3', '$.tags[2]: expected string', '$.extra: not allowed']
```

```python solution id=schema
TYPES = {"string": lambda v: isinstance(v, str), "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
         "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool), "boolean": lambda v: isinstance(v, bool),
         "object": lambda v: isinstance(v, dict), "array": lambda v: isinstance(v, list), "null": lambda v: v is None}

def validate(v, schema, path="$"):
    errors = []
    if "type" in schema:
        types = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(TYPES[t](v) for t in types):
            return [f"{path}: expected {'|'.join(types)}"]
    if "enum" in schema and v not in schema["enum"]:
        errors.append(f"{path}: not in enum")
    if "minimum" in schema and isinstance(v, (int, float)) and v < schema["minimum"]:
        errors.append(f"{path}: below minimum {schema['minimum']}")
    if "maxLength" in schema and isinstance(v, str) and len(v) > schema["maxLength"]:
        errors.append(f"{path}: longer than {schema['maxLength']}")
    if isinstance(v, dict):
        errors += [f"{path}: missing {k}" for k in schema.get("required", []) if k not in v]
        props = schema.get("properties", {})
        for k, sub in props.items():
            if k in v:
                errors += validate(v[k], sub, f"{path}.{k}")
        if schema.get("additionalProperties") is False:
            errors += [f"{path}.{k}: not allowed" for k in v if k not in props]
    if isinstance(v, list) and "items" in schema:
        for i, item in enumerate(v):
            errors += validate(item, schema["items"], f"{path}[{i}]")
    return errors

schema = {"type": "object", "required": ["id", "status", "total"], "additionalProperties": False,
          "properties": {"id": {"type": "string"}, "status": {"enum": ["pending", "paid"]},
                         "total": {"type": "integer", "minimum": 0},
                         "tags": {"type": "array", "items": {"type": "string", "maxLength": 3}},
                         "note": {"type": ["string", "null"]}}}
print(validate({"id": "o1", "status": "paid", "total": 5, "note": None}, schema))
print(validate({"id": 1, "status": "lost", "total": -1}, schema))
print(validate({"id": "o1", "total": True, "tags": ["ab", "abcd", 7], "extra": 1}, schema))
```

In real code use `jsonschema` (Python), Ajv (JS) or networknt (Java), or `openapi-core` to validate whole
requests and responses against a spec.

## Interview check

**Q: Spec-first or code-first?**
> Spec-first when the API is a product (public, partners, many teams): review the design before code, mock early, generate SDKs. Code-first when one team owns producer and consumers and speed matters; then still publish the generated spec, lint and diff it in CI so changes are deliberate.

**Q: What is consumer-driven contract testing?**
> Consumers publish the interactions they depend on (Pact files); the provider verifies them in CI against its real implementation. It catches breaking changes for actual usage and lets providers evolve unused parts freely; it needs a broker and provider states.

**Q: How do you stop accidental breaking changes?**
> Generate or maintain the spec in the repo, run `oasdiff breaking` (or similar) against the main branch in CI and fail the build, plus consumer contract verification and schema validation of responses in tests.

**Q: Pitfalls of generated SDKs?**
> Unidiomatic code, breaking regenerations when `operationId`s or schemas change, poor handling of `oneOf`, enums and pagination, and no retries/idempotency by default. Many API companies generate the bulk then hand-tune (Stainless, Speakeasy, Fern) or wrap generated code.

**Q: What does Schemathesis add over example-based tests?**
> It generates many valid and edge-case requests from the schema (property-based testing) and checks responses for 5xx, schema conformance, status codes not in the spec, and more. It finds crashes and spec drift humans do not think to test.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
