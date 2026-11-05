---
title: BackgroundTasks vs task queues
description: What BackgroundTasks really does (in-process, after the response), its failure modes, when to use Celery, RQ, ARQ, Dramatiq or Taskiq, idempotency, retries and the transactional outbox.
minutes: 16
objectives:
  - Use BackgroundTasks correctly and know its limits
  - Choose a task queue and design idempotent, retryable jobs
  - Explain the transactional outbox and the 202-and-poll pattern
---

## Explain it like I'm 10

Some work can happen after you reply to the user, like sending a welcome email. FastAPI's BackgroundTasks runs small jobs after the response, in the same process. For important or heavy jobs, a separate task queue is safer.

Think of a waiter who, after serving your food, quickly wipes the next table. That is a background task: small, done by the same person. If the waiter goes home, the wiping is not done. For big jobs like deep-cleaning the kitchen, you write it on a job board that the cleaning crew works through, even if the waiter leaves.

Tiny example: after signup returns 201, BackgroundTasks sends an email. If the server restarts at that moment, the email is lost. With Celery, the job sits in a queue and is retried. The job must be idempotent, so a retry does not send two emails.

**Words to know**
- **BackgroundTasks**: FastAPI's in-process "run after response" helper.
- **Task queue**: a system storing jobs for separate workers.
- **Celery / RQ / ARQ / Dramatiq / Taskiq**: Python task queue libraries.
- **Worker**: a process that takes and runs jobs.
- **Retry**: running a failed job again.
- **Idempotent**: safe to run more than once.
- **Transactional outbox**: saving the job in the same database transaction as the data, then publishing it.

## BackgroundTasks: after the response, in the same process

```python run
from typing import Annotated
from fastapi import BackgroundTasks, Depends, FastAPI

app = FastAPI()
sent = []

async def send_welcome(email: str, *, template: str):
    sent.append(f"{template} -> {email}")          # e.g. an SMTP or HTTP call

@app.post("/signup", status_code=201)
async def signup(email: str, bg: BackgroundTasks):
    bg.add_task(send_welcome, email, template="welcome")
    return {"email": email}

async def main():
    async with client(app) as c:
        r = await c.post("/signup", params={"email": "ada@x.io"})
        print(r.status_code, r.json())
    print(sent)          # the task ran after the response was produced, before the transport returned

asyncio.run(main())
```

Dependencies can declare `BackgroundTasks` too, and they get the same object as the endpoint.
Sync task functions run in the thread pool.

How it works: `BackgroundTasks` is attached to the response, and Starlette runs the tasks **after the
response body has been sent**, in the same worker, sequentially, in the order added. The client does not
wait. The worker does: the connection slot and any held resources stay busy until the tasks finish.

**Failure modes:**
* The process dies (deploy, OOM, pod eviction) and the task is **lost**. There is no persistence or retry.
* An exception in a task is logged. The client already got a 2xx and will never know.
* CPU-heavy tasks block the loop (if `async`) or a pool thread (if `def`), and hurt live traffic.
* A task that needs the DB must **open its own session**. Do not reuse the request's session, because its lifetime depends on the FastAPI version (module 04).
* Tasks run sequentially per request, so one slow task delays the others.

Use it for: best-effort, fast, losable side effects, such as cache warming, metrics, non-critical
notifications and an audit to a durable queue.

## Task queues

| | Celery | RQ | ARQ | Dramatiq | Taskiq |
|---|---|---|---|---|---|
| Broker | RabbitMQ / Redis / SQS | Redis | Redis | RabbitMQ / Redis | many (Redis, NATS, Kafka...) |
| Model | sync workers (prefork) | sync, fork per job | **asyncio** | threads/processes | **asyncio**, FastAPI-style DI |
| Strengths | mature: retries, chords, beat scheduler, Flower | very simple | async-native, light | sane defaults, reliable | integrates with FastAPI deps |
| Weak spots | heavy config; async code needs workarounds | Redis only, no async | smaller ecosystem | fewer workflow primitives | younger |

```python
# Celery
celery_app = Celery("shop", broker="redis://redis:6379/0", backend="redis://redis:6379/1")

@celery_app.task(bind=True, autoretry_for=(httpx.HTTPError,), retry_backoff=True,
                 retry_jitter=True, max_retries=5, acks_late=True)
def generate_invoice(self, order_id: int) -> str: ...

@app.post("/orders/{oid}/invoice", status_code=202)
async def request_invoice(oid: int):
    job = generate_invoice.delay(oid)
    return {"job_id": job.id, "status_url": f"/jobs/{job.id}"}
```

```bash
celery -A app.worker worker --concurrency=4 --loglevel=info        # separate Deployment in K8s
celery -A app.worker beat                                          # exactly one replica
```

**The 202-and-poll (or webhook / SSE) pattern:** return `202 Accepted` with a job id, then the client polls
`GET /jobs/{id}`, or receives a WebSocket, SSE or webhook notification when the job is done.

## Delivery guarantees

Queues deliver **at least once** (with `acks_late=True`, a job whose worker crashes is redelivered). So jobs
must be **idempotent**: an idempotency key, upserts, "already processed" checks, or a dedup table.

**The dual-write problem:** `INSERT order; COMMIT; queue.send(...)`. If the process dies between the commit
and the send, the event is lost. If you send first and the commit fails, a phantom event goes out.
**Transactional outbox:** write the event into an `outbox` table **in the same transaction**, and a relay
(a poller or Debezium CDC to Kafka) publishes it later and marks it sent.

```python run
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.executescript("""
CREATE TABLE orders (id INTEGER PRIMARY KEY, total INTEGER);
CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT, payload TEXT, sent INTEGER DEFAULT 0);
""")

def place_order(oid: int, total: int, fail_after_insert=False):
    db.execute("BEGIN")
    try:
        db.execute("INSERT INTO orders VALUES (?, ?)", (oid, total))
        db.execute("INSERT INTO outbox (topic, payload) VALUES ('order.placed', ?)", (f'{{"id": {oid}}}',))
        if fail_after_insert:
            raise RuntimeError("crash before commit")
        db.execute("COMMIT")
    except Exception:
        db.execute("ROLLBACK")

published = []
def relay(batch=10):                       # runs in a worker loop; at-least-once
    rows = db.execute("SELECT id, topic, payload FROM outbox WHERE sent = 0 ORDER BY id LIMIT ?", (batch,)).fetchall()
    for rid, topic, payload in rows:
        published.append((topic, payload))   # broker.publish(...)
        db.execute("UPDATE outbox SET sent = 1 WHERE id = ?", (rid,))

place_order(1, 100)
place_order(2, 50, fail_after_insert=True)   # neither order nor event survives
place_order(3, 75)
relay()
relay()                                      # nothing new
print(db.execute("SELECT id FROM orders ORDER BY id").fetchall(), published)
```

## Exercise: an idempotent consumer

Messages may be delivered more than once. Implement `handle(msg)`, which applies `amount` to
`balances[msg["account"]]` exactly once per `msg["id"]`, using the `processed` set (in real life, a
unique-constrained table written in the same transaction). It returns `"applied"` or `"duplicate"`.

```python exercise id=idem
balances = {"a": 0}
processed = set()

def handle(msg):
    # TODO
    balances[msg["account"]] += msg["amount"]
    return "applied"

deliveries = [{"id": "m1", "account": "a", "amount": 10},
              {"id": "m2", "account": "a", "amount": 5},
              {"id": "m1", "account": "a", "amount": 10},     # redelivery after a worker crash
              {"id": "m3", "account": "a", "amount": -3}]
print([handle(m) for m in deliveries])
print(balances)
```

```text expect id=idem
['applied', 'applied', 'duplicate', 'applied']
{'a': 12}
```

```python solution id=idem
balances = {"a": 0}
processed = set()

def handle(msg):
    if msg["id"] in processed:
        return "duplicate"
    # in SQL: INSERT INTO processed(id) + UPDATE balances, in ONE transaction
    balances[msg["account"]] += msg["amount"]
    processed.add(msg["id"])
    return "applied"

deliveries = [{"id": "m1", "account": "a", "amount": 10},
              {"id": "m2", "account": "a", "amount": 5},
              {"id": "m1", "account": "a", "amount": 10},     # redelivery after a worker crash
              {"id": "m3", "account": "a", "amount": -3}]
print([handle(m) for m in deliveries])
print(balances)
```

## Interview check

**Q: BackgroundTasks or Celery?**
> BackgroundTasks for small, fast, best-effort work that may be lost: it runs in the same process after the response, with no persistence, retries or visibility. A task queue (Celery, ARQ, RQ, Dramatiq, Taskiq) for anything that must survive restarts, needs retries or scheduling, is slow or CPU-heavy, or must scale separately from the API.

**Q: When exactly do background tasks run?**
> After the response has been sent, in the same event loop or worker process, sequentially in the order added. Async tasks run on the loop, and sync ones in the thread pool. The worker stays occupied until they finish.

**Q: How do you make a job safe to retry?**
> Make it idempotent: derive a deterministic key (an order id or idempotency key), check or record it in the same transaction as the side effect, use upserts, and make external calls idempotent too (pass the key to payment providers). Retries use exponential backoff with jitter and a dead-letter queue after N attempts.

**Q: What is the transactional outbox?**
> Write the domain change and the outgoing event in one DB transaction (an event row in an outbox table), then a relay publishes outbox rows to the broker and marks them sent. It removes the dual-write race between the DB commit and the message publish, at the cost of at-least-once delivery, so consumers deduplicate.

**Q: How do you run Celery workers alongside FastAPI on Kubernetes?**
> As separate Deployments from the same image with a different command: API pods (Uvicorn), worker pods (`celery worker`, scaled on queue length with KEDA), and exactly one beat scheduler (or use a CronJob). Give workers a graceful-shutdown window longer than the longest task, and use `acks_late` plus idempotent tasks.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
