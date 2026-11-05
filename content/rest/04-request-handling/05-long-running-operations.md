---
title: Long-running operations (202 + status resource)
description: Asynchronous request-reply with 202 Accepted, Location, Retry-After, an operation resource with status and progress, completion via link or 303, cancellation, and the alternatives (webhooks, SSE).
minutes: 16
objectives:
  - Implement the 202 + operation resource pattern in FastAPI
  - Model operation states, errors, cancellation and expiry
  - Choose between polling, webhooks and streaming for completion
---

## Explain it like I'm 10

Some jobs, like making a big report, take too long to finish within one request. The API instead says "I have started, check back here", and gives the client a place to watch progress.

Think of dropping a film off to be developed. The shop gives you a ticket and says "come back in an hour". You can phone to ask "is it ready?", or leave your number so they call you. When it is done, the ticket shows where to collect your photos.

Tiny example: POST /reports returns 202 Accepted with Location: /operations/77 and Retry-After: 5. GET /operations/77 shows {"status":"running","progress":40}. Later it shows "succeeded" and a link to /reports/12. A DELETE or cancel request can stop it.

Words to know:
- **Long-running operation**: a job that outlives a single request.
- **202 Accepted**: "received, will be processed later".
- **Location header**: the address to check next.
- **Retry-After**: how long to wait before asking again.
- **Operation resource**: a resource describing the job's status and progress.
- **Polling**: asking repeatedly whether it is done.
- **Webhook / SSE**: the server pushes a message instead of you asking.

## The pattern

Some work takes longer than any sane request timeout: exports, video transcoding, provisioning,
large bulk imports. Holding the connection open fails behind gateways (30 to 60 s limits) and wastes
resources. Instead:

```text
POST /reports                       -> 202 Accepted
                                       Location: /operations/op_1
                                       Retry-After: 2
                                       {"id": "op_1", "status": "running"}
GET  /operations/op_1               -> 200 {"status": "running", "progress": 40}
GET  /operations/op_1               -> 200 {"status": "succeeded", "result": {"href": "/reports/r_9"}}
                                       (or 303 See Other, Location: /reports/r_9)
GET  /reports/r_9                   -> 200 the actual report
```

Rules:
* Return 202 **only after the job is durably recorded** (a row in a table, a message in a queue).
  Otherwise a crash loses accepted work.
* The operation is a resource: states `queued | running | succeeded | failed | cancelled`, timestamps,
  progress, an error object (Problem Details, module 5) on failure, and a link to the result.
* `Retry-After` tells clients how long to wait between polls; clients should also back off.
* Polling the operation returns **200** even when the job failed: the *poll* succeeded. The failure is
  in the body. (Return 303 to the result on success if you like; some clients follow it automatically.)
* Cancellation: `POST /operations/op_1:cancel` or `DELETE /operations/op_1`. Make it idempotent.
* Expire old operation records (and say how long they live).
* Make the create idempotent (an `Idempotency-Key`), or a retried POST starts two exports.

Google (AIP-151 `google.longrunning.Operation`), Azure (`Operation-Location` header) and AWS
(`DescribeJob`-style) all implement variations of this.

## In FastAPI

The worker here is simulated: each poll advances the job, so the cell is deterministic. In production
the POST enqueues work for Celery/RQ/a Kubernetes Job, and a worker updates the operation row.

```python run
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import JSONResponse

app = FastAPI()
OPS, REPORTS = {}, {}

@app.post("/reports", status_code=202)
async def start_report(response: Response):
    op_id = f"op_{len(OPS) + 1}"
    OPS[op_id] = {"id": op_id, "status": "queued", "progress": 0}     # durably record FIRST
    response.headers["Location"] = f"/operations/{op_id}"
    response.headers["Retry-After"] = "2"
    return OPS[op_id]

def simulate_worker(op):
    if op["status"] in ("queued", "running"):
        op["status"], op["progress"] = "running", op["progress"] + 40
        if op["progress"] >= 100:
            rid = f"r_{len(REPORTS) + 1}"
            REPORTS[rid] = {"id": rid, "rows": 1234}
            op.update(status="succeeded", progress=100, result={"href": f"/reports/{rid}"})

@app.get("/operations/{op_id}")
async def get_operation(op_id: str):
    op = OPS.get(op_id)
    if op is None:
        raise HTTPException(404)
    simulate_worker(op)
    headers = {"Retry-After": "2"} if op["status"] == "running" else {}
    return JSONResponse(op, headers=headers)

@app.get("/reports/{rid}")
async def get_report(rid: str):
    return REPORTS[rid]

async def main():
    async with client(app) as c:
        r = await c.post("/reports")
        print(r.status_code, r.headers["location"], r.json())
        url = r.headers["location"]
        while True:
            r = await c.get(url)
            body = r.json()
            print(r.status_code, body["status"], body["progress"], "retry-after:", r.headers.get("retry-after"))
            if body["status"] in ("succeeded", "failed", "cancelled"):
                break
        print((await c.get(body["result"]["href"])).json())

asyncio.run(main())
```

## Completion: poll, push or stream?

| Mechanism | When |
|---|---|
| Polling with `Retry-After` | simplest; works through every firewall; clients control timing |
| Webhook callback | server-to-server, long jobs; needs signing and retries (module 10) |
| SSE / WebSocket progress | interactive UIs that want live progress |

Offer polling always (it is the fallback when a webhook is lost), and webhooks for integrators.

## Exercise: cancellation

Add `POST /operations/{op_id}/cancel`: a `queued` or `running` operation becomes `cancelled` (200 with
the operation); cancelling an already-cancelled operation returns 200 again (idempotent); a `succeeded`
operation returns 409 with `{"detail": "operation already succeeded"}`; unknown id returns 404.

```python exercise id=cancel
from fastapi import FastAPI, HTTPException

app = FastAPI()
OPS = {"op_1": {"id": "op_1", "status": "running"},
       "op_2": {"id": "op_2", "status": "succeeded"}}

# TODO: POST /operations/{op_id}/cancel

async def main():
    async with client(app) as c:
        for op in ["op_1", "op_1", "op_2", "op_9"]:
            r = await c.post(f"/operations/{op}/cancel")
            print(r.status_code, r.json())

asyncio.run(main())
```

```text expect id=cancel
200 {'id': 'op_1', 'status': 'cancelled'}
200 {'id': 'op_1', 'status': 'cancelled'}
409 {'detail': 'operation already succeeded'}
404 {'detail': 'Not Found'}
```

```python solution id=cancel
from fastapi import FastAPI, HTTPException

app = FastAPI()
OPS = {"op_1": {"id": "op_1", "status": "running"},
       "op_2": {"id": "op_2", "status": "succeeded"}}

@app.post("/operations/{op_id}/cancel")
async def cancel(op_id: str):
    op = OPS.get(op_id)
    if op is None:
        raise HTTPException(404)
    if op["status"] in ("queued", "running"):
        op["status"] = "cancelled"
    elif op["status"] != "cancelled":
        raise HTTPException(409, f"operation already {op['status']}")
    return op

async def main():
    async with client(app) as c:
        for op in ["op_1", "op_1", "op_2", "op_9"]:
            r = await c.post(f"/operations/{op}/cancel")
            print(r.status_code, r.json())

asyncio.run(main())
```

In a real system cancellation is a *request*: the worker checks a flag between steps, so the state may
pass through `cancelling` before `cancelled`.

## Interview check

**Q: How do you design an endpoint for a job that takes ten minutes?**
> Accept with 202 after durably recording the job, return `Location` to an operation resource and `Retry-After`. The client polls the operation (status, progress, error, result link) or registers a webhook. Make the create idempotent and support cancellation and expiry.

**Q: The job failed. What does `GET /operations/{id}` return?**
> 200, because the status request succeeded, with `status: failed` and an error object (Problem Details). A 500 would suggest the polling endpoint itself is broken and trigger client retries.

**Q: Why not just keep the HTTP connection open?**
> Gateways and load balancers time out (often 30 to 60 s), mobile networks drop, retries would restart the work, and you tie up server resources. The async pattern survives disconnects and lets clients resume.

**Q: How should clients poll?**
> Respect `Retry-After`, then back off exponentially with jitter and a maximum interval; stop on a terminal state. Servers can rate-limit polling separately.

**Q: 202 vs 201 for a create that finishes asynchronously?**
> 201 means the resource exists now. If it will only exist after processing, return 202 and point at the operation; the final resource gets its own URI when done.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
