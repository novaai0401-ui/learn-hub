# LangGraph track: topic checklist (acceptance test)

Sources consulted:
- LangGraph Python docs, Graph API (StateGraph, reducers, input/output/context schemas, Send, Command, Overwrite, CachePolicy, recursion limit 1000 since 1.0.6, RemainingSteps) (https://docs.langchain.com/oss/python/langgraph/graph-api)
- LangGraph Python docs, Persistence (checkpointers, threads, InMemoryStore, PostgresSaver) (https://docs.langchain.com/oss/python/langgraph/persistence)
- LangGraph Python docs, Durable execution (durability modes exit/async/sync, determinism, tasks) (https://docs.langchain.com/oss/python/langgraph/durable-execution)
- LangGraph Python docs, Interrupts (interrupt(), Command(resume=...)) (https://docs.langchain.com/oss/python/langgraph/interrupts)
- LangGraph Python docs, Streaming (stream modes, get_stream_writer, subgraphs=True, version="v2") (https://docs.langchain.com/oss/python/langgraph/streaming)
- LangGraph v1 migration guide (create_react_agent deprecated in favour of langchain.agents.create_agent) (https://docs.langchain.com/oss/python/migrate/langgraph-v1)
- LangChain changelog, LangGraph 1.0 announcement (https://changelog.langchain.com/announcements/ann_lxOZRCoFw2Qn9)
- PyPI JSON API for current versions: langgraph 1.2.18, langgraph-checkpoint 4.3.1, langgraph-checkpoint-sqlite 3.1.2, langgraph-checkpoint-postgres 3.2.0, langchain 1.4.7, langgraph-supervisor 0.0.31, langgraph-swarm 0.1.0 (https://pypi.org/pypi/langgraph/json)
- Interview Coder, "LangGraph interview questions" (2026) (https://www.interviewcoder.co/blog/langgraph-interview-questions)
- singhsidhukuldeep, LangGraph interview questions (https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph)
- techinterview.org, LangChain interview guide 2026 (LangGraph agents, LangSmith) (https://www.techinterview.org/companies/langchain/?format=md)
- csp.gitbook.io, LangGraph interview Q&A 1-50 and 151-200 (https://csp.gitbook.io/genai/langgraph-q-and-a/langgraph-interview-questions/ivq-1-50)

Status legend: Covered = a real explanation plus a runnable example or exercise. Paths are `content/langgraph/<module>/<lesson>`.
Runnable cells use minigraph, a from-scratch model of LangGraph 1.x (readable source in `workbench/ai-lab/langgraph/minigraph.py`);
the real API appears in static fences and in the workbench scripts.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Why graphs: chains vs free agent loops vs graphs; controllability; when not to use LangGraph | 01/01 | Covered |
| 2 | LangGraph vs LangChain 1.x vs LangSmith; Platform renamed LangSmith Deployment / Agent Server | 01/01, 11/01 | Covered |
| 3 | StateGraph, START/END, add_node, add_edge, add_sequence, compile, invoke | 01/02 | Covered |
| 4 | State schemas: TypedDict, dataclass, Pydantic (input-only validation, dict output) | 02/01 | Covered |
| 5 | Channels: LastValue vs BinaryOperatorAggregate; InvalidUpdateError | 02/02 | Covered |
| 6 | Reducers: operator.add, custom reducers, input passes through reducers, Overwrite | 02/02 | Covered |
| 7 | add_messages (merge by id, coercion, RemoveMessage, REMOVE_ALL_MESSAGES), MessagesState | 02/03 | Covered |
| 8 | Partial updates and why nodes must not mutate state | 01/02, 02/02 | Covered |
| 9 | Input, output and private schemas; per-node input schemas | 02/04 | Covered |
| 10 | Node signatures: config, Runtime[Context], context_schema, legal return values, async nodes | 03/01 | Covered |
| 11 | Conditional edges, path maps, Literal return hints, fan-out lists | 03/02 | Covered |
| 12 | Command(update, goto), Command vs conditional edges, the static-edge gotcha | 03/02 | Covered |
| 13 | Cycles, termination, recursion_limit (default 1000 since 1.0.6), GraphRecursionError, RemainingSteps | 03/03 | Covered |
| 14 | Pregel/BSP super-steps: plan, execute, update; snapshot isolation; determinism | 04/01 | Covered |
| 15 | Parallel branches, fan-in, waiting edges add_edge([...]), defer=True, max_concurrency | 04/02 | Covered |
| 16 | Send for map-reduce; Send from Command | 04/03 | Covered |
| 17 | Checkpointers: InMemorySaver, SqliteSaver, PostgresSaver (+async), setup(), StateSnapshot fields | 05/01 | Covered |
| 18 | Threads and conversation memory; thread-id design; delete_thread | 05/02 | Covered |
| 19 | get_state, get_state_history, update_state(as_node), replay, forking | 05/03 | Covered |
| 20 | interrupt() and Command(resume=...); re-execution rule; multiple and parallel interrupts | 07/01 | Covered |
| 21 | Approve/edit/reject tool calls; HumanInTheLoopMiddleware | 07/02 | Covered |
| 22 | Static breakpoints interrupt_before/after; resuming with None; editing state while paused | 07/03 | Covered |
| 23 | Stream modes values/updates/messages/custom (+checkpoints/tasks/debug), get_stream_writer, subgraphs=True, v2 | 08/01 | Covered |
| 24 | Short-term vs long-term memory; Store put/get/search/delete, namespaces, Runtime.store | 06/01 | Covered |
| 25 | Subgraphs (shared keys vs called from a node), Command.PARENT | 09/01 | Covered |
| 26 | Prebuilt: create_agent vs deprecated create_react_agent, ToolNode, tools_condition | 10/02 | Covered |
| 27 | A ReAct agent built by hand as a graph; parallel tool calls | 10/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | State design rules: raw data vs prompts, context vs state vs resources, blobs, bounded growth, control fields | 02/05, 12/04 | Covered |
| 2 | Schema evolution with long-lived threads (expand/contract, renamed nodes and paused threads) | 02/05 | Covered |
| 3 | Serialization (JsonPlusSerializer, pickle fallback) and EncryptedSerializer | 02/05, 05/01 | Covered |
| 4 | Conditional edges read the node's own writes (fresh view), not siblings' | 04/01 | Covered |
| 5 | Pending writes and recovery after a failed parallel step | 04/01, 05/04 | Covered |
| 6 | Durable execution: durability modes exit/async/sync, determinism and idempotency, @task for side effects | 05/04 | Covered |
| 7 | Semantic/episodic/procedural memory, profile vs collection, hot path vs background, LangMem, poisoning | 06/02 | Covered |
| 8 | Context management: trim_messages, summarization node, SummarizationMiddleware, tool-pair integrity | 06/03 | Covered |
| 9 | Error handling taxonomy, RetryPolicy (default retry_on), errors as state, ToolNode handle_tool_errors | 08/02 | Covered |
| 10 | Node caching: CachePolicy, InMemoryCache/SqliteCache, what not to cache | 08/02 | Covered |
| 11 | Subgraph persistence (inherited checkpointer, checkpointer=True), interrupts in subgraphs, namespaces | 09/01 | Covered |
| 12 | Functional API: @entrypoint, @task, previous, entrypoint.final; Graph vs Functional API | 09/02 | Covered |
| 13 | Injected tool arguments: InjectedState, InjectedStore, ToolRuntime; tools returning Command | 10/02 | Covered |
| 14 | Supervisor (by hand and langgraph-supervisor, output_mode), subagents-as-tools | 10/03 | Covered |
| 15 | Swarm/handoffs (langgraph-swarm, active_agent), hierarchical teams, network; architecture comparison | 10/04 | Covered |
| 16 | Deployment: langgraph.json, CLI dev/build/up, Agent Server (assistants, threads, runs, crons), Studio, options | 11/01 | Covered |
| 17 | Double-texting strategies reject/enqueue/interrupt/rollback; per-thread concurrency | 05/02, 11/01 | Covered |
| 18 | Testing: unit nodes/routers, fake models, interrupts, start mid-graph, trajectory tests, LangSmith evaluate | 11/02 | Covered |
| 19 | Observability: LangSmith env vars, tags/metadata/threads, @traceable, OTel, PII masking, alerts | 11/03 | Covered |
| 20 | Performance and cost: critical path, barrier cost, model routing, caching, checkpoint overhead | 11/04 | Covered |
| 21 | Comparison with CrewAI, AutoGen/Microsoft Agent Framework, OpenAI Agents SDK, Claude Agent SDK | 11/05 | Covered |
| 22 | Security: user ids from auth not model output, namespace scoping, policy enforced in tools, injection | 06/01, 10/02, 12/03 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | What is LangGraph and why use it over chains or AgentExecutor? | https://www.interviewcoder.co/blog/langgraph-interview-questions | 01/01, 12/01 |
| 2 | Explain state, nodes and edges | https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph | 01/02 |
| 3 | What are reducers, and when do you need one? | https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph | 02/02 |
| 4 | How does add_messages work? MessagesState? | https://docs.langchain.com/oss/python/langgraph/graph-api | 02/03 |
| 5 | Explain the execution model (Pregel super-steps) | https://docs.langchain.com/oss/python/langgraph/graph-api | 04/01 |
| 6 | Conditional edges vs Command | https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph | 03/02 |
| 7 | How do you implement map-reduce / dynamic parallelism (Send)? | https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph | 04/03 |
| 8 | What is a checkpointer and which in production? | https://www.interviewcoder.co/blog/langgraph-interview-questions | 05/01 |
| 9 | Threads vs checkpoints vs Store | https://docs.langchain.com/oss/python/langgraph/persistence | 05/02, 06/01 |
| 10 | How does interrupt() work; what re-executes on resume? | https://docs.langchain.com/oss/python/langgraph/interrupts | 07/01 |
| 11 | How do you add human approval for tool calls? | https://www.interviewcoder.co/blog/langgraph-interview-questions | 07/02 |
| 12 | What is time travel / how do you replay or fork? | https://csp.gitbook.io/genai/langgraph-q-and-a/langgraph-interview-questions/ivq-1-50 | 05/03 |
| 13 | How do you prevent infinite loops? | https://csp.gitbook.io/genai/langgraph-q-and-a/langgraph-interview-questions/ivq-1-50 | 03/03 |
| 14 | How do you stream tokens and progress? | https://docs.langchain.com/oss/python/langgraph/streaming | 08/01 |
| 15 | How do you handle errors and retries? | https://csp.gitbook.io/genai/langgraph-q-and-a/langgraph-interview-questions/ivq-151-200 | 08/02 |
| 16 | How do subgraphs work and share state? | https://singhsidhukuldeep.github.io/Interview-Questions/LangGraph | 09/01 |
| 17 | Supervisor vs swarm multi-agent architectures | https://www.interviewcoder.co/blog/langgraph-interview-questions | 10/03, 10/04 |
| 18 | Short-term vs long-term memory | https://www.techinterview.org/companies/langchain/?format=md | 06/01, 06/02 |
| 19 | How do you deploy and scale LangGraph? | https://www.techinterview.org/companies/langchain/?format=md | 11/01 |
| 20 | How do you test, evaluate and observe agents (LangSmith)? | https://www.techinterview.org/companies/langchain/?format=md | 11/02, 11/03 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Build a three-node pipeline graph | 01/02 (exercise pipe) |
| 2 | Write a custom reducer for parallel votes; predict the duplicate-list bug | 02/02 (tally, predict) |
| 3 | Prune and edit messages by id | 02/03 (prune, edit) |
| 4 | Hide internal keys with input/output schemas | 02/04 (hide) |
| 5 | Runtime context per tenant | 03/01 (tenant) |
| 6 | Path-map router; the Command static-edge gotcha | 03/02 (grade, gotcha) |
| 7 | Retry-until-valid loop with an attempt cap | 03/03 (retry) |
| 8 | Predict a super-step trace; fix with a waiting edge | 04/01 (trace), 04/02 (join) |
| 9 | Word-count map-reduce with Send | 04/03 (wc) |
| 10 | Inspect checkpoints; per-thread state | 05/01 (snap), 05/02 (threads) |
| 11 | Time travel: fork a past checkpoint with as_node | 05/03 (undo) |
| 12 | Resume after failures without re-running siblings | 05/04 (durable) |
| 13 | Store namespaces and a profile upsert | 06/01 (ns), 06/02 (profile) |
| 14 | Tool-pair-safe message trimming; summarize-and-prune node | 06/03 (trim, run cell) |
| 15 | Move side effects out of an interrupted node; validated human input loop | 07/01 (sidefx, validate) |
| 16 | Approve/edit/reject review node; policy auto-approval | 07/02 (run cell, policy) |
| 17 | Edit state at a static breakpoint and resume | 07/03 (edit_resume) |
| 18 | Custom stream progress events | 08/01 (progress) |
| 19 | Errors as state; RetryPolicy; node cache | 08/02 (errstate, run cells) |
| 20 | Subgraph with a different schema; Command.PARENT handoff | 09/01 (sub, run cell) |
| 21 | Functional API workflow with approval | 09/02 (func) |
| 22 | ReAct agent by hand with an iteration cap | 10/01 (cap) |
| 23 | Supervisor with fallback worker and round cap; sticky swarm routing | 10/03 (sup), 10/04 (sticky) |
| 24 | Test suite for a graph incl. interrupts; trajectory assertion | 11/02 (run cell, traj) |
| 25 | Cost and critical-path calculations | 11/03 (costly), 11/04 (crit) |
| 26 | Multi-agent support system with approvals (design + skeleton) | 12/03 (run cell, cancel) |
| 27 | State-design review drill | 12/04 (fixit, delta) |
| 28 | Run the real library locally | workbench/ai-lab/langgraph/01-08 scripts |

## Auditor additions
Added by the independent audit (2026-10-27) after checking the checklist against: the LangGraph docs (graph-api,
checkpointers, streaming), the LangChain docs (human-in-the-loop, built-in middleware, MCP, Deep Agents overview,
LangSmith Agent Server auth), the langgraph-supervisor / langgraph-swarm / langchain-mcp-adapters READMEs, and
interview lists (singhsidhukuldeep LangGraph questions, deepaksood619 GenAI engineer questions, callsphere 2026
multi-agent questions). Sources:
- https://docs.langchain.com/oss/python/langgraph/checkpointers
- https://docs.langchain.com/oss/python/langchain/human-in-the-loop
- https://docs.langchain.com/oss/python/langchain/middleware/built-in
- https://docs.langchain.com/oss/python/langchain/mcp
- https://docs.langchain.com/oss/python/deepagents/overview
- https://docs.langchain.com/langsmith/auth
- https://github.com/langchain-ai/langgraph-supervisor-py , https://github.com/langchain-ai/langgraph-swarm-py , https://github.com/langchain-ai/langchain-mcp-adapters
- https://deepaksood619.github.io/ai/llm/interview-questions-genai-engineer
- https://callsphere.ai/blog/agentic-ai-multi-agent-interview-questions-2026.md

| # | Section | Item | Lesson | Status |
|---|---|---|---|---|
| C28 | Core | Graph visualization: get_graph(), draw_mermaid / draw_mermaid_png / draw_ascii, xray, why Literal hints matter | 01/02 | Covered |
| S23 | Senior | Agentic / corrective RAG: retrieve, grade, rewrite loop with a cap | 10/05 | Covered |
| S24 | Senior | Plan-and-execute vs ReAct; reviewing the plan at a breakpoint | 10/05 | Covered |
| S25 | Senior | MCP tools in a graph (langchain-mcp-adapters MultiServerMCPClient, langchain.mcp MCPAdapter), MCP risks | 10/05 | Covered |
| S26 | Senior | Agent Server custom auth (Auth, @auth.authenticate, @auth.on owner filters, langgraph_auth_user) | 11/01 | Covered |
| S27 | Senior | Deep Agents (create_deep_agent) and where a harness fits vs a StateGraph | 10/05 | Covered |
| H29 | Hands-on | Corrective RAG loop and router | 10/05 (run cell, ragroute) |  |
| H30 | Hands-on | Plan-and-execute with a human plan edit | 10/05 (run cell) |  |
| H31 | Hands-on | MCP JSON-RPC adapter feeding an agent | 10/05 (run cell, mcpadapt) |  |
| H32 | Hands-on | Owner-scoped thread access (auth filter model) | 11/01 (run cell) |  |
