# FastAPI track audit (2026-10-26)

Auditor: independent pass under `audit-brief.md`, with the coordinator's runtime rules (Pyodide 3.12 + fastapi 0.115.6 in the browser, CPython 3.11 + fastapi 0.135.2 in the verifier, `httpx.AsyncClient` + `ASGITransport`, no `TestClient`, `Form` or `UploadFile` in runnable cells). Grades come from reading every lesson in full (all 41 original lessons, prose, code and interview checks), not from headings or grep counts.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 27 (25 + 2 added) | 27 | 0 | 0 | 100% |
| Senior | 21 (14 + 7 added) | 21 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 15 (10 + 5 added) | 15 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 25/25 C = 100% (two stale facts, fixed in round 1: 07/03's vague 403/401 version, 09/01's include_router copy semantics) | 14/14 C = 100% | 20/20 = 100% | 10/10 = 100% | 41 lessons, 41 exercises, 41 passed, 0 failed, 0 structural, 0 run-cell warnings; dual check 0 problems |
| 1, after checklist additions (before fill) | 27 items: 25 C / 1 P (26, version churn scattered and partly wrong) / 1 M (27, Litestar and Django Ninja absent) = 92.6% | 21 items: 15 C / 5 P (15 CPU work: one bullet in 05/01; 16 pool exhaustion: sizing formula only; 17 Redis: one table row; 18 multi-tenancy: design bullets only; 21 tracing: static instrumentor calls only) / 1 M (19 GraphQL: named only) = 71.4% | 100% | 10/15 = 66.7% (5 new tasks missing) | |
| 2, after fill and re-grade | 27/27 = 100% | 21/21 = 100% | 20/20 = 100% | 15/15 = 100% | 46 lessons, 51 exercises, 51 passed, 0 failed, 0 structural problems, 0 run-cell warnings; dual check 0 problems |

Two loop rounds (audit + fill, then re-grade of every changed item). No item was short of Covered after round 2.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Starlette + Pydantic + type hints, OpenAPI | C | 01/01 "The one-sentence answer", "What one signature buys you", run cells |
| 2 | ASGI vs WSGI, scope/receive/send | C | 01/02 "ASGI: an async callable", raw ASGI run cell and exercise |
| 3 | FastAPI vs Flask vs DRF | C | 01/03 comparison table and "how to answer why FastAPI" |
| 4 | Path/query params, constraints, route order | C | 02/01 "Types drive parsing", "Route order", query models |
| 5 | Bodies, Body(embed), Header/Cookie | C | 02/02 all sections |
| 6 | response_model, status codes, Response classes | C | 02/03 "Why a response model", "Status codes and errors" |
| 7 | Pydantic models, Field, strict vs lax | C | 03/01 "Strict mode", v1 to v2 table |
| 8 | field/model validators | C | 03/02 modes table, ValidationInfo, Annotated validators |
| 9 | Serialization, aliases, PATCH | C | 03/03 "PATCH done right" with re-validation |
| 10 | Nested models and discriminated unions | C | 03/04 smart vs discriminated, callable discriminator |
| 11 | pydantic-settings | C | 03/04 settings section, 09/02 "Settings as a dependency" |
| 12 | Depends, sub-dependencies, caching | C | 04/01 per-request caching run cell |
| 13 | yield dependencies and exit timing | C | 04/02 version table (verified against release notes) |
| 14 | Class deps, dependency_overrides | C | 04/03 "How dependency_overrides works" |
| 15 | async def vs def, threadpool | C | 05/01 rule table and loop-stall cell |
| 16 | gather, timeouts, semaphores | C | 05/02 all sections |
| 17 | Lifespan, app.state | C | 05/03 lifespan and lifespan-state cells |
| 18 | HTTPException and handlers | C | 06/01 Starlette vs FastAPI HTTPException, domain errors |
| 19 | Validation error format | C | 06/02 default 422, problem+json, ResponseValidationError |
| 20 | Middleware, CORS | C | 06/03 ordering cell, CORS preflight cell, gotchas |
| 21 | OAuth2 password flow, hashing | C | 07/01 (Argon2id m=19 MiB t=2 p=1 checked against OWASP) |
| 22 | JWT access and refresh | C | 07/02 HS256 from scratch, rotation with reuse detection |
| 23 | APIRouter, structure, tags | C | 09/01 (include_router semantics fixed for 0.137), 09/03 |
| 24 | TestClient, pytest, async tests | C | 11/01, 11/02 |
| 25 | uvicorn/gunicorn workers, Docker | C | 12/01 process models (0.30 supervisor, uvicorn-worker), Dockerfile |
| 26 | Recent behaviour changes (0.122 to 0.151) | C | 13/01 interview answer listing 0.122, 0.130 to 0.137, 0.142/0.143, 0.151; 07/03 (0.122), 09/01 (0.137), 12/01 (0.146, Uvicorn 0.31 CIDR), 12/02 (0.142/0.143), 03/01 (0.126/0.128), 01/03 (Python 3.8/3.9 drops) |
| 27 | FastAPI vs Litestar vs Django Ninja | C | 01/04 comparison table, "How to pick", same endpoint three ways, interview check |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Scopes, API keys, authorization layers | C | 07/03 SecurityScopes cell, layers table, BOLA exercise |
| 2 | Rate limiting | C | 07/04 token bucket, Redis Lua, layering |
| 3 | SQLAlchemy sync vs async, session per request | C | 08/01 lifetimes table, MissingGreenlet, commit-in-teardown caveat |
| 4 | SQLModel, Alembic, expand/contract | C | 08/02 (static SQLModel/Alembic, runnable migration runner) |
| 5 | N+1, eager loading, cursor pagination | C | 08/03 query-count cell, keyset cell, drift exercise |
| 6 | API versioning and deprecation, settings | C | 09/02 strategies, Deprecation/Sunset/Link headers, `deprecated=True` |
| 7 | OpenAPI customisation and client generation | C | 09/03 |
| 8 | BackgroundTasks vs queues, reliability, outbox | C | 10/01 failure modes, at-least-once, outbox cell, idempotent consumer |
| 9 | WebSockets, SSE, scaling | C | 10/02 raw-ASGI WebSocket cell, backplane, SSE cell (0.135 helpers verified) |
| 10 | Uploads, streaming responses | C | 10/03 streamed body, CSV export |
| 11 | Overrides, factories, DB test isolation | C | 11/02, 11/03 |
| 12 | Observability | C | 12/02 JSON logs, RED metrics, traceparent run cell, native OTel note |
| 13 | Performance | C | 12/03 serialization (0.130/0.131 verified), ETag cell |
| 14 | Kubernetes probes, graceful shutdown, worker sizing | C | 12/01 grace-budget exercise, 12/03 Deployment and shutdown sequence |
| 15 | CPU-bound work and process pools | C | 05/04 options table, lifespan-owned ProcessPoolExecutor, start methods (3.14 forkserver), sizing, cancellation, chunking cell, micro-batcher exercise |
| 16 | Async session lifecycle and pool exhaustion | C | 08/04 "When does a session hold a connection?", knobs table, causes table, pool run cell, Little's law, fail fast |
| 17 | Caching with Redis | C | 12/04 static redis.asyncio, key design, invalidation race, cache-aside run cell, stampede, Redis down |
| 18 | Multi-tenant APIs | C | 09/04 trust table, isolation models, `with_loader_criteria`, RLS with `set_config(..., true)`, scoped-repo run cell; 13/03 prompt 3 |
| 19 | GraphQL with Strawberry | C | 01/04 GraphQLRouter + DataLoader + QueryDepthLimiter (static), costs list, DataLoader run cell and exercise |
| 20 | Idempotency keys | C | 13/03 prompt 2 and runnable idempotency layer, canonical-fingerprint exercise; 02/02 exercise |
| 21 | Tracing internals and native OTel | C | 12/02 traceparent propagation run cell, 0.142/0.143 note |

### Top-20 questions
| # | Question | Grade | Evidence |
|---|---|---|---|
| 1 | What is FastAPI built on, why fast | C | 01/01, 13/01 |
| 2 | ASGI vs WSGI | C | 01/02 |
| 3 | def vs async def, blocking calls | C | 05/01, 05/04 |
| 4 | DI and caching | C | 04/01 |
| 5 | yield dependency cleanup timing | C | 04/02 |
| 6 | Overriding dependencies in tests | C | 04/03, 11/02 |
| 7 | response_model | C | 02/03 |
| 8 | Pydantic v1 vs v2, validators | C | 03/01, 03/02 |
| 9 | PATCH | C | 03/03 |
| 10 | Customising 422 | C | 06/02 |
| 11 | JWT with refresh | C | 07/02 |
| 12 | Password storage | C | 07/01 |
| 13 | Async SQLAlchemy sessions per request | C | 08/01, 08/04 |
| 14 | N+1 | C | 08/03 |
| 15 | BackgroundTasks vs Celery | C | 10/01 |
| 16 | Scaling WebSockets | C | 10/02 |
| 17 | Large project structure | C | 09/01 |
| 18 | Production deployment | C | 12/01, 12/03 |
| 19 | Rate limiting | C | 07/04 |
| 20 | Lifespan vs on_event | C | 05/03 |

### Hands-on
| # | Task | Grade | Evidence (checked exercise or run cell) |
|---|---|---|---|
| 1 | Raw ASGI app | C | 01/02 exercise `raw_asgi` |
| 2 | CRUD with response models and 404 | C | 02/03 exercise `notes` |
| 3 | PATCH with exclude_unset | C | 03/03 exercise `patch` |
| 4 | Discriminated unions | C | 03/04 exercise `shapes` |
| 5 | Session-per-request commit/rollback | C | 08/01 exercise `uow` |
| 6 | HS256 JWT | C | 07/02 run cell (sign, verify, tamper, expiry, alg none) |
| 7 | Token-bucket rate limiting | C | 07/04 run cell + exercise `fixedwin` |
| 8 | Cursor pagination | C | 08/03 run cell + exercise `drift` |
| 9 | Request-id and timing middleware | C | 06/03 run cells + exercise `apiver` |
| 10 | Test suite with overrides | C | 11/01 `authtests`, 11/02 `fakemail` |
| 11 | Chunking and micro-batching | C | 05/04 exercises `chunking`, `microbatch` |
| 12 | Transaction boundary and pool budget | C | 08/04 exercises `txboundary`, `poolplan` |
| 13 | Redis cache-aside and keys | C | 12/04 exercises `cacheaside`, `cachekey` |
| 14 | Tenant resolution and quotas | C | 09/04 exercises `tenantscope`, `quota` |
| 15 | DataLoader and sparse fieldsets | C | 01/04 exercises `loaders`, `sparse` |

## Fact corrections

| Where | Was | Now | Source |
|---|---|---|---|
| 07/03 API keys bullet | "`HTTPBearer` and `APIKeyHeader` returned 403 up to about 0.121, and 401 from the 0.12x series on (0.125 does)" | the change is **0.122.0**; `HTTPBearer`, `HTTPDigest`, `APIKey*` returned 403 before it; `OAuth2PasswordBearer` already returned 401; the 0.115.6 browser runtime still gives 403 | release notes 0.122.0 ("Use 401 status code in security classes when credentials are missing"); 0.115.6 source `fastapi/security/*.py` |
| 09/01 include_router (3 places) | "include_router copies routes at include time; routes added later are not seen" stated as current | true only up to 0.136; **0.137.0** preserves routers as a tree, later routes work, `app.routes` is no longer a flat list | release notes 0.137.0 |
| 12/01 proxy headers | `--forwarded-allow-ips="10.0.0.0/8"` with no version | CIDR / IP-network support needs **Uvicorn 0.31.0** (Sept 2024) | Uvicorn release notes 0.31.0 |
| 12/01 root_path | recommended `FastAPI(root_path=...)` | the constructor parameter is **deprecated since 0.146.0**; prefer `uvicorn --root-path` / `X-Forwarded-Prefix` | release notes 0.146.0 |
| 07/01 passlib (code comment and interview answer) | "breaks with bcrypt>=4.1 (the `__about__` error)" | with bcrypt 4.1+ it only logs a trapped version error; it **fails** with bcrypt 5.0 (its >72-byte self-test raises `ValueError`); last release 1.7.4, Oct 2020 | bcrypt 5.0.0 changelog; passlib issue reports |
| 12/02 OpenTelemetry | instrumentor-only | added FastAPI 0.142.0 native OTel and the 0.143.0 opt-in exporter setup (`FASTAPI_OTEL_AUTO_CONFIGURE`) | release notes 0.142.0, 0.143.0; docs `advanced/opentelemetry.md` |
| 13/01 version answer | listed changes only to 0.131 | added 0.122, 0.132 strict Content-Type, 0.134 JSONL, 0.135 SSE, 0.137, 0.142/0.143, 0.151 | release notes |
| 01/03 versions note | "FastAPI 0.115+ on Python 3.10+" | added Python 3.8 dropped in 0.125 and 3.9 in 0.129 | release notes 0.125.0, 0.129.0 |
| 05/04 (new lesson, own draft) | my expected checksum 300 | 397 (computed by hand: 7+38+69+100+30+61+92) | hand calculation, confirmed by both runtimes |

Confirmed correct (no change): 0.106 exit before response / HTTPException in exit code; 0.110 must re-raise; 0.118 exit after response again (StreamingResponse fix); 0.121 `Depends(scope=...)`, default `"request"`; 0.126 Pydantic >= 2.7 and v1 dropped (keeping `pydantic.v1` briefly); 0.128 `pydantic.v1` dropped; 0.130 Pydantic Rust JSON serialization; 0.131 `ORJSONResponse`/`UJSONResponse` deprecated; 0.135 SSE (`fastapi.sse.EventSourceResponse` present in 0.135.2); 0.99 OpenAPI 3.1; 0.93 lifespan; 0.102 separate input/output schemas; 0.111 FastAPI CLI; Uvicorn 0.30.0 new multiprocess manager that restarts dead workers and deprecation of `uvicorn.workers` (now the `uvicorn-worker` package); Uvicorn `--timeout-graceful-shutdown` (0.22); OWASP Argon2id m=19 MiB, t=2, p=1, bcrypt cost >= 10, PBKDF2-SHA256 600,000.

## Expected outputs checked by hand (14)

`hello`, `search` (offset 40), `transfer` (header loc `idempotency-key`), `notes` (204 empty body), `address` (four error types in field order), `range` (model-level `()` loc, after-validator skipped on field error), `patch` (`string_type` on `name: null`), `shapes` (`('rect','h')` and `union_tag_invalid`), `tenant` (400/402 order), `span` (error inner, end inner, error outer, end outer), `batch` (peak 3, failed [4, 8]), `fixedwin` (all 7 tuples), `drift` (offset repeats p5), `rotation` (replay revokes the family, so rt-3 is invalid), `grace` (2, -5, 15). All matched the real behaviour; no solution/expect pair encoded a wrong behaviour.

## Run cells compared with their prose

`python dual.py -v` printed every `run` cell's output (both FastAPI versions). I compared all 92 original cells plus the 7 new ones against the surrounding text (every lesson, well over the 15 required), for example: 02/03 `exclude_unset` keeps `tax: 0` and `description: None`; 04/02 failure path skips `repo.close`; 05/01 good interleaves and bad serialises; 05/02 results in argument order with completion order reversed; 06/03 B outermost; 07/04 bucket sequence and `Retry-After` 1; 08/01 balances unchanged after the 409; 10/02 `Last-Event-ID: 50` resumes at 75; 13/01 `/e/1.0` accepted as 1; 13/02 Alice sees Bob's profile. No mismatches in the original cells. The new cells' prose was written from their actual output (pool: bad two 200s and four 503s, good all 200; cache: DB reads [1, 1, 9, 1]; tenancy: the unsafe route leaks 999; DataLoader: one IN query; traceparent tree).

## Checklist additions

See `audit/topics/fastapi.md` "Auditor additions": core 26 to 27, senior 15 to 21, hands-on 11 to 15.

## Limits that remain (not grade-affecting)

- SQLAlchemy async, SQLModel, Alembic, Strawberry, Litestar, Django Ninja, redis.asyncio, ProcessPoolExecutor and OpenTelemetry SDK code are static fences: the Pyodide runtime installs only fastapi and httpx and has no threads or processes. Each is paired with a runnable model of the mechanism (sqlite3 unit of work, migration runner, pool simulator, FakeRedis, DataLoader, traceparent middleware, cooperative chunking).
- The browser runs FastAPI 0.115.6; behaviour that changed later (yield exit timing, 401 for security classes, include_router tree, strict Content-Type) is taught in prose with versions, and cells only print version-independent output (the dual check confirms identical output on 0.115.6 and 0.135.2).
