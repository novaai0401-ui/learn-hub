# Microservices track audit (2026-10-31)

Auditor: independent pass under `audit-brief.md`. I read all 35 original lessons in full, then wrote 15 new ones and rewrote 12/01. Verify: `npm run verify:content -- microservices --run-cells`.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 21 (17 + 4 added) | 21 | 0 | 0 | 100% |
| Senior | 25 (14 + 11 added) | 25 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 22 (12 + 10 added) | 22 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 17: 15 C / 2 P (16 observability, 12 mesh defaults by way of retries) = 88.2% | 14: 7 C / 7 P (4 outbox order, 7 Pact python, 8 mesh defaults, 10 SLO, 11 testing, 12 migration, 14 failures) = 50.0% | 20: 0 C / 20 P, one line each with no follow-ups = 0% | 12/12 = 100% | 35 lessons, all passed |
| 1, after additions, before fill | 21: 15 C / 2 P / 4 M = 71.4% | 25: 7 C / 7 P / 11 M = 28.0% | 0% | 12/22 = 54.5% | |
| 2, after fill | 21/21 | 25/25 | 20/20 | 22/22 | 50 lessons, 64 exercises, 64 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Round 0 grades are my judgement from reading the text; they are stricter than the author's all-Covered list.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Monolith, modular monolith, microservices | C | 01/01 definition table |
| 2 | When not to | C | 01/02 premium, reasons |
| 3 | DDD | C | 02/01 strategic, tactical |
| 4 | Decomposition | C | 02/02 strategies, change coupling |
| 5 | Strangler fig | C | 02/03 steps, facade |
| 6 | 12-factor | C | 03/01 table, shutdown |
| 7 | SRP, coupling, cohesion, autonomy | C | 03/02 coupling table, instability |
| 8 | Database per service | C | 03/03 |
| 9 | Sync vs async | C | 04/01 |
| 10 | Gateway, BFF | C | 04/02 |
| 11 | Discovery, balancing | C | 04/03 (startup probes added) |
| 12 | Timeout, retry | C | 05/01; defaults in 08/01 |
| 13 | Circuit breaker | C | 05/02 plus defaults section |
| 14 | Bulkhead, rate limit | C | 05/03 |
| 15 | Idempotency | C | 05/04 (IETF draft, stored failures) |
| 16 | Logs, metrics, traces | C (was P) | 09/01 to 09/03 deepened |
| 17 | Contracts, versioning | C | 07/01 |
| 18 | REST, gRPC, GraphQL (added) | C | 04/04 |
| 19 | Messaging operations, DLQ, lag (added) | C | 04/05 |
| 20 | Caching, stampede (added) | C | 05/06 |
| 21 | Deployment strategies, flags (added) | C | 10/03 |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Distributed transactions | C | 06/01 |
| 2 | Saga orchestration | C | 06/02 full countermeasures, outcome reporting |
| 3 | Saga choreography | C | 06/03 |
| 4 | Outbox, CDC | C (was P) | 06/04 commit-order trap |
| 5 | CQRS | C | 06/05 |
| 6 | Event sourcing | C | 06/06 |
| 7 | Consumer-driven contracts | C (was P) | 07/02 current pact-python |
| 8 | Service mesh | C (was P) | 08/01 Istio defaults, DestinationRule |
| 9 | mTLS, OAuth, zero trust | C | 08/02 |
| 10 | SLOs, burn rate | C (was P) | 09/02, 09/04 |
| 11 | Testing strategy | C (was P) | 10/01 layers, saga injection |
| 12 | Data migration | C (was P) | 10/02 hard parts |
| 13 | Conway, Team Topologies | C | 11/01 |
| 14 | Failure stories, metastable | C (was P) | 11/02 |
| 15 | Backpressure, shedding (added) | C | 05/05 |
| 16 | Locks, fencing, leader election (added) | C | 06/07 |
| 17 | Reconciliation (added) | C | 06/07 |
| 18 | Event schema evolution (added) | C | 07/03 |
| 19 | Multi-tenancy (added) | C | 08/03 |
| 20 | Authorisation models, BOLA (added) | C | 08/03 |
| 21 | Multiwindow alerts, incidents (added) | C | 09/04 |
| 22 | Telemetry debugging, cost (added) | C | 09/05 |
| 23 | Chaos, load testing (added) | C | 10/04 |
| 24 | Cells, regions, static stability (added) | C | 11/03 |
| 25 | Platform, chassis, readiness (added) | C | 11/04 |

### Top 20
All 20 Covered in 12/01, rewritten: each has mechanism, trade-off and a follow-up with its answer. Q1 to Q20 are the original list.

### Hands-on
| # | Task | Evidence |
|---|---|---|
| 1-12 | Original list | Exercises in 01/01, 02/02, 02/03, 03/02, 04/03, 05/01-03, 05/04, 06/02-06, 08/02, 09/02, 10/02, 12/03 |
| 13 | Log redaction | 09/01 `redact` |
| 14 | Histogram quantile | 09/02 `hq` |
| 15 | Span self time | 09/03 `selftime` |
| 16 | Saga failure injection | 10/01 `inject` |
| 17 | Snapshot plus CDC merge | 10/02 `merge` |
| 18 | Fencing and reconciliation | 06/07 run cell, `recon` |
| 19 | Priority shedding | 05/05 `shed` |
| 20 | Canary analysis, sticky flags | 10/03 `rollout`, `flag` |
| 21 | Multiwindow alert | 09/04 `window` |
| 22 | Cell routing, ledger, flash sale | 11/03 `cell`, 12/05 `ledger`, `sale` |

## Fact corrections

Primary source named for each.

1. 09/02: prose said the mean was 61.8; the cell prints 60.8. Fixed.
2. 11/02: prose said the retry queue "keeps growing"; the cell shows it steady at 110. Fixed prose. Added the HotOS 2021 and OSDI 2022 facts from USENIX ;login:.
3. 05/02: pybreaker shown as a decorator on FastAPI with a hedge. Its README covers only Tornado async, so now `run_in_threadpool(breaker.call, ...)`.
4. 05/02: gobreaker used the old non-generic API. Now v2 `NewCircuitBreaker[T]`, with defaults from the README.
5. 05/02: added Resilience4j defaults and aspect order from its docs. The retry-wraps-breaker claim was already right.
6. 07/01: Spring 7 snippet used `version = "2"` with no config. Now `configureApiVersioning` with `useRequestHeader`, fixed and baseline forms, from the Spring reference.
7. 07/01: zod `.passthrough()` replaced: `z.object` strips by default and `z.looseObject` keeps keys (zod.dev).
8. 07/01: added RFC 9745 and RFC 8594.
9. 07/02: pact-python rewritten to the current API from its docs (PyPI latest 4.2.0).
10. 07/02: pact-go changed to `NewV2Pact` plus `ExecuteTest`, which is what its README shows. `NewV4Pact` could not be confirmed.
11. 08/01: "per-namespace" waypoint softened. Added Istio retry, timeout, outlier and pool defaults from the reference.
12. 11/02: Facebook 2021 sequence made accurate.
13. 06/04: `order.dict()` (Pydantic v1, wrong object) replaced by `event.model_dump()`.
14. 06/05: `off` column renamed; added the per-partition limit of an offset guard.
15. 06/01: variable misnamed `lag`.
16. 10/01: Testcontainers Java updated to the 2.x non-generic form (docs show `PostgreSQLContainer`).
17. 03/01: noted that graceful shutdown has been the Spring Boot default since 3.4 (from memory of the release notes, not re-fetched).
18. 12/02: TRACE added to idempotent verbs.

**microservices.io:** patterns index, Transactional outbox and Saga fetched. The track's saga, outbox and relay claims agree. The compensable/pivot/retriable names and the countermeasure list come from Richardson's book, which I did not fetch; I cite them from memory.

**Exercises worked by hand (over 10):** chain, coupling, lag, ring, window, shed (11/02), budget, hq, selftime, fair, flight, rollout, ledger, window (09/04). All expects correct.

**Run cells against prose:** all 50 Python cells run from `cells.py` and compared, plus the Java and JS/TS cells read by trace. Two mismatches, items 1 and 2 above.

## Checklist additions

See `audit/topics/microservices.md`, "Auditor additions".

## Limits

- Module 12 lessons are not four-language: they are interview material, not pattern lessons. Every pattern lesson names all four stacks; a few show Java as Spring YAML.
- Non-Python static snippets were checked by reading, not compiled. Some new library snippets (OpenFeature, ShedLock, Spring `@RetryableTopic`, CloudEvents SDKs) are from memory, not fetched this session.
- Two of the interview-source searches returned low-authority lists, so additions leaned on primary docs: AWS cell guidance, SRE Workbook, Istio.
