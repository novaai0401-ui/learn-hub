---
title: Durable execution and failure recovery
description: Durability modes, resuming after a crash with pending writes, determinism and idempotency requirements, and long-running workflows.
minutes: 15
objectives:
  - Resume a failed run without re-running completed work
  - Choose a durability mode
  - Make nodes safe to re-run
---

## Explain it like I'm 10

Durable execution means a long job can crash halfway and pick up again without redoing everything or doing things twice by mistake.

Picture building a big LEGO set with numbered bags. You finish bags 1 to 4, then dinner interrupts. Next time you start at bag 5, not bag 1. But if you were halfway through bag 5, you redo bag 5, so anything in that bag must be safe to do twice.

Example: steps A and B run in parallel; A finishes, B crashes. On resume, A's finished work is kept and only B runs again.

Words to know:
- **Durable**: progress survives crashes and restarts.
- **Resume**: continue a run from its last checkpoint.
- **Durability mode**: how often and how safely saves are written (for example, after each step or only at exit).
- **Idempotent**: safe to run twice with the same result, like setting a value instead of adding to it.
- **Side effect**: something a step does outside the state, such as charging a card or sending an email.

```python setup
# minigraph: a from-scratch model of LangGraph 1.x used by every cell in this track.
# Readable source: workbench/ai-lab/langgraph/minigraph.py (compressed here to keep cells small).
import zlib as _z, base64 as _b
_MG = (
    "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"
)
exec(_z.decompress(_b.b64decode(_MG)).decode())
```

## What "durable" means here

Durable execution means a run can stop at any point (crash, deploy, an interrupt that waits three days) and later
continue **from the last checkpoint** without redoing completed steps. You need two things: a checkpointer and a
`thread_id`. Then:

- Each completed super-step is checkpointed.
- If a task in a step fails, the writes of its **successful siblings are saved as pending writes**, so a resume
  re-runs only the failed task.
- Resume with `graph.invoke(None, config)` (or `Command(resume=...)` after an interrupt).

## Durability modes (LangGraph 1.x)

```python
graph.invoke(inputs, config, durability="sync")    # or "async" (default) or "exit"
```

| Mode | When checkpoints are written | Trade-off |
|---|---|---|
| `"exit"` | only when the run ends (success, error, interrupt) | fastest; a crash mid-run loses intermediate steps |
| `"async"` | asynchronously while the next step runs (default) | good performance; a tiny window where a crash loses the last step |
| `"sync"` | synchronously before the next step starts | strongest guarantee; slower |

(`durability` replaced the older `checkpoint_during` flag.)

## Run it: crash in a parallel step, then resume

```python run
class S(TypedDict):
    results: Annotated[list, operator.add]

attempts = {"flaky": 0, "steady": 0}
def steady(state):
    attempts["steady"] += 1
    return {"results": ["steady ok"]}

def flaky(state):
    attempts["flaky"] += 1
    if attempts["flaky"] == 1:
        raise ConnectionError("upstream 503")
    return {"results": ["flaky ok"]}

b = StateGraph(S)
b.add_node("steady", steady); b.add_node("flaky", flaky)
b.add_node("report", lambda s: {"results": [f"report({len(s['results'])})"]})
b.add_edge(START, "steady"); b.add_edge(START, "flaky")
b.add_edge(["steady", "flaky"], "report")
g = b.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "job-1"}}

try:
    g.invoke({"results": []}, cfg)
except ConnectionError as e:
    print("run failed:", e)
print("next after failure:", g.get_state(cfg).next)

print("resumed:", g.invoke(None, cfg)["results"])
print("attempts:", attempts)
```

`steady` ran **once**. Its write was kept as a pending write on the failed step's checkpoint, and the resume ran
only `flaky` before applying the step.

## Rules for durable nodes

1. **Deterministic control flow.** Replaying the same inputs must take the same route. Do not branch on
   `random()` or the time inside routers; store such values in state.
2. **Idempotent side effects.** A failed task re-runs from its start. If the node charged a card and then crashed
   before returning, a resume charges again unless you use an idempotency key.
3. **Wrap side effects in their own steps.** Put "send email" in a separate node (or a Functional API `@task`).
   Once that step is checkpointed it will not be re-executed on resume.
4. **Keep nodes short.** The unit of recovery is the task. A ten-minute node that fails at minute nine redoes nine minutes.

```python
from langgraph.func import task

@task
def charge_card(order_id: str, amount: int) -> str:
    return payments.charge(order_id, amount, idempotency_key=f"order-{order_id}")   # result is checkpointed

# inside an @entrypoint or a node: charge_card("o-1", 500).result()
```

## Long-running workflows

Durable execution plus `interrupt()` lets a workflow wait for days without holding a process:
`invoke` returns at the interrupt, the process can exit, and any worker later resumes with
`Command(resume=...)` on the same thread. LangGraph Server adds task queues, retries, crons and background runs on
top (`client.runs.create(..., multitask_strategy="enqueue")`).

## Exercise: count the re-executions

Three parallel tasks: `a` and `b` succeed, `c` fails on its first two attempts. Invoke once, then resume with
`invoke(None, cfg)` until it succeeds, counting the failures. Print the attempts per node (sorted) and the number of
failures. `a` and `b` must have run exactly once.

```python exercise id=durable
class S(TypedDict):
    done: Annotated[list, operator.add]

attempts = {"a": 0, "b": 0, "c": 0}
def mk(name, fail_times):
    def node(state):
        attempts[name] += 1
        if attempts[name] <= fail_times:
            raise RuntimeError(name + " failed")
        return {"done": [name]}
    return node

b = StateGraph(S)
for name, f in [("a", 0), ("b", 0), ("c", 2)]:
    b.add_node(name, mk(name, f)); b.add_edge(START, name)
g = b.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "x"}}
failures = 0
# TODO: first invoke with {"done": []}, then resume with None until no RuntimeError
print(sorted(attempts.items()), failures)
```

```text expect id=durable
[('a', 1), ('b', 1), ('c', 3)] 2
```
```python solution id=durable
class S(TypedDict):
    done: Annotated[list, operator.add]

attempts = {"a": 0, "b": 0, "c": 0}
def mk(name, fail_times):
    def node(state):
        attempts[name] += 1
        if attempts[name] <= fail_times:
            raise RuntimeError(name + " failed")
        return {"done": [name]}
    return node

b = StateGraph(S)
for name, f in [("a", 0), ("b", 0), ("c", 2)]:
    b.add_node(name, mk(name, f)); b.add_edge(START, name)
g = b.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "x"}}
failures = 0
inp = {"done": []}
while True:
    try:
        g.invoke(inp, cfg)
        break
    except RuntimeError:
        failures += 1
        inp = None
print(sorted(attempts.items()), failures)
```

## Interview check

**Q: What does LangGraph need for durable execution?**
> A checkpointer and a `thread_id`. Every super-step is then persisted, and a failed or interrupted run resumes from the last checkpoint with `invoke(None, config)` or `Command(resume=...)`.

**Q: After a failure in a parallel step, does the whole step re-run?**
> No. Successful sibling tasks' writes are stored as pending writes on the checkpoint, so only the failed task re-runs on resume.

**Q: Explain the durability modes.**
> `"exit"` persists only at the end of the run (fastest, but no mid-run recovery). `"async"` (the default) persists in the background while the next step runs. `"sync"` persists before each next step (safest, slowest). They are set per invocation with `durability=`.

**Q: Why must side effects be idempotent in a durable graph?**
> A task that failed, or that was interrupted, restarts from its beginning, so any side effect before the failure point happens again. Idempotency keys or a separate checkpointed step (`@task`) prevent duplicates.

**Q: How is LangGraph's durability different from Temporal's?**
> Both checkpoint progress and resume. Temporal replays a workflow's event history and requires strictly deterministic workflow code, with activities for side effects, at very large scale. LangGraph checkpoints state per super-step (or per `@task` result) and resumes from that state. It is simpler and agent-focused, but it is not a general workflow engine with worker fleets and event sourcing.
