---
title: Tool use, agents and MCP (2022 to 2026)
description: ReAct and Toolformer, function calling, coding and computer-use agents, and the Model Context Protocol, with a minimal agent loop calling a tool over JSON-RPC.
minutes: 15
objectives:
  - Trace the path from ReAct to today's agents
  - Run a minimal agent loop with a scripted model and a JSON-RPC tool server
  - Explain why MCP appeared and how it is governed
---

## Explain it like I'm 10

A language model on its own is like a very well-read person locked in a room with no phone, no calculator and no
internet. Give them a phone and a calculator and they can look things up and do sums exactly. A **tool** is anything the
model can ask a program to do (search the web, run code, read a file). An **agent** is a model that works in a loop:
think, use a tool, look at the result, think again, until the job is done.

Every tool used to need its own custom plug. **MCP** (Model Context Protocol) is like USB for AI: one standard plug, so any
AI app can use any tool that speaks it.

**Example:** asked "what is 1234 x 5678?", the agent calls the calculator tool, gets 7006652, and answers with that instead
of guessing.

Now the full adult version.

## Timeline

| Date | Milestone |
|---|---|
| Oct 2022 | ReAct (Yao et al.): interleave reasoning traces and actions in one prompt |
| Feb 2023 | Toolformer (Schick et al., Meta): a model learns to insert API calls itself |
| Mar to Apr 2023 | ChatGPT plugins; AutoGPT and BabyAGI hype: open-ended autonomous loops, mostly unreliable |
| Jun 2023 | OpenAI function calling: JSON-schema tools in the API; others followed |
| Mar 2024 | SWE-bench era: coding agents measured on real GitHub issues (benchmark from Oct 2023) |
| Oct 2024 | Computer use (Anthropic, public beta): models operating a desktop by screenshots and clicks |
| 25 Nov 2024 | MCP announced by Anthropic as an open standard |
| 2025 | Adopted by OpenAI (March), Google and Microsoft; coding agents (Claude Code, Codex, Cursor and others) become mainstream developer tools; A2A protocol from Google (April), later a Linux Foundation project |
| 9 Dec 2025 | Anthropic donates MCP to the new Agentic AI Foundation, a directed fund under the Linux Foundation, co-founded with Block and OpenAI |
| 28 Jul 2026 | MCP spec revision 2026-07-28: a stateless protocol with no initialize handshake |

## A minimal agent loop

The "model" is scripted (a fake LLM that returns a fixed tool call), and the tool server speaks JSON-RPC 2.0 like an MCP
server's `tools/call`. The real wire format has more fields; the full protocol is built in the [MCP track](/learn/mcp/01-foundations/01-what-is-mcp).

```python run
import json

def tool_server(request_json):                     # an MCP-like server with one tool
    req = json.loads(request_json)
    if req["method"] == "tools/list":
        result = {"tools": [{"name": "multiply", "inputSchema": {"type": "object",
                  "properties": {"a": {"type": "number"}, "b": {"type": "number"}}}}]}
    elif req["method"] == "tools/call" and req["params"]["name"] == "multiply":
        args = req["params"]["arguments"]
        result = {"content": [{"type": "text", "text": str(args["a"] * args["b"])}], "isError": False}
    else:
        return json.dumps({"jsonrpc": "2.0", "id": req["id"], "error": {"code": -32601, "message": "not found"}})
    return json.dumps({"jsonrpc": "2.0", "id": req["id"], "result": result})

def fake_llm(messages):                            # scripted: first call a tool, then answer
    if messages[-1]["role"] == "user":
        return {"tool_call": {"name": "multiply", "arguments": {"a": 1234, "b": 5678}}}
    return {"text": f"1234 x 5678 = {messages[-1]['content']}"}

messages = [{"role": "user", "content": "What is 1234 x 5678?"}]
print("tools:", [t["name"] for t in json.loads(tool_server(json.dumps(
    {"jsonrpc": "2.0", "id": 0, "method": "tools/list"})))["result"]["tools"]])
for turn in range(5):                              # the agent loop, with a step budget
    reply = fake_llm(messages)
    if "tool_call" in reply:
        call = reply["tool_call"]
        req = json.dumps({"jsonrpc": "2.0", "id": turn + 1, "method": "tools/call",
                          "params": {"name": call["name"], "arguments": call["arguments"]}})
        print("->", req)
        resp = json.loads(tool_server(req))
        print("<-", json.dumps(resp))
        messages.append({"role": "tool", "content": resp["result"]["content"][0]["text"]})
    else:
        print("final:", reply["text"])
        break
```

This is the shape of every agent: model, tool schemas, loop, budget. What changed from AutoGPT (2023) to coding agents
(2025) was mostly **model reliability** on long tool-use sequences (trained in with RL on agentic tasks), better tool
design, and context management, not a new loop. Deep dives: [the agent loop](/learn/agents/02-agent-loop/01-the-loop-from-scratch),
[coding agents](/learn/agents/08-specialised-agents/02-coding-agents),
[MCP vs function calling](/learn/mcp/01-foundations/04-mcp-vs-function-calling-plugins-a2a).

## Why MCP

Before MCP every app integrated every tool itself: M apps times N tools integrations. A shared protocol makes it M + N.
It is the same argument as the Language Server Protocol (2016) for editors, which MCP explicitly borrowed from.

## Exercise: count integrations

Print the number of integrations without a standard (`M * N`) and with one (`M + N`) for (M, N) = (3, 5), (10, 50) and
(50, 1000).

```python exercise id=m-plus-n
for M, N in [(3, 5), (10, 50), (50, 1000)]:
    without, with_std = 0, 0  # TODO
    print(M, N, without, with_std)
```

```python solution id=m-plus-n
for M, N in [(3, 5), (10, 50), (50, 1000)]:
    without, with_std = M * N, M + N
    print(M, N, without, with_std)
```

```text expect id=m-plus-n
3 5 15 8
10 50 500 60
50 1000 50000 1050
```

## Interview check

**Q: What is an agent?**
> An LLM that runs in a loop, choosing tools to call, observing results and deciding the next step until a goal or budget is reached. Anthropic's useful distinction: workflows follow predefined code paths; agents let the model direct its own process.

**Q: Why did 2023 agents (AutoGPT) disappoint and 2025 coding agents work?**
> Models then lost track over long sequences and compounded errors. Later models were trained with RL on multi-step tool use, tool interfaces improved, and coding gives fast, verifiable feedback (tests, compilers).

**Q: What problem does MCP solve?**
> The M times N integration problem: a standard JSON-RPC protocol for exposing tools, resources and prompts to any AI host, so a server written once works with many clients.

**Q: Who governs MCP now?**
> Since December 2025 it sits in the Agentic AI Foundation, a directed fund under the Linux Foundation co-founded by Anthropic, Block and OpenAI, with the spec maintained in the open. The latest revision is 2026-07-28, which made the protocol stateless.

**Q: What is the main security risk of agents with tools?**
> Prompt injection: untrusted content read by the agent can carry instructions. Combined with private data access and a way to send data out (the "lethal trifecta"), it can leak data. Mitigations are least privilege, human approval for risky actions, and isolating untrusted content.
