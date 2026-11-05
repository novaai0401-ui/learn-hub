---
title: Supervisor and hierarchical multi-agent systems
description: When one agent is not enough - a supervisor routes work to specialist agents with their own prompts and tools, hierarchies nest supervisors - and the real cost of going multi-agent.
minutes: 15
objectives:
  - Implement a supervisor that delegates to specialist sub-agents
  - Explain agents-as-tools vs shared-conversation designs
  - Decide when multi-agent is worth its cost
---

## Explain it like I'm 10

Sometimes one agent has too many jobs. You can split the work: a supervisor agent decides who should handle each part, and specialist agents each have their own instructions and tools. Bigger systems can nest supervisors under supervisors. Splitting costs many more tokens, so it is only worth it for big tasks that break into separate pieces.

It is like a school project leader. They say "Anu, research; Ben, write the summary", then collect the work. The leader only sees each helper's short report, not all their notes, which keeps the leader's desk tidy, but if a report is wrong the leader cannot tell.

Tiny example from the lesson: asked for a one-line brief on the EU AI Act, the supervisor sends a researcher to search, gets back "high-risk systems need human oversight", hands that to a writer, and returns the writer's sentence. In the exercise, the supervisor may delegate only 2 times; a third request stops with "budget".

Words to know:
- Multi-agent system: several agents working together on one task.
- Supervisor: an agent that routes work to other agents and decides when it is done.
- Specialist agent: an agent with a narrow job and its own tools.
- Agent as tool: calling another agent the way you call a function, getting a result back.
- Hierarchy: supervisors managing other supervisors.
- Context isolation: each agent works in its own window and returns only a summary.

## Why split into several agents

* **Context isolation**: each specialist has a small prompt and toolset, and explores in its own window;
  only a summary returns.
* **Specialisation**: different prompts, tools, permissions, even models per role.
* **Parallelism**: independent sub-agents run concurrently (breadth-first research).

Costs: more tokens (Anthropic's multi-agent research system reported roughly 15x the tokens of a chat
interaction), coordination failures, harder debugging. Their guidance: worth it for high-value,
parallelisable, breadth-first tasks; not for tightly coupled tasks like most coding.

## Topologies

| Topology | Control | Example |
|---|---|---|
| Supervisor (hub and spoke) | one agent routes to workers and decides when done | LangGraph supervisor, research lead + searchers |
| Agents as tools | sub-agent exposed as a tool to the parent | OpenAI Agents SDK `agent.as_tool()`, Claude Agent SDK subagents (`agents=` / Task tool) |
| Hierarchical | supervisors of supervisors | departments: research team, writing team |
| Handoff / swarm | control passes peer to peer | triage -> billing -> refunds (next lesson) |
| Group chat / debate | shared transcript, a manager picks the next speaker | AutoGen/AG2 group chat |

## A supervisor with agents-as-tools

```python run
def make_agent(name, tools, script):
    llm = ScriptedLLM(script)
    def run(task):
        messages = [{"role": "user", "content": task}]
        for _ in range(5):
            r = llm(messages)
            messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
            if not r["tool_calls"]:
                return r["text"]          # only the final summary goes back to the supervisor
            for tc in r["tool_calls"]:
                messages.append({"role": "tool", "tool_call_id": tc["id"], "content": str(tools[tc["name"]](**tc["args"]))})
        return "sub-agent hit its turn limit"
    return run

researcher = make_agent("researcher", {"search": lambda q: f"3 sources about {q}"},
    [{"tool_calls": [call("search", q="EU AI Act agents")]}, {"text": "Key finding: high-risk systems need human oversight."}])
writer = make_agent("writer", {}, [{"text": "Draft: Agents in high-risk uses need human oversight (EU AI Act)."}])

SUBAGENTS = {"researcher": researcher, "writer": writer}
supervisor = ScriptedLLM([
    {"tool_calls": [call("researcher", "s1", task="Find what the EU AI Act says about agent oversight")]},
    {"tool_calls": [call("writer", "s2", task="Write one sentence from: high-risk systems need human oversight")]},
    {"text": "Final: Agents in high-risk uses need human oversight (EU AI Act)."},
])
messages = [{"role": "user", "content": "Write a one-line brief on AI Act oversight for agents."}]
while True:
    r = supervisor(messages)
    messages.append({"role": "assistant", "content": r["text"], "tool_calls": r["tool_calls"]})
    if not r["tool_calls"]:
        print(r["text"]); break
    for tc in r["tool_calls"]:
        result = SUBAGENTS[tc["name"]](tc["args"]["task"])
        print(f"supervisor -> {tc['name']}: {result}")
        messages.append({"role": "tool", "tool_call_id": tc["id"], "content": result})
print("supervisor context messages:", len(messages))
```

The supervisor never sees the researcher's search results, only its summary. That is the context win
and also a risk: if the summary is wrong, the supervisor cannot tell.

## Real framework shapes

```python
# OpenAI Agents SDK: agents as tools
from agents import Agent, Runner
researcher = Agent(name="Researcher", instructions="Research and summarise with sources.", tools=[web_search])
lead = Agent(name="Lead", instructions="Plan, delegate research, then write the brief.",
             tools=[researcher.as_tool(tool_name="research", tool_description="Research a sub-question")])
result = Runner.run_sync(lead, "Brief on EU AI Act oversight for agents")

# Claude Agent SDK: subagents defined in options; the main agent delegates via its Task tool
from claude_agent_sdk import ClaudeAgentOptions, AgentDefinition
options = ClaudeAgentOptions(agents={
    "researcher": AgentDefinition(description="Researches a question", prompt="You research...", tools=["WebSearch", "Read"]),
})
```

## Exercise: a supervisor with a delegation budget

Write `supervise(decisions, workers, max_delegations)`. `decisions` is the supervisor's scripted list of
either `("delegate", worker_name, task)` or `("finish", answer)`. Run them in order, collect
`f"{worker}:{result}"` strings, and return `("done", answer, log)` on finish, or
`("budget", None, log)` if a delegation would exceed `max_delegations`. Unknown workers add
`"error:unknown worker X"` to the log without counting as a delegation.

```python exercise id=supervise
def supervise(decisions, workers, max_delegations=2):
    log, used = [], 0
    # TODO
    return ("budget", None, log)

workers = {"math": lambda t: str(eval(t)), "upper": lambda t: t.upper()}
print(supervise([("delegate", "math", "2*21"), ("delegate", "upper", "ok"), ("finish", "42 OK")], workers))
print(supervise([("delegate", "poet", "x"), ("delegate", "math", "1+1"), ("delegate", "math", "2+2"), ("delegate", "math", "3+3")], workers))
```

```text expect id=supervise
('done', '42 OK', ['math:42', 'upper:OK'])
('budget', None, ['error:unknown worker poet', 'math:2', 'math:4'])
```

```python solution id=supervise
def supervise(decisions, workers, max_delegations=2):
    log, used = [], 0
    for d in decisions:
        if d[0] == "finish":
            return ("done", d[1], log)
        _, name, task = d
        if name not in workers:
            log.append(f"error:unknown worker {name}")
            continue
        if used >= max_delegations:
            return ("budget", None, log)
        used += 1
        log.append(f"{name}:{workers[name](task)}")
    return ("budget", None, log)

workers = {"math": lambda t: str(eval(t)), "upper": lambda t: t.upper()}
print(supervise([("delegate", "math", "2*21"), ("delegate", "upper", "ok"), ("finish", "42 OK")], workers))
print(supervise([("delegate", "poet", "x"), ("delegate", "math", "1+1"), ("delegate", "math", "2+2"), ("delegate", "math", "3+3")], workers))
```

## Interview check

**Q: When is a multi-agent system worth it?**
> When the task is high value, splits into independent parallel subtasks, or exceeds one context window, and specialists benefit from different tools or prompts. Otherwise a single agent with good tools is cheaper and more reliable.

**Q: Supervisor vs agents-as-tools?**
> Very similar: in agents-as-tools the sub-agent is literally a tool call returning a result to the parent, which stays in control. "Supervisor" also covers designs where a router node picks the next agent in a shared graph state.

**Q: What does a sub-agent return to its parent?**
> A condensed result (answer, key evidence, references, status) in a defined format, not its full transcript, so the parent's context stays small. Define the format in the sub-agent's prompt or as an output schema.

**Q: Biggest failure modes of supervisors?**
> Vague delegation (sub-agents duplicate work or misread the task), over-delegation (spawning many agents for simple tasks), trusting wrong summaries, and runaway cost. Give explicit task descriptions with objective, output format and boundaries, and budgets.

**Q: How does hierarchy help and hurt?**
> It scales management of many specialists and keeps each supervisor's context small, but adds latency and lossy summarisation at every level. Keep hierarchies shallow.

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
