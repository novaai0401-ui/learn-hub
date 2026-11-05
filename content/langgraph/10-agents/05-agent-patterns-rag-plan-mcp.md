---
title: Agent patterns (agentic RAG, plan-and-execute, MCP tools, Deep Agents)
description: Corrective RAG with a grading loop, plan-and-execute with a reviewable plan, plugging MCP tools into a graph, and where the Deep Agents harness fits.
minutes: 18
objectives:
  - Build a retrieve, grade and rewrite loop with an attempt cap
  - Build a plan-and-execute graph and edit the plan at a breakpoint
  - Load MCP tools into an agent and know the production risks
---

## Explain it like I'm 10

Some agent designs come up again and again. Agentic RAG looks things up, checks if the results are good, and searches again if not. Plan-and-execute writes a plan first, then does each step. MCP is a standard way to plug outside tools in. Deep Agents is a ready harness for long, many-step jobs.

Think of a school project. RAG: go to the library, check if the books help, try a better search if not. Plan-and-execute: write a to-do list, then tick items off. MCP: a universal plug so any gadget fits your socket. Deep Agents: a full study kit with a planner and a notebook.

Example: "how do I get my money back" finds nothing useful. The agent rewrites it to "refunds processed", searches again, finds the refunds page, then answers. If 2 tries still find nothing, it says "I am not sure" instead of looping.

Words to know:
- **RAG**: retrieval-augmented generation, looking up documents to help answer.
- **Grade**: judging whether retrieved documents are relevant.
- **Plan-and-execute**: make a step list first, then run each step.
- **MCP**: Model Context Protocol, a standard for offering tools to AI apps.
- **Deep Agents**: a LangChain harness with planning, files and sub-agents built in.

```python setup
# minigraph: a from-scratch model of LangGraph 1.x used by every cell in this track.
# Readable source: workbench/ai-lab/langgraph/minigraph.py (compressed here to keep cells small).
import zlib as _z, base64 as _b
_MG = (
    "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"
)
exec(_z.decompress(_b.b64decode(_MG)).decode())
```

## Three patterns interviewers ask you to sketch

The previous lessons built the agent loop and multi-agent topologies. Three more patterns come up constantly in
design rounds, and each one is "just a graph" once you see its state and edges:

| Pattern | Shape | Why a graph helps |
|---|---|---|
| **Agentic (corrective) RAG** | retrieve, grade the documents, then generate, or rewrite the query and retrieve again | the retry loop is explicit and capped; grading is a testable node |
| **Plan-and-execute** | a planner writes a step list, an executor runs one step per loop, a re-planner decides to continue or finish | the plan is inspectable state; a human can edit it at a breakpoint |
| **MCP tools** | tools discovered from a Model Context Protocol server, then run by the normal tools node | the graph does not care where a tool came from |

## Agentic RAG: retrieve, grade, rewrite

Plain RAG retrieves once and hopes. The graph version (the LangGraph docs' agentic RAG tutorial, and the corrective
and adaptive RAG variants) grades what came back and loops when the documents are not relevant:

```
START -> retrieve -> grade --relevant--> generate -> END
                       |--not relevant, attempts < 2--> rewrite -> retrieve
                       '--not relevant, attempts >= 2--> generate (an honest "not sure" answer)
```

Real code uses an LLM grader with structured output and a retriever:

```python
from pydantic import BaseModel

class Grade(BaseModel):
    relevant: bool

grader = small_model.with_structured_output(Grade)

def grade(state: RagState) -> dict:
    g = grader.invoke(f"Question: {state['question']}\nDocs: {state['docs']}\nAre the docs relevant?")
    return {"relevant": g.relevant}

builder.add_conditional_edges("grade", lambda s: "generate" if s["relevant"] or s["attempts"] >= 2 else "rewrite")
```

Here the retriever is a word-overlap search over four documents and the grader is a keyword rule, so the run is
deterministic:

```python run
DOCS = {
    "d1": "refunds are processed within 5 business days",
    "d2": "the pro plan costs 20 eur per month",
    "d3": "router lights blinking red mean no signal",
    "d4": "you can cancel the plan from the account page",
}
STOP = {"the", "is", "my", "a", "i", "do", "how", "what", "when", "will", "for", "get", "can", "you"}

def search(q):
    qw = set(q.lower().split()) - STOP
    scored = sorted(DOCS.items(), key=lambda kv: (-len(qw & set(kv[1].split())), kv[0]))
    best = scored[0]
    return [best[1]] if qw & set(best[1].split()) else []

class Rag(TypedDict):
    question: str
    query: str
    docs: list
    relevant: bool
    attempts: Annotated[int, operator.add]
    answer: str

def retrieve(s):
    return {"docs": search(s.get("query") or s["question"]), "attempts": 1}

def grade(s):
    need = {"refund": "refunds", "money": "refunds", "price": "costs", "cost": "costs"}
    want = [v for k, v in need.items() if k in s["question"].lower()]
    return {"relevant": bool(s["docs"]) and bool(want) and all(w in s["docs"][0] for w in want)}

def rewrite(s):
    q = s["question"].lower().replace("money back", "refunds processed").replace("price", "plan costs")
    return {"query": q}

def generate(s):
    return {"answer": s["docs"][0] if s["relevant"] else "I am not sure; let me get a human."}

b = StateGraph(Rag)
for f in [retrieve, grade, rewrite, generate]:
    b.add_node(f.__name__, f)
b.add_edge(START, "retrieve"); b.add_edge("retrieve", "grade"); b.add_edge("rewrite", "retrieve")
b.add_conditional_edges("grade", lambda s: "generate" if s["relevant"] or s["attempts"] >= 2 else "rewrite")
b.add_edge("generate", END)
g = b.compile()

for q in ["when will refunds arrive", "how do I get my money back", "what is the price", "is the sky blue"]:
    out = g.invoke({"question": q, "attempts": 0})
    print(f"{q!r:30} attempts={out['attempts']} -> {out['answer']}")
```

Read the four runs:

- "when will refunds arrive" retrieves `d1` at once and the grader accepts it: one attempt.
- "how do I get my money back" shares no content word with any document, so retrieval returns nothing and the
  grader rejects it. `rewrite` turns "money back" into "refunds processed" and the second retrieval finds `d1`.
- "what is the price" also misses on the first try ("price" is not in `d2`); the rewrite to "plan costs" finds it.
- "is the sky blue" never becomes relevant, so after the cap of two attempts it answers honestly instead of looping.

Senior points: keep the attempt cap in state; grade with a cheap model; keep raw documents in state and format the
prompt in `generate`; log the grader's verdicts, because they are your retrieval-quality metric.

## Plan-and-execute

ReAct decides one step at a time. Plan-and-execute asks a strong planner for the whole step list once, then a
cheaper executor works through it, and a re-planner may revise the remaining steps. That means fewer calls to the
expensive model, and the plan is visible state that a human can approve or edit at a breakpoint before execution:

```python
class PlanState(TypedDict):
    task: str
    plan: list[str]                                  # remaining steps (LastValue: the re-planner overwrites it)
    past_steps: Annotated[list[tuple], operator.add]
    response: str

builder.add_edge(START, "planner")
builder.add_edge("planner", "executor")
builder.add_edge("executor", "replan")
builder.add_conditional_edges("replan", lambda s: END if s.get("response") else "executor")
graph = builder.compile(checkpointer=saver, interrupt_after=["planner"])     # review the plan first
```

```python run
class Plan(TypedDict):
    task: str
    plan: list
    past_steps: Annotated[list, operator.add]
    response: str

TOOLS = {"lookup": lambda x: f"order {x} is late", "refund": lambda x: f"refunded {x}",
         "email": lambda x: f"emailed customer about {x}"}

def planner(s):
    return {"plan": [("lookup", "o-7"), ("refund", "o-7"), ("email", "o-7")]}

def executor(s):
    tool, arg = s["plan"][0]
    return {"past_steps": [(tool, TOOLS[tool](arg))]}

def replan(s):
    rest = s["plan"][1:]
    if not rest:
        return {"plan": [], "response": "; ".join(r for _, r in s["past_steps"])}
    return {"plan": rest}

b = StateGraph(Plan)
for f in [planner, executor, replan]:
    b.add_node(f.__name__, f)
b.add_edge(START, "planner"); b.add_edge("planner", "executor"); b.add_edge("executor", "replan")
b.add_conditional_edges("replan", lambda s: END if s.get("response") else "executor")
g = b.compile(checkpointer=InMemorySaver(), interrupt_after=["planner"])
cfg = {"configurable": {"thread_id": "plan-1"}}

g.invoke({"task": "late order o-7", "past_steps": []}, cfg)
print("plan for review:", g.get_state(cfg).values["plan"])
g.update_state(cfg, {"plan": [("lookup", "o-7"), ("email", "o-7")]}, as_node="planner")   # the human drops the refund
out = g.invoke(None, cfg)
print("executed:", [t for t, _ in out["past_steps"]])
print("response:", out["response"])
```

The human removed the refund step at the breakpoint, so only `lookup` and `email` ran. Trade-offs to say out loud:
plan-and-execute is cheaper and more auditable for tasks whose steps are knowable up front; ReAct adapts better when
each observation changes what to do next. Independent plan steps can be fanned out with `Send` (module 04).

## MCP tools in a graph

The Model Context Protocol (MCP) lets a server advertise tools (`tools/list`) and run them (`tools/call`) over
JSON-RPC 2.0, via stdio or streamable HTTP. LangChain converts MCP tools into ordinary LangChain tools, so a LangGraph
agent uses them exactly like local ones. Two current ways (checked against the LangChain MCP docs and the adapter
README, October 2026):

```python
# 1) langchain-mcp-adapters (widely used; its repository is now archived in favour of langchain[mcp])
from langchain_mcp_adapters.client import MultiServerMCPClient
client = MultiServerMCPClient({
    "math": {"command": "python", "args": ["math_server.py"], "transport": "stdio"},
    "weather": {"url": "http://localhost:8000/mcp", "transport": "http"},   # "streamable_http" is an alias
})
tools = await client.get_tools()

# 2) langchain>=1.4 with the mcp extra (pip install "langchain[mcp]"; the namespace is marked beta)
from langchain.mcp import MCPAdapter
async with MCPAdapter("https://example.com/mcp") as adapter:
    tools = await adapter.list_tools()

agent = create_agent(model, tools)                    # or ToolNode(tools) in your own StateGraph
```

What a senior adds: each tool call is a network hop, so put a `RetryPolicy` and timeouts on the tools node; MCP
servers are third-party code, so gate side-effecting MCP tools behind approval and allow-list which tools each graph
may call; treat tool descriptions as untrusted text (they can carry prompt injection); and pass the user's identity
to the server through auth headers, not through model-chosen arguments.

The cell below simulates the protocol in memory: a server object answers `tools/list` and `tools/call` JSON-RPC
messages, and an adapter turns its tools into minigraph `Tool`s for the prebuilt agent.

```python run
import json

class MiniMCPServer:
    """In-memory stand-in for an MCP server speaking JSON-RPC 2.0."""
    def __init__(self):
        self.impl = {"add": lambda a, b: a + b, "upper": lambda text: text.upper()}
    def handle(self, raw):
        req = json.loads(raw)
        if req["method"] == "tools/list":
            result = {"tools": [{"name": "add", "description": "Add two ints",
                                 "inputSchema": {"type": "object", "properties": {"a": {}, "b": {}}}},
                                {"name": "upper", "description": "Upper-case text",
                                 "inputSchema": {"type": "object", "properties": {"text": {}}}}]}
        elif req["method"] == "tools/call":
            p = req["params"]
            value = self.impl[p["name"]](**p["arguments"])
            result = {"content": [{"type": "text", "text": str(value)}], "isError": False}
        else:
            return json.dumps({"jsonrpc": "2.0", "id": req["id"],
                               "error": {"code": -32601, "message": "Method not found"}})
        return json.dumps({"jsonrpc": "2.0", "id": req["id"], "result": result})

def load_mcp_tools(server):
    ids = iter(range(1, 1000))
    def rpc(method, params=None):
        msg = {"jsonrpc": "2.0", "id": next(ids), "method": method, "params": params or {}}
        return json.loads(server.handle(json.dumps(msg)))["result"]
    tools = []
    for spec in rpc("tools/list")["tools"]:
        def call(_name=spec["name"], **args):
            return rpc("tools/call", {"name": _name, "arguments": args})["content"][0]["text"]
        t = Tool(call)
        t.name, t.description = spec["name"], spec["description"]
        tools.append(t)
    return tools

tools = load_mcp_tools(MiniMCPServer())
print([(t.name, t.description) for t in tools])
model = FakeChatModel([
    AIMessage("", tool_calls=[tool_call("add", {"a": 2, "b": 40}, "c1"), tool_call("upper", {"text": "done"}, "c2")]),
    AIMessage("2 + 40 = 42, DONE"),
])
agent = create_react_agent(model, tools)
for m in agent.invoke({"messages": [("user", "add 2 and 40, then shout done")]})["messages"]:
    print(m.type, "|", m.content)
```

The agent never knew the tools were remote: the two tool messages are `42` and `DONE`, produced by `tools/call`
round trips. That is the point of the adapter, and also why you must decide deliberately which MCP tools a graph may
call.

## Deep Agents: a harness on top

`deepagents` (`from deepagents import create_deep_agent`) is LangChain's batteries-included agent harness, built on
LangChain's agent building blocks and the LangGraph runtime. It adds a virtual file system (`ls`, `read_file`,
`write_file`, `edit_file`, plus glob and grep), a `task` tool that spawns sub-agents with isolated context, opt-in
planning with `write_todos` (`TodoListMiddleware`), and pluggable backends (state, local disk, a LangGraph store).
Because it runs on the LangGraph runtime, checkpointers, interrupts and streaming work as in this track. Use it when
you want a long-horizon autonomous agent quickly; build a `StateGraph` when you need to own the control flow.

```python
from deepagents import create_deep_agent
agent = create_deep_agent(model="anthropic:claude-sonnet-4-6", tools=[search],
                          system_prompt="You are a careful research assistant.")
```

## Exercise: corrective RAG router

Write the router `after_grade(state)` for the RAG graph: go to `"generate"` when the documents are relevant or when
`attempts >= 2`, otherwise go to `"rewrite"`. Print the route for the four states below.

```python exercise id=ragroute
def after_grade(state):
    # TODO
    return "generate"

states = [
    {"relevant": True, "attempts": 1},
    {"relevant": False, "attempts": 1},
    {"relevant": False, "attempts": 2},
    {"relevant": True, "attempts": 3},
]
for s in states:
    print(s["relevant"], s["attempts"], after_grade(s))
```

```text expect id=ragroute
True 1 generate
False 1 rewrite
False 2 generate
True 3 generate
```

```python solution id=ragroute
def after_grade(state):
    if state["relevant"] or state["attempts"] >= 2:
        return "generate"
    return "rewrite"

states = [
    {"relevant": True, "attempts": 1},
    {"relevant": False, "attempts": 1},
    {"relevant": False, "attempts": 2},
    {"relevant": True, "attempts": 3},
]
for s in states:
    print(s["relevant"], s["attempts"], after_grade(s))
```

## Exercise: an MCP tool adapter

`server(request)` below is a fake MCP endpoint that takes and returns JSON-RPC dicts. Write `discover(server)` that
sends `tools/list` and returns the sorted tool names, and `call(server, name, args)` that sends `tools/call` and
returns the first text content. Print the names, then the result of calling `multiply` with `a=6, b=7`, then the
error message returned for the unsupported method `prompts/get`.

```python exercise id=mcpadapt
def server(req):
    if req["method"] == "tools/list":
        return {"jsonrpc": "2.0", "id": req["id"], "result": {"tools": [{"name": "multiply"}, {"name": "echo"}]}}
    if req["method"] == "tools/call":
        p = req["params"]
        out = p["arguments"]["a"] * p["arguments"]["b"] if p["name"] == "multiply" else p["arguments"]["text"]
        return {"jsonrpc": "2.0", "id": req["id"], "result": {"content": [{"type": "text", "text": str(out)}]}}
    return {"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32601, "message": "Method not found"}}

def discover(server):
    pass  # TODO

def call(server, name, args):
    pass  # TODO

print(discover(server))
print(call(server, "multiply", {"a": 6, "b": 7}))
print(server({"jsonrpc": "2.0", "id": 9, "method": "prompts/get"})["error"]["message"])
```

```text expect id=mcpadapt
['echo', 'multiply']
42
Method not found
```

```python solution id=mcpadapt
def server(req):
    if req["method"] == "tools/list":
        return {"jsonrpc": "2.0", "id": req["id"], "result": {"tools": [{"name": "multiply"}, {"name": "echo"}]}}
    if req["method"] == "tools/call":
        p = req["params"]
        out = p["arguments"]["a"] * p["arguments"]["b"] if p["name"] == "multiply" else p["arguments"]["text"]
        return {"jsonrpc": "2.0", "id": req["id"], "result": {"content": [{"type": "text", "text": str(out)}]}}
    return {"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32601, "message": "Method not found"}}

def discover(server):
    res = server({"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}})
    return sorted(t["name"] for t in res["result"]["tools"])

def call(server, name, args):
    res = server({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": name, "arguments": args}})
    return res["result"]["content"][0]["text"]

print(discover(server))
print(call(server, "multiply", {"a": 6, "b": 7}))
print(server({"jsonrpc": "2.0", "id": 9, "method": "prompts/get"})["error"]["message"])
```

## Interview check

**Q: How would you build a RAG system that recovers from bad retrieval?**
> As a graph: retrieve, then a grader node (a cheap model with structured output) decides whether the documents are relevant. If not, a rewrite node reformulates the query and loops back to retrieve, with an attempt counter in state so it stops after N tries and answers honestly. The grader's verdicts become a retrieval-quality metric.

**Q: Plan-and-execute vs ReAct?**
> ReAct decides one step at a time from each observation, which adapts well but costs a strong-model call per step. Plan-and-execute has a planner produce the whole step list, a cheaper executor run it, and a re-planner revise it. It is cheaper and auditable (the plan is state a human can approve or edit at a breakpoint), but it adapts worse when observations change the task.

**Q: How do MCP tools plug into LangGraph?**
> An adapter (`langchain-mcp-adapters`' `MultiServerMCPClient`, or `langchain.mcp.MCPAdapter` in langchain 1.4+) lists the server's tools and wraps each one as a LangChain tool whose call sends `tools/call`. Those tools go into `create_agent` or a `ToolNode` like any other tool.

**Q: What are the risks of MCP tools in production?**
> Remote latency and failures (add retries and timeouts), third-party tools with side effects (gate them behind approval and allow-list them), tool descriptions that inject instructions into the prompt, and identity: pass the user through auth headers rather than model-supplied arguments.

**Q: What is Deep Agents and when would you use it instead of a custom StateGraph?**
> A harness (`deepagents.create_deep_agent`) on LangChain's agent building blocks and the LangGraph runtime, with a virtual file system, sub-agents through a `task` tool, opt-in to-do planning and pluggable backends. Use it for long-horizon autonomous tasks you want quickly; use a custom graph when you must own the control flow, the approvals and the state design.
