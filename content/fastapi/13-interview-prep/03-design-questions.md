---
title: Design questions
description: Senior FastAPI system-design prompts (a BFF for micro-frontends, multi-tenant SaaS, a payments API with idempotency, ML inference serving, a notification service) with model answers and a runnable idempotency layer.
minutes: 24
objectives:
  - Structure a FastAPI design answer from API contract down to deployment
  - Apply idempotency, multi-tenancy and async processing patterns
  - Defend trade-offs under follow-up questions
---

## Explain it like I'm 10

Senior interviews ask you to design systems. This lesson gives a frame for any answer and works through five prompts: a backend for micro-frontends, a payments API, a multi-tenant SaaS API, machine-learning model serving, and a notification service.

Think of planning a school fair. First ask what it must do and for how many people. Then draw the stalls and paths. Then think about what could go wrong, like rain, and how you would cope. Every design answer follows that shape.

Tiny example: payments. The client sends Idempotency-Key: k1 with POST /payments. The first request charges 500 cents and stores the result under k1. A retry with k1 returns the saved result, so nobody is charged twice. If the same key comes with a different amount, the server refuses with a 422.

**Words to know**
- **System design**: planning how parts of a system fit together.
- **BFF (backend for frontend)**: an API tailored to one front-end.
- **Micro-frontend**: a web app split into parts owned by different teams.
- **Idempotency key**: a unique id that makes retries safe.
- **Multi-tenant SaaS**: one service shared by many customer organisations.
- **Inference serving**: running a trained ML model to answer requests.
- **Notification service**: a system that sends emails, texts or pushes.
- **Trade-off**: gaining one thing by giving up another.

## A frame for any design answer

```text
1. Requirements    users, operations, SLOs (p99, availability), scale (RPS, payload sizes), consistency needs
2. API contract    resources, verbs, schemas (Pydantic), errors, pagination, versioning, auth model
3. Architecture    FastAPI services, sync vs async paths (queues), data stores, caches, external calls
4. Data            schema, indexes, transactions, idempotency, migrations
5. Cross-cutting   authn/authz, rate limits, observability, config/secrets
6. Deployment      workers/pods, probes, HPA signals, DB connection budget, rollout strategy
7. Failure modes   timeouts, retries, circuit breakers, degraded modes, what is lost on a crash
```

## Prompt 1: a BFF for a micro-frontend shell

*"Our React/Next.js micro-frontends call twelve backend services. Design a FastAPI backend-for-frontend."*

* **Why a BFF:** it aggregates and shapes data per screen, keeps tokens server-side (session cookie to
  the browser, OAuth tokens held by the BFF), and gives micro-frontends a stable contract while backends evolve.
* **Contract:** one router per micro-frontend domain (`/bff/checkout`, `/bff/catalog`), OpenAPI-generated
  TypeScript clients per micro-frontend, `generate_unique_id_function` for clean names, and an OpenAPI diff in each
  pipeline (Tekton or Harness).
* **Fan-out:** one shared `httpx.AsyncClient` per downstream (lifespan) with timeouts and pool limits,
  `asyncio.TaskGroup` for required parts, `gather(return_exceptions=True)` for optional widgets, and a
  per-request deadline. Partial responses carry a `degraded` field so the UI can render skeletons.
* **Caching:** per-user data is not shared-cacheable. Reference data goes into Redis with TTLs and
  single-flight. Use ETags for SPA revalidation.
* **Security:** HttpOnly SameSite session cookie, CSRF protection for unsafe methods, strict CORS (or same-origin
  through the shell's ingress), token exchange to downstream audiences.
* **Ops:** a single process per pod, HPA on in-flight requests, OpenTelemetry propagating the browser's
  `traceparent` through the BFF to services.
* **Follow-ups:** GraphQL instead (Strawberry)? Fine when screens vary a lot, but you take on query
  cost control and N+1 (DataLoaders). Next.js server actions or route handlers as a BFF? That works if the team is JS-only;
  the FastAPI BFF wins where Python services and data science live.

## Prompt 2: a payments API with idempotency

*"Clients retry `POST /payments` on timeouts. Design it so a payment is never taken twice."*

* An `Idempotency-Key` header (client-generated UUID) is **required** on unsafe POSTs.
* Store `(key, tenant) → {fingerprint of the request, status, response}` with a unique constraint.
  First request: insert as `in_progress`, process, then store the response. A replay with the same fingerprint
  returns the **stored response**. Same key with a different body: 422. Concurrent duplicate while
  in progress: 409 (with `Retry-After`).
* Pass the key on to the payment provider (Stripe-style), so the external side effect is idempotent too.
* Keys expire after 24 hours or more. Use the outbox for `payment.succeeded` events.

```python run
import hashlib, json
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

app = FastAPI()
STORE: dict[str, dict] = {}            # prod: a table with UNIQUE(tenant, key), or Redis SET NX
charges = []

class PaymentIn(BaseModel):
    amount_cents: int
    currency: str

async def idempotency(request: Request, idempotency_key: Annotated[str, Header()]):
    fingerprint = hashlib.sha256(await request.body()).hexdigest()
    rec = STORE.get(idempotency_key)
    if rec is None:
        STORE[idempotency_key] = {"fp": fingerprint, "status": "in_progress"}
        return idempotency_key
    if rec["fp"] != fingerprint:
        raise HTTPException(422, "Idempotency-Key reused with a different payload")
    if rec["status"] == "in_progress":
        raise HTTPException(409, "request in progress", headers={"Retry-After": "1"})
    raise _Replay(rec["response"], rec["code"])

class _Replay(Exception):
    def __init__(self, body, code): self.body, self.code = body, code

@app.exception_handler(_Replay)
async def replay(request: Request, exc: _Replay):
    return JSONResponse(exc.body, status_code=exc.code, headers={"Idempotent-Replayed": "true"})

@app.post("/payments", status_code=201)
async def pay(p: PaymentIn, key: Annotated[str, Depends(idempotency)]):
    charges.append((key, p.amount_cents))                     # provider.charge(..., idempotency_key=key)
    body = {"payment_id": f"pay_{len(charges)}", "amount_cents": p.amount_cents}
    STORE[key].update(status="done", response=body, code=201)
    return body

async def main():
    async with client(app) as c:
        h = {"Idempotency-Key": "k-1"}
        body = {"amount_cents": 500, "currency": "EUR"}
        r1 = await c.post("/payments", json=body, headers=h)
        r2 = await c.post("/payments", json=body, headers=h)              # client retry
        r3 = await c.post("/payments", json={**body, "amount_cents": 900}, headers=h)
        r4 = await c.post("/payments", json=body)
        print(r1.status_code, r1.json(), r2.status_code, r2.json(), r2.headers.get("idempotent-replayed"))
        print(r3.status_code, r3.json()["detail"], r4.status_code)
    print("charges:", charges)

asyncio.run(main())
```

Note that the fingerprint hashes raw bytes. Real implementations canonicalise the JSON first (sorted keys),
so whitespace differences don't count as "different payloads".
Also, this demo marks the key `in_progress` before the handler runs. If the handler crashes, the key
stays stuck. Real implementations store a lock with a TTL, or delete the record on failure, so the client's
retry can proceed.

## Prompt 3: multi-tenant SaaS API

* **Tenant resolution** in a dependency (a subdomain, a JWT claim or a header from the gateway), validated
  against the user's memberships, and put in a `ContextVar` for logging.
* **Isolation options:** a shared schema with `tenant_id` on every row (cheap; enforce with a repository
  base class and Postgres **Row-Level Security** via `SET app.tenant_id` per transaction), a schema
  per tenant (`search_path`), or a database per tenant (strong isolation, harder operations). Pick by
  compliance and noisy-neighbour needs.
* **Noisy neighbours:** per-tenant rate limits and quotas, per-tenant queue partitions, and metrics labelled by
  plan tier, not tenant id (cardinality).
* **Testing:** a two-tenant fixture asserting no cross-tenant reads on every endpoint.

## Prompt 4: ML inference serving

* The model is loaded in the **lifespan** (once per worker; watch memory times workers). CPU-bound inference must not run on
  the loop: use a process pool, a dedicated inference server (Triton, TorchServe, vLLM) behind the FastAPI
  gateway, or `def` endpoints only if the library releases the GIL.
* **Micro-batching:** collect requests for up to N ms or B items in an asyncio queue and run one batched
  forward pass. That raises GPU throughput and adds latency, which is a trade-off to quantify.
* Streaming tokens through SSE, request timeouts, a `Retry-After` 503 under overload (load shedding when the queue
  is full), and HPA on queue depth or GPU utilisation.

## Prompt 5: a notification service

* `POST /notifications` validates (a discriminated union of email, SMS and push), writes to the outbox and returns **202**
  with an id. Workers (Celery or ARQ) send through providers with retries, backoff and DLQs, and the operation is idempotent
  per notification id.
* User preferences and quiet hours, templating, provider failover (circuit breaker), and per-channel rate limits.
* Real-time in-app delivery through SSE or WebSocket gateways with a Redis pub/sub backplane, plus a `GET` inbox with
  cursor pagination as the source of truth.

## Exercise: canonical fingerprints

Make the fingerprint **canonical**: parse the JSON body and hash `json.dumps(obj, sort_keys=True,
separators=(",", ":"))`, so reordered keys and whitespace count as the same request. Then the retry
below (same data, different key order and spacing) is replayed, not rejected.

```python exercise id=canonical
import hashlib, json

def fingerprint(raw: bytes) -> str:
    # TODO: canonicalise JSON before hashing
    return hashlib.sha256(raw).hexdigest()

a = b'{"amount_cents": 500, "currency": "EUR"}'
b = b'{"currency":"EUR","amount_cents":500}'
c = b'{"currency":"EUR","amount_cents":900}'
print(fingerprint(a) == fingerprint(b), fingerprint(a) == fingerprint(c))
```

```text expect id=canonical
True False
```

```python solution id=canonical
import hashlib, json

def fingerprint(raw: bytes) -> str:
    obj = json.loads(raw)
    canonical = json.dumps(obj, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()

a = b'{"amount_cents": 500, "currency": "EUR"}'
b = b'{"currency":"EUR","amount_cents":500}'
c = b'{"currency":"EUR","amount_cents":900}'
print(fingerprint(a) == fingerprint(b), fingerprint(a) == fingerprint(c))
```

## Interview check

**Q: How do you make `POST /payments` safe to retry?**
> A required `Idempotency-Key`, stored with a canonical request fingerprint under a unique constraint. Replays with the same payload return the stored response, a different payload gets 422, and a concurrent duplicate gets 409. Pass the key to the provider, and emit events through an outbox. Expire keys after a retention window.

**Q: How would you design a BFF in FastAPI for micro-frontends?**
> Per-domain routers shaped for screens, shared async HTTP clients with timeouts and limits, structured fan-out with deadlines and degraded fields, server-held tokens with HttpOnly session cookies, generated TypeScript clients with OpenAPI diffing in CI, and OTel propagation from the browser. Scale on in-flight requests, and keep it stateless.

**Q: Shared-schema multi-tenancy: how do you guarantee isolation?**
> Enforce `tenant_id` in every query through a repository base or a SQLAlchemy `with_loader_criteria` global filter, and back it with Postgres RLS policies that use a per-transaction `SET LOCAL app.tenant_id`. Test with two-tenant fixtures, and audit raw SQL. RLS makes a forgotten filter fail closed.

**Q: How do you serve a CPU-heavy model behind FastAPI without killing latency?**
> Keep the event loop free: a process pool or a dedicated inference server, micro-batching through an asyncio queue, bounded queues with load shedding (503 plus `Retry-After`), a lifespan-loaded model per worker sized against memory, and autoscaling on queue depth or accelerator utilisation rather than API CPU.

**Q: Synchronous request or 202 plus a job?**
> Synchronous if the work reliably finishes within the latency budget and its failure should fail the request. Use 202 plus a job id (status polling, SSE or webhooks) for slow, retryable or bursty work, or anything that must survive restarts. It needs a durable queue, idempotent workers and an explicit job-state API.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
