---
title: Conditional edges and Command routing
description: Routing functions, path maps, fan-out to several nodes, Command(goto=, update=), and when to choose each.
minutes: 16
objectives:
  - Route with add_conditional_edges and path maps
  - Route and update together with Command
  - Choose between conditional edges and Command
---

## Explain it like I'm 10

Sometimes the next step depends on what just happened. A conditional edge is a fork in the road that looks at the state and picks a path. A Command lets a node change the state and pick the next step in one go.

Picture a school hallway with a hall monitor. A conditional edge is the monitor reading your pass and pointing you left or right. A Command is you walking out of class already holding your note and your next room number.

Example: a classifier writes `kind: "billing"`. The router sends billing questions to the billing node and everything else to the general node.

Where the picture stops working: with a Command, the graph can only draw the possible paths if you also declare them.

Words to know:
- **Conditional edge**: an edge whose function looks at state and returns the next node name.
- **Router**: the function that makes that choice.
- **Command**: a node's return value that carries both an update and a "go to" target.
- **goto**: the part of a Command that names the next node.

```python setup
# minigraph: a from-scratch model of LangGraph 1.x used by every cell in this track.
# Readable source: workbench/ai-lab/langgraph/minigraph.py (compressed here to keep cells small).
import zlib as _z, base64 as _b
_MG = (
    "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"
)
exec(_z.decompress(_b.b64decode(_MG)).decode())
```

## Conditional edges

`add_conditional_edges(source, path, path_map=None)` calls `path(state)` after `source` finishes. The function
returns:

- a node name (or `END`),
- a **list** of node names (fan-out: all of them run in the next super-step),
- one or more `Send` objects (map-reduce, module 04),
- or any value that `path_map` translates into a node name.

```python
from typing import Literal

def route(state: State) -> Literal["refund", "faq", "__end__"]:   # the Literal documents and draws the edges
    if state["intent"] == "refund":
        return "refund"
    if state["intent"] == "question":
        return "faq"
    return END

builder.add_conditional_edges("classify", route)

# with a path map: the router returns labels, the map gives node names
builder.add_conditional_edges("check", lambda s: s["ok"], {True: "publish", False: "revise"})
```

The return annotation or `path_map` is how LangGraph knows the **possible** destinations, which it uses for
`get_graph()` drawings and Studio. Without either, the diagram shows edges to every node.

## Run it: a classifier router

```python run
class S(TypedDict):
    text: str
    intent: str
    reply: str

def classify(state):
    t = state["text"].lower()
    intent = "refund" if "refund" in t else "question" if t.endswith("?") else "other"
    return {"intent": intent}

def route(state) -> Literal["refund", "faq", "__end__"]:
    return {"refund": "refund", "question": "faq"}.get(state["intent"], END)

b = StateGraph(S)
b.add_node("classify", classify)
b.add_node("refund", lambda s: {"reply": "Refund started."})
b.add_node("faq", lambda s: {"reply": "See our FAQ."})
b.add_edge(START, "classify")
b.add_conditional_edges("classify", route)
g = b.compile()
for text in ["I want a refund", "Where is my order?", "thanks"]:
    out = g.invoke({"text": text})
    print(f"{text!r:22} -> {out['intent']:8} {out.get('reply', '-')}")
```

## Command: update and route in one return

`Command` lets a node decide where to go **and** write state at the same time, with no separate router:

```python
from langgraph.types import Command

def classify(state: State) -> Command[Literal["refund", "faq"]]:
    intent = llm_classify(state["text"])
    return Command(update={"intent": intent}, goto="refund" if intent == "refund" else "faq")
```

The `Command[Literal[...]]` annotation is required for drawing the graph and for compile-time edge knowledge.
`Command` also carries `resume=` (human-in-the-loop) and `graph=Command.PARENT` (jump to a node in the parent graph,
used for multi-agent handoffs).

```python run
class S(TypedDict):
    amount: int
    path: Annotated[list, operator.add]

def triage(state) -> Command[Literal["auto_approve", "manual_review"]]:
    big = state["amount"] > 100
    return Command(update={"path": ["triage"]}, goto="manual_review" if big else "auto_approve")

b = StateGraph(S)
b.add_node("triage", triage)
b.add_node("auto_approve", lambda s: {"path": ["auto"]})
b.add_node("manual_review", lambda s: {"path": ["manual"]})
b.add_edge(START, "triage")
g = b.compile()
print(g.invoke({"amount": 40, "path": []})["path"])
print(g.invoke({"amount": 400, "path": []})["path"])
```

## Conditional edge or Command?

| | Conditional edge | `Command` |
|---|---|---|
| Who decides | a separate pure function | the node itself |
| Writes state while routing | no | yes |
| Static analysis and drawing | from the return hint or path map | from the `Command[Literal]` hint |
| Handoff to a parent graph | no | yes (`graph=Command.PARENT`) |
| Typical use | routing on state that is already written (tools_condition) | an LLM node that picks the next agent and passes data along |

**Gotcha:** `Command(goto=...)` *adds* destinations. If the node also has a static `add_edge("triage", "x")`, then `x`
runs as well. Do not mix both on one node unless you mean it.

## Exercise: a three-way grader router

Write `route(state)` using a **path map**: return `"high"` if `score >= 80`, `"mid"` if `score >= 50`, else
`"low"`. Map those labels to the nodes `celebrate`, `coach` and `escalate`. Print the reply for scores 91, 50 and 10.

```python exercise id=grade
class S(TypedDict):
    score: int
    reply: str

def route(state):
    # TODO
    return "low"

b = StateGraph(S)
b.add_node("grade", lambda s: None)
b.add_node("celebrate", lambda s: {"reply": "great"})
b.add_node("coach", lambda s: {"reply": "keep going"})
b.add_node("escalate", lambda s: {"reply": "talk to a tutor"})
b.add_edge(START, "grade")
b.add_conditional_edges("grade", route)    # TODO: add the path map
g = b.compile()
for sc in [91, 50, 10]:
    print(sc, g.invoke({"score": sc})["reply"])
```

```text expect id=grade
91 great
50 keep going
10 talk to a tutor
```
```python solution id=grade
class S(TypedDict):
    score: int
    reply: str

def route(state):
    if state["score"] >= 80: return "high"
    if state["score"] >= 50: return "mid"
    return "low"

b = StateGraph(S)
b.add_node("grade", lambda s: None)
b.add_node("celebrate", lambda s: {"reply": "great"})
b.add_node("coach", lambda s: {"reply": "keep going"})
b.add_node("escalate", lambda s: {"reply": "talk to a tutor"})
b.add_edge(START, "grade")
b.add_conditional_edges("grade", route, {"high": "celebrate", "mid": "coach", "low": "escalate"})
g = b.compile()
for sc in [91, 50, 10]:
    print(sc, g.invoke({"score": sc})["reply"])
```

## Exercise: the Command gotcha

`triage` returns `Command(goto="fast")`, but someone also left `add_edge("triage", "slow")`. Print the `path`, then
fix the graph so only `fast` runs and print it again.

```python exercise id=gotcha
class S(TypedDict):
    path: Annotated[list, operator.add]

def build(fixed):
    b = StateGraph(S)
    b.add_node("triage", lambda s: Command(update={"path": ["triage"]}, goto="fast"))
    b.add_node("fast", lambda s: {"path": ["fast"]})
    b.add_node("slow", lambda s: {"path": ["slow"]})
    b.add_edge(START, "triage")
    b.add_edge("triage", "slow")      # TODO: only when not fixed
    return b.compile()

print(build(False).invoke({"path": []})["path"])
print(build(True).invoke({"path": []})["path"])
```

```text expect id=gotcha
['triage', 'fast', 'slow']
['triage', 'fast']
```
```python solution id=gotcha
class S(TypedDict):
    path: Annotated[list, operator.add]

def build(fixed):
    b = StateGraph(S)
    b.add_node("triage", lambda s: Command(update={"path": ["triage"]}, goto="fast"))
    b.add_node("fast", lambda s: {"path": ["fast"]})
    b.add_node("slow", lambda s: {"path": ["slow"]})
    b.add_edge(START, "triage")
    if not fixed:
        b.add_edge("triage", "slow")
    return b.compile()

print(build(False).invoke({"path": []})["path"])
print(build(True).invoke({"path": []})["path"])
```

`fast` and `slow` both ran in the same super-step, and the reducer folds their writes in task order.

## Interview check

**Q: What can a routing function return?**
> A node name or `END`, a list of names (parallel fan-out), `Send` objects, or a label that the `path_map` translates. It runs after the source node, on state that includes that node's writes.

**Q: Why annotate the router's return type with `Literal`?**
> So LangGraph knows the possible destinations without running the function. That is used for graph visualization (Studio, Mermaid) and makes the topology self-documenting. A path map serves the same purpose.

**Q: When do you prefer `Command` over a conditional edge?**
> When the node that makes the decision also has state to write, especially LLM-driven routing and multi-agent handoffs (including `graph=Command.PARENT`). Conditional edges are better for pure routing on existing state, such as `tools_condition`.

**Q: A node returns `Command(goto="b")` and also has a static edge to `c`. What runs?**
> Both `b` and `c`, in the next super-step. `Command` adds dynamic edges; it does not replace static ones.

**Q: Can a conditional edge start from START?**
> Yes: `add_conditional_edges(START, router)` routes the input directly, a common pattern for a map-reduce fan-out with `Send` or for skipping a step based on input.
