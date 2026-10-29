# Agents track audit (2026-10-27)

Independent audit under `audit-brief.md`. Python cells run in Pyodide 0.27 (browser) and system CPython (verifier); stdlib, numpy and scikit-learn only. I read all 45 lessons in full (prose, run cells, exercises, interview checks). I ran every `run` cell with `python -I -c` with the lesson's setup cell prepended and compared the output with what the prose says. Facts were checked against Anthropic API documentation (the bundled claude-api reference, cached 2026-10-06), the A2A 1.0 specification, the OpenTelemetry GenAI conventions repo and the OpenAI Agents SDK docs.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 27 (25 + 2 added) | 27 | 0 | 0 | 100% |
| Senior | 20 (17 + 3 added) | 20 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 23 (18 + 5 added) | 23 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 24 C / 1 P (12: taught `budget_tokens` as the current API; it is a 400 on Opus 4.7+) = 96.0% | 15 C / 2 P (4: computer-use tool version `computer_20250124` out of date; 6: A2A 0.3 wire format presented as current) = 88.2% | 19 / 1 P (Q7 relied on stale 04/03) = 95% | 18/18 = 100% | 45 lessons, 45 exercises, 45 passed, 0 failed, 0 structural, 0 run-cell warnings |
| 1, after checklist additions (before fill) | 27 items: 24 C / 3 P (12 as above; 26 structured output: validation cell only, forced-tool trick presented as the way; 27 MCP tool layer: one table row plus a naming note) = 88.9% | 20 items: 15 C / 4 P (4, 6, 19 streaming: one SSE bullet in 13/02, 20 thinking API: as core 12) / 1 M (18 Agent Skills: absent) = 75.0% | 19/20 = 95% | 18/23 = 78.3% (5 new tasks had no exercise) | |
| 2, after fill and re-grade | 27/27 = 100% | 20/20 = 100% | 20/20 = 100% | 23/23 = 100% | 45 lessons, 50 exercises, 50 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Two loop rounds (audit and fill, then re-grade of every changed item). One new expect block was wrong on the first verify run (`skills`: the word "for" in the task matched a trigger word); I fixed the data and re-verified. Nothing was short of Covered after round 2.

**Exercise depth.** The author had exactly one exercise per lesson. I added a second checked exercise to the five lessons whose coverage was thinnest (04/03, 03/03, 07/03, 10/03, 13/02). The other 40 lessons each have one exercise plus 1 to 3 run cells, which I judged enough for their scope.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Agent = LLM + tools + loop + memory; agents vs workflows | C | 01/01 "The one-line definition", workflow vs agent run cell |
| 2 | Autonomy spectrum | C | 01/01 "The spectrum of autonomy", exercise `levels` |
| 3 | When not to build an agent | C | 01/02 four costs, decision checklist, exercise `estimate` |
| 4 | Agent loop from scratch | C | 02/01 implementation with trace, exercise `loop` |
| 5 | Stop conditions | C | 02/02 table, guarded loop cell, exercise `final` |
| 6 | Anthropic vs OpenAI message formats | C | 02/03 both APIs, Responses API, converter cell, exercise `openai` |
| 7 | Tool schemas, validation | C | 03/01 schema generation and validator cells; strict tool use (corrected) |
| 8 | Parallel calls, is_error | C | 03/02 gather cell, error table, exercise `parallel` |
| 9 | tool_choice, ACI tool design | C | 03/03 table and gotchas (updated for the newest models), ACI rules, exercise `select` |
| 10 | System prompts | C | 04/01 sections, failure modes, exercise `lint` |
| 11 | ReAct and CoT | C | 04/02 text ReAct loop, comparison table, exercise `parse` |
| 12 | Extended thinking / reasoning models | C (was P) | 04/03 rewritten: adaptive thinking + effort, legacy budget mode, rules; exercises `thinking`, `routing` |
| 13 | Chaining and routing | C | 05/01 gate cell, router cell, exercise `router` |
| 14 | Sectioning and voting | C | 05/02 cells, exercise `vote` |
| 15 | Orchestrator-workers, evaluator-optimizer | C | 05/03 both cells, exercise `optimize` |
| 16 | Plan-and-execute, replanning | C | 06/01 DAG waves, replan cell, exercise `replan` |
| 17 | Reflection, Reflexion | C | 06/03 grounding section, test-oracle cell, exercise `reflexion` |
| 18 | Short-term memory, compaction | C | 07/01 strategies, tool-pair invariant cell, exercise `clear` (API names corrected) |
| 19 | Long-term memory types, vector memory | C | 07/02 table, numpy VectorMemory, exercise `recency` |
| 20 | Context engineering | C | 07/03 components, JIT vs preload, pack cell, exercise `handles` |
| 21 | Supervisor / hierarchical | C | 09/01 topologies, agents-as-tools cell, exercise `supervise` |
| 22 | Human-in-the-loop | C | 10/02 approval gate section, LangGraph interrupt, exercise `approval` |
| 23 | Prompt injection | C | 10/01 direct/indirect, gullible-model demo, defences table |
| 24 | Evaluation layers | C | 12/01 layers, trajectory modes, exercise `toolacc` |
| 25 | Frameworks | C | 13/01 seven frameworks with code, concept map, exercise `choose` |
| 26 | Structured final output (added) | C | 10/03 "Structured final output: constrain, validate, re-ask", exercise `reask`; 03/03 structured-output Q |
| 27 | MCP as the tool layer (added) | C | 03/03 "MCP as the agent's tool layer", SDK code, exercise `mcp` |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | ToT and LATS | C | 06/02 four components, LATS paragraph, beam cell, exercise `beam` |
| 2 | Agentic RAG | C | 08/01 CRAG/Self-RAG loop cell, exercise `grounded` |
| 3 | Coding agents | C | 08/02 toolset table, mini agent, sandboxes, exercise `edit` |
| 4 | Computer-use / browser agents | C (was P) | 08/03 loop, pixels vs a11y tree, ref agent cell, exercise `risky`; tool versions corrected |
| 5 | Handoffs, swarm, debate | C | 09/02 handoff cell, debate cell, exercise `pingpong` |
| 6 | A2A vs MCP, failure modes | C (was P) | 09/03 updated to A2A 1.0 (methods, enums, parts) with the 0.3 forms; MAST table; exercise `a2a` |
| 7 | Lethal trifecta, least privilege, sandboxing | C | 10/01 trifecta and exercise; 10/02 policy cell, sandbox notes |
| 8 | Guardrails, output validation | C | 10/03 four boundaries, SDK tripwire code, exercise `guard` |
| 9 | Retries, idempotency, budgets | C | 11/01 backoff cell, idempotency section, exercise `idem` |
| 10 | Durable execution | C | 11/02 checkpoint cell, LangGraph/Temporal code, exercise `journal` |
| 11 | Observability, OTel GenAI | C | 11/03 attribute table (CLIENT vs INTERNAL note added), tracer cell, exercise `trace` |
| 12 | Cost and latency | C | 11/04 levers, caching arithmetic (multipliers corrected), cascade, exercise `cache` |
| 13 | LLM judge, pass^k, benchmarks | C | 12/02 biases, fair-compare cell, benchmarks table, exercise `passk` |
| 14 | Eval harness | C | 12/03 harness cell, gate exercise, tooling |
| 15 | Deploying agents | C | 13/02 reference architecture, lease queue, exercise `heartbeat` |
| 16 | Architecture design | C | 13/03 method, risk tiers, exercise `control` |
| 17 | Capstone | C | 14/01 and 14/02 full agent, critic, eval suite, exercises `report`, `faithful` |
| 18 | Agent Skills / progressive disclosure (added) | C | 07/03 "Progressive disclosure: Agent Skills", exercise `skills` |
| 19 | Streaming events to clients (added) | C | 13/02 "Streaming agent events and resuming a stream", exercise `stream` |
| 20 | Current Claude thinking API (added) | C | 04/03 adaptive section, exercise `routing` |

### Top-20 questions
All 20 are answered in 15/01 with a follow-up and a lesson pointer. I checked each answer against the lesson it points to. Q7 now points at the corrected 04/03; Q20 is covered by 15/03's full design, where I corrected the caching arithmetic. 20/20 Covered.

### Hands-on
Tasks 1 to 18 each map to the exercise or run cell named in the checklist (02/01 `loop`, 03/01 `dispatch`, 03/02 `parallel`, 04/02 `parse`, 05/01-03 `router` / `vote` / `optimize`, 06/01 `replan`, 06/02 `beam`, 06/03 `reflexion`, 07/01 `clear` + compaction cell, 07/02 `recency` + vector cell, 09/01-02 `supervise` / `pingpong`, 10/01-02 `trifecta` / `approval`, 11/01 `idem`, 11/02 `journal`, 11/03 tracer + `trace`, 12/01 + 12/03 `toolacc` / `gate` / `passk`, 14/01-02, 15/03 `fixloop` + wrong-tool cell). Tasks 19 to 23 were added: `mcp`, `skills`, `reask`, `stream`, `routing`. 23/23.

## Fact corrections made

1. **Model ids.** `claude-sonnet-4-5` became `claude-opus-5-5` in 01/03, 02/03, 04/03, 11/03 (the run cell's span name too) and 13/01 (`anthropic:claude-opus-5-5`).
2. **04/03 extended thinking.** The lesson taught `thinking={"type": "enabled", "budget_tokens": N}` as the API. Current models use adaptive thinking plus `output_config.effort`; `budget_tokens` is deprecated on Opus/Sonnet 4.6 and a 400 on Opus 4.7 and later. The interleaved-thinking beta header is needed only for the legacy budget mode, and adaptive thinking turns interleaving on automatically. The default `display` is `"omitted"` on the newest models; the old rule "Claude 4 returns summarised thinking" was replaced. The lesson now also covers append-only history for thinking blocks, and the existing exercise is relabelled as legacy mode.
3. **Forced tool_choice.** `any` / `tool` returns a 400 on Claude Opus 5.5, Sonnet 5.5 and Fable 5.1. This is now noted in 03/03 (the gotchas and the structured-JSON Q&A, which now leads with structured outputs, `output_config.format`), 02/02 (the final-answer Q&A), 04/03 and the 15/02 drill rows 6, 7 and 10.
4. **03/01 strict tool use.** Was "check current docs". It is now stated precisely: GA with no beta header, a top-level `strict: true` on the tool definition (not on tool_choice), and it requires `additionalProperties: false` and `required`. An example was added.
5. **07/01.** The context window was given as "200K for many Claude models"; it is 1M on current models and 200K on Haiku 4.5 and older. The vague "context editing and memory tool as beta features" now names the actual features: compaction beta `compact-2026-01-12`, context editing beta `context-management-2025-06-27` / `clear_tool_uses_20250919`, and the memory tool `memory_20250818` (not beta).
6. **08/03 computer use.** `computer_20250124` was out of date. Current models use the GA `computer_toolset_20260801`, and `computer_20251124` (beta `computer-use-2025-11-24`) is the earlier version. OpenAI's tool is now described as the Responses `computer` tool, with `computer_use_preview` marked legacy (from a secondary source dated 2026-05; flagged as "check the docs").
7. **09/03 A2A.** Methods (`message/send`, `tasks/get`) and `kind` on parts are the 0.3 forms. A2A 1.0 uses PascalCase methods (`SendMessage`, `GetTask`, `ListTasks`, `CancelTask`, `SubscribeToTask`, ...), `TASK_STATE_*` and `ROLE_USER` / `ROLE_AGENT` enum strings, and parts without a `kind` discriminator. The run cell now shows the 1.0 request alongside the 0.3 one. The agent card path `/.well-known/agent-card.json` was confirmed.
8. **11/03 OTel.** The GenAI conventions moved to `open-telemetry/semantic-conventions-genai` and are still in Development status. Added that an in-process `invoke_agent` span is INTERNAL (only `gen_ai.operation.name` required), while a remote agent span is CLIENT and also requires `gen_ai.provider.name`. The attribute names in the lesson are correct.
9. **11/04 and 15/02 #38, prompt caching.** The minimum cacheable prefix was "1024 tokens for many models"; it is model-dependent, 512 to 4096. Cache reads are about 0.1x on most models but 0.05x on Opus 5.5 and 0.025x on Fable 5.1. Writes are 1.25x (5-minute TTL) or 2x (1 hour); these were already right.
10. **15/03 "roughly 70%".** The claim was checked: it is a ratio, independent of the absolute price. 0.2 + 0.8 × 0.1 = 0.28, about a 72% saving (about 76% at Opus 5.5's 0.05x reads), slightly less once the amortised cache writes are paid. The arithmetic and an illustrative dollar figure ($2,400 vs about $670 per day at $2/MTok) are now in the text.
11. **12/02.** "pass@3 near 99%, pass^3 near 30%" for 70% per-trial success was wrong for the population values. Corrected to 1 - 0.3^3 ≈ 97% and 0.7^3 ≈ 34%, with a note that the exercise's finite-sample estimators give 0.9917 and 0.2917.
12. **05/02.** Added that current Claude models reject `temperature` / `top_p` / `top_k` (a 400 from 2026-10-21), which matters for the voting and self-consistency advice.
13. **13/02.** "Anthropic's managed agent offerings" now names Claude Managed Agents.

Verified as correct and left alone: the OpenAI Agents SDK names (`Agent`, `Runner.run` / `run_sync`, `function_tool`, `as_tool`, handoffs, `input_guardrail`, `InputGuardrailTripwireTriggered`, `MaxTurnsExceeded`, `SQLiteSession`); the Claude Agent SDK names (`query`, `ClaudeSDKClient`, `ClaudeAgentOptions`, `@tool`, `create_sdk_mcp_server`, `AgentDefinition`, `mcp__server__tool`, `can_use_tool`, permission modes); the Anthropic tool runner (`client.beta.messages.tool_runner`, `@beta_tool`); LangGraph `interrupt()` / `Command(resume=...)` / `__interrupt__` / `GraphRecursionError`; SDK retry defaults (2 retries on 408/409/429/5xx); SWE-bench Verified = 500 tasks; the extended-thinking tool_choice rule (`auto` / `none`).

Not verified against a primary source: the OpenAI Agents SDK default `max_turns` of 10 (02/02). The docs page does not state it, and I left the claim in place.

## Expected outputs checked by hand (from the behaviour, not the author's solution)

`levels`, `estimate` (63000), `loop`, `final`, `openai` (sorted-keys JSON string), `dispatch`, `parallel` (the 40-character truncation boundary), `select`, `vote` (tie and threshold rules), `thinking`, `beam` (expansion counts 9 / 30 / 9), `recency` (0.0563 / 0.8116 / 0.1954), `clear` (65 → 43 tokens), `cache` (74.8 / -23.8 / 33.5), `passk`, `gate`, `toolacc`, `heartbeat`, `replan`, `reflexion`, `idem`, and the new `routing`, `mcp`, `skills`, `reask`, `stream`. No author expect block encoded wrong behaviour. My own first `skills` expect was wrong, and the verifier caught it.

## Example cells vs prose

All run cells in all 45 lessons were executed and compared with the surrounding claims: the trace numbers in 02/01, guard turns in 02/02, latency sums in 03/02, the beam path in 06/02, the compaction result in 07/01, the RAG retry in 08/01, the coding-agent ambiguity error in 08/02, the stale-ref error in 08/03, the span timings in 11/03, the cached-vs-uncached costs in 11/04, the v1/v2 flakiness in 12/03, the lease fencing in 13/02, and the capstone "three tool calls instead of six" and "+25 points for 4 more tool calls (about 30%)". All matched. The only prose-vs-numbers mismatch was the 12/02 pass@k/pass^k claim, which is fixed above.

## Checklist additions

These are recorded in `audit/topics/agents.md` under "Auditor additions": core 26 (structured final output) and 27 (MCP as the tool layer); senior 18 (Agent Skills / progressive disclosure), 19 (streaming events with resume) and 20 (the current Claude thinking API); hands-on 19 to 23 (`mcp`, `skills`, `reask`, `stream`, `routing`).

## Outside my scope (for the coordinator)

`workbench/ai-lab/agents/research_agent_anthropic.py` reads the model id from `ANTHROPIC_MODEL`. I did not inspect whether it uses `budget_tokens` or forced `tool_choice`, which would fail on current models. Worth a check.


## Follow-up fact checks (2026-10-29)
- 02-agent-loop/02-stop-conditions.md: OpenAI Agents SDK default `max_turns` = 10. Confirmed: `DEFAULT_MAX_TURNS = 10` in src/agents/run_config.py, used as the default in `Runner.run`/`run_sync`/`run_streamed`. No change. Source: https://github.com/openai/openai-agents-python/blob/main/src/agents/run_config.py
