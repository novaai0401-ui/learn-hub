# MCP track audit (2026-10-27)

Independent auditor pass under `audit-brief.md`. Priority was checking the author's large claims against primary sources: the modelcontextprotocol.io spec and changelogs, the extension pages, the PyPI/npm registries, and the published packages themselves. I downloaded the `mcp` 2.3.0 wheel and the `@modelcontextprotocol/server` 2.4.0 tarball, installed `mcp[cli]==2.3.0` in a scratch venv and ran `workbench/ai-lab/mcp/client.py` against `server.py`; both worked.

## Final scores

| Area | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 26 (25 + 1 added) | 26 | 0 | 0 | 100% |
| Senior | 19 (17 + 2 added) | 19 | 0 | 0 | 100% |
| Top-20 | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 15 (14 + 1 added) | 15 | 0 | 0 | 100% |

### Round history
| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list | 25/25 | 17/17, but two passages were not accurate: 05/03 gave the wrong `subscriptions/listen` shape, and 13/03 described the Claude connector only vaguely | 20/20 | 14/14 | 49 lessons, 64 exercises, 64 passed, 0 failed, 0 structural, 0 warnings |
| 1, after additions | 25/26 (A1 Missing) = 96.2% | 17/19 (A2 Missing; senior 15 and 16 had to be fixed for accuracy) = 89.5% | 100% | 14/15 (A4 Missing) = 93.3% | |
| 2, after fill and re-grade | 26/26 | 19/19 | 20/20 | 15/15 | 49 lessons, 65 exercises, 65 passed, 0 failed, 0 structural problems, 0 run-cell warnings |
| 3, full read of all 49 lessons | 26/26 (core 8, 18 and 19 needed fix 5 first) | 19/19 (senior 3 needed fixes 6-7) | 20/20 (Q14 extended) | 15/15 | 49 lessons, 65 exercises, 65 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

## Primary-source verification of the author's big claims
| Claim | Verdict | Source |
|---|---|---|
| 2026-07-28 is the current revision and is stateless: no initialize/initialized, no Mcp-Session-Id, per-request `_meta` keys (protocolVersion, clientCapabilities, clientInfo, serverInfo in results) | Confirmed | spec/2026-07-28/changelog, versioning |
| `server/discover` (MUST implement), `supportedVersions`, ttlMs/cacheScope | Confirmed | spec/2026-07-28/server/discover |
| UnsupportedProtocolVersionError -32022 with `data.supported`/`requested`; -32020 HeaderMismatch, -32021 MissingRequiredClientCapability | Confirmed | changelog minor change 12; versioning |
| MRTR (`resultType: "input_required"`, `inputRequests`/`inputResponses`, `requestState`), `resultType` required | Confirmed | changelog major 7–8 |
| `subscriptions/listen` replaces the GET stream and resources/subscribe | Confirmed; **the request/ack shape was wrong and has been fixed** (see below) | spec/2026-07-28/basic/patterns/subscriptions |
| Removal of ping, logging/setLevel, roots/list_changed; per-request logLevel | Confirmed | changelog major 5 |
| Deprecation of Roots, Sampling, Logging (SEP-2577), DCR in favour of CIMD, HTTP+SSE reclassified | Confirmed | changelog Deprecated 1–4 |
| No SSE resumability (Last-Event-ID); resource-not-found -32002 → -32602; Mcp-Method/Mcp-Name, x-mcp-header | Confirmed | changelog |
| Tasks moved to the `io.modelcontextprotocol/tasks` extension, with tasks/get, tasks/update, no tasks/list | Confirmed; the lesson now gives the real shape (see below) | extensions/tasks/overview |
| 2025-11-25 contents (OIDC discovery, icons, incremental scope, tool names, URL elicitation, enum schemas, sampling tools/toolChoice, CIMD, experimental tasks, SEP-1303, JSON Schema 2020-12, 403 Origin, SSE polling) | Confirmed, item by item | spec/2025-11-25/changelog |
| Python `mcp` 2.3.0 (released 2026-10-02): FastMCP renamed `MCPServer` in `mcp.server.mcpserver`; `ToolError` in `mcp.server.mcpserver.exceptions`; `from mcp import Client`; snake_case attributes | Confirmed from the migration guide and the wheel itself. `Client` accepts a URL, `StdioServerParameters`, a Transport or an in-process server. `Client(mode="legacy")` exists. `ctx.session.create_message`, `ctx.elicit`, `ctx.elicit_url(message, url, elicitation_id)`, `ctx.report_progress(progress, total, message)` and `mcp.run(transport=...)` signatures match. `MCPServer` is also importable from `mcp.server` | PyPI, python-sdk docs/migration.md, wheel |
| TS v2 split: `@modelcontextprotocol/server` and `@modelcontextprotocol/client` 2.4.0 (2026-10-23), `registerTool`, `serveStdio` | Confirmed. `serveStdio(factory, options?)` is exported from `@modelcontextprotocol/server/stdio`, next to `StdioServerTransport`, in the 2.4.0 tarball | npm registry, package tarball, typescript-sdk README |
| Registry server.json | Shape confirmed against the Registry reference example; the schema date is now `2025-12-11` | registry docs/reference/server-json |
| Claude API MCP connector | Now concrete: beta `mcp-client-2025-11-20` (2025-04-04 deprecated), `mcp_servers` with `{type:"url", url, name, authorization_token}` plus a `tools` entry `{type:"mcp_toolset", mcp_server_name}`, remote HTTP only | platform.claude.com/docs/en/agents-and-tools/mcp-connector |

## Fact corrections made
1. `05-resources-and-prompts/03-subscriptions.md`: the `subscriptions/listen` example put `toolsListChanged`/`resourceSubscriptions` directly in `params`. The spec nests them under `params.notifications`. Added the required first message `notifications/subscriptions/acknowledged`, the rule that `subscriptionId` equals the listen request's JSON-RPC id, demultiplexing, cancellation and graceful closure (`resultType: "complete"`). Removed the "illustrative" disclaimer.
2. `06-utilities/04-logging-caching-and-tasks.md`: replaced the hedged tasks paragraph with the real extension: `CreateTaskResult` with `resultType: "task"` and `taskId`/`status`/`ttlMs`/`pollIntervalMs`; the status set; `tasks/update` with `inputRequests`; `tasks/cancel`; `notifications/tasks` through `subscriptions/listen`; and the rule never to return a task to a client that did not declare the extension. The run cell now emits that shape and is labelled as a simplification.
3. `13-production/02-registries-and-discovery.md`: the server.json `$schema` date changed from 2025-09-29 to 2025-12-11, and the "illustrative" label became "shape of the Registry's reference example".
4. `13-production/03-agent-frameworks.md`: the Claude API MCP connector section was a hedge ("check the docs for parameter names"). It now gives the verified beta header, the request fields, a code example and the limitations.

5. **Cancellation in 2026-07-28** (checked against spec/2026-07-28/basic/patterns/cancellation). 06/02 said a disconnected HTTP stream is not a cancellation, and that in 2026 a broken stream merely loses the request. In 2026-07-28 on Streamable HTTP, closing the response stream **is** the cancellation signal and the server must treat a disconnect as cancel; stdio must still send `notifications/cancelled`; only clients cancel requests, and servers send the notification only to end a `subscriptions/listen` stream. Fixed in 06/02 (prose and Q&A), 06/01 (the notification table's direction column), 03/02 (timeouts), 05/03 (server teardown) and 14/01 Q14.
6. **09/01 PKCE run cell**: it claimed to use the RFC 7636 Appendix B test vector, but the verifier string was corrupted, so the cell printed `False` against the RFC challenge. Replaced it with the RFC's verifier `dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`; the cell now prints `E9Melhoa...-cM True`.
7. **09/01 iss validation** was shallow. Added the 2026-07-28 rules: compare with simple string comparison and no normalization; reject when the AS advertises `authorization_response_iss_parameter_supported` but `iss` is absent; on a mismatch, do not act on any error fields.
8. 13/03: the LangChain example's model id `anthropic:claude-sonnet-4-5` changed to `anthropic:claude-opus-5-5`.

Also verified during the full read and left unchanged:
- **npm**: `@modelcontextprotocol/sdk` 1.32.2 and the adapters `/express`, `/fastify`, `/hono`, `/node` exist. The `Client` and `StreamableHTTPClientTransport` exports are in client 2.4.0, and the TypeScript 6 `"types": ["node"]` note is in the server README.
- **Python SDK** (checked against the 2.3.0 wheel): `mcp` 2.0.0 shipped on 2026-07-28; `streamable_http_app(json_response=..., stateless_http=...)` exists with a 4 MiB body limit; `Client` has `input_required_max_rounds` and the `sampling_callback`/`elicitation_callback` parameters.
- **Spec**: the MRTR rules match the MRTR page, and the step-up and scope-hierarchy rules match the authorization page.

No errors were found in the Python 2.3.0 or TS 2.4.0 API names, or in the workbench pins, so `workbench/ai-lab/mcp/` is unchanged.

## Expected outputs checked by hand (12)
02/02 `helpful` (SEP-1303: validation failures become isError), 03/02 `neg` (a version outside the client's list means disconnect), 03/03 `probe` and `reject` (-32022 shape as in the spec), 04/01 `route` (unknown tool gives -32602, unknown method gives -32601), 06/01 `progress` (monotonic filter, progress without total), 06/02 `late` (drop late and unknown responses), 06/03 `keyset` and `collect` (keyset stability under insert; 5 items at page size 2 take 3 calls), 07/04 `mrtr` (requestState echoed on retry), 09/03 `stepup` and `exchange` (RFC 8693 grant and token types), and the new 06/04 `ext`. All correct.

## Example cells run against their prose (all 49 lessons by round 3)
01/01, 02/02, 03/02, 03/03 (checked against the spec's DiscoverResult and error examples), 04/02, 05/02, 06/03, 06/04 (both cells, after the edits), 07/04, 08/01, 09/03, 10/03, 11/02, 12/02, 13/01, plus 05/03 and 13/03 (no runnable cells changed). In round 3, every run cell in the remaining 32 lessons was run and compared with its prose. One mismatch: 09/01's PKCE cell printed `False` for its own RFC test-vector claim (fix 6). Otherwise outputs match the prose. 05/02 prints -32002 for a missing resource, which is correct because that cell runs over a legacy (handshake) connection; the lesson states the 2026 code is -32602.

## Per-item grades (round 3: every lesson read in full)
All 49 lessons were read in full: prose, run cells, exercises and interview checks. Setup cells were skipped because they hold the hidden library, which the run cells exercise. Each grade below cites the passage that carries it.

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | M x N problem | C | 01/01 "The problem", M+N run cell, exercise `mxn` |
| 2 | Host/client/server | C | 01/02 roles table, design principles, "Where is the LLM?", namespaced-host cell |
| 3 | Spec revisions | C | 01/03 revision table (checked against both changelogs), "Why go stateless?", exercise `rev` |
| 4 | JSON-RPC messages, ids | C | 02/01 kinds table, MCP id rules, dispatcher cell, exercises `classify`, `match` |
| 5 | Error codes; protocol vs isError | C | 02/02 code table (including -32020 to -32022), "Two layers of failure", exercise `helpful` |
| 6 | `_meta`, progress tokens, batching | C | 02/03 key rules and reserved prefixes, standard keys table, batching history, exercise `trace` |
| 7 | Handshake and capabilities | C | 03/01 three phases, rules, capability table, enforcement cell, exercises `plan`, `init` |
| 8 | Negotiation, ping, timeouts, shutdown | C | 03/02 negotiation rules, ping (removed in 2026), timeouts with absolute cap (2026 HTTP note added), per-transport shutdown, exercise `neg` |
| 9 | Stateless 2026-07-28 | C | 03/03 `_meta` key table, server/discover, -32022, explicit handles, dual-era matrix, exercises `probe`, `reject` |
| 10 | tools/list, tools/call | C | 04/01 Tool object, call exchange, registry cell, control table, exercise `route` |
| 11 | inputSchema validation | C | 04/02 keyword table, 2020-12 and 2026 loosening, the bool-vs-int trap, exercises `v2`, `ticket` |
| 12 | Structured output, content types | C | 04/03 content block table, outputSchema rules, scalar wrapping by revision, exercises `outcheck`, `link` |
| 13 | Annotations, list_changed | C | 04/04 defaults table, "hints are untrusted", policy cell, list-change cell, exercise `diff` |
| 14 | Resources list/read | C | 05/01 Resource object, text vs blob, URI schemes, application control, exercise `blob` |
| 15 | Resource templates | C | 05/02 RFC 6570, expansion/matching cell, traversal guard exercise `safe` |
| 16 | Subscriptions | C (after fix 1) | 05/03 updated vs list_changed, legacy cell, corrected `subscriptions/listen` section, exercise `subs` |
| 17 | Prompts, completion | C | 05/04 prompts/get with embedded resource, completion with `context.arguments`, 100-value cap, exercise `complete` |
| 18 | Notifications, progress | C | 06/01 opt-in, monotonic rules, notification table (cancellation direction corrected), exercise `progress` |
| 19 | Cancellation | C (after fix 5) | 06/02 rules, cooperative cancellation, corrected per-transport 2026 behaviour, exercises `late`, `cancel` |
| 20 | Pagination | C | 06/03 opaque-cursor rules, cursor cell, exercises `keyset`, `collect` |
| 21 | Sampling, roots, elicitation | C | 07/01 (modelPreferences, HITL, deprecation, policy exercise), 07/02 (containment bug, symlinks, migration), 07/03 (restricted schema, URL mode, exercise `elicit`) |
| 22 | stdio | C | 08/01 rules, framing cell, stdout-pollution cell, exercise `decoder` |
| 23 | Streamable HTTP | C | 08/02 shape, legacy sessions (400/404/DELETE/GET), security, 2026 changes, validator cell, exercise `sse` |
| 24 | Python/TS SDKs | C | 10/01 (verified against the 2.3.0 wheel: names, behaviours table, exercise `autotool`); 10/02 (verified against npm 2.4.0: packages, registerTool, serveStdio, v1 code, exercise `zod`) |
| 25 | Host config | C | 10/04 Desktop/Code/VS Code files, scopes, secrets, linter cell, exercise `configs` |
| 26 (A1) | Extension framework | C | 06/04 "Extensions and MCP Apps", exercise `ext` |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | MRTR, requestState integrity | C | 07/04 flow, supported methods, requestState rules (all checked against the MRTR page), HMAC cell, exercise `mrtr` |
| 2 | HTTP+SSE, compat probing | C | 08/03 endpoint event, reasons for replacement, fallback chain cell, exercise `endpoint` |
| 3 | OAuth flow | C (after fixes 6-7) | 09/01 11-step flow, PRM and AS discovery order cell, PKCE (RFC test vector fixed), RFC 9207 rules expanded, exercises `asmeta`, `canon` |
| 4 | Client registration | C | 09/02 mechanism table, priority, CIMD and its risks, DCR `application_type`, issuer-bound credentials, exercise `cimd` |
| 5 | Audience, scopes, no passthrough | C | 09/03 check table, step-up (matches the spec's union and retry rules and scope hierarchies), alternatives, exercises `stepup`, `exchange` |
| 6 | Logging, caching, tasks | C (after fix 2) | 06/04 logging cell, ttlMs/cacheScope, tasks extension section, TTL exercise |
| 7 | Clients and host loop | C | 10/03 six-step loop, Host cell, real SDK client, exercise `loop` |
| 8 | Testing and debugging | C | 10/05 Inspector usage and RCE note, pytest example, conformance cell, debugging table, exercise `tracer` |
| 9 | Naming, descriptions, schemas | C | 11/01 selection mechanics, naming, parameter table, consolidation cell, exercises `lint`, `findit` |
| 10 | Output size, helpful errors | C | 11/02 rules, truncation cell, error table, exercises `fit`, `suggest` |
| 11 | Prompt injection, poisoning | C | 12/01 channels table, lethal trifecta, poisoning and shadowing, injected-host demo, defences, exercises `guard`, `scan` |
| 12 | Rug pulls, confused deputy, passthrough | C | 12/02 pinning, the 4-step deputy attack with its fix, session hijacking rules, exercises `pin`, `deputy` |
| 13 | Least privilege, sandbox, SSRF, approval | C | 12/03 three layers, docker sandbox, SSRF surfaces and cell, approval policy, exercises `policy`, `gate` |
| 14 | Deploying remote servers | C | 13/01 shapes, sticky vs stateless cell, production checklist, k8s sketch, exercises `idem`, `bucket` |
| 15 | Registries | C (after fix 3) | 13/02 metaregistry, namespaces and verification, server.json, MCPB, enterprise process, exercise `manifest` |
| 16 | MCP vs function calling vs A2A | C | 01/04 conversion cell, comparison table, choosing rules, exercise `choose` |
| 17 | Agent frameworks | C (after fix 4) | 13/03 adapter steps and cell, LangChain, OpenAI Agents SDK, Claude Agent SDK, corrected Claude API connector, exercise `filter` |
| 18 (A2) | MCP Apps | C | 06/04 "Extensions and MCP Apps" |
| 19 (A3) | HTTP standard headers | C | 08/02 "2026-07-28" bullets and the modern branch of the validator cell |

### Top-20
| Q | Grade | Evidence |
|---|---|---|
| 1-20 | C | 14/01 gives an answer and a follow-up for each of the 20 questions. Each answer was cross-read against the lesson it summarises (01/01, 01/02, 04/01, 01/04, 03/01, 03/03, 08/01-02, 02/02, 09/01, 09/03, 12/01-02, 07/01 and 07/03, 06/01-02, 11/01-02, 13/01, 10/05, 01/04, 12/02, 14/03). Q14 gained the 2026 HTTP cancellation follow-up. Q20 is the full design in 14/03 (decision table, tool table, risks, prototype cell, harness exercise `evalh`). 14/02 (40 rapid-fire answers, two five-level drills) and 14/04 (security review with 11 graded findings and a fix-and-verify cell) were read in full too. |

### Hands-on
| # | Task | Evidence |
|---|---|---|
| 1 | Frame/classify JSON-RPC | 02/01 `classify`, `match` |
| 2 | Handshake + negotiation | 03/01 `init`, `plan`; 03/02 `neg` |
| 3 | tools/call with validation | 04/02 `ticket`, `v2` |
| 4 | Structured output | 04/03 `outcheck` |
| 5 | Templates, subscriptions | 05/02 `safe`, 05/03 `subs` |
| 6 | Progress, cancellation, pagination | 06/01 `progress`, 06/02 `late`/`cancel`, 06/03 `keyset`/`collect` |
| 7 | Sampling/elicitation handlers, MRTR loop | 07/01 `sampling`, 07/03 `elicit`, 07/04 `mrtr` |
| 8 | stdio line framing | 08/01 `decoder` |
| 9 | Streamable HTTP validation | 08/02 validator run cell, `sse` |
| 10 | Token validation | 09/03 simulation cell, `stepup` |
| 11 | Fake-LLM host | 10/03 `loop` |
| 12 | Rug-pull pinning | 12/02 `pin` |
| 13 | Approval gate | 12/03 `policy`, `gate` |
| 14 | Real SDK server + client | `workbench/ai-lab/mcp`, run against `mcp[cli]==2.3.0` in a scratch venv: passes |
| 15 (A4) | Extension negotiation | 06/04 `ext` |

## Checklist additions
A1 extension framework (core 26), A2 MCP Apps (senior 18), A3 standard HTTP headers (senior 19), A4 the extension-negotiation exercise (hands-on 15). They are recorded in `audit/topics/mcp.md` under "Auditor additions".

## Final verify
`npm run verify:content -- mcp --run-cells`: 49 lessons, 65 exercises, 65 passed, 0 failed, 0 structural problems, 0 run-cell warnings
