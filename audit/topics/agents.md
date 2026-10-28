# Agents track (AI 8: Building agents and agentic AI): topic checklist (acceptance test)

Sources consulted:
- Anthropic, "Building effective agents" (workflows vs agents, the five workflow patterns, tool design / ACI) (https://www.anthropic.com/engineering/building-effective-agents)
- Anthropic, "Effective context engineering for AI agents" and "Writing effective tools for agents" (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents, https://www.anthropic.com/engineering/writing-tools-for-agents)
- Anthropic tool-use docs (tool_use / tool_result blocks, tool_choice, parallel tool use, is_error) (https://docs.claude.com/en/docs/agents-and-tools/tool-use/overview)
- Claude Agent SDK Python reference (`query`, `ClaudeSDKClient`, `ClaudeAgentOptions`, `@tool`, `create_sdk_mcp_server`, `mcp__server__tool` naming) (https://docs.claude.com/en/api/agent-sdk/python, https://github.com/anthropics/claude-agent-sdk-python)
- OpenAI Agents SDK docs (`Agent`, `Runner.run` / `run_sync`, `function_tool`, handoffs, guardrails, sessions, tracing) (https://openai.github.io/openai-agents-python, https://pypi.org/project/openai-agents/)
- Google ADK docs (`LlmAgent`, `Runner`, `InMemorySessionService`, `run_async` events) (https://google.github.io/adk-docs, https://ravichaganti.com/blog/google-adk-runner-and-execution-architecture/)
- OpenTelemetry semantic conventions for generative AI (gen_ai.* attributes, invoke_agent / execute_tool spans) (https://opentelemetry.io/docs/specs/semconv/gen-ai/)
- Simon Willison, "The lethal trifecta for AI agents" (https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/)
- Papers: ReAct (Yao et al. 2022), Reflexion (Shinn et al. 2023), Tree of Thoughts (Yao et al. 2023), LATS (Zhou et al. 2023); benchmarks SWE-bench, tau-bench, GAIA
- Interview lists: Analytics Vidhya "30 Agentic AI Interview Questions" (2026) (https://www.analyticsvidhya.com/blog/2026/02/agentic-ai-interview-questions-and-answers/), Second Talent AI agent developer interview guide (https://www.secondtalent.com/interview-guide/ai-agent-developers/), lets-code.co.in Agentic AI Interview Questions 2026 (https://lets-code.co.in/interview/agentic-ai-interview-questions/)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/agents/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What an agent is: LLM + tools + loop + memory; agents vs workflows | 01/01 | Covered |
| 2 | Spectrum of autonomy (single call, workflow, router, tool-calling agent, autonomous agent) | 01/01 | Covered |
| 3 | When not to build an agent (cost, latency, error compounding, determinism) | 01/02 | Covered |
| 4 | The agent loop from scratch (observe, think, act; stop reason) | 02/01 | Covered |
| 5 | Stop conditions, max turns, termination | 02/02 | Covered |
| 6 | Message/state format (Anthropic tool_use/tool_result vs OpenAI tool_calls) | 02/03 | Covered |
| 7 | Tool schemas (JSON Schema), argument validation | 03/01 | Covered |
| 8 | Parallel tool calls, tool results, tool errors (is_error) | 03/02 | Covered |
| 9 | tool_choice (auto / any / tool / none), tool design (ACI) | 03/03 | Covered |
| 10 | System prompts for agents | 04/01 | Covered |
| 11 | ReAct and chain-of-thought | 04/02 | Covered |
| 12 | Extended thinking and reasoning models | 04/03 | Covered |
| 13 | Prompt chaining and routing | 05/01 | Covered |
| 14 | Parallelization: sectioning and voting | 05/02 | Covered |
| 15 | Orchestrator-workers and evaluator-optimizer | 05/03 | Covered |
| 16 | Plan-and-execute, task decomposition, replanning | 06/01 | Covered |
| 17 | Reflection, self-critique, Reflexion | 06/03 | Covered |
| 18 | Short-term memory, summarization, compaction | 07/01 | Covered |
| 19 | Long-term memory: episodic, semantic, procedural; vector memory | 07/02 | Covered |
| 20 | Context engineering: token budgets, retrieval, just-in-time context | 07/03 | Covered |
| 21 | Multi-agent: supervisor, hierarchical | 09/01 | Covered |
| 22 | Human-in-the-loop and approvals | 10/02 | Covered |
| 23 | Prompt injection (direct and indirect) | 10/01 | Covered |
| 24 | Evaluation: task success, trajectory, tool-call accuracy | 12/01 | Covered |
| 25 | Frameworks: Anthropic/OpenAI SDKs, Claude Agent SDK, OpenAI Agents SDK, LangGraph, CrewAI, AutoGen/AG2, Google ADK | 13/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Tree of Thoughts and LATS (search over reasoning) | 06/02 | Covered |
| 2 | Agentic RAG (retrieval as a tool, query rewriting, self-check) | 08/01 | Covered |
| 3 | Coding agents: read/edit/run loops, sandboxes, tests as oracle | 08/02 | Covered |
| 4 | Computer-use and browser agents (screenshot-action loop, accessibility tree) | 08/03 | Covered |
| 5 | Handoffs/swarm and debate | 09/02 | Covered |
| 6 | A2A protocol (agent cards, tasks) vs MCP; multi-agent failure modes | 09/03 | Covered |
| 7 | Lethal trifecta, tool permissions, least privilege, sandboxing | 10/01, 10/02 | Covered |
| 8 | Output validation and guardrails (input/output, schema, tripwires) | 10/03 | Covered |
| 9 | Retries, timeouts, idempotency keys, loop limits, budgets | 11/01 | Covered |
| 10 | Durable execution (checkpoints, resume, replay) | 11/02 | Covered |
| 11 | Observability: OpenTelemetry GenAI conventions, LangSmith, Langfuse | 11/03 | Covered |
| 12 | Cost and latency: model routing, caching, prompt caching, smaller models | 11/04 | Covered |
| 13 | LLM-as-judge (biases, calibration) and benchmarks (SWE-bench, tau-bench, GAIA, pass^k) | 12/02 | Covered |
| 14 | Building an eval harness (implemented) | 12/03 | Covered |
| 15 | Deploying agents: queues, state stores, scaling, security | 13/02 | Covered |
| 16 | Agent architecture design | 13/03 | Covered |
| 17 | Capstone research agent with tools, memory, planning, reflection, eval suite | 14/01, 14/02 | Covered |

## Top 20 interview questions
| # | Question | Lesson |
|---|---|---|
| 1 | What is an AI agent, and how is it different from a workflow or chatbot? | 01/01, 15/01 |
| 2 | When would you not use an agent? | 01/02 |
| 3 | Walk me through the agent loop. How does it terminate? | 02/01, 02/02 |
| 4 | How does tool calling work at the API level? | 02/03, 03/01 |
| 5 | How do you handle tool errors and parallel tool calls? | 03/02 |
| 6 | How do you design good tools for an agent? | 03/03 |
| 7 | Explain ReAct. How do reasoning models change agent prompting? | 04/02, 04/03 |
| 8 | Name the workflow patterns and when to use each | 05/01-05/03 |
| 9 | Plan-and-execute vs ReAct? | 06/01 |
| 10 | How does Reflexion work and when does self-critique fail? | 06/03 |
| 11 | How do you give an agent memory? Short-term vs long-term | 07/01, 07/02 |
| 12 | What is context engineering? | 07/03 |
| 13 | When is multi-agent worth it, and how do multi-agent systems fail? | 09/01, 09/03 |
| 14 | MCP vs A2A? | 09/03 |
| 15 | How do you defend against prompt injection? What is the lethal trifecta? | 10/01 |
| 16 | How do you make an agent reliable in production (retries, idempotency, durability)? | 11/01, 11/02 |
| 17 | How do you evaluate an agent? | 12/01-12/03 |
| 18 | How do you trace and debug an agent? | 11/03, 15/03 |
| 19 | How do you cut agent cost and latency? | 11/04 |
| 20 | Design an autonomous customer-support agent | 15/03 |

All 20 are answered in depth in 15/01.

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Write the agent loop from scratch with a max-turn limit | 02/01, 02/02 |
| 2 | Validate tool arguments against a JSON schema and return errors to the model | 03/01 |
| 3 | Execute parallel tool calls and return results matched by id | 03/02 |
| 4 | Parse a ReAct transcript | 04/02 |
| 5 | Implement routing, voting and orchestrator-workers | 05/01-05/03 |
| 6 | Plan-and-execute with replanning | 06/01 |
| 7 | Beam search over thoughts (ToT) | 06/02 |
| 8 | Reflexion loop with a test oracle | 06/03 |
| 9 | Context compaction under a token budget | 07/01 |
| 10 | Vector memory with cosine similarity (numpy) | 07/02 |
| 11 | Supervisor routing and handoffs | 09/01, 09/02 |
| 12 | Lethal-trifecta checker and approval gate | 10/01, 10/02 |
| 13 | Retry with backoff and idempotency keys | 11/01 |
| 14 | Checkpoint and resume an agent run | 11/02 |
| 15 | Emit OTel-style GenAI spans | 11/03 |
| 16 | Trajectory and tool-call-accuracy metrics; eval harness with pass^k | 12/01, 12/03 |
| 17 | Capstone research agent plus eval suite | 14/01, 14/02 |
| 18 | Debug an agent that loops forever / calls the wrong tool | 15/03 |

## Auditor additions (2026-10-27)

Added after checking the list against Anthropic API docs (adaptive thinking, strict tool use, computer toolset, tool search, Agent Skills, prompt-caching economics), the A2A 1.0 specification (https://a2a-protocol.org/latest/specification/), the OpenTelemetry GenAI conventions repo (https://github.com/open-telemetry/semantic-conventions-genai), the OpenAI Agents SDK docs (https://openai.github.io/openai-agents-python/running_agents/) and current interview/job sources (hirist.tech MCP interview questions https://www.hirist.tech/blog/top-mcp-interview-questions-answers-ai-agents-tool-calling/, Capgemini Agentic AI job posting asking for MCP client/server work and structured-output validation).

| # | Area | Item | Lesson | Status |
|---|---|---|---|---|
| Core 26 | core | Structured final output: constrained decoding (structured outputs, `output_type`), semantic validation, bounded re-ask, fail closed | 10/03, 03/03 | Covered |
| Core 27 | core | MCP as the agent's tool layer: tools/list discovery, schema conversion, `mcp__server__tool` namespacing, tools/call, isError vs JSON-RPC error; tool search / deferred loading | 03/03 | Covered |
| Senior 18 | senior | Progressive disclosure of instructions: Agent Skills (SKILL.md front matter, three loading levels, trust) | 07/03 | Covered |
| Senior 19 | senior | Streaming agent events to clients: typed event log, SSE ids, Last-Event-ID resume, token coalescing | 13/02 | Covered |
| Senior 20 | senior | Current Claude thinking API: adaptive thinking + effort vs legacy budget_tokens, per-model request validation, forced tool_choice removal on newest models | 04/03 | Covered |
| Hands-on 19 | hands-on | Bridge MCP tools into the loop (exercise `mcp`) | 03/03 | Covered |
| Hands-on 20 | hands-on | Skill loader with progressive disclosure (exercise `skills`) | 07/03 | Covered |
| Hands-on 21 | hands-on | Structured output re-ask loop (exercise `reask`) | 10/03 | Covered |
| Hands-on 22 | hands-on | SSE relay with resume and coalescing (exercise `stream`) | 13/02 | Covered |
| Hands-on 23 | hands-on | Per-model thinking request builder (exercise `routing`) | 04/03 | Covered |
