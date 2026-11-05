---
title: Durable execution - checkpoints, resume and replay
description: Agents run for minutes to days and wait on humans. Persist state after every step, resume after a crash without redoing side effects, and see how LangGraph checkpointers and workflow engines like Temporal do it.
minutes: 15
objectives:
  - Checkpoint agent state after each step and resume from the last checkpoint
  - Use a journal to replay completed steps instead of re-executing them
  - Compare LangGraph checkpointers, Temporal and queue-based designs
---

## Explain it like I'm 10

Some agents run for hours or days, or wait for a person to reply. If the computer crashes halfway, you do not want to start again or repeat actions. Durable execution saves progress after every step so the run can pick up where it stopped.

It is like a board game you save each evening. You write down whose turn it is and where everyone stands. Next day you set it up from the notes and carry on. A journal of every move also lets you replay the game exactly. Where the picture stops working: replay only gives the same result if the deciding code acts the same way each time, and real actions like payments are not redone; their saved results are reused.

Tiny example: steps 1 and 2 finish and are saved. The process crashes on step 3. On restart, steps 1 and 2 are read from the save, and only step 3 runs.

Words to know:
- Durable execution: running work so it survives crashes and restarts.
- Checkpoint: a saved snapshot of progress.
- Resume: continue from the last checkpoint.
- Journal: a log of each completed step and its result.
- Replay: rebuilding state by re-reading the journal.
- Deterministic: always does the same thing given the same inputs.

## Why in-memory loops are not enough

A `while True` loop in a web request dies with the process: a deploy, an OOM, a timeout at the load
balancer, or a human approval that takes two days. **Durable execution** means the run's state lives in
storage and any worker can continue it.

Two approaches:

| Approach | How | Examples |
|---|---|---|
| **Checkpointing** | save the full state (messages, plan, counters) after each step; resume loads the latest checkpoint | LangGraph checkpointers (`InMemorySaver`, `SqliteSaver`, `PostgresSaver`) keyed by `thread_id`; OpenAI Agents SDK sessions for history |
| **Event-sourced replay** | record each step's result in a journal; on restart re-run the code, and completed steps return their recorded results instead of executing | Temporal (LLM and tool calls as activities), Restate, DBOS, Inngest |

Both need **deterministic orchestration code** (no hidden randomness or wall-clock reads outside
recorded steps) and **idempotent side effects** (previous lesson), because a crash can occur after the
side effect but before the checkpoint is written.

## A checkpointing agent that survives a crash

```python run
DB = {}                      # stand-in for Postgres / Redis

def save(run_id, state):
    DB[run_id] = json.loads(json.dumps(state))       # deep copy, like serialising to a store

def load(run_id):
    return json.loads(json.dumps(DB[run_id]))

EFFECTS = []
def tool(name):
    EFFECTS.append(name)
    return f"{name} ok"

PLAN = ["fetch", "analyse", "email_report"]

def run(run_id, crash_after=None):
    state = load(run_id) if run_id in DB else {"step": 0, "results": []}
    while state["step"] < len(PLAN):
        name = PLAN[state["step"]]
        state["results"].append(tool(name))
        state["step"] += 1
        save(run_id, state)                          # checkpoint after every step
        if crash_after == name:
            raise SystemExit(f"process died after {name}")
    return state["results"]

try:
    run("r1", crash_after="analyse")
except SystemExit as e:
    print(e, "| checkpoint:", DB["r1"])
print("resumed:", run("r1"))
print("side effects:", EFFECTS)
```

Each tool ran exactly once although the process "died". Move `save` *before* the tool call and you get
the opposite failure: a step marked done that never happened. The window between effect and checkpoint
is why side effects need idempotency keys.

## LangGraph and Temporal shapes

```python
# LangGraph: persistence is a compile-time option; the thread_id selects the run
from langgraph.checkpoint.postgres import PostgresSaver
with PostgresSaver.from_conn_string(DB_URI) as saver:
    graph = builder.compile(checkpointer=saver)
    cfg = {"configurable": {"thread_id": "ticket-981"}}
    graph.invoke({"messages": [("user", "refund A17")]}, cfg)
    graph.get_state(cfg)              # inspect; graph.invoke(None, cfg) continues after a failure

# Temporal: the workflow is deterministic code; LLM and tool calls are activities with retries
@workflow.defn
class AgentWorkflow:
    @workflow.run
    async def run(self, goal: str) -> str:
        messages = [{"role": "user", "content": goal}]
        for _ in range(20):
            reply = await workflow.execute_activity(call_llm, messages, start_to_close_timeout=timedelta(seconds=120))
            ...
```

## Exercise: replay from a journal

Write `run_with_journal(steps, journal, execute)`. For each step index `i`, if `str(i)` is in `journal`
use the recorded result (and append `f"replay {name}"` to `TRACE`), otherwise call `execute(name)`,
record it in `journal[str(i)]`, and append `f"exec {name}"`. Return the list of results.

```python exercise id=journal
TRACE = []

def run_with_journal(steps, journal, execute):
    results = []
    # TODO
    return results

def execute(name):
    return name.upper()

journal = {"0": "SEARCH", "1": "READ"}          # recorded before the crash
print(run_with_journal(["search", "read", "summarise"], journal, execute))
print(TRACE)
print(sorted(journal.items()))
```

```text expect id=journal
['SEARCH', 'READ', 'SUMMARISE']
['replay search', 'replay read', 'exec summarise']
[('0', 'SEARCH'), ('1', 'READ'), ('2', 'SUMMARISE')]
```

```python solution id=journal
TRACE = []

def run_with_journal(steps, journal, execute):
    results = []
    for i, name in enumerate(steps):
        key = str(i)
        if key in journal:
            TRACE.append(f"replay {name}")
        else:
            journal[key] = execute(name)
            TRACE.append(f"exec {name}")
        results.append(journal[key])
    return results

def execute(name):
    return name.upper()

journal = {"0": "SEARCH", "1": "READ"}
print(run_with_journal(["search", "read", "summarise"], journal, execute))
print(TRACE)
print(sorted(journal.items()))
```

Replay is why the orchestration must be deterministic: if the code took a different branch on replay,
step `1` would mean something else and the recorded result would be wrong.

## Interview check

**Q: What is durable execution and why do agents need it?**
> Persisting run state or a step journal so a run survives crashes, deploys and long waits (human approval) and can resume on any worker. Agents run long, call slow and flaky services and pause for people.

**Q: Checkpointing vs event-sourced replay?**
> Checkpointing saves the whole state after each step and resumes from it. Replay records each step's result and re-runs the orchestration code, substituting recorded results; it needs deterministic workflow code but gives a full history and fine-grained retries.

**Q: Where can a crash still cause a duplicate side effect?**
> Between performing the effect and recording it. Close the window with idempotency keys on the side-effecting service.

**Q: How does LangGraph persist state?**
> A checkpointer passed to `compile()` saves graph state at every super-step under a `thread_id`; you can inspect, resume, time-travel or fork from checkpoints, and `interrupt()` uses it for human-in-the-loop.

**Q: Why must LLM calls be activities in Temporal rather than workflow code?**
> They are nondeterministic and do I/O. As activities their results are recorded in history, so replay reuses the same reply instead of calling the model again and taking a different path.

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
