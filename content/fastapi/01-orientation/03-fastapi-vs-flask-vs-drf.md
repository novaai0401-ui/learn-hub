---
title: FastAPI vs Flask vs Django REST Framework
description: Choosing between FastAPI, Flask and DRF, what each gives you out of the box, and how this track is organised.
minutes: 10
objectives:
  - Compare FastAPI, Flask and DRF on concurrency model, validation, ORM and docs
  - Justify a framework choice in a design discussion
  - Know the track layout and prerequisites
---

## Explain it like I'm 10

There are several popular Python web frameworks. Interviewers like to ask how FastAPI compares with Flask and Django REST Framework, and when you would pick each one.

Think of three kinds of kitchen. Flask is a small kitchen with basic tools: you add what you need. Django REST Framework is a huge restaurant kitchen that comes with everything, including the dining room, the menu and staff rules. FastAPI is a modern kitchen where labels on every jar check ingredients automatically and the recipe book writes itself.

Tiny example: the same "create a user with an email" endpoint. In Flask you read the JSON and check for the email yourself. In DRF you write a serializer and a view class. In FastAPI a small model with `email: str` does the checking, a missing email gets a 422 error automatically, and the docs appear for free.

**Words to know**
- **Framework**: a toolkit that gives your program its structure.
- **Flask**: a small, flexible Python web framework.
- **Django**: a large framework with an ORM, admin pages and more.
- **DRF**: Django REST Framework, Django's add-on for APIs.
- **Serializer**: code that turns objects into JSON and checks input.
- **Async support**: the ability to handle waiting without blocking.
- **Batteries included**: comes with most features built in.

## The comparison interviewers want

| | FastAPI | Flask | Django REST Framework |
|---|---|---|---|
| Interface | ASGI, async first | WSGI. Async views since 2.0, but each runs in its own loop per request | WSGI or ASGI. DRF views are sync |
| Validation | Pydantic from type hints, automatic 422 | None built in (marshmallow, pydantic via extensions) | Serializers (class-based, explicit) |
| Docs | OpenAPI 3.1 generated automatically | Extensions (flask-smorest, apispec) | drf-spectacular |
| ORM | None, bring your own (SQLAlchemy, SQLModel, Tortoise) | None (Flask-SQLAlchemy) | Django ORM, migrations, admin |
| DI | Built-in `Depends` | App and request context globals (`g`, `current_app`) | None. Uses class attributes, permissions and authentication classes |
| Auth | Security utilities (OAuth2 flows, API key, HTTP Bearer). You write the logic | Extensions | Auth classes, permissions, throttling built in |
| Batteries | Small core | Minimal core | Huge: admin, auth, sessions, migrations |
| Sweet spot | I/O-heavy JSON APIs, ML serving, microservices, gateways | Small services, legacy, simple sites | Data-heavy CRUD with an admin, monoliths |

**How to answer "why FastAPI?" as a senior:**
"Typed contracts (Pydantic) and the generated OpenAPI make the API the source of truth for front-end
clients; we generate TypeScript clients from it. The async model suits fan-out to other services. DI makes
testing with overrides cheap. The cost is that we assemble our own stack (ORM, migrations, auth, admin), and
we must be disciplined about blocking code."

**When not to:** an admin-heavy back office (Django wins), a team with no async experience shipping
CPU-bound work, or a project that needs Django's ecosystem (allauth, the admin, signals).

## The same endpoint three ways

```python
# Flask
@app.post("/users")
def create_user():
    data = request.get_json()
    if "email" not in data:            # manual validation
        return {"error": "email required"}, 400
    return {"id": 1, "email": data["email"]}, 201

# DRF
class UserSerializer(serializers.Serializer):
    email = serializers.EmailField()
class UserView(APIView):
    def post(self, request):
        s = UserSerializer(data=request.data); s.is_valid(raise_exception=True)
        return Response({"id": 1, **s.validated_data}, status=201)

# FastAPI
class UserIn(BaseModel):
    email: str
@app.post("/users", status_code=201)
async def create_user(user: UserIn):
    return {"id": 1, "email": user.email}
```

```python run
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class UserIn(BaseModel):
    email: str
    age: int

@app.post("/users", status_code=201)
async def create_user(user: UserIn):
    return {"id": 1, "email": user.email, "age": user.age}

async def main():
    async with client(app) as c:
        r = await c.post("/users", json={"email": "a@x.io", "age": "30"})   # "30" is coerced (lax mode)
        print(r.status_code, r.json())
        r = await c.post("/users", json={"email": "a@x.io"})
        print(r.status_code, [(e["type"], e["loc"]) for e in r.json()["detail"]])

asyncio.run(main())
```

## How this track is organised

```text
01 Orientation          07 Security (OAuth2, JWT, scopes, rate limits)
02 Routing basics       08 Databases (SQLAlchemy 2.0, SQLModel, Alembic, N+1, pagination)
03 Pydantic v2          09 Project structure (routers, versioning, settings, OpenAPI)
04 Dependency injection 10 Background work and real time
05 Async and lifespan   11 Testing
06 Errors, middleware   12 Production (workers, Docker, observability, K8s)
                        13 Interview prep
```

**Prerequisites:** Python typing (`Annotated`, `Optional`, generics), `async`/`await` basics (see the
Python track's concurrency module) and HTTP semantics.

**Versions:** examples are written for FastAPI 0.115+ and Pydantic 2.x on Python 3.10+ (FastAPI dropped
Python 3.8 in 0.125 and 3.9 in 0.129). The browser runs 0.115.6; FastAPI releases often (0.15x by
October 2026), and later changes that alter behaviour are called out with their version where they matter.
Lesson 04 of this module compares FastAPI with Litestar and Django Ninja, and covers GraphQL.

## Exercise: status codes the FastAPI way

Build `POST /todos` that accepts `{"title": str, "done": bool}` (with `done` defaulting to false) and
returns the todo plus `"id": 1` with status **201**.

```python exercise id=todos
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

# TODO: model TodoIn and POST /todos returning 201

async def main():
    async with client(app) as c:
        r = await c.post("/todos", json={"title": "write tests"})
        print(r.status_code, r.json())
        r = await c.post("/todos", json={"done": True})
        print(r.status_code, r.json()["detail"][0]["loc"] if r.status_code == 422 else r.json())

asyncio.run(main())
```

```text expect id=todos
201 {'id': 1, 'title': 'write tests', 'done': False}
422 ['body', 'title']
```

```python solution id=todos
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class TodoIn(BaseModel):
    title: str
    done: bool = False

@app.post("/todos", status_code=201)
async def create(todo: TodoIn):
    return {"id": 1, **todo.model_dump()}

async def main():
    async with client(app) as c:
        r = await c.post("/todos", json={"title": "write tests"})
        print(r.status_code, r.json())
        r = await c.post("/todos", json={"done": True})
        print(r.status_code, r.json()["detail"][0]["loc"] if r.status_code == 422 else r.json())

asyncio.run(main())
```

## Interview check

**Q: Why would you pick FastAPI over Django REST Framework for a new service?**
> For an I/O-bound JSON microservice it gives async concurrency, typed request and response contracts, and free OpenAPI. DI also makes testing easy. DRF wins when you need the Django ORM, admin, auth and migrations out of the box, or when the domain is CRUD-heavy with back-office users.

**Q: What does FastAPI not give you that Django does?**
> An ORM, migrations, admin, sessions, a user model, a permission system and a template-first web stack. You choose SQLAlchemy or SQLModel, Alembic and an auth approach yourself, and the architecture is your responsibility.

**Q: Is FastAPI always faster than Flask?**
> No. For CPU-bound handlers or sync DB drivers the difference is small, and badly written async (blocking calls in `async def`) can be slower than threaded Flask. It wins on I/O-heavy concurrency and on validation speed with Pydantic v2.

**Q: How does FastAPI's validation differ from DRF serializers?**
> Both validate and serialize. FastAPI derives this from type hints and Pydantic models used directly in signatures, and errors become 422 automatically. DRF uses explicit serializer classes, `is_valid()`, and returns 400 by default. DRF serializers are also tightly coupled to Django models through `ModelSerializer`.

**Q: What status code does FastAPI return for validation errors, and is that standard?**
> 422 Unprocessable Content, with a `detail` list of errors. Many APIs use 400. You can switch by registering a `RequestValidationError` handler, and you must keep the OpenAPI document consistent if you do.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
