# LangChain track: topic checklist (acceptance test)

Sources consulted (checked 2026-10-27):
- LangChain Python docs, Agents and `create_agent` (https://docs.langchain.com/oss/python/langchain/agents)
- LangChain Python docs, Built-in middleware (https://docs.langchain.com/oss/python/langchain/middleware/built-in)
- LangChain Python docs, Structured output: ToolStrategy / ProviderStrategy (https://docs.langchain.com/oss/python/langchain/structured-output)
- LangChain Python docs, Models: `init_chat_model`, `with_structured_output` methods, `bind_tools`, batching, rate limiters, content blocks (https://docs.langchain.com/oss/python/langchain/models)
- LangSmith docs, Evaluate an LLM application: `Client`, datasets, `evaluate`, evaluators, `@traceable` (https://docs.langchain.com/langsmith/evaluate-llm-application)
- PyPI JSON API for current versions: langchain 1.4.7, langchain-core 1.7.0, langchain-openai 1.7.3, langchain-anthropic 1.7.6, langchain-ollama 1.1.0, langchain-community 0.4.2, langchain-text-splitters 1.1.3, langgraph 1.2.18, langsmith 0.14.12 (https://pypi.org/pypi/langchain/json)
- DataCamp, Top LangChain Interview Questions and Answers for 2026 (https://www.datacamp.com/blog/langchain-interview-questions)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/langchain/<module>/<lesson>`.
Runnable cells use `minilc`, a from-scratch re-implementation (hidden lesson setup); real APIs are in static fences.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What LangChain is; 1.x scope; sits on LangGraph | 01/01 | Covered |
| 2 | Package split: langchain, langchain-core, langchain-community, partner packages, langchain-classic | 01/01 | Covered |
| 3 | Runnable protocol mental model (invoke/batch/stream/async) | 01/02, 04/01 | Covered |
| 4 | Local setup, API keys, Ollama, workbench scripts | 01/03 | Covered |
| 5 | Messages: System/Human/AI/Tool, tool_calls, usage_metadata | 02/01 | Covered |
| 6 | Content blocks (provider-agnostic `content_blocks`, multimodal) | 02/01 | Covered |
| 7 | init_chat_model, provider:model strings, configurable models, provider switching | 02/02 | Covered |
| 8 | Model params, tokens, usage, temperature, timeouts, max_retries | 02/03 | Covered |
| 9 | PromptTemplate, partials, input variables | 03/01 | Covered |
| 10 | ChatPromptTemplate, MessagesPlaceholder | 03/02 | Covered |
| 11 | Few-shot prompts and example selectors | 03/03 | Covered |
| 12 | LCEL pipe, RunnableSequence, coercion | 04/01 | Covered |
| 13 | RunnableParallel, RunnablePassthrough, assign, pick, itemgetter | 04/02 | Covered |
| 14 | RunnableLambda, @chain, RunnableBranch, routing | 04/03 | Covered |
| 15 | Config: callbacks, tags, metadata, run_name, bind, with_config, configurable | 04/04 | Covered |
| 16 | Output parsers: Str, list, JSON, Pydantic, format instructions | 05/01 | Covered |
| 17 | with_structured_output: json_schema vs function_calling vs json_mode, include_raw | 05/02 | Covered |
| 18 | Parse failures and repair/retry | 05/03 | Covered |
| 19 | @tool, schemas from type hints, Annotated descriptions | 06/01 | Covered |
| 20 | bind_tools and the tool-calling loop; ToolMessage | 06/02 | Covered |
| 21 | Document loaders and Document | 07/01 | Covered |
| 22 | Text splitters (recursive, overlap, start_index) | 07/01 | Covered |
| 23 | Embeddings and vector stores | 07/02 | Covered |
| 24 | Retrievers (similarity, MMR, threshold, filter) | 07/03 | Covered |
| 25 | RAG chains with LCEL and citations | 07/04, 13/04 | Covered |
| 26 | create_agent: model, tools, system_prompt, response_format, checkpointer | 08/01 | Covered |
| 27 | Memory and chat history; RunnableWithMessageHistory; LangGraph persistence | 08/04 | Covered |
| 28 | Streaming tokens; astream_events | 09/01 | Covered |
| 29 | Async, batch, max_concurrency | 09/02 | Covered |
| 30 | LangSmith tracing basics | 10/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Middleware: before_model / after_model / wrap_model_call / wrap_tool_call | 08/02 | Covered |
| 2 | Summarization, human-in-the-loop (interrupt + Command resume), PII guardrails, call limits | 08/03 | Covered |
| 3 | Structured output strategies in agents: ToolStrategy vs ProviderStrategy | 05/02, 08/01 | Covered |
| 4 | Tool error handling, tool security, prompt injection via tool output | 06/03 | Covered |
| 5 | Rate limits (InMemoryRateLimiter, token bucket) | 09/02 | Covered |
| 6 | LLM caching (exact vs semantic), cache key pitfalls | 09/03 | Covered |
| 7 | Retries, fallbacks, error taxonomy | 09/04 | Covered |
| 8 | Callbacks and handlers; propagation through config | 09/05 | Covered |
| 9 | LangSmith run trees, tags, metadata, @traceable | 10/01 | Covered |
| 10 | Datasets, evaluators (heuristic, LLM-as-judge), experiments, comparisons | 10/02 | Covered |
| 11 | Prompt hub, online evaluation, monitoring, feedback | 10/03 | Covered |
| 12 | Debugging a chain from traces | 10/04 | Covered |
| 13 | Deployment: LangServe (legacy), LangGraph Platform / LangSmith Deployment | 11/01 | Covered |
| 14 | Testing: fake models, unit vs integration, eval-in-CI | 11/02 | Covered |
| 15 | When NOT to use LangChain | 12/01 | Covered |
| 16 | LlamaIndex / Haystack / DSPy / raw SDKs comparison | 12/02 | Covered |
| 17 | Migrating LLMChain, ConversationBufferMemory, RetrievalQA, AgentExecutor | 12/03 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | What is LangChain and what problem does it solve? | 13/01 | Covered |
| 2 | langchain vs langchain-core vs community vs partner packages? | 13/01 | Covered |
| 3 | What is LCEL and the Runnable protocol? | 13/01 | Covered |
| 4 | RunnableParallel vs RunnablePassthrough.assign? | 13/01 | Covered |
| 5 | How does streaming work through a chain? | 13/01 | Covered |
| 6 | Structured output: parser vs with_structured_output vs tool-calling? | 13/01 | Covered |
| 7 | How does tool calling work end to end? | 13/01 | Covered |
| 8 | create_agent: what is it built on? | 13/01 | Covered |
| 9 | What is middleware for? | 13/01 | Covered |
| 10 | How do you manage memory now? | 13/01 | Covered |
| 11 | Build a RAG chain; how to chunk? | 13/01, 13/04 | Covered |
| 12 | Similarity vs MMR retrieval? | 13/01 | Covered |
| 13 | How do you handle rate limits and failures? | 13/01 | Covered |
| 14 | What does LangSmith give you? | 13/01 | Covered |
| 15 | How do you evaluate an LLM app? | 13/01 | Covered |
| 16 | How do you debug a bad answer? | 13/01, 10/04 | Covered |
| 17 | How do you test LangChain code? | 13/01 | Covered |
| 18 | When would you not use LangChain? | 13/01 | Covered |
| 19 | LangChain vs LlamaIndex vs DSPy? | 13/01 | Covered |
| 20 | How do you migrate legacy chains? | 13/01 | Covered |

## Common hands-on tasks
| # | Task | Lesson | Status |
|---|---|---|---|
| 1 | Build a Runnable with `|` composition from scratch | 01/02 | Covered (exercise) |
| 2 | Prompt | model | parser chain | 04/01 | Covered (exercise) |
| 3 | Parallel fan-out and assign | 04/02 | Covered (exercise) |
| 4 | Router chain | 04/03 | Covered (exercise) |
| 5 | Extract structured data with a schema | 05/02 | Covered (exercise) |
| 6 | Write a tool with a typed schema | 06/01 | Covered (exercise) |
| 7 | Implement the tool-calling loop | 06/02 | Covered (exercise) |
| 8 | Chunk documents with overlap | 07/01 | Covered (exercise) |
| 9 | RAG chain with citations | 07/04 | Covered (exercise) |
| 10 | Agent with custom middleware | 08/02 | Covered (exercise) |
| 11 | Approve/edit a tool call (HITL) | 08/03 | Covered (exercise) |
| 12 | Retry + fallback chain | 09/04 | Covered (exercise) |
| 13 | Evaluate a chain on a dataset | 10/02 | Covered (exercise) |
| 14 | Find the failing step in a trace | 10/04 | Covered (exercise) |
| 15 | Unit test a chain with a fake model | 11/02 | Covered (exercise) |
| 16 | Migrate an LLMChain + memory | 12/03 | Covered (exercise) |

## Auditor additions

Added by the independent audit (2026-10-27). Extra sources checked:
- LangChain docs, Human-in-the-loop (decisions list, ordering, `version="v2"` / `result.interrupts`, `interrupt_mode="per_call"`) (https://docs.langchain.com/oss/python/langchain/human-in-the-loop)
- LangChain docs, Custom middleware (decorators `before_model`, `wrap_model_call`, `dynamic_prompt`, `hook_config`) (https://docs.langchain.com/oss/python/langchain/middleware/custom)
- LangChain docs, Runtime (`context_schema`, `context=`, `ToolRuntime`, `request.runtime.context`) (https://docs.langchain.com/oss/python/langchain/runtime)
- LangChain docs, MCP (`langchain.mcp.MCPAdapter`, beta, `langchain[mcp]>=1.4.0`) (https://docs.langchain.com/oss/python/langchain/mcp) and the langchain-mcp-adapters README (https://github.com/langchain-ai/langchain-mcp-adapters)
- LangChain source, `langchain/agents/middleware/_redaction.py` (PII redact/mask/hash formats) and `__init__.py` (built-in middleware names)
- LangChain changelog: LangGraph Platform renamed LangSmith Deployment, Studio renamed LangSmith Studio (https://changelog.langchain.com/announcements/ann_NXVDQVGqbwBqW)
- DataCamp, Top LangChain Interview Questions for 2026 (design trade-off questions: when an agent is wrong, context-window overflow, caching)

| # | Kind | Topic | Lesson | Status |
|---|---|---|---|---|
| S18 | Senior | MCP tools in agents: `langchain.mcp.MCPAdapter` (1.4+, beta) vs `langchain-mcp-adapters` `MultiServerMCPClient`; JSON-RPC `tools/list` / `tools/call`; MCP security risks | 08/05 | Covered |
| S19 | Senior | Runtime context: `context_schema`, `context=` at invoke, `ToolRuntime` injection (hidden from schema), `@dynamic_prompt`; authorization data never from model-chosen args | 08/05 | Covered |
| S20 | Senior | HITL with several tool calls in one turn: only `interrupt_on` tools reviewed, one decision per action request in order, reject becomes an error ToolMessage, `per_call` mode, `version="v2"` | 08/03, 08/05 | Covered |
| H17 | Hands-on | Move a tenant/user id from a tool argument to `ToolRuntime` context | 08/05 (exercise ctxtenant) | Covered (exercise) |
| H18 | Hands-on | Resume a multi-call HITL interrupt with ordered approve/reject decisions | 08/05 (exercise hitlorder) | Covered (exercise) |
| H19 | Hands-on | Adapt MCP server tools into agent tools over JSON-RPC | 08/05 (run cell) | Covered (runnable cell) |
