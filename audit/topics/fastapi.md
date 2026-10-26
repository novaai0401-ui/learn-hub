# FastAPI track: topic checklist (acceptance test)

Sources consulted:
- FastAPI official docs: tutorial and advanced guide (dependencies with yield, async, lifespan, security, testing, deployment, release notes) (https://fastapi.tiangolo.com/, https://fastapi.tiangolo.com/async/, https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/, https://fastapi.tiangolo.com/release-notes/)
- Pydantic v2 docs: validators, serialization, unions, settings (https://docs.pydantic.dev/latest/)
- DataCamp, "FastAPI interview questions" (https://www.datacamp.com/blog/fastapi-interview-questions)
- Index.dev, senior FastAPI developer interview questions (https://www.index.dev/interview-questions/fastapi-developer)
- DEV, "One blocking call freezes every request: FastAPI's def vs async def" (https://dev.to/r9v/one-blocking-call-freezes-every-request-fastapis-def-vs-async-def-52lh)
- DEV, "How FastAPI handles requests" (https://dev.to/mahendrap1512/how-fastapi-handle-requests-2e5b)
- zhanymkanov, FastAPI best practices (https://github.com/zhanymkanov/fastapi-best-practices)
- SQLAlchemy 2.0 asyncio docs (https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html)
- OWASP Password Storage Cheat Sheet (https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/fastapi/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What FastAPI is: Starlette + Pydantic + type hints, OpenAPI generation | 01/01 | Covered |
| 2 | ASGI vs WSGI, the ASGI callable (scope, receive, send) | 01/02 | Covered |
| 3 | FastAPI vs Flask vs Django REST Framework | 01/03 | Covered |
| 4 | Path and query parameters, type coercion, Path/Query constraints, route order | 02/01 | Covered |
| 5 | Request bodies, Body(embed), Header/Cookie params | 02/02 | Covered |
| 6 | response_model, filtering, status codes, Response classes | 02/03 | Covered |
| 7 | Pydantic models, Field constraints, strict vs lax mode | 03/01 | Covered |
| 8 | field_validator, model_validator (before/after) | 03/02 | Covered |
| 9 | Serialization: model_dump, aliases, model_config, exclude_unset for PATCH | 03/03 | Covered |
| 10 | Nested models and discriminated unions | 03/04 | Covered |
| 11 | pydantic-settings | 03/04, 09/02 | Covered |
| 12 | Depends, sub-dependencies, per-request caching | 04/01 | Covered |
| 13 | yield dependencies and cleanup (and the version change in when exit code runs) | 04/02 | Covered |
| 14 | Class dependencies, dependency_overrides | 04/03 | Covered |
| 15 | async def vs def, threadpool, blocking pitfalls | 05/01 | Covered |
| 16 | asyncio.gather, timeouts, semaphores | 05/02 | Covered |
| 17 | Lifespan events, app.state | 05/03 | Covered |
| 18 | HTTPException and custom exception handlers | 06/01 | Covered |
| 19 | Validation error format and customisation | 06/02 | Covered |
| 20 | Middleware (timing, request id), CORS | 06/03 | Covered |
| 21 | OAuth2 password flow, password hashing | 07/01 | Covered |
| 22 | JWT access and refresh tokens | 07/02 | Covered |
| 23 | APIRouter, project structure, OpenAPI tags | 09/01, 09/03 | Covered |
| 24 | TestClient, pytest, async client tests | 11/01, 11/02 | Covered |
| 25 | uvicorn/gunicorn workers, Docker | 12/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Scopes and API keys, authorization design | 07/03 | Covered |
| 2 | Rate limiting (token bucket, Redis, slowapi) | 07/04 | Covered |
| 3 | SQLAlchemy 2.0 sync vs async sessions, session-per-request | 08/01 | Covered |
| 4 | SQLModel and Alembic migrations (expand/contract) | 08/02 | Covered |
| 5 | N+1 queries, eager loading, offset vs cursor pagination | 08/03 | Covered |
| 6 | API versioning and settings management | 09/02 | Covered |
| 7 | OpenAPI customisation, operation ids, client generation | 09/03 | Covered |
| 8 | BackgroundTasks vs Celery/RQ/ARQ, idempotency | 10/01 | Covered |
| 9 | WebSockets and SSE, connection managers, scaling with pub/sub | 10/02 | Covered |
| 10 | File uploads, streaming responses | 10/03 | Covered |
| 11 | Dependency overrides, factories, transactional test isolation | 11/02, 11/03 | Covered |
| 12 | Observability: structured logs, request ids, OpenTelemetry, Prometheus | 12/02 | Covered |
| 13 | Performance: connection pools, serialization, profiling | 12/03 | Covered |
| 14 | Kubernetes: probes, graceful shutdown, worker sizing | 12/03 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | What is FastAPI built on and why is it fast? | https://www.datacamp.com/blog/fastapi-interview-questions | 01/01 |
| 2 | ASGI vs WSGI? | https://www.datacamp.com/blog/fastapi-interview-questions | 01/02 |
| 3 | When do you use `def` vs `async def`? What happens with a blocking call in `async def`? | https://dev.to/r9v/one-blocking-call-freezes-every-request-fastapis-def-vs-async-def-52lh | 05/01 |
| 4 | How does dependency injection work? Are dependencies cached? | https://fastapi.tiangolo.com/tutorial/dependencies/ | 04/01 |
| 5 | How do yield dependencies clean up, and when does the exit code run? | https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/ | 04/02 |
| 6 | How do you override dependencies in tests? | https://fastapi.tiangolo.com/advanced/testing-dependencies/ | 04/03, 11/02 |
| 7 | What does response_model do? | https://www.datacamp.com/blog/fastapi-interview-questions | 02/03 |
| 8 | Pydantic v1 vs v2 differences; field vs model validators | https://docs.pydantic.dev/latest/migration/ | 03/02 |
| 9 | How do you implement a PATCH endpoint? | https://fastapi.tiangolo.com/tutorial/body-updates/ | 03/03 |
| 10 | How do you customise 422 validation errors? | https://fastapi.tiangolo.com/tutorial/handling-errors/ | 06/02 |
| 11 | How do you implement JWT auth with refresh tokens? | https://www.index.dev/interview-questions/fastapi-developer | 07/02 |
| 12 | How do you store passwords? | https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html | 07/01 |
| 13 | How do you manage DB sessions per request with async SQLAlchemy? | https://docs.sqlalchemy.org/en/20/orm/extensions/asyncio.html | 08/01 |
| 14 | How do you avoid N+1 queries? | https://www.index.dev/interview-questions/fastapi-developer | 08/03 |
| 15 | BackgroundTasks vs Celery? | https://www.datacamp.com/blog/fastapi-interview-questions | 10/01 |
| 16 | How do you scale WebSockets across multiple workers? | https://www.index.dev/interview-questions/fastapi-developer | 10/02 |
| 17 | How do you structure a large FastAPI project? | https://github.com/zhanymkanov/fastapi-best-practices | 09/01 |
| 18 | How do you deploy FastAPI in production (workers, Docker, K8s)? | https://fastapi.tiangolo.com/deployment/ | 12/01, 12/03 |
| 19 | How do you add rate limiting? | https://www.index.dev/interview-questions/fastapi-developer | 07/04 |
| 20 | How do you make startup/shutdown resources (pools) safe? Lifespan vs on_event | https://fastapi.tiangolo.com/advanced/events/ | 05/03 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Write a raw ASGI app and call it by hand | 01/02 |
| 2 | CRUD router with response models and 404s | 02/03 |
| 3 | PATCH with exclude_unset | 03/03 |
| 4 | Discriminated-union payment payloads | 03/04 |
| 5 | Session-per-request dependency with commit/rollback | 08/01 |
| 6 | HS256 JWT issue/verify with expiry | 07/02 |
| 7 | Token-bucket rate limiting middleware | 07/04 |
| 8 | Cursor pagination | 08/03 |
| 9 | Request-id and timing middleware | 06/03 |
| 10 | Test suite with dependency overrides | 11/02 |

## Auditor additions

Added by the independent audit (2026-10-26) after checking the list against: the FastAPI release notes
(raw `docs/en/docs/release-notes.md`, versions 0.106 to 0.155), the Uvicorn release notes and deployment
docs, Second Talent's FastAPI developer interview guide (30 questions, including a "recent changes
2025-2026" group), DataCamp's FastAPI interview questions (2026 update), the SQLAlchemy error reference
for `QueuePool limit ... reached`, and Litestar / Django Ninja comparison sources
(docs.litestar.dev, danilchenko.dev "FastAPI vs Litestar", pistack.xyz 2026 framework comparison).

### Core additions
| # | Topic | Lesson | Status |
|---|---|---|---|
| 26 | Recent behaviour changes a senior must know (0.122 401s, 0.132 strict JSON Content-Type, 0.134/0.135 JSONL and SSE, 0.137 `include_router` no longer copies, 0.142/0.143 native OpenTelemetry, 0.146 `root_path` deprecation, 0.151 null vs omitted) | 13/01, 09/01, 07/03, 12/01, 12/02 | Covered |
| 27 | FastAPI vs Litestar vs Django Ninja | 01/04 | Covered |

### Senior additions
| # | Topic | Lesson | Status |
|---|---|---|---|
| 15 | CPU-bound work: GIL, process pools from the lifespan, start methods, sizing vs workers and pod CPU, cancellation, load shedding, micro-batching | 05/04 | Covered |
| 16 | Async session lifecycle and connection-pool exhaustion (`pool_timeout`, transaction length, Little's law, fail fast, pool metrics) | 08/04 | Covered |
| 17 | Caching with Redis: cache-aside, key design, invalidation races, negative caching, stampedes, Redis failure | 12/04 | Covered |
| 18 | Multi-tenant APIs: tenant resolution and trust, isolation models, scoped repositories, `with_loader_criteria`, Postgres RLS with `SET LOCAL` | 09/04 | Covered |
| 19 | GraphQL with Strawberry: DataLoaders, query cost limits, caching and error semantics | 01/04 | Covered |
| 20 | Idempotency keys for unsafe POSTs (fingerprints, replay, 409 in progress) | 13/03, 02/02 | Covered |
| 21 | Distributed tracing internals (W3C `traceparent` propagation) and FastAPI's native OpenTelemetry | 12/02 | Covered |

### Hands-on additions
| # | Task | Lesson |
|---|---|---|
| 11 | Cooperative chunking and an inference micro-batcher | 05/04 |
| 12 | Move a transaction boundary out of a slow upstream call; pool budget calculator | 08/04 |
| 13 | Cache-aside helper with negative caching; tenant-safe cache keys | 12/04 |
| 14 | Membership-checked tenant resolution and per-tenant quotas | 09/04 |
| 15 | DataLoader batching vs loader-per-object; sparse fieldsets | 01/04 |
