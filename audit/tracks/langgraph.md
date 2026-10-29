# LangGraph track audit

Auditor: independent audit-and-fill loop, 2026-10-27. Track: `content/langgraph/` (12 modules, 42 lessons after the
audit, 48 checked exercises). Checklist: `audit/topics/langgraph.md` (author's list + "Auditor additions").

Final verify: `npm run verify:content -- langgraph --run-cells` gives
`42 lessons, 48 exercises, 48 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Score table

| Category | Items | Round 1 (author checklist + additions) | Round 2 (after fill) |
|---|---|---|---|
| Core | 28 | 27 Covered, 1 Partial (C28), 0 Missing: 96.4% | 28/28 Covered: **100%** |
| Senior | 27 | 22 Covered, 0 Partial, 5 Missing (S23-S27): 81.5% | 27/27 Covered: **100%** |
| Top-20 questions | 20 | 20 Covered: 100% | 20/20: **100%** |
| Hands-on | 32 | 28 Covered, 4 Missing (H29-H32): 87.5% | 32/32 with a checked exercise or run cell: **100%** |

Loop rounds: 2 (audit, fill, re-audit; the re-grade of the changed items found nothing short of Covered).

## Per-item grades (evidence = lesson file and section, passage read in full)

Paths are `content/langgraph/<module>/<lesson>.md`.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Why graphs vs chains/loops; when not | Covered | 01-orientation/01-why-graphs: "Three shapes", "What LangGraph adds", "When not to use" |
| 2 | LangGraph vs LangChain 1.x vs LangSmith; renames | Covered | 01/01 "Where it sits"; 11-production/01 "Names" |
| 3 | StateGraph, START/END, add_node/edge/sequence, compile, invoke | Covered | 01/02 "The vocabulary", run cells, Interview check |
| 4 | TypedDict/dataclass/Pydantic | Covered | 02-state/01 table + "Key facts about Pydantic state" |
| 5 | LastValue vs BinaryOperatorAggregate; InvalidUpdateError | Covered | 02/02 channel table + run cell (real error text) |
| 6 | Reducers, input through reducers, Overwrite | Covered | 02/02 "The initial value...", "Clearing a reducer key" |
| 7 | add_messages, RemoveMessage, REMOVE_ALL_MESSAGES, MessagesState | Covered | 02/03 numbered rules + run cells |
| 8 | Partial updates, no mutation | Covered | 01/02 "Why partial updates?"; Q&A on in-place mutation |
| 9 | Input/output/private schemas | Covered | 02/04 "How it works" + run cell |
| 10 | Node signatures, Runtime/context, returns, async | Covered | 03-nodes-and-edges/01 return table, Runtime section |
| 11 | Conditional edges, path maps, Literal, fan-out | Covered | 03/02 "Conditional edges" |
| 12 | Command; static-edge gotcha | Covered | 03/02 comparison table, gotcha exercise |
| 13 | Cycles, recursion_limit 1000, GraphRecursionError, RemainingSteps | Covered | 03/03 "The recursion limit", "RemainingSteps" |
| 14 | Pregel super-steps | Covered | 04-execution-model/01 "One super-step, precisely" |
| 15 | Parallel branches, waiting edges, defer, max_concurrency | Covered | 04/02 "Fan-out and fan-in", "Parallelism in real LangGraph" |
| 16 | Send / Send from Command | Covered | 04/03 |
| 17 | Checkpointers + StateSnapshot | Covered | 05-persistence/01 saver table, StateSnapshot table |
| 18 | Threads, thread-id design, delete_thread | Covered | 05/02 |
| 19 | History, update_state(as_node), replay, fork | Covered | 05/03 "Three operations", "as_node decides" |
| 20 | interrupt / resume / re-execution / parallel | Covered | 07-human-in-the-loop/01 "The rules that follow" |
| 21 | Approve/edit/reject; HumanInTheLoopMiddleware | Covered | 07/02 (payload now verified, see corrections) |
| 22 | Static breakpoints, resume None, edit while paused | Covered | 07/03 (re-fire rule added) |
| 23 | Stream modes, writer, subgraphs, v2 | Covered | 08-streaming-and-errors/01 table + v1/v2 note |
| 24 | Short vs long-term memory; Store API | Covered | 06-memory/01 |
| 25 | Subgraphs, Command.PARENT | Covered | 09-composition/01 |
| 26 | create_agent vs create_react_agent, ToolNode, tools_condition | Covered | 10-agents/02 landscape table |
| 27 | ReAct by hand, parallel tool calls | Covered | 10/01 |
| C28 | Graph visualization | Partial -> Covered | 01/02 new block after the first run cell (get_graph, draw_mermaid, xray, Literal rationale) |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | State design rules | Covered | 02/05 "The rules senior engineers apply"; 12/04 checklist |
| 2 | Schema evolution | Covered | 02/05 "Evolving the schema" table |
| 3 | Serialization, EncryptedSerializer | Covered | 02/05 "What gets serialized"; 05/01 "Serialization and security" |
| 4 | Router sees own writes | Covered | 04/01 "Conditional edges read the node's own view" + run cell |
| 5 | Pending writes | Covered | 04/01 consequences; 05/04 run cell |
| 6 | Durability modes, determinism, @task | Covered | 05/04 |
| 7 | Memory types, LangMem, poisoning | Covered | 06/02 |
| 8 | Context management incl. SummarizationMiddleware | Covered | 06/03 (parameters now verified) |
| 9 | Errors, RetryPolicy defaults, handle_tool_errors | Covered | 08/02 (defaults added) |
| 10 | CachePolicy | Covered | 08/02 "Node caching" |
| 11 | Subgraph persistence and interrupts | Covered | 09/01 "Persistence, interrupts and streaming" |
| 12 | Functional API | Covered | 09/02 |
| 13 | Injected tool args, tools returning Command | Covered | 10/02 "ToolNode details" |
| 14 | Supervisor, langgraph-supervisor | Covered | 10/03 (arguments and README recommendation added) |
| 15 | Swarm, hierarchical, network | Covered | 10/04 |
| 16 | Deployment, CLI, Agent Server | Covered | 11/01 |
| 17 | Double-texting | Covered | 05/02, 11/01 table + run cell |
| 18 | Testing | Covered | 11/02 |
| 19 | Observability | Covered | 11/03 |
| 20 | Performance and cost | Covered | 11/04 |
| 21 | Framework comparison | Covered | 11/05 |
| 22 | Security | Covered | 06/01 common mistakes, 10/02 injected args, 12/03 edge-case table |
| S23 | Agentic/corrective RAG | Missing -> Covered | 10-agents/05 "Agentic RAG" + run cell + ragroute |
| S24 | Plan-and-execute | Missing -> Covered | 10/05 "Plan-and-execute" + run cell (plan edited at interrupt_after) |
| S25 | MCP tools | Missing -> Covered | 10/05 "MCP tools in a graph" + JSON-RPC run cell + mcpadapt |
| S26 | Agent Server custom auth | Missing -> Covered | 11/01 "Authentication and authorization" + run cell + Q&A |
| S27 | Deep Agents | Missing -> Covered | 10/05 "Deep Agents: a harness on top" + Q&A |

### Top 20
All 20 are answered in 12-interview-prep/01 with a follow-up, and each has a full lesson (column "Lesson" in the
checklist). Graded Covered after reading both the short answer and the backing lesson.

### Hands-on
Tasks 1-28: each listed exercise/run cell exists and passes (verified by the run). New: H29 `ragroute` + RAG run
cell, H30 plan-and-execute run cell, H31 `mcpadapt` + MCP run cell (10/05), H32 auth owner-filter run cell (11/01).

## Fact-check and simulation-semantics review

minigraph (`workbench/ai-lab/langgraph/minigraph.py`) was checked against the LangGraph 1.x docs and known runtime
behaviour: super-step barrier and snapshot isolation, LastValue `InvalidUpdateError` text, reducer initial values,
input through reducers, `Overwrite`, interrupt re-run rule with ordered resume values and id-keyed parallel resume,
pending writes, checkpoint numbering (input at step -1, then 0, 1, ...; matches the checkpointers doc example of 4
checkpoints for a 2-node graph), `source` values, recursion limit 1000 (docs: "Starting in version 1.0.6"), stream
default `updates` for `stream`, and resume-past-breakpoint behaviour. No semantic bug found, so minigraph was not
changed and the embedded blobs did not need regenerating (all 42 setup cells were confirmed byte-identical to the
readable source).

Corrections and additions made:
1. 07/02: replaced the "check the payload yourself" hedge with the verified HumanInTheLoopMiddleware resume format:
   `{"decisions": [...]}` with `approve`, `edit` (`edited_action: {name, args}`), `reject` (optional `message`) and
   `respond`; `interrupt_on` keys `allowed_decisions`, `description`, `when` (langchain 1.3.3+); `interrupt_mode="per_call"`
   (1.4.6+) resumed by interrupt id.
2. 06/03: replaced the SummarizationMiddleware hedge with the verified parameters (`model`, `trigger` with no default,
   `keep` default `("messages", 20)`, `token_counter`, `summary_prompt`, `trim_tokens_to_summarize` 4000; deprecated
   `max_tokens_before_summary` / `messages_to_keep`).
3. 07/03: answered the flagged question: static breakpoints do **not** re-fire on the resumed step after
   `update_state` (on resume the loop marks all channel versions as seen by the interrupt check).
4. 08/01: added the v1/v2 difference for interrupts (`__interrupt__` key vs the `interrupts` field of v2 parts).
5. 08/02: stated minigraph's `retry_on=Exception` simplification and the real `RetryPolicy()` defaults
   (3 attempts, 0.5 s initial, x2 backoff, 128 s max, jitter, `default_retry_on`).
6. 10/03: verified `create_supervisor` arguments (`output_mode`, `supervisor_name`, `add_handoff_messages`,
   `handoff_tool_prefix`, `tools`) and added the README's recommendation of the tool-calling supervisor for new code.
   Swarm arguments (`create_swarm(..., default_active_agent=)`, `create_handoff_tool(agent_name=, description=)`)
   confirmed correct.
7. workbench/ai-lab/langgraph/07_multi_agent.py: workers now built with `langchain.agents.create_agent(...,
   system_prompt=)` as in the current supervisor/swarm READMEs (was deprecated `create_react_agent` with a comment
   claiming it was still the documented input).
8. requirements.txt pins all confirmed current on PyPI (2026-10-27): langgraph 1.2.18, langgraph-checkpoint 4.3.1,
   -sqlite 3.1.2, -postgres 3.2.0, langgraph-prebuilt 1.1.1, langchain 1.4.7, langchain-core 1.7.0,
   langchain-anthropic 1.7.6, langgraph-supervisor 0.0.31, langgraph-swarm 0.1.0. No change needed.

### Expected outputs checked by hand (from real-LangGraph semantics, not from running the solution)
`02/02 tally` ({'ann': 2, 'bob': 1}), `02/02 predict` (duplicate list), `04/01 trace` (x in steps 2 and 3),
`04/02 join` (approve, decide once), `05/01 snap` (5+1=6, +6=12, 4 checkpoints), `05/03 undo` (fork as inc routes to
END: next (), n=10, 3 calls), `05/04 durable` (a,b once, c 3 attempts, 2 failures), `12/02 hist` (4+4=8 checkpoints),
`03/03 retry` (2 True), `03/02 gotcha` (Command goto adds to the static edge), `07/03 edit_resume`, `12/04 delta`
(and the 0,1,3,7 trace in case 3), plus the new `ragroute` and `mcpadapt`. All correct; none changed.

### Example cells against prose
Every run cell in all 42 lessons was executed with `python -I -c` (setup prepended) and its output compared with the
surrounding prose (step numbers, re-execution prints, checkpoint counts, history order, routing, costs). No mismatch
was found in the author's cells; the new cells (10/05 x3, 11/01 auth) were written and checked the same way.

## Checklist additions
C28, S23-S27, H29-H32 (see `audit/topics/langgraph.md`, "Auditor additions").

## Not reached / caveats
Nothing below 100%. Remaining honest limits, already stated in the lessons: minigraph does not model
`durability=` modes, `defer=True`, `subgraphs=True` streaming, checkpoint namespaces or async; those are taught in
static fences. `langchain.mcp` is marked beta in the LangChain docs, and the auth `langgraph_auth_user` config key is
from the Agent Server docs as of this date.


## Follow-up fact checks (2026-10-29)
- 08-streaming-and-errors/02-errors-retries-caching.md: `RetryPolicy()` defaults (initial_interval=0.5, backoff_factor=2.0, max_interval=128.0, max_attempts=3, jitter=True, retry_on=default_retry_on). Confirmed against the NamedTuple in libs/langgraph/langgraph/types.py. No change. Source: https://github.com/langchain-ai/langgraph/blob/main/libs/langgraph/langgraph/types.py
