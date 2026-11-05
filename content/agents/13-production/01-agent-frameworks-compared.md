---
title: The agent SDKs and frameworks side by side
description: The same tool-using agent in the raw Anthropic SDK, the Claude Agent SDK, the OpenAI Agents SDK, LangChain/LangGraph 1.x, CrewAI, AutoGen/AG2 and Google ADK - what each abstracts, what it hides, and how to choose.
minutes: 18
objectives:
  - Recognise the core API of each major agent framework
  - Map each framework's concepts onto the loop you built from scratch
  - Choose a framework (or none) for a given project
---

## Explain it like I'm 10

Many libraries help you build agents. Underneath, they all do the same things: call a model, offer tools, run a loop with limits, and keep some memory. This lesson writes the same small order-lookup agent in several of them, so you can see what each one does for you and what it hides.

It is like building the same toy house with different construction kits. One kit is plain bricks, so you do everything yourself. Another comes with ready-made walls and roofs. Fancy kits are quicker, but you have less control and must learn their special pieces, and the pieces change often.

Tiny example from the lesson: you write a plain function get_order(order_id: str) with a short comment. A decorator like @function_tool reads its name, its comment and its inputs, and builds the tool description for the model for you. With the plain SDK you write that description and the loop yourself.

Words to know:
- SDK: a library for calling a model service directly.
- Framework: a bigger library that provides the loop, memory and other parts.
- Abstraction: a simpler layer that hides details.
- Graph: in LangGraph, a set of steps joined by arrows that decide what runs next.
- Decorator: a label placed on a function that adds behaviour, like turning it into a tool.
- Crew: in CrewAI, a team of role-playing agents.
- Handoff: passing the conversation to another agent.
- Lock-in: being stuck with one tool because switching is hard.

## The concepts are the same everywhere

| Your from-scratch piece | Anthropic SDK | Claude Agent SDK | OpenAI Agents SDK | LangGraph / LangChain 1.x | CrewAI | AutoGen / AG2 | Google ADK |
|---|---|---|---|---|---|---|---|
| model call | `messages.create` | managed by the CLI runtime | `Runner` + model | chat model | `LLM` | model client | `model=` |
| tool | dict + function | built-ins (`Read`, `Bash`...) + `@tool` MCP | `@function_tool` | `@tool` | `@tool` / `BaseTool` | Python function | Python function / `FunctionTool` |
| loop | you write it | `query()` / `ClaudeSDKClient` | `Runner.run` | `create_agent` / `StateGraph` | `Crew.kickoff()` | `agent.run()` / chats | `Runner.run_async` |
| limits | you | `max_turns` | `max_turns` | `recursion_limit` | `max_iter` | `max_turns` | config |
| multi-agent | you | subagents | handoffs, `as_tool` | supervisor / swarm graphs | crews, processes | group chat, teams | sub_agents, workflow agents |
| state / memory | you | sessions, compaction | `Session` | checkpointer + store | memory | | `SessionService`, `MemoryService` |

## Anthropic SDK (no framework)

Module 02 showed the full manual loop. Use it when you want full control and minimal dependencies.

## Claude Agent SDK

The harness behind Claude Code as a library (`pip install claude-agent-sdk`): built-in file, shell and
search tools, permissions, hooks, subagents, MCP and context compaction.

```python
import anyio
from claude_agent_sdk import (ClaudeAgentOptions, ClaudeSDKClient, AssistantMessage, TextBlock,
                              tool, create_sdk_mcp_server)

@tool("get_order", "Look up an order by id", {"order_id": str})
async def get_order(args):
    return {"content": [{"type": "text", "text": f"order {args['order_id']}: shipped"}]}

server = create_sdk_mcp_server(name="shop", version="1.0.0", tools=[get_order])
options = ClaudeAgentOptions(
    system_prompt="You are a support agent.",
    mcp_servers={"shop": server},
    allowed_tools=["mcp__shop__get_order"],     # in-process MCP tools are named mcp__<server>__<tool>
    max_turns=8,
)

async def main():
    async with ClaudeSDKClient(options=options) as client:
        await client.query("Where is order A17?")
        async for msg in client.receive_response():
            if isinstance(msg, AssistantMessage):
                for block in msg.content:
                    if isinstance(block, TextBlock):
                        print(block.text)

anyio.run(main)
```

For one-shot use without custom tools, `async for message in query(prompt=..., options=...)` works.

## OpenAI Agents SDK

```python
from agents import Agent, Runner, function_tool

@function_tool
def get_order(order_id: str) -> str:
    """Look up an order by id."""
    return f"order {order_id}: shipped"

refunds = Agent(name="Refunds", instructions="Handle refunds.")
support = Agent(name="Support", instructions="Help with orders.", tools=[get_order], handoffs=[refunds])
result = Runner.run_sync(support, "Where is order A17?", max_turns=8)
print(result.final_output)
```

Also: input/output guardrails, `Session` memory, tracing on by default, `output_type` for structured
final output.

## LangChain 1.x / LangGraph 1.x

```python
from langchain.agents import create_agent
from langchain.tools import tool

@tool
def get_order(order_id: str) -> str:
    """Look up an order by id."""
    return f"order {order_id}: shipped"

agent = create_agent(model="anthropic:claude-opus-5-5", tools=[get_order],
                     system_prompt="You are a support agent.")
out = agent.invoke({"messages": [{"role": "user", "content": "Where is order A17?"}]})
print(out["messages"][-1].content)
```

`create_agent` (successor of LangGraph's prebuilt `create_react_agent`) runs on LangGraph; drop down to
`StateGraph` for custom control flow, checkpointers, `interrupt()` and durable execution.

## CrewAI

```python
from crewai import Agent, Task, Crew, Process

researcher = Agent(role="Researcher", goal="Find accurate facts", backstory="Meticulous analyst", tools=[search_tool])
writer = Agent(role="Writer", goal="Write clear briefs", backstory="Tech journalist")
t1 = Task(description="Research {topic}", expected_output="5 bullet facts with sources", agent=researcher)
t2 = Task(description="Write a brief from the research", expected_output="150 words", agent=writer)
crew = Crew(agents=[researcher, writer], tasks=[t1, t2], process=Process.sequential)
print(crew.kickoff(inputs={"topic": "agent evals"}))
```

Role-based and quick to prototype; CrewAI Flows add event-driven, more deterministic orchestration.

## AutoGen / AG2

AutoGen split: Microsoft's AutoGen 0.4+ (`autogen-agentchat`, async, event-driven; Microsoft has since
positioned its newer Agent Framework as the successor) and the community fork **AG2** (keeps the
`autogen` package API with `ConversableAgent`).

```python
# AutoGen AgentChat 0.4+
from autogen_agentchat.agents import AssistantAgent
from autogen_ext.models.openai import OpenAIChatCompletionClient
agent = AssistantAgent("support", model_client=OpenAIChatCompletionClient(model="gpt-4.1"), tools=[get_order])
result = await agent.run(task="Where is order A17?")

# AG2
from autogen import ConversableAgent, LLMConfig
llm_config = LLMConfig(api_type="openai", model="gpt-4.1-mini")
with llm_config:
    assistant = ConversableAgent(name="support", system_message="You help with orders.")
```

## Google ADK

```python
from google.adk.agents import Agent            # alias of LlmAgent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

def get_order(order_id: str) -> dict:
    """Look up an order by id."""
    return {"order_id": order_id, "status": "shipped"}

root_agent = Agent(name="support", model="gemini-2.5-flash", instruction="Help with orders.", tools=[get_order])
sessions = InMemorySessionService()
runner = Runner(agent=root_agent, app_name="shop", session_service=sessions)
session = await sessions.create_session(app_name="shop", user_id="u1")
async for event in runner.run_async(user_id="u1", session_id=session.id,
                                    new_message=types.Content(role="user", parts=[types.Part(text="Where is A17?")])):
    if event.is_final_response():
        print(event.content.parts[0].text)
```

ADK adds workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) and A2A integration.

## A decorator like `@function_tool`, from scratch

```python run
import inspect

REGISTRY = {}
TYPES = {str: "string", int: "integer", float: "number", bool: "boolean"}

def function_tool(fn):
    sig = inspect.signature(fn)
    REGISTRY[fn.__name__] = {
        "fn": fn,
        "schema": {"name": fn.__name__, "description": (inspect.getdoc(fn) or "").split("\n")[0],
                   "parameters": {"type": "object",
                                  "properties": {n: {"type": TYPES[p.annotation]} for n, p in sig.parameters.items()},
                                  "required": [n for n, p in sig.parameters.items() if p.default is inspect.Parameter.empty]}},
    }
    return fn

@function_tool
def get_order(order_id: str, include_items: bool = False) -> str:
    """Look up an order by id.
    Longer docs are ignored for the description."""
    return f"order {order_id}"

print(json.dumps(REGISTRY["get_order"]["schema"]))
print(REGISTRY["get_order"]["fn"]("A17"))
```

## Exercise: choose a framework

Return the best fit for each scenario from: `"raw-sdk"`, `"claude-agent-sdk"`, `"openai-agents-sdk"`,
`"langgraph"`, `"crewai"`, `"adk"`.

```python exercise id=choose
scenarios = [
    ("a coding/ops agent that needs file, shell and search tools, permissions and compaction out of the box", None),
    ("a custom graph with branches, human approval interrupts and durable Postgres checkpoints", None),
    ("a minimal-dependency single tool call inside an existing service", None),
    ("OpenAI-hosted triage with handoffs between agents and built-in tracing", None),
    ("a quick role-based prototype: researcher plus writer crew", None),
    ("a Gemini/Vertex AI shop wanting sequential/parallel workflow agents and A2A", None),
]
# TODO: replace None
for s, pick in scenarios:
    print(pick, "<-", s[:40])
```

```text expect id=choose
claude-agent-sdk <- a coding/ops agent that needs file, shel
langgraph <- a custom graph with branches, human appr
raw-sdk <- a minimal-dependency single tool call in
openai-agents-sdk <- OpenAI-hosted triage with handoffs betwe
crewai <- a quick role-based prototype: researcher
adk <- a Gemini/Vertex AI shop wanting sequenti
```

```python solution id=choose
scenarios = [
    ("a coding/ops agent that needs file, shell and search tools, permissions and compaction out of the box", "claude-agent-sdk"),
    ("a custom graph with branches, human approval interrupts and durable Postgres checkpoints", "langgraph"),
    ("a minimal-dependency single tool call inside an existing service", "raw-sdk"),
    ("OpenAI-hosted triage with handoffs between agents and built-in tracing", "openai-agents-sdk"),
    ("a quick role-based prototype: researcher plus writer crew", "crewai"),
    ("a Gemini/Vertex AI shop wanting sequential/parallel workflow agents and A2A", "adk"),
]
for s, pick in scenarios:
    print(pick, "<-", s[:40])
```

## Interview check

**Q: Framework or no framework?**
> Start with the raw SDK loop when the agent is simple; it is about 50 lines and fully debuggable. Adopt a framework when you need what it provides (durable state, interrupts, multi-agent orchestration, tracing, built-in tools) and accept its abstractions and churn.

**Q: What does the Claude Agent SDK give you over the Messages API?**
> The Claude Code harness as a library: built-in tools (files, bash, search, web), permission modes and rules, hooks, subagents, MCP integration (including in-process SDK MCP servers), sessions and automatic context compaction.

**Q: How do handoffs work in the OpenAI Agents SDK?**
> Agents listed in `handoffs` become tools (`transfer_to_<name>`); when the model calls one, the runner switches the active agent, optionally filtering the history, and the new agent continues the conversation.

**Q: What is LangGraph's core abstraction?**
> A `StateGraph`: typed shared state with reducers, nodes that return state updates, conditional edges, compiled with a checkpointer for persistence, interrupts and time travel. `create_agent` is a prebuilt tool-calling loop on top.

**Q: What do all these frameworks hide that you must still understand?**
> The message format and tool pairing, how many model calls a run makes and its token growth, retry and timeout behaviour, what gets persisted, and how limits and errors surface. When something breaks, you debug the loop you built in module 02.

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
