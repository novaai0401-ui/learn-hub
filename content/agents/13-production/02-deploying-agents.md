---
title: Deploying agents to production
description: The production shape of an agent service - API, job queue, stateless workers, durable state store, streaming to clients, scaling on queue depth, multi-tenant isolation and secrets - with a lease-based work queue implemented.
minutes: 16
objectives:
  - Draw the reference architecture for an agent service
  - Implement a lease-based job queue that survives worker crashes
  - List the security and scaling concerns specific to agents
---

## Explain it like I'm 10

Running an agent for real users needs more than a loop on your laptop. A request becomes a job in a queue, identical workers pick jobs up, progress is saved in a database, and updates are streamed to the user's screen. If the connection drops, the screen reconnects and gets only what it missed.

It is like a busy restaurant. Orders go on a ticket rail. Any free cook takes the next ticket and holds it for a set time. If that cook disappears, the ticket goes back on the rail for someone else. The kitchen hires more cooks when the rail gets long. Waiters bring dishes out as they are ready.

Tiny example from the lesson: worker w1 claims run-1 with a 30-second lease, then crashes. At second 31 the lease has run out, so worker w3 claims run-1. When w1 wakes up and tries to finish run-1, it is rejected because it lost the lease. In the exercise, a heartbeat at second 25 stretches the lease to 55.

Words to know:
- Job queue: a waiting list of work.
- Stateless worker: a worker that keeps nothing important in its own memory.
- Lease: a time-limited claim on a job.
- Heartbeat: a regular "still working" signal that renews the lease.
- Fencing: rejecting work from an old worker that lost its lease.
- SSE: server-sent events, a way to stream updates to a browser.
- Multi-tenant: one system serving many separate customers safely.

## Reference architecture

```text
client --HTTP/WebSocket/SSE--> API gateway (auth, rate limit) --enqueue--> queue (SQS, Redis Streams, Kafka, Pub/Sub)
                                   ^                                           |
                                   |  events (tokens, tool status) via pub/sub  v
                               stream relay  <------------------------  worker pool (stateless; runs the agent loop)
                                                                             |      |       |
                                              state store (Postgres: runs, steps, checkpoints)   model gateway (LiteLLM / provider SDKs, keys, fallbacks)
                                              memory store (vector DB)                           tool services / MCP servers (scoped creds, sandboxes)
                                              object store (files, artifacts)                    tracing + evals (OTel, LangSmith/Langfuse)
```

Key decisions:

* **Do not run long agent loops inside the HTTP request.** Accept the request, create a `run` row,
  enqueue, return a run id; stream progress over SSE/WebSocket; let the client reconnect and resume the
  stream from the last event id.
* **Workers are stateless**: all state lives in the store (checkpoints, module 11), so any worker can
  resume any run, and you can deploy without killing runs.
* **Scale on queue depth and age**, not CPU: agent workers mostly wait on I/O (model calls). Use async
  workers with high concurrency, bounded by provider rate limits (tokens per minute) shared across workers.
* **Model gateway**: one place for API keys, retries, fallbacks across providers, per-tenant quotas,
  caching and cost accounting.
* **Managed options**: LangGraph Platform, Vertex AI Agent Engine, Amazon Bedrock AgentCore, OpenAI's
  hosted agent tooling, Claude Managed Agents (Anthropic runs the loop and a per-session sandbox). They trade control for less infrastructure.

## Security checklist

| Concern | Control |
|---|---|
| Tenant isolation | tenant id on every row, namespaced memory, per-tenant credentials, no shared sandboxes |
| Secrets | in a vault; injected into tools at call time; never in prompts or traces |
| Code/browser tools | sandboxes per run (microVM/container), egress allow-lists, resource limits |
| Prompt injection | least privilege, trifecta rules, approvals (module 10) |
| Abuse and cost | per-user rate limits, run budgets, kill switch per tenant/feature |
| Audit | every tool call with args, approver and result stored immutably |
| Data | PII redaction in logs/traces, retention policies, regional data residency |

## A lease-based work queue

Workers **lease** a job for a visibility timeout. If a worker crashes, its lease expires and another
worker picks the job up and resumes from the checkpoint. This is how SQS visibility timeouts, Redis
Streams pending entries and most job queues behave.

```python run
class Queue:
    def __init__(self):
        self.jobs = {}                    # id -> {"lease_until": t or None, "done": bool, "owner": str}
    def put(self, job_id):
        self.jobs[job_id] = {"lease_until": None, "done": False, "owner": None, "attempts": 0}
    def claim(self, worker, now, lease=30):
        for jid in sorted(self.jobs):
            j = self.jobs[jid]
            if not j["done"] and (j["lease_until"] is None or j["lease_until"] <= now):
                j.update(lease_until=now + lease, owner=worker, attempts=j["attempts"] + 1)
                return jid
        return None
    def complete(self, worker, job_id):
        j = self.jobs[job_id]
        if j["owner"] != worker:
            return "rejected: lease lost"          # a newer owner has it
        j["done"] = True
        return "ok"

q = Queue()
q.put("run-1"); q.put("run-2")
print("t=0  w1 claims", q.claim("w1", now=0))
print("t=0  w2 claims", q.claim("w2", now=0))
print("t=10 w3 claims", q.claim("w3", now=10))          # nothing free
# w1 crashes; its lease expires at t=30
print("t=31 w3 claims", q.claim("w3", now=31))
print("w2 completes run-2:", q.complete("w2", "run-2"))
print("zombie w1 completes run-1:", q.complete("w1", "run-1"))
print("w3 completes run-1:", q.complete("w3", "run-1"), "attempts:", q.jobs["run-1"]["attempts"])
```

The zombie worker (w1 woke up after a long GC pause) is rejected because it lost the lease: a
**fencing** check. Its side effects must still be idempotent, because it may have acted before it knew.

## Exercise: heartbeats

Long agent runs outlive a 30 s lease. Add `heartbeat(worker, job_id, now, lease=30)` that extends the
lease to `now + lease` only if `worker` is the owner and the lease has not already expired
(`lease_until > now`); return `"extended"` or `"lost"`.

```python exercise id=heartbeat
class Queue:
    def __init__(self):
        self.jobs = {}
    def put(self, job_id):
        self.jobs[job_id] = {"lease_until": None, "done": False, "owner": None}
    def claim(self, worker, now, lease=30):
        for jid in sorted(self.jobs):
            j = self.jobs[jid]
            if not j["done"] and (j["lease_until"] is None or j["lease_until"] <= now):
                j.update(lease_until=now + lease, owner=worker)
                return jid
        return None
    def heartbeat(self, worker, job_id, now, lease=30):
        # TODO
        return "lost"

q = Queue(); q.put("run-1")
q.claim("w1", now=0)
print(q.heartbeat("w1", "run-1", now=25))     # extends to 55
print(q.claim("w2", now=40))                  # still leased
print(q.heartbeat("w2", "run-1", now=41))     # not the owner
print(q.heartbeat("w1", "run-1", now=60))     # too late, expired at 55
print(q.claim("w2", now=60))
```

```text expect id=heartbeat
extended
None
lost
lost
run-1
```

```python solution id=heartbeat
class Queue:
    def __init__(self):
        self.jobs = {}
    def put(self, job_id):
        self.jobs[job_id] = {"lease_until": None, "done": False, "owner": None}
    def claim(self, worker, now, lease=30):
        for jid in sorted(self.jobs):
            j = self.jobs[jid]
            if not j["done"] and (j["lease_until"] is None or j["lease_until"] <= now):
                j.update(lease_until=now + lease, owner=worker)
                return jid
        return None
    def heartbeat(self, worker, job_id, now, lease=30):
        j = self.jobs[job_id]
        if j["owner"] != worker or j["lease_until"] is None or j["lease_until"] <= now:
            return "lost"
        j["lease_until"] = now + lease
        return "extended"

q = Queue(); q.put("run-1")
q.claim("w1", now=0)
print(q.heartbeat("w1", "run-1", now=25))
print(q.claim("w2", now=40))
print(q.heartbeat("w2", "run-1", now=41))
print(q.heartbeat("w1", "run-1", now=60))
print(q.claim("w2", now=60))
```

## Streaming agent events and resuming a stream

Users should see progress (tokens, "calling get_order...", "waiting for approval") while a run takes
minutes. The worker appends each **event** with a monotonically increasing id to a per-run log (Redis
Streams, a Postgres table, Kafka); the SSE endpoint sends `id:` and `data:` lines; when the connection
drops, the browser reconnects with the `Last-Event-ID` header and the relay replays everything after it,
then continues live. Events are small and typed (`token`, `tool_start`, `tool_end`,
`approval_required`, `done`), never raw secrets or full tool payloads. Provider SDKs stream at a lower
level (Anthropic `content_block_delta` events, OpenAI Responses `response.output_text.delta`); the agent
service translates them into its own event schema.

```text
id: 41
event: tool_start
data: {"tool": "get_order", "call_id": "c7"}
```

## Exercise: an SSE relay with resume

Write `sse(events, last_event_id=None)` returning the SSE text for every event with `id` greater than
`last_event_id` (all events when it is `None`): for each, the lines `id: <id>`, `event: <type>`,
`data: <json.dumps(data, sort_keys=True)>` and a blank line. Also write `coalesce(events)` that merges
consecutive `token` events into one (texts concatenated, keeping the **last** id), leaving other events
unchanged, to cut per-token overhead.

```python exercise id=stream
EVENTS = [
    {"id": 1, "type": "token", "data": {"text": "Let "}},
    {"id": 2, "type": "token", "data": {"text": "me check."}},
    {"id": 3, "type": "tool_start", "data": {"tool": "get_order"}},
    {"id": 4, "type": "tool_end", "data": {"tool": "get_order", "ok": True}},
    {"id": 5, "type": "token", "data": {"text": "Shipped."}},
    {"id": 6, "type": "done", "data": {}},
]

def sse(events, last_event_id=None):
    # TODO
    return ""

def coalesce(events):
    # TODO
    return events

print(sse(EVENTS, last_event_id=4), end="")
print([(e["id"], e["type"], e["data"].get("text")) for e in coalesce(EVENTS)])
```

```text expect id=stream
id: 5
event: token
data: {"text": "Shipped."}

id: 6
event: done
data: {}

[(2, 'token', 'Let me check.'), (3, 'tool_start', None), (4, 'tool_end', None), (5, 'token', 'Shipped.'), (6, 'done', None)]
```

```python solution id=stream
EVENTS = [
    {"id": 1, "type": "token", "data": {"text": "Let "}},
    {"id": 2, "type": "token", "data": {"text": "me check."}},
    {"id": 3, "type": "tool_start", "data": {"tool": "get_order"}},
    {"id": 4, "type": "tool_end", "data": {"tool": "get_order", "ok": True}},
    {"id": 5, "type": "token", "data": {"text": "Shipped."}},
    {"id": 6, "type": "done", "data": {}},
]

def sse(events, last_event_id=None):
    out = []
    for e in events:
        if last_event_id is None or e["id"] > last_event_id:
            out.append(f"id: {e['id']}\nevent: {e['type']}\ndata: {json.dumps(e['data'], sort_keys=True)}\n\n")
    return "".join(out)

def coalesce(events):
    out = []
    for e in events:
        if out and e["type"] == "token" and out[-1]["type"] == "token":
            out[-1] = {"id": e["id"], "type": "token", "data": {"text": out[-1]["data"]["text"] + e["data"]["text"]}}
        else:
            out.append(e)
    return out

print(sse(EVENTS, last_event_id=4), end="")
print([(e["id"], e["type"], e["data"].get("text")) for e in coalesce(EVENTS)])
```

Keeping the last id on a merged event matters: a client that reconnects with `Last-Event-ID: 2` must not
receive "me check." a second time.

## Interview check

**Q: Why not run the agent inside the HTTP request handler?**
> Runs take seconds to hours, exceed load-balancer timeouts, die on deploys and block server resources. Enqueue a job, return a run id, stream progress, and run the loop in workers with durable state.

**Q: How do you scale agent workers?**
> Horizontally on queue depth and job age; workers are I/O-bound, so use async concurrency per worker; respect shared provider rate limits with a central token budget or gateway; keep workers stateless so autoscaling and deploys do not lose runs.

**Q: What happens when a worker dies mid-run?**
> Its lease expires; another worker claims the job and resumes from the last checkpoint. Side effects done after the last checkpoint must be idempotent, and fencing rejects late writes from the dead worker.

**Q: How do you stream agent progress to a browser?**
> Workers publish events (tokens, tool started/finished, approval needed) to pub/sub keyed by run id; an SSE/WebSocket endpoint relays them with event ids so clients can reconnect and resume.

**Q: What is specific about securing agents compared to normal services?**
> The model decides which actions run, influenced by untrusted inputs. So you need least-privilege tools, scoped delegated credentials, sandboxes for code and browsing, approvals for consequential actions, audit of every tool call, and per-tenant isolation of memory and state.

```python setup
# Hidden helpers shared by every lesson in this track (shown in full in 01/03).
import json

def count_tokens(messages):
    """Crude, deterministic token count: words + 4 per message (real tokenizers differ)."""
    n = 0
    for m in messages:
        c = m.get("content", "")
        n += len((c if isinstance(c, str) else json.dumps(c, sort_keys=True)).split()) + 4
    return n

class ScriptedLLM:
    """Deterministic stand-in for a chat model.
    Each call returns {"text": str, "tool_calls": [{"id", "name", "args"}]}.
    The reply comes from `policy(messages, tools)` if given, else the next item of `script`."""
    def __init__(self, script=None, policy=None, name="fake-model"):
        self.script = list(script or [])
        self.policy = policy
        self.name = name
        self.calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
    def __call__(self, messages, tools=None, **kw):
        self.calls += 1
        self.input_tokens += count_tokens(messages)
        if self.policy is not None:
            reply = self.policy(messages, tools or [], **kw)
        elif self.script:
            reply = self.script.pop(0)
        else:
            reply = {"text": "(script exhausted)"}
        reply = {"text": reply.get("text", ""), "tool_calls": list(reply.get("tool_calls", []))}
        self.output_tokens += len(reply["text"].split()) + 5 * len(reply["tool_calls"])
        return reply

def call(name, id="c1", **args):
    """Build one tool call the way a model would emit it."""
    return {"id": id, "name": name, "args": args}

def last_user(messages):
    return next(m["content"] for m in reversed(messages) if m["role"] == "user")

def tool_results(messages):
    """All tool-result messages so far, oldest first."""
    return [m for m in messages if m["role"] == "tool"]
```
