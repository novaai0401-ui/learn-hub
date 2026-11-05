---
title: OpenAPI customisation and client generation
description: App and tag metadata, operation ids for generated clients, documenting error responses, examples, hiding routes, overriding app.openapi(), and generating TypeScript clients in CI.
minutes: 15
objectives:
  - Produce an OpenAPI document that generates a clean TypeScript client
  - Document error responses and examples
  - Customise or post-process the schema safely
---

## Explain it like I'm 10

FastAPI automatically writes an OpenAPI description of your API. You can improve it with titles, tags, examples and clear operation names, and use it to generate client code for front-ends.

Think of a restaurant menu. FastAPI writes the menu automatically from the kitchen's recipes. You can add photos, group dishes into sections, and mark allergy warnings. Then the front-end team can use the menu to print order forms automatically, so they never misspell a dish.

Tiny example: a custom id function turns the get_item endpoint in the items tag into the operation id "items-get_item", which a generator turns into a method like itemsGetItem. Without it you get get_item_items__item_id__get. Documenting a 404 response shows front-end developers the error shape. include_in_schema=False hides an internal route. In CI, a diff tool blocks breaking changes, and the regenerated client makes the TypeScript build fail if the API changed under it.

**Words to know**
- **OpenAPI**: a standard JSON description of an API.
- **Schema**: a description of a data shape.
- **Tag**: a group of operations in the docs.
- **Operation id**: a unique name for one endpoint.
- **Example**: sample data shown in docs.
- **app.openapi()**: the method that builds the description, which you can override.
- **Client generation**: creating client code from the description.
- **CI**: continuous integration, automatic checks on every change.

## Why it matters for a front-end-heavy team

The OpenAPI document is the **contract** between the API and the React or Next.js clients. Tools such as
`openapi-typescript`, `@hey-api/openapi-ts`, Orval or `openapi-generator` turn it into typed fetch clients
and React Query hooks. Their output quality depends on **operation ids**, **named schemas** and
**documented errors**.

```python run
from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field

def unique_id(route: APIRoute) -> str:
    return f"{route.tags[0]}-{route.name}" if route.tags else route.name   # e.g. items-get_item -> itemsGetItem

app = FastAPI(
    title="Shop API", version="2.3.0", summary="Catalogue and orders",
    openapi_tags=[{"name": "items", "description": "Catalogue items"}],
    generate_unique_id_function=unique_id,
)

class Item(BaseModel):
    id: int
    name: str = Field(examples=["Desk lamp"])

class ErrorOut(BaseModel):
    detail: str

items = APIRouter(prefix="/items", tags=["items"])

@items.get("/{item_id}", response_model=Item, summary="Get one item",
           responses={404: {"model": ErrorOut, "description": "Item not found"}})
async def get_item(item_id: int):
    """Markdown docstrings become the operation description."""
    raise HTTPException(404, "Item not found")

@items.get("/internal/debug", include_in_schema=False)
async def debug():
    return {}

app.include_router(items)

async def main():
    async with client(app) as c:
        spec = (await c.get("/openapi.json")).json()
    op = spec["paths"]["/items/{item_id}"]["get"]
    print(spec["info"]["title"], spec["info"]["version"])
    print(op["operationId"], op["summary"], op["description"])
    print(sorted(op["responses"]), op["responses"]["404"]["content"]["application/json"]["schema"])
    print(sorted(spec["components"]["schemas"]))
    print("/items/internal/debug" in spec["paths"])

asyncio.run(main())
```

Without `generate_unique_id_function`, operation ids look like `get_item_items__item_id__get`, and
generated method names are unusable. Function names must then be **unique per tag**.

## Input and output schemas

Since FastAPI 0.102, when a model has fields with defaults, the OpenAPI document contains **two**
schemas (`Item-Input` and `Item-Output`), because in output those fields are always present, so they are
required. That makes generated client types more precise. If your generator or team prefers one schema,
set `FastAPI(separate_input_output_schemas=False)`.

## Overriding `app.openapi()`

For anything the decorators cannot express (vendor extensions, a global security requirement, server
URLs per environment), wrap the generator once and cache the result:

```python run
from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi

app = FastAPI(title="Shop", version="1.0.0")

@app.get("/ping")
async def ping():
    return {"ok": True}

def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    schema = get_openapi(title=app.title, version=app.version, routes=app.routes)
    schema["servers"] = [{"url": "https://api.example.com"}]
    schema["info"]["x-logo"] = {"url": "https://example.com/logo.png"}
    for path in schema["paths"].values():
        for op in path.values():
            op.setdefault("x-owner", "team-catalogue")
    app.openapi_schema = schema
    return schema

app.openapi = custom_openapi

async def main():
    async with client(app) as c:
        s = (await c.get("/openapi.json")).json()
    print(s["servers"], s["paths"]["/ping"]["get"]["x-owner"])

asyncio.run(main())
```

## Docs in production

`FastAPI(docs_url=None, redoc_url=None, openapi_url=None)` disables them. A common middle ground keeps
`openapi.json` behind auth or on an internal port, because the schema reveals every endpoint and model.
Swagger UI loads its JS and CSS from a CDN by default. For air-gapped OpenShift clusters, self-host the
assets (`get_swagger_ui_html` with local `swagger_js_url`).

## Client generation in CI

```bash
# export without running a server
python -c "import json; from app.main import app; print(json.dumps(app.openapi()))" > openapi.json
npx oasdiff breaking origin-openapi.json openapi.json --fail-on ERR     # block breaking changes
npx @hey-api/openapi-ts -i openapi.json -o web/src/api                   # or: npx openapi-typescript openapi.json -o schema.d.ts
```

In a monorepo, a pipeline step (Tekton task or Harness step) regenerates the client. A failing
TypeScript build then shows a breaking API change before deploy.

## Exercise: lint the schema

Write `lint(spec)`, which returns a sorted list of problems for an OpenAPI dict:
* `"<METHOD> <path>: no tags"` when an operation has no tags
* `"<METHOD> <path>: undocumented 404"` when the path has a parameter (`{`) but no `"404"` response

Run it on the provided app.

```python exercise id=lint
from fastapi import FastAPI, HTTPException

app = FastAPI()

@app.get("/users/{uid}", tags=["users"], responses={404: {"description": "Not found"}})
async def get_user(uid: int): ...

@app.get("/orders/{oid}", tags=["orders"])
async def get_order(oid: int): ...

@app.get("/health")
async def health(): ...

def lint(spec: dict) -> list[str]:
    problems = []
    # TODO
    return sorted(problems)

async def main():
    async with client(app) as c:
        spec = (await c.get("/openapi.json")).json()
    for p in lint(spec):
        print(p)

asyncio.run(main())
```

```text expect id=lint
GET /health: no tags
GET /orders/{oid}: undocumented 404
```

```python solution id=lint
from fastapi import FastAPI, HTTPException

app = FastAPI()

@app.get("/users/{uid}", tags=["users"], responses={404: {"description": "Not found"}})
async def get_user(uid: int): ...

@app.get("/orders/{oid}", tags=["orders"])
async def get_order(oid: int): ...

@app.get("/health")
async def health(): ...

def lint(spec: dict) -> list[str]:
    problems = []
    for path, ops in spec["paths"].items():
        for method, op in ops.items():
            where = f"{method.upper()} {path}"
            if not op.get("tags"):
                problems.append(f"{where}: no tags")
            if "{" in path and "404" not in op.get("responses", {}):
                problems.append(f"{where}: undocumented 404")
    return sorted(problems)

async def main():
    async with client(app) as c:
        spec = (await c.get("/openapi.json")).json()
    for p in lint(spec):
        print(p)

asyncio.run(main())
```

## Interview check

**Q: How do you get clean method names in generated clients?**
> Set `generate_unique_id_function` (for example tag plus function name), keep function names unique per tag, and give models meaningful names, because they become TypeScript types. Without it, operation ids are long auto-generated strings like `get_item_items__item_id__get`.

**Q: How do you document error responses?**
> Use `responses={404: {"model": ErrorOut, "description": ...}}` on routes or routers (they accumulate), plus a global error model if you use a custom envelope. Replace the default 422 schema if you changed the validation error format.

**Q: When do you override `app.openapi()`?**
> For schema-wide changes the decorators cannot express: servers, security requirements, vendor extensions or post-processing for a generator. Generate with `get_openapi` once, cache it in `app.openapi_schema`, and don't regenerate per request.

**Q: Should `/docs` be public in production?**
> Usually not for internal or partner APIs: disable it or put it behind auth or an internal network, since the schema maps your attack surface. Public developer APIs may publish curated docs instead of exposing the live endpoint.

**Q: Why might the generated TypeScript type mark a field required in responses but optional in requests?**
> Since FastAPI 0.102, models with defaults produce separate `-Input` and `-Output` schemas. In output the field is always present, so it is required, and in input it can be omitted. That is accurate, but you can disable it with `separate_input_output_schemas=False`.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
