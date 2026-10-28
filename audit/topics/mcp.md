# MCP track: topic checklist (acceptance test)

Sources consulted:
- MCP specification, latest revision 2026-07-28: changelog, versioning, server/discover, MRTR, transports, authorization (https://modelcontextprotocol.io/specification/2026-07-28/changelog, https://modelcontextprotocol.io/specification/2026-07-28/basic/lifecycle, https://modelcontextprotocol.io/specification/2026-07-28/server/discover, https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr)
- MCP specification 2025-11-25 changelog (and through it 2025-06-18, 2025-03-26, 2024-11-05) (https://modelcontextprotocol.io/specification/2025-11-25/changelog)
- MCP Security Best Practices (https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- Python SDK `mcp` 2.x README and v1 to v2 migration guide (MCPServer, Client, ToolError) (https://github.com/modelcontextprotocol/python-sdk), verified by installing mcp 2.3.0 and running `workbench/ai-lab/mcp`
- TypeScript SDK v2 docs: `@modelcontextprotocol/server`, `@modelcontextprotocol/client`, serveStdio (https://ts.sdk.modelcontextprotocol.io/v2/)
- DataCamp, "MCP interview questions" (https://datacamp.com/blog/mcp-interview-questions)
- igmGuru, "MCP interview questions and answers" (https://www.igmguru.com/blog/mcp-interview-questions)
- techinterview.org, "What MCP interviews test beyond wiring up a tool server" (https://www.techinterview.org/post/3233477288/mcp-interview-questions/)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/mcp/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What MCP is, the M x N integration problem | 01/01 | Covered |
| 2 | Architecture: host, client, server; one client per server | 01/02 | Covered |
| 3 | Spec revisions 2024-11-05, 2025-03-26, 2025-06-18, 2025-11-25, 2026-07-28 and what changed | 01/03 | Covered |
| 4 | JSON-RPC 2.0 requests, notifications, responses, ids | 02/01 | Covered |
| 5 | Error codes; protocol errors vs tool `isError` results | 02/02 | Covered |
| 6 | `_meta`, progress tokens, batching added then removed | 02/03 | Covered |
| 7 | initialize / initialized handshake, capability negotiation | 03/01 | Covered |
| 8 | Version negotiation, ping, shutdown, timeouts | 03/02 | Covered |
| 9 | Stateless 2026-07-28: per-request `_meta`, `server/discover`, UnsupportedProtocolVersion, dual-era | 03/03 | Covered |
| 10 | tools/list and tools/call | 04/01 | Covered |
| 11 | inputSchema and JSON Schema validation | 04/02 | Covered |
| 12 | outputSchema, structuredContent, content types (text, image, audio, resource_link, resource) | 04/03 | Covered |
| 13 | Tool annotations (hints are untrusted), list_changed | 04/04 | Covered |
| 14 | Resources list/read, URIs, MIME types | 05/01 | Covered |
| 15 | Resource templates (RFC 6570) | 05/02 | Covered |
| 16 | Subscriptions (resources/subscribe and 2026 subscriptions/listen) | 05/03 | Covered |
| 17 | Prompts and argument completion | 05/04 | Covered |
| 18 | Notifications and progress | 06/01 | Covered |
| 19 | Cancellation | 06/02 | Covered |
| 20 | Pagination with opaque cursors | 06/03 | Covered |
| 21 | Sampling, roots, elicitation (form and URL mode) | 07/01-07/03 | Covered |
| 22 | stdio transport and newline-delimited framing | 08/01 | Covered |
| 23 | Streamable HTTP (POST, SSE, sessions, headers, Origin) | 08/02 | Covered |
| 24 | Building servers in Python (MCPServer / FastMCP) and TypeScript | 10/01, 10/02 | Covered |
| 25 | Host config: Claude Desktop, Claude Code, VS Code | 10/04 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Multi Round-Trip Requests, requestState integrity | 07/04 | Covered |
| 2 | Deprecated HTTP+SSE transport, backward compatibility probing | 08/03 | Covered |
| 3 | OAuth 2.1 flow: 401, PRM (RFC 9728), AS metadata (RFC 8414/OIDC), PKCE, resource indicators (RFC 8707) | 09/01 | Covered |
| 4 | Client registration: CIMD, DCR (deprecated 2026), pre-registration | 09/02 | Covered |
| 5 | Token audience validation, no token passthrough, scope step-up | 09/03 | Covered |
| 6 | Logging (deprecated), caching ttlMs/cacheScope, tasks extension | 06/04 | Covered |
| 7 | Building clients and the host tool loop | 10/03 | Covered |
| 8 | Testing and debugging: Inspector, stderr logs, in-memory tests | 10/05 | Covered |
| 9 | Tool design: naming, descriptions, schemas | 11/01 | Covered |
| 10 | Output size, pagination, errors that help the model | 11/02 | Covered |
| 11 | Prompt injection via tool results, tool poisoning | 12/01 | Covered |
| 12 | Rug pulls, confused deputy, token passthrough | 12/02 | Covered |
| 13 | Least privilege, sandboxing local servers, human approval, SSRF, session hijacking | 12/03 | Covered |
| 14 | Deploying remote servers (stateless scaling, gateways, observability) | 13/01 | Covered |
| 15 | Registries and discovery (MCP Registry, server.json) | 13/02 | Covered |
| 16 | MCP vs function calling vs plugins vs A2A | 01/04 | Covered |
| 17 | MCP in LangChain, OpenAI Agents SDK, Claude Agent SDK | 13/03 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | What problem does MCP solve? | 01/01, 14/01 | Covered |
| 2 | Host vs client vs server? | 01/02, 14/01 | Covered |
| 3 | Tools vs resources vs prompts: who controls each? | 04/01, 14/01 | Covered |
| 4 | MCP vs plain function calling? | 01/04, 14/01 | Covered |
| 5 | Walk through the initialize handshake | 03/01, 14/01 | Covered |
| 6 | What changed in 2026-07-28 and why stateless? | 03/03, 14/01 | Covered |
| 7 | stdio vs Streamable HTTP: when to use which? | 08/01, 08/02, 14/01 | Covered |
| 8 | Protocol error vs isError? | 02/02, 14/01 | Covered |
| 9 | How does MCP authorization work end to end? | 09/01, 14/01 | Covered |
| 10 | What is token passthrough and why is it forbidden? | 09/03, 12/02, 14/01 | Covered |
| 11 | What is tool poisoning / a rug pull? | 12/01, 12/02, 14/01 | Covered |
| 12 | How do you defend against prompt injection through tool results? | 12/01, 14/01 | Covered |
| 13 | What are sampling and elicitation? | 07/01, 07/03, 14/01 | Covered |
| 14 | How do progress and cancellation work? | 06/01, 06/02, 14/01 | Covered |
| 15 | How do you design good tools for an LLM? | 11/01, 11/02, 14/01 | Covered |
| 16 | How do you scale a remote MCP server horizontally? | 13/01, 14/01 | Covered |
| 17 | How do you test and debug an MCP server? | 10/05, 14/01 | Covered |
| 18 | MCP vs A2A? | 01/04, 14/01 | Covered |
| 19 | What is a confused deputy in MCP? | 12/02, 14/01 | Covered |
| 20 | Design an MCP server for our internal APIs | 14/03 | Covered |

## Common hands-on tasks
| # | Task | Lesson | Status |
|---|---|---|---|
| 1 | Frame and parse JSON-RPC messages, classify them | 02/01 (exercise) | Covered |
| 2 | Implement the handshake with version + capability negotiation | 03/01, 03/02 (exercises) | Covered |
| 3 | Implement tools/call with schema validation | 04/02 (exercise) | Covered |
| 4 | Return structured output validated against outputSchema | 04/03 (exercise) | Covered |
| 5 | Resource templates and subscriptions | 05/02, 05/03 (exercises) | Covered |
| 6 | Progress, cancellation, cursor pagination | 06/01-06/03 (exercises) | Covered |
| 7 | Sampling / elicitation handler on the client; MRTR retry loop | 07/01, 07/03, 07/04 (exercises) | Covered |
| 8 | stdio line framing with partial chunks | 08/01 (exercise) | Covered |
| 9 | Streamable HTTP request validation (headers, Origin, Accept) | 08/02 (exercise) | Covered |
| 10 | Validate a token's audience/issuer/expiry/scope | 09/03 (exercise) | Covered |
| 11 | Fake LLM host that discovers and calls tools | 10/03 (exercise) | Covered |
| 12 | Pin tool definitions to detect rug pulls | 12/02 (exercise) | Covered |
| 13 | Approval gate and allowlist in a host | 12/03 (exercise) | Covered |
| 14 | Real SDK server + client, connected to Claude Desktop / Claude Code / Inspector | workbench/ai-lab/mcp | Covered |

## Auditor additions
Checked (2026-10-27) against: the 2026-07-28 spec changelog, versioning, server/discover and Subscriptions pages; the 2025-11-25 changelog; the MCP Apps and Tasks extension overviews (modelcontextprotocol.io/extensions); the Claude API MCP connector docs (platform.claude.com); the Registry server.json reference (github.com/modelcontextprotocol/registry); interview lists from DataCamp, igmGuru and cloudsoftsol.com.

| # | Area | Item | Lesson | Status |
|---|---|---|---|---|
| A1 | Core 26 | Extension framework: `extensions` capability map, prefixed identifiers, fallback-or-reject when only one side supports it | 06/04 "Extensions and MCP Apps" | Covered |
| A2 | Senior 18 | MCP Apps (`io.modelcontextprotocol/ui`): `_meta.ui.resourceUri`, `ui://` resources, sandboxed iframe, postMessage JSON-RPC, csp/permissions | 06/04 "Extensions and MCP Apps" | Covered |
| A3 | Senior 19 | Streamable HTTP standard headers `Mcp-Method`/`Mcp-Name`, `x-mcp-header`, HeaderMismatchError -32020 | 08/02 | Covered (already present) |
| A4 | Hands-on 15 | Negotiate an extension (extension / fallback / core) | 06/04 exercise `ext` | Covered |
