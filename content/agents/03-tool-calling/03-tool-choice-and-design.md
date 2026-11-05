---
title: tool_choice and designing tools for agents
description: Forcing, allowing or forbidding tool use with tool_choice, and the agent-computer interface - how many tools, how to name and shape them, and selecting tools dynamically when you have hundreds.
minutes: 14
objectives:
  - Use tool_choice auto, any, a named tool, and none correctly
  - Apply tool-design rules (consolidation, namespacing, poka-yoke, token-efficient output)
  - Select a relevant subset of tools for a request
---

## Explain it like I'm 10

This lesson covers two ideas. First, you can tell a model whether it must use a tool, may use one, or must not. Second, the tools themselves should be designed so a model finds them easy and safe to use.

Think of a toolbox for a new helper. You give them a few clearly labelled tools, not two hundred unlabelled ones. A good tool even makes mistakes hard, like a plug that only fits one way round. And if a big shared toolshed exists, a standard catalogue helps any helper find what is inside.

Tiny example: a support bot has 300 tools. For the question "where is my order?", your code first picks the 5 that mention orders and shows only those to the model.

Words to know:
- Tool choice: the setting that forces, allows or forbids tool use.
- Agent-computer interface: how tools look from the model's side, like a user interface for a model.
- Poka-yoke: designing something so the wrong use is hard or impossible.
- Namespace: a prefix that groups related tools, like "github_" for all GitHub tools.
- Actionable error: an error message that says how to fix the problem.
- MCP: a shared standard that lets programs offer tools to any model app.

## tool_choice

| Anthropic | OpenAI | Meaning | Use for |
|---|---|---|---|
| `{"type": "auto"}` (default) | `"auto"` | model decides | normal agent turns |
| `{"type": "any"}` | `"required"` | must call **some** tool | forcing an action, "end only via final_answer" |
| `{"type": "tool", "name": "x"}` | `{"type": "function", "function": {"name": "x"}}` | must call **x** | structured extraction with a schema-as-tool |
| `{"type": "none"}` | `"none"` | no tools this turn | forcing a final text answer, e.g. after hitting a budget |

Gotchas: with Anthropic thinking enabled, only `auto` and `none` are supported, and the newest Claude
models (Opus 5.5, Sonnet 5.5, Fable 5.1, where thinking is always on) reject forced `any` / `tool` with a
400. There, use `auto` plus an instruction naming the tool, `strict: true` for schema-valid arguments, or
structured outputs (`output_config.format`) when you only wanted JSON back. OpenAI still supports
`required` and named functions. With forced tool use
(`any` / `tool`), the model emits the tool call without preceding text. A common pattern is "structured
output via a forced tool": define `record_invoice(...)` with the schema you want, force it, read `input`.

```python run
def choose(choice, wants_tool, preferred):
    """What a compliant model is allowed to emit under each tool_choice."""
    kind = choice["type"]
    if kind == "none":
        return "text only"
    if kind == "tool":
        return "call " + choice["name"]
    if kind == "any":
        return "call " + preferred
    return ("call " + preferred) if wants_tool else "text only"

for ch in [{"type": "auto"}, {"type": "any"}, {"type": "tool", "name": "record_invoice"}, {"type": "none"}]:
    print(f"{json.dumps(ch):42} wants_tool=False -> {choose(ch, False, 'search')}")
```

## Tool design: the agent-computer interface (ACI)

Anthropic's guidance is to put as much care into tool interfaces as into human UIs:

* **Fewer, higher-level tools** beat many thin API wrappers. `schedule_meeting(attendees, window)` beats
  `list_users` + `list_events` + `create_event`: fewer turns, fewer wrong combinations.
* **Namespace** related tools (`asana_search`, `jira_search`), especially with many MCP servers loaded.
  Claude Agent SDK MCP tools are exposed as `mcp__<server>__<tool>`.
* **Return meaningful, token-efficient output**: names over opaque UUIDs where possible, a
  `response_format: "concise" | "detailed"` option, pagination and truncation with guidance.
* **Poka-yoke** (mistake-proof) arguments: absolute file paths instead of relative, enums instead of free
  strings, ids the model got from a previous tool.
* **Actionable errors**: say what to do next.
* **Test the tools with the model**: run evals, read transcripts, and refine descriptions where the model
  misuses them. Tools are prompts.

## Too many tools

Every tool definition costs context tokens on every call and adds confusion. Past a few dozen tools,
accuracy drops. Options: split into specialised sub-agents, load tools on demand ("tool search", where
the model first searches a tool catalogue), or pre-select a subset per request with retrieval.

## Exercise: select tools for a request

Score each tool by the number of distinct lowercase words shared between the query and its description
(split on spaces, strip `.,?`). Return the names of the top `k` tools by score (ties broken by name),
excluding zero-score tools.

```python exercise id=select
TOOLS = {
    "orders_search": "Search a customer's orders by email or order id.",
    "orders_refund": "Refund an order. Requires order id and amount.",
    "kb_search": "Search help-center articles about policies and shipping.",
    "calendar_create": "Create a calendar event.",
}

def words(s):
    return set(w.strip(".,?").lower() for w in s.split())

def select_tools(query, tools, k):
    # TODO
    return []

print(select_tools("Refund order A17 please", TOOLS, 2))
print(select_tools("What is the shipping policy?", TOOLS, 2))
print(select_tools("hello", TOOLS, 2))
```

```text expect id=select
['orders_refund', 'orders_search']
['kb_search']
[]
```

```python solution id=select
TOOLS = {
    "orders_search": "Search a customer's orders by email or order id.",
    "orders_refund": "Refund an order. Requires order id and amount.",
    "kb_search": "Search help-center articles about policies and shipping.",
    "calendar_create": "Create a calendar event.",
}

def words(s):
    return set(w.strip(".,?").lower() for w in s.split())

def select_tools(query, tools, k):
    q = words(query)
    scored = [(-len(q & words(d)), name) for name, d in tools.items()]
    scored = [s for s in sorted(scored) if s[0] < 0]
    return [name for _, name in scored[:k]]

print(select_tools("Refund order A17 please", TOOLS, 2))
print(select_tools("What is the shipping policy?", TOOLS, 2))
print(select_tools("hello", TOOLS, 2))
```

Check: "refund order a17 please" shares {refund, order} with orders_refund (2) and {order} with
orders_search (1). "policy" does not match "policies": word matching is crude, which is why real tool
retrieval uses embeddings.

## MCP as the agent's tool layer

Most production agents no longer hard-code every tool: they connect to **MCP servers** (Model Context
Protocol, JSON-RPC 2.0; the MCP track covers the protocol in depth). For the agent loop, three things
matter:

1. **Discovery**: on connect the client calls `tools/list`; each tool comes back as
   `{"name", "description", "inputSchema"}` (camelCase), which the harness converts into the provider's
   tool format (`input_schema` for Anthropic, `parameters` for OpenAI).
2. **Namespacing**: two servers can both expose `search`. Hosts prefix names; the Claude Agent SDK and
   Claude Code use `mcp__<server>__<tool>`, so permission rules can say `mcp__github__*`.
3. **Execution**: a model `tool_use` becomes `tools/call` with `{"name", "arguments"}`; the result has a
   `content` list (text, image, resource blocks) and `isError`. A tool failure is a **result** with
   `isError: true` (feed it to the model as `is_error`), while a JSON-RPC `error` means a protocol fault.

With hundreds of MCP tools, loading every definition costs context on every call. Anthropic's **tool
search** tools (`tool_search_tool_regex_20251119`, `tool_search_tool_bm25_20251119`) let you mark tools
`defer_loading: true` so the model searches the catalogue and only matching definitions are loaded.

```python
# Real shape with the official Python SDK (mcp package), client side
async with stdio_client(StdioServerParameters(command="python", args=["shop_server.py"])) as (r, w):
    async with ClientSession(r, w) as session:
        await session.initialize()
        listed = await session.list_tools()
        tools = [{"name": f"mcp__shop__{t.name}", "description": t.description,
                  "input_schema": t.inputSchema} for t in listed.tools]
        result = await session.call_tool("get_order", {"order_id": "A17"})   # result.content, result.isError
```

## Exercise: bridge MCP tools into the agent loop

Write `to_model_tools(server, listing)` converting a `tools/list` result into Anthropic-style tools named
`mcp__<server>__<name>` (keep `description`, rename `inputSchema` to `input_schema`, sorted by name), and
`dispatch(tc, servers)` that turns a model tool call into a `tools/call` request, sends it with
`servers[server](request)`, and returns `{"tool_use_id", "content", "is_error"}`, where content is the
text blocks joined by `"\n"`. A JSON-RPC `error` reply becomes `is_error: True` with content
`"protocol error <code>: <message>"`. A name without the `mcp__` prefix or an unknown server gives
`"unknown tool <name>"` with `is_error: True`.

```python exercise id=mcp
def shop(request):
    """A fake MCP server: answers tools/list and tools/call like the real protocol."""
    if request["method"] == "tools/list":
        return {"jsonrpc": "2.0", "id": request["id"], "result": {"tools": [
            {"name": "get_order", "description": "Get an order by id",
             "inputSchema": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]}},
            {"name": "cancel_order", "description": "Cancel an order",
             "inputSchema": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]}}]}}
    name, args = request["params"]["name"], request["params"]["arguments"]
    if name not in ("get_order", "cancel_order"):
        return {"jsonrpc": "2.0", "id": request["id"], "error": {"code": -32602, "message": f"Unknown tool: {name}"}}
    if args.get("order_id") != "A17":
        return {"jsonrpc": "2.0", "id": request["id"],
                "result": {"content": [{"type": "text", "text": "no such order"}], "isError": True}}
    return {"jsonrpc": "2.0", "id": request["id"],
            "result": {"content": [{"type": "text", "text": "A17"}, {"type": "text", "text": "shipped"}], "isError": False}}

SERVERS = {"shop": shop}

def to_model_tools(server, listing):
    # TODO
    return []

def dispatch(tc, servers):
    # TODO
    return {}

listing = shop({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]
print([t["name"] for t in to_model_tools("shop", listing)])
print(to_model_tools("shop", listing)[1]["input_schema"]["required"])
print(dispatch(call("mcp__shop__get_order", "t1", order_id="A17"), SERVERS))
print(dispatch(call("mcp__shop__get_order", "t2", order_id="B9"), SERVERS))
print(dispatch(call("mcp__shop__refund", "t3", order_id="A17"), SERVERS))
print(dispatch(call("mcp__crm__lookup", "t4"), SERVERS))
```

```text expect id=mcp
['mcp__shop__cancel_order', 'mcp__shop__get_order']
['order_id']
{'tool_use_id': 't1', 'content': 'A17\nshipped', 'is_error': False}
{'tool_use_id': 't2', 'content': 'no such order', 'is_error': True}
{'tool_use_id': 't3', 'content': 'protocol error -32602: Unknown tool: refund', 'is_error': True}
{'tool_use_id': 't4', 'content': 'unknown tool mcp__crm__lookup', 'is_error': True}
```

```python solution id=mcp
def shop(request):
    """A fake MCP server: answers tools/list and tools/call like the real protocol."""
    if request["method"] == "tools/list":
        return {"jsonrpc": "2.0", "id": request["id"], "result": {"tools": [
            {"name": "get_order", "description": "Get an order by id",
             "inputSchema": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]}},
            {"name": "cancel_order", "description": "Cancel an order",
             "inputSchema": {"type": "object", "properties": {"order_id": {"type": "string"}}, "required": ["order_id"]}}]}}
    name, args = request["params"]["name"], request["params"]["arguments"]
    if name not in ("get_order", "cancel_order"):
        return {"jsonrpc": "2.0", "id": request["id"], "error": {"code": -32602, "message": f"Unknown tool: {name}"}}
    if args.get("order_id") != "A17":
        return {"jsonrpc": "2.0", "id": request["id"],
                "result": {"content": [{"type": "text", "text": "no such order"}], "isError": True}}
    return {"jsonrpc": "2.0", "id": request["id"],
            "result": {"content": [{"type": "text", "text": "A17"}, {"type": "text", "text": "shipped"}], "isError": False}}

SERVERS = {"shop": shop}

def to_model_tools(server, listing):
    tools = [{"name": f"mcp__{server}__{t['name']}", "description": t["description"],
              "input_schema": t["inputSchema"]} for t in listing["tools"]]
    return sorted(tools, key=lambda t: t["name"])

def dispatch(tc, servers):
    parts = tc["name"].split("__", 2)
    if len(parts) != 3 or parts[0] != "mcp" or parts[1] not in servers:
        return {"tool_use_id": tc["id"], "content": f"unknown tool {tc['name']}", "is_error": True}
    _, server, name = parts
    reply = servers[server]({"jsonrpc": "2.0", "id": tc["id"], "method": "tools/call",
                             "params": {"name": name, "arguments": tc["args"]}})
    if "error" in reply:
        err = reply["error"]
        return {"tool_use_id": tc["id"], "content": f"protocol error {err['code']}: {err['message']}", "is_error": True}
    res = reply["result"]
    text = "\n".join(b["text"] for b in res["content"] if b["type"] == "text")
    return {"tool_use_id": tc["id"], "content": text, "is_error": bool(res.get("isError"))}

listing = shop({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]
print([t["name"] for t in to_model_tools("shop", listing)])
print(to_model_tools("shop", listing)[1]["input_schema"]["required"])
print(dispatch(call("mcp__shop__get_order", "t1", order_id="A17"), SERVERS))
print(dispatch(call("mcp__shop__get_order", "t2", order_id="B9"), SERVERS))
print(dispatch(call("mcp__shop__refund", "t3", order_id="A17"), SERVERS))
print(dispatch(call("mcp__crm__lookup", "t4"), SERVERS))
```

Two kinds of failure, two channels: `isError` results are for the model to read and recover from;
JSON-RPC errors are harness-level faults (here also surfaced to the model so it stops calling a tool
that does not exist). Remember that MCP tool descriptions are untrusted input too (module 10).

## Interview check

**Q: How do you force a model to return structured JSON with Anthropic?**
> Today: structured outputs (`output_config: {"format": {...}}`, or `client.messages.parse()` in the SDK), which constrains the response to your JSON Schema. The older trick is a tool whose input_schema is the structure, forced with `tool_choice: {"type": "tool", "name": ...}`; it still works on older models but forced tool_choice is a 400 on Opus 5.5 / Sonnet 5.5. Validate the result anyway.

**Q: When do you use `tool_choice: none`?**
> When you want a text answer and no more actions, for example after the budget is exhausted ("summarise what you found"), while keeping the tool definitions in the prompt so the cache prefix stays the same.

**Q: An agent has 120 tools and picks wrong ones. Fixes?**
> Reduce and consolidate tools, namespace them, improve descriptions, select a subset per request (retrieval or a tool-search tool), or split into specialist sub-agents with small toolsets. Measure tool-selection accuracy with an eval set.

**Q: Thin API wrappers vs task-level tools?**
> Task-level tools encode the workflow once in code, reducing turns, tokens and error surface. Thin wrappers make the model orchestrate multiple calls and pass ids around, which is where agents fail.

**Q: What is poka-yoke in tool design?**
> Designing arguments so mistakes are impossible or caught: enums, absolute paths, ids obtained from earlier calls, required confirmation fields for destructive actions, and validation with clear errors.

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
