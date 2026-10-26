# Node.js track: topic checklist (acceptance test)

Sources consulted:
- Node.js official docs: event loop guide, `packages` (exports/conditions), `stream`, `worker_threads`, `cluster`, `process` (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick, https://nodejs.org/api/packages.html, https://nodejs.org/api/stream.html)
- Node v22.10.0 release notes, `module-sync` condition and require(esm) (https://nodejs.org/en/blog/release/v22.10.0)
- GreatFrontEnd, senior Node.js interview questions (https://www.greatfrontend.com/blog/senior-nodejs-developer-interview-questions-advanced-topics-and-answers)
- DEV, "Node.js developer interview questions in 2026" (https://dev.to/deepakjaiswal/nodejs-developer-interview-questions-in-2026-whats-actually-being-asked-3o89)
- GoLinuxCloud Node.js interview Q&A (https://www.golinuxcloud.com/node-js-developer-interview-questions/)
- Node.js Best Practices (goldbergyoni) (https://github.com/goldbergyoni/nodebestpractices)
- OWASP Node.js Security Cheat Sheet and NPM Security Cheat Sheet (https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html, https://owasp.org/www-project-cheat-sheet-series/)
- Graceful shutdown write-ups (https://blog.openreplay.com/graceful-node-server-shutdown/, https://nodevibe.substack.com/p/dont-just-pull-the-plug-the-art-of)

Status legend: Covered = real explanation plus runnable model or exercise. Lesson path given.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Architecture: V8, libuv, C++ bindings, single JS thread | 01-orientation/01 | Covered |
| 2 | libuv thread pool, UV_THREADPOOL_SIZE, what uses it | 02-runtime-internals/01 | Covered |
| 3 | Event loop phases, nextTick vs microtasks vs setImmediate | 02-runtime-internals/02 (+ javascript/07-async/06) | Covered |
| 4 | Blocking detection (monitorEventLoopDelay, --cpu-prof) | 02-runtime-internals/02, 10/01 | Covered |
| 5 | CommonJS vs ESM, interop, require(esm) | 03-modules-and-packages/01 | Covered |
| 6 | Resolution algorithm, `exports`/`imports`, conditions, dual packages | 03/02 | Covered |
| 7 | npm/pnpm/yarn, lockfiles, semver ranges, workspaces | 03/03 | Covered |
| 8 | fs sync/callback/promises, path | 04-core-apis/01 | Covered |
| 9 | EventEmitter and its pitfalls ('error', leaks, sync emit) | 04/02 | Covered |
| 10 | Buffers and encodings | 04/03 | Covered |
| 11 | Stream types, backpressure, highWaterMark | 05-streams/01 | Covered |
| 12 | pipeline, Transform, object mode, async iteration | 05/02 | Covered |
| 13 | http module, keep-alive, agents | 06-http/01 | Covered |
| 14 | HTTP/2, fetch/undici | 06/02 | Covered |
| 15 | REST design, validation (zod) | 06/03 | Covered |
| 16 | Express middleware, error middleware, routing | 07-frameworks/01 | Covered |
| 17 | Fastify schemas, hooks, encapsulation | 07/02 | Covered |
| 18 | NestJS modules, DI, guards, interceptors, pipes | 07/03 | Covered |
| 19 | Auth: JWT, sessions, OAuth/OIDC | 08-security/01 | Covered |
| 20 | Error handling: operational vs programmer, unhandled rejections, exit codes | 09-reliability/01 | Covered |
| 21 | Config and secrets | 09/02 | Covered |
| 22 | Logging (pino), observability (OpenTelemetry) | 09/03 | Covered |
| 23 | Testing: node:test, Jest/Vitest, supertest | 09/04 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | AsyncLocalStorage / request context | 02/03 | Covered |
| 2 | OWASP for Node: injection, prototype pollution | 08/02 | Covered |
| 3 | ReDoS, dependency risk, helmet, rate limiting | 08/03 | Covered |
| 4 | Memory leaks, heap snapshots, GC flags | 10-performance-and-scaling/01 | Covered |
| 5 | worker_threads vs child_process vs cluster | 10/02 | Covered |
| 6 | Graceful shutdown with SIGTERM in containers (PID 1, preStop) | 10/03 | Covered |
| 7 | Horizontal scaling behind a load balancer, statelessness | 10/04 | Covered |
| 8 | BFF pattern for front ends | 11-node-for-frontends/01 | Covered |
| 9 | GraphQL basics, N+1, DataLoader | 11/02 | Covered |
| 10 | Node vs Deno vs Bun | 11/03 | Covered |
| 11 | Undici connection pooling, timeouts, retries | 06/02 | Covered |
| 12 | Dual-package hazard, `module-sync` | 03/02 | Covered |

## Top 20 asked questions
1. Explain the event loop and its phases. (GreatFrontEnd, nodejs.org event-loop guide)
2. process.nextTick vs setImmediate vs Promise.then. (nodejs.org guide, GoLinuxCloud)
3. Node is single-threaded, so how does it handle concurrency? What is the thread pool? (GreatFrontEnd)
4. What blocks the event loop and how do you detect it? (DEV 2026)
5. Cluster vs worker_threads vs child_process. (GreatFrontEnd, DEV 2026)
6. What is backpressure in streams? (DEV 2026, nodejs.org stream docs)
7. pipe vs pipeline. (nodejs.org stream docs)
8. CommonJS vs ESM differences. (GoLinuxCloud)
9. What does the `exports` field do? (nodejs.org packages)
10. How do you find a memory leak in production? (GreatFrontEnd)
11. How does Express middleware and error middleware work? (GoLinuxCloud)
12. How do you handle errors / unhandled rejections? (nodebestpractices)
13. How do you implement graceful shutdown? (OpenReplay, Nodevibe)
14. JWT vs sessions; where to store tokens. (OWASP)
15. How do you secure a Node API? (OWASP Node.js cheat sheet)
16. What is prototype pollution / ReDoS? (OWASP)
17. EventEmitter: how it works, memory leak warning. (GoLinuxCloud)
18. Buffer vs string, encodings. (GoLinuxCloud)
19. How do you scale a Node app? (GreatFrontEnd)
20. Semver ranges and lockfiles; npm ci vs npm install. (nodebestpractices)

All twenty are answered in lesson Interview checks and in module 12.

## Hands-on tasks
1. Implement EventEmitter (on/once/off/emit, 'error' semantics). 04/02
2. Express-style middleware pipeline with error middleware. 07/01
3. Backpressure-aware writable model. 05/01
4. Thread-pool queue simulation. 02/01
5. `exports` condition resolver. 03/02
6. Graceful shutdown timeline. 10/03
7. ReDoS catastrophic vs safe regex step counting. 08/03
8. JWT HS256 sign/verify. 08/01
9. Token-bucket rate limiter. 08/03
10. DataLoader batching. 11/02

## Auditor additions

Added by the independent audit (2026-10-26) after checking the list against these further sources:
- Node.js permission model docs, v24 (https://nodejs.org/download/release/v24.22.0/docs/api/permissions.html)
- Node.js TypeScript (type stripping) docs (https://nodejs.org/api/typescript.md) and TS `erasableSyntaxOnly` (https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html)
- Node v24.0.0 release notes: AsyncLocalStorage on AsyncContextFrame, URLPattern, npm 11 (https://nodejs.org/blog/release/v24.0.0)
- Node v20.19.0 and v22.12.0 release notes: require(esm) unflagged (https://nodejs.org/blog/release/v20.19.0, https://nodejs.org/ro/blog/release/v22.12.0)
- Express "5.1.0 is now the default on npm" (https://expressjs.com/2025/03/31/v5-1-latest-release)
- pnpm 10.0.0 release notes: dependency lifecycle scripts off by default (https://newreleases.io/project/npm/pnpm/release/10.0.0)
- Toptal and DesignGurus senior Node.js question lists (https://www.toptal.com/external-blogs/youteam/senior-node-js-developer-interview-questions-and-answers, https://www.designgurus.io/answers/detail/what-node-js-interview-questions-are-best-to-prepare-for-10-years-experience)
- Anthropic's Bun announcement (https://anthropic.com/news/anthropic-acquires-bun-as-claude-code-reaches-usd1b-milestone)
- Node v25.0.0 release notes (`--allow-net`) (https://nodejs.org/blog/release/v25.0.0)
- Runtime behaviour confirmed on a real Node v24.13.0 (Windows) in a scratchpad.

### Core (added)
| # | Topic | Lesson |
|---|---|---|
| 24 | `node:` protocol, prefix-only built-ins | 01/03 |
| 25 | `--env-file` / `process.loadEnvFile` parsing rules and precedence | 01/03 |
| 26 | `--watch` / `--watch-path` | 01/03 |
| 27 | TypeScript type stripping: versions, what it rejects, erasableSyntaxOnly | 01/03 |
| 28 | Stream error propagation, `destroy()`, `finished`, `stream/promises` | 05/03 |
| 29 | Web Streams interop: `Readable.fromWeb`/`toWeb`, `Writable.fromWeb`/`toWeb`, `desiredSize` | 05/03 |
| 30 | `highWaterMark` defaults by version, platform and object mode | 05/01, 05/03 |
| 31 | `AbortSignal.timeout` / `AbortSignal.any` deadlines, TimeoutError vs AbortError | 10/05 |

### Senior (added)
| # | Topic | Lesson |
|---|---|---|
| 13 | Permission model (`--permission`, allow flags, limits) | 01/03 |
| 14 | Built-in test runner coverage, thresholds, reporters | 09/04 |
| 15 | Single executable applications | 01/03 |
| 16 | `diagnostics_channel` and `tracingChannel` | 10/05 |
| 17 | `perf_hooks` event-loop utilisation | 02/02, 10/05 |
| 18 | Undici pool tuning (connections, pipelining, timeouts, allowH2, retry interceptor) | 06/04 |
| 19 | Memory limits in containers (`--max-old-space-size`, cgroup detection, `--max-old-space-size-percentage`) | 10/05 |
| 20 | Node-API / native addons (awareness) | 10/05 |
| 21 | HTTP/2 flow-control windows and HPACK | 06/04 |

### Hands-on (added)
11. `.env` parser with Node's rules. 01/03
12. Permission allow-list design. 01/03
13. `finished()` outcome model. 05/03
14. Web-to-Node stream bridge. 05/03
15. HTTP/2 flow-control windows. 06/04
16. HPACK dynamic-table eviction. 06/04
17. ELU windows and load shedding. 10/05
18. `AbortSignal.any` first-abort. 10/05
19. Heap budget for a container limit. 10/05
20. Coverage threshold gate. 09/04
