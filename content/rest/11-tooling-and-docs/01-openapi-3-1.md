---
title: OpenAPI 3.1
description: The structure of an OpenAPI 3.1 document (info, servers, paths, operations, parameters, requestBody, responses, components, security, webhooks), its full JSON Schema 2020-12 alignment, and reading the spec FastAPI generates.
minutes: 16
objectives:
  - Read and write an OpenAPI 3.1 document
  - Know what changed from 3.0 to 3.1
  - Walk a spec programmatically
---

## Explain it like I'm 10

OpenAPI is a standard file format that describes an API: its addresses, inputs, outputs, errors and security. Tools read the file to make documentation, client code, tests and mock servers.

Think of the instruction booklet in a Lego box. It lists every piece, every step and what the model looks like at the end. Anyone can build the model from the booklet alone, and robots could even check whether a built model matches it.

Tiny example: a tiny OpenAPI file says: path /pets/{id}, method get, parameter id is a string, response 200 returns a Pet with name and age, response 404 returns a Problem. FastAPI can generate this file automatically from your Python code.

Version 3.1 lines up fully with JSON Schema, the standard way to describe data shapes.

Words to know:
- **OpenAPI**: a standard format for describing HTTP APIs.
- **Path / operation**: an address, and one method on it.
- **Parameter / requestBody / response**: inputs in the URL or headers, the body sent, and the replies.
- **Components**: reusable pieces like shared schemas.
- **Security scheme**: how clients authenticate.
- **JSON Schema 2020-12**: the standard language for data shapes used in 3.1.
- **Webhooks (in OpenAPI)**: a section describing calls the API makes to you.

## What it is

OpenAPI (formerly Swagger) is a machine-readable description of an HTTP API. From one document you get
docs (Swagger UI, Redoc, Scalar), client SDKs and server stubs, mock servers, request validation,
contract tests, linting and breaking-change detection. Current lines: **3.1** (2021, aligned with JSON
Schema 2020-12) with the 3.1.1 (2024) and 3.1.2 (2025) patches, and **3.2.0** (published 19 September
2025, the same day as 3.1.2) adding things like streaming/SSE media
types, the `QUERY` method and hierarchical tags; tool support for 3.2 is still catching up, so 3.1 is the
safe target.

```yaml
openapi: 3.1.0
info: {title: Orders API, version: "2026-10-01"}
servers: [{url: https://api.example.com/v1}]
paths:
  /orders:
    get:
      operationId: listOrders
      parameters:
        - {name: limit, in: query, schema: {type: integer, minimum: 1, maximum: 100, default: 20}}
        - {name: cursor, in: query, schema: {type: string}}
      responses:
        "200":
          description: A page of orders
          headers: {ETag: {schema: {type: string}}}
          content:
            application/json:
              schema: {$ref: "#/components/schemas/OrderPage"}
        "429": {$ref: "#/components/responses/TooManyRequests"}
    post:
      operationId: createOrder
      parameters: [{name: Idempotency-Key, in: header, required: true, schema: {type: string}}]
      requestBody:
        required: true
        content: {application/json: {schema: {$ref: "#/components/schemas/NewOrder"}}}
      responses:
        "201": {description: Created, content: {application/json: {schema: {$ref: "#/components/schemas/Order"}}}}
        "422": {description: Invalid, content: {application/problem+json: {schema: {$ref: "#/components/schemas/Problem"}}}}
components:
  schemas:
    Order:
      type: object
      required: [id, status, total]
      properties:
        id: {type: string, examples: ["ord_123"]}
        status: {type: string, enum: [pending, paid, shipped]}
        total: {type: integer, description: "minor units"}
        note: {type: [string, "null"]}          # 3.1: JSON Schema type arrays instead of nullable: true
  securitySchemes:
    oauth: {type: oauth2, flows: {authorizationCode: {authorizationUrl: https://auth.example.com/authorize,
            tokenUrl: https://auth.example.com/token, scopes: {"orders:read": read, "orders:write": write}}}}
security: [{oauth: ["orders:read"]}]
webhooks:
  orderPaid:
    post:
      requestBody: {content: {application/json: {schema: {$ref: "#/components/schemas/Order"}}}}
      responses: {"200": {description: ack}}
```

## 3.0 to 3.1

* Schemas are **real JSON Schema 2020-12**: `type: [string, "null"]` replaces `nullable: true`,
  `examples` (array) replaces `example`, `const`, `$ref` siblings allowed, `exclusiveMinimum` is a number.
* Top-level `webhooks`; `paths` optional (a spec can describe only webhooks or only components).
* `jsonSchemaDialect`, `license.identifier` (SPDX).

## Read FastAPI's generated spec

FastAPI is code-first: it builds the OpenAPI 3.1 document from your type hints and Pydantic models.

```python run
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="Orders API", version="2026-10-01")

class NewOrder(BaseModel):
    sku: str = Field(max_length=32)
    quantity: int = Field(gt=0)
    note: str | None = None

class Order(NewOrder):
    id: str

@app.post("/orders", status_code=201, response_model=Order, operation_id="createOrder", tags=["orders"])
async def create(order: NewOrder):
    return Order(id="ord_1", **order.model_dump())

@app.get("/orders/{order_id}", response_model=Order, operation_id="getOrder", tags=["orders"])
async def get(order_id: str):
    ...

spec = app.openapi()
print(spec["openapi"])
for path, ops in spec["paths"].items():
    for method, op in ops.items():
        print(method.upper(), path, op["operationId"], sorted(op["responses"]))
print(spec["components"]["schemas"]["NewOrder"]["properties"]["note"])
print(spec["components"]["schemas"]["NewOrder"]["required"])
```

Note FastAPI adds a `422` response with its validation error schema automatically, and renders
`str | None` as JSON Schema `anyOf` with `null`.

## Exercise: walk a spec

Write `operations(spec)` returning sorted strings `"METHOD path operationId [scopes]"`, where scopes come
from the operation's `security` if present, otherwise the document-level `security` (only the first
requirement object, first scheme). An operation with `security: []` is public: print `[]`.

```python exercise id=walk
spec = {
    "security": [{"oauth": ["orders:read"]}],
    "paths": {
        "/orders": {"get": {"operationId": "listOrders"},
                    "post": {"operationId": "createOrder", "security": [{"oauth": ["orders:write"]}]}},
        "/health": {"get": {"operationId": "health", "security": []}},
        "/orders/{id}": {"delete": {"operationId": "deleteOrder", "security": [{"oauth": ["orders:write", "admin"]}]}},
    },
}

def operations(spec):
    out = []
    # TODO
    return sorted(out)

for line in operations(spec):
    print(line)
```

```text expect id=walk
DELETE /orders/{id} deleteOrder ['orders:write', 'admin']
GET /health health []
GET /orders listOrders ['orders:read']
POST /orders createOrder ['orders:write']
```

```python solution id=walk
spec = {
    "security": [{"oauth": ["orders:read"]}],
    "paths": {
        "/orders": {"get": {"operationId": "listOrders"},
                    "post": {"operationId": "createOrder", "security": [{"oauth": ["orders:write"]}]}},
        "/health": {"get": {"operationId": "health", "security": []}},
        "/orders/{id}": {"delete": {"operationId": "deleteOrder", "security": [{"oauth": ["orders:write", "admin"]}]}},
    },
}

def operations(spec):
    out = []
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            sec = op.get("security", spec.get("security", []))
            scopes = list(sec[0].values())[0] if sec else []
            out.append(f"{method.upper()} {path} {op['operationId']} {scopes}")
    return sorted(out)

for line in operations(spec):
    print(line)
```

## Interview check

**Q: What is OpenAPI used for beyond docs?**
> SDK and server-stub generation, mock servers (Prism), request/response validation, contract and fuzz testing (Schemathesis), linting style rules (Spectral), breaking-change detection in CI (oasdiff), gateway configuration and API inventory.

**Q: What changed in OpenAPI 3.1?**
> Full JSON Schema 2020-12 compatibility (`type: [x, "null"]` instead of `nullable`, `examples`, `const`), top-level `webhooks`, optional `paths`, and SPDX license identifiers.

**Q: What is an `operationId` and why does it matter?**
> A unique, stable name for an operation. Code generators use it for method names (`client.orders.create`), so changing it breaks generated SDKs even if the HTTP contract is unchanged. Set it explicitly.

**Q: How does OpenAPI express authentication?**
> `components.securitySchemes` (apiKey, http bearer/basic, oauth2 with flows and scopes, openIdConnect, mutualTLS) and `security` requirements at the document or operation level; `security: []` marks an operation public.

**Q: How do you document error responses?**
> Shared `components.responses` (e.g. `TooManyRequests`, `ValidationError`) with `application/problem+json` schemas, referenced from every operation, including headers like `Retry-After`.
