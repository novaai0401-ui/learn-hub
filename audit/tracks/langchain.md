# LangChain track audit (2026-10-27)

Auditor: independent pass under `audit-brief.md`. Runtime: Pyodide 0.27 / CPython, stdlib only; every lesson's hidden setup execs `minilc` (zlib+base64 of `workbench/ai-lab/langchain/minilc.py`). Grades come from reading all 45 original lessons in full (prose, code, exercises, interview checks; setup blobs stripped), not from headings or grep counts. API names were checked against docs.langchain.com, the LangChain v1 source on GitHub, the LangChain changelog and the PyPI JSON API.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 30 | 30 | 0 | 0 | 100% |
| Senior | 20 (17 + 3 added) | 20 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 19 (16 + 3 added) | 19 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 30/30 C = 100% (one fact error: PII mask format in 08/03 and minilc) | 16 C / 1 P (S2: resume shape right, but no account of which calls are reviewed, ordering, interrupt payload, `version="v2"`) = 94.1% | 20/20 = 100% | 16/16 = 100% | 45 lessons, 74 exercises, 74 passed, 0 failed, 0 structural, 0 run-cell warnings |
| 1, after checklist additions (before fill) | 30/30 = 100% | 20 items: 16 C / 3 P (S2, S19 runtime context: one line in 06/01 and a comment in 08/01; S20 multi-call HITL) / 1 M (S18 MCP: absent) = 80.0% | 100% | 16/19 = 84.2% (H17-H19 missing) | |
| 2, after fill and re-grade | 30/30 = 100% | 20/20 = 100% | 20/20 = 100% | 19/19 = 100% | 46 lessons, 76 exercises, 76 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Two loop rounds. Nothing was short of Covered after round 2.

## Per-item grades (final)

Paths are `content/langchain/<module>/<lesson>`.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | What LangChain is; 1.x scope; on LangGraph | C | 01/01 "The one-sentence answer", "What 1.0 changed", "Where it sits" |
| 2 | Package split | C | 01/01 "The packages" table + "Why split?", exercise pkgs |
| 3 | Runnable protocol | C | 01/02 "The protocol", "Build it", coercion/streaming/config notes, tracer tree cell |
| 4 | Local setup, keys, Ollama, workbench | C | 01/03 "Install", "Pick a model", "Tracing", exercise traceflag |
| 5 | Messages, tool_calls, usage_metadata | C | 02/01 table, simulated cell, "A tool-calling turn", exercises orphans, usage |
| 6 | Content blocks | C | 02/01 "Content blocks" (standard types, multimodal fence) |
| 7 | init_chat_model, configurable models | C | 02/02 "Two ways", inference cell, "Configurable models", "What really changes" |
| 8 | Params, tokens, trimming, retries | C | 02/03 knobs table, trim_last cell (hand-checked), cost exercise |
| 9 | PromptTemplate, partials | C | 03/01 PromptValue, callable partials cell, braces |
| 10 | ChatPromptTemplate, MessagesPlaceholder | C | 03/02 role templates, optional placeholders, "Where history comes from" |
| 11 | Few-shot, selectors | C | 03/03 string/chat few-shot cells, selector exercise |
| 12 | LCEL pipe, sequence, coercion | C | 04/01 types, "What streams?", flattening, exercises |
| 13 | Parallel, passthrough, assign, pick | C | 04/02 cells, Parallel vs assign table, exercises |
| 14 | RunnableLambda, @chain, Branch, routing | C | 04/03 routing cell, exercises langroute, names |
| 15 | Config, bind, with_config, configurable | C | 04/04 config fence, tag propagation cell, configurable_fields/alternatives |
| 16 | Output parsers | C | 05/01 table, Pydantic/list cells, streaming JSON cell |
| 17 | with_structured_output methods, include_raw | C | 05/02 "The three methods", simulated cell, exercises |
| 18 | Parse failures and repair | C | 05/03 failure modes, re-ask cell, retry+fallback exercise |
| 19 | @tool, schemas, Annotated | C | 06/01 schema cell, validation cell, exercises temptool, schemaof |
| 20 | bind_tools, loop, ToolMessage | C | 06/02 protocol, hand loop cell, exercises runtools, maxsteps |
| 21 | Loaders and Document | C | 07/01 "Document", "Loaders" (load vs lazy_load) |
| 22 | Text splitters | C | 07/01 algorithm, split cell (hand-checked), chunk sizing table, exercises |
| 23 | Embeddings and vector stores | C | 07/02 embed_documents vs embed_query, store API, store choice table |
| 24 | Retrievers, MMR, threshold, filter | C | 07/03 MMR formula and cell, advanced patterns table, RRF exercise |
| 25 | RAG with citations | C | 07/04 canonical chain, failure table, exercises; 13/04 walkthrough |
| 26 | create_agent | C | 08/01 API, graph diagram, simulated cells, structured response, threads exercise; context_schema now in 08/05 |
| 27 | Memory and history | C | 08/04 layers table, RunnableWithMessageHistory cell, 1.x way, exercises |
| 28 | Streaming, astream_events | C | 09/01 three levels, chunk merge, events cell (simplification stated) |
| 29 | Async, batch, max_concurrency | C | 09/02 abatch peak-concurrency cell, batch exercise |
| 30 | LangSmith tracing basics | C | 10/01 data model, enabling, @traceable, run tree cells |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Middleware hooks | C | 08/02 hook table, decorator and class fences, ordering, onion cell, exercises switch, audit |
| 2 | Summarization, HITL, PII, limits | C | 08/03 built-ins fence (params verified), summarization cell, HITL prose (fixed, see below), PII cell, limits; 08/05 multi-call section |
| 3 | ToolStrategy vs ProviderStrategy | C | 05/02 "In agents: response_format" (JSON-schema dict must be wrapped, verified), 08/01 structured responses |
| 4 | Tool errors, security, injection | C | 06/03 handle_tool_error cell, recovery agent cell, security table, allow-list exercise |
| 5 | Rate limits | C | 09/02 token bucket explanation, virtual-clock cell, bucket exercise (hand-checked) |
| 6 | Caching | C | 09/03 three kinds, cache-key cell, when not to cache, provider prompt caching |
| 7 | Retries, fallbacks, taxonomy | C | 09/04 taxonomy, retry-inside/fallback-outside cell and trace, middleware fence (params verified in source) |
| 8 | Callbacks | C | 09/05 handler methods, attach-where table, propagation cells, exercises |
| 9 | Run trees, @traceable | C | 10/01 cells including the missing-config pitfall |
| 10 | Datasets, evaluators, experiments | C | 10/02 evaluator kinds table, experiment cell, compare and judge exercises, strategy list |
| 11 | Prompt hub, online eval, monitoring | C | 10/03 push/pull fence, feedback, online evaluators, exercises |
| 12 | Debugging from traces | C | 10/04 method, symptom table, incident cell (prose claim hand-checked), exercises |
| 13 | Deployment, LangServe legacy, LangSmith Deployment | C | 11/01 options table (rename verified), langgraph.json, CLI, SDK, thread-model cell |
| 14 | Testing | C | 11/02 pyramid, GenericFakeChatModel fence, test-suite cell, exercises |
| 15 | When not to use LangChain | C | 12/01 criticism, raw SDK vs LangChain, decision exercise |
| 16 | Comparisons | C | 12/02 core abstraction and concept map tables, exercise |
| 17 | Migrating legacy chains | C | 12/03 map, before/after, legacy miniature, migration plan, exercises |
| 18 | MCP tools (added) | C | 08/05 "MCP: tools from another process": protocol, both real APIs, risks, JSON-RPC miniature cell |
| 19 | Runtime context (added) | C | 08/05 "Three kinds of data", real fence, simulated cell, exercise ctxtenant |
| 20 | Multi-call HITL semantics (added) | C | 08/03 HITL prose; 08/05 "HITL when one turn proposes several tool calls", cell, exercise hitlorder |

### Top 20 questions
All 20 graded C from 13/01 (each answer has mechanism, follow-up and trap), backed by the topic lessons: Q1-2 01/01; Q3 01/02, 04/01; Q4 04/02 and the 13/01 proof cell; Q5 09/01; Q6 05/01-05/03; Q7 06/02; Q8 08/01; Q9 08/02; Q10 08/04; Q11 07/01-07/04, 13/04; Q12 07/03; Q13 09/02, 09/04; Q14 10/01-10/03; Q15 10/02; Q16 10/04; Q17 11/02; Q18 12/01; Q19 12/02; Q20 12/03.

### Hands-on
| # | Task | Grade | Evidence |
|---|---|---|---|
| 1 | Runnable with `|` from scratch | C | 01/02 exercises safebatch, ror |
| 2 | prompt / model / parser chain | C | 04/01 exercise titlechain |
| 3 | Parallel fan-out and assign | C | 04/02 exercises fanout, assign2 |
| 4 | Router chain | C | 04/03 exercise langroute |
| 5 | Structured extraction | C | 05/02 exercises contact, badenum |
| 6 | Typed tool | C | 06/01 exercise temptool |
| 7 | Tool-calling loop | C | 06/02 exercises runtools, maxsteps |
| 8 | Chunk with overlap | C | 07/01 exercises chunks, windows |
| 9 | RAG with citations | C | 07/04 exercises cites, ragcheck |
| 10 | Agent with custom middleware | C | 08/02 exercises switch, audit |
| 11 | Approve/edit a tool call | C | 08/03 exercise hitledit |
| 12 | Retry + fallback | C | 05/03 retryfb, 09/04 noretry |
| 13 | Evaluate on a dataset | C | 10/02 exercises compare, judge |
| 14 | Failing step in a trace | C | 10/04 exercise firsterr |
| 15 | Unit test with fake model | C | 11/02 exercises ragtest, fbtest |
| 16 | Migrate LLMChain + memory | C | 12/03 exercises llmchain, memmigrate |
| 17 | Tenant id via ToolRuntime (added) | C | 08/05 exercise ctxtenant |
| 18 | Ordered multi-call HITL decisions (added) | C | 08/05 exercise hitlorder |
| 19 | MCP tools via JSON-RPC (added) | C | 08/05 MCP run cell |

## Fact corrections

1. **PIIMiddleware mask format** (08/03 exercise `mask`, its expect, and minilc). The simulation masked an email as `*******p.io` and the lesson said the real format "may differ". Real `_apply_mask_strategy` (langchain v1 `agents/middleware/_redaction.py`) keeps the local part and TLD: `bob@****.io`; credit cards `****-****-****-1234`, IPv4 `*.*.*.42`, URLs `[MASKED_URL]`, otherwise `****` + last 4. Fixed minilc, the expect (`mail bob@****.io`) and the note.
2. **PII `hash` strategy** in minilc fell through to redact. It now produces the real `<email_hash:` + first 8 hex chars of SHA-256 + `>`.
3. **HITL interrupt semantics** in minilc: `action_requests` listed *every* tool call of the turn and decisions were zipped against all of them. Real HITL only reviews tools configured in `interrupt_on`, needs one decision per action request in order (else `ValueError`), and runs unreviewed calls. Fixed minilc (edit decisions can also rename the tool, as `edited_action.name` allows). 08/03 prose now states the payload (`action_requests` with name/args/description, `review_configs` with `allowed_decisions`), the `version="v2"` `result.interrupts` form, per-model-turn batching, and `interrupt_mode="per_call"`.
4. **`with_structured_output(include_raw=True)`** in minilc raised on parse errors. Real returns `{"raw", "parsed": None, "parsing_error": exc}`. Fixed (05/02's Q&A already described the real behaviour).
5. **`with_retry` tags** in minilc tagged attempt 1 too; real `RunnableRetry` adds `retry:attempt:N` only for N > 1. Fixed (no lesson output depended on it).
6. 01/01: minilc size updated to "about 1,300 lines".

Verified as correct (no change): `Command(resume={"decisions": [...]})` with approve / edit (`edited_action` name+args) / reject (`message`); `@before_model`, `@after_model`, `@wrap_model_call`, `@wrap_tool_call`, `@dynamic_prompt` decorators importable from `langchain.agents.middleware`; `SummarizationMiddleware(model, trigger=("tokens", 4000), keep=("messages", 20))` and the `fraction` trigger; `ModelCallLimitMiddleware(run_limit, thread_limit, exit_behavior="end")`; `ToolCallLimitMiddleware(tool_name=..., run_limit=...)`; `ModelRetryMiddleware(max_retries, backoff_factor, initial_delay)`; `ToolRetryMiddleware(max_retries, on_failure="continue")`; `ToolErrorMiddleware`, `LLMToolSelectorMiddleware`, `ContextEditingMiddleware`, `TodoListMiddleware` all exported; a JSON-schema dict as `response_format` must be wrapped in ToolStrategy/ProviderStrategy; LangGraph Platform renamed **LangSmith Deployment** (and Studio to LangSmith Studio), October 2025, per the LangChain changelog.

`requirements.txt` pins all match PyPI on 2026-10-27: langchain 1.4.7, langchain-core 1.7.0, langchain-text-splitters 1.1.3, langchain-community 0.4.2, langgraph 1.2.18, langsmith 0.14.12, langchain-openai 1.7.3, langchain-anthropic 1.7.6, langchain-ollama 1.1.0. Added a comment for the MCP extra (`langchain[mcp]`) and the legacy `langchain-mcp-adapters==0.3.2`.

### minilc vs real Runnable semantics (reviewed)
Faithful: `|` coercion (dict to RunnableParallel, callable to RunnableLambda, `__ror__`), sequence flattening and `seq:step:N` tags, a lambda returning a Runnable is invoked, RunnableBranch, `with_fallbacks` raising the first error, `with_retry(stop_after_attempt=3)` default, default `transform` buffering vs generator functions streaming, `batch(return_exceptions=True)`, `abatch` bounded by `max_concurrency`, config propagation to children, callbacks on error bubbling through parents, InMemoryRateLimiter starting with an empty bucket. Simplifications already stated in lessons: sequential `batch`/RunnableParallel (no thread pool), replayed `astream_events`, explicit config passing instead of contextvars, dataclasses instead of Pydantic, virtual clock instead of sleeping.

### Expected outputs checked by hand (from real-system behaviour)
cost (02/03), usage (02/01: 2+4, 7+3), trim_last budgets 100/20/12 (02/03 run cell), chunks and the 07/01 split cell (recursive splitter with keep_separator and strip), windows (07/01), rrf (07/03), bucket (09/02), backoff (09/04), retryfb (05/03), noretry (09/04), compare (10/02), usagecb (09/05), treetokens (10/01), errcb (09/05), threads (08/01), mask (08/03, was wrong, fixed), hitledit (08/03), ctxtenant and hitlorder (08/05), and the 10/04 incident prose claim (both docs share two tokens with the query; the shorter one has the higher cosine).

### Example cells against prose
Every `run` cell in all 46 lessons was executed with `python -I -c` (setup prepended) and its output compared with the surrounding prose. No mismatches beyond item 1 above.

## Checklist additions
S18 MCP tools, S19 runtime context / ToolRuntime / dynamic_prompt, S20 multi-call HITL semantics; H17-H19 hands-on tasks (see `audit/topics/langchain.md`, "Auditor additions"). New lesson: `content/langchain/08-agents/05-runtime-context-mcp-and-review.md` (3 run cells, 2 checked exercises, 5 interview Q&A). minilc gained `ToolRuntime`, `Runtime`, `InMemoryStore`, `dynamic_prompt`, `wrap_tool_call`, `create_agent(context_schema=, store=)` and `agent.invoke(..., context=)`; the embedded blob was regenerated identically in all 46 lessons.
