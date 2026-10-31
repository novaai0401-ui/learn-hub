# Microservices and design principles track: topic checklist (acceptance test)

Sources consulted:
- Istio PeerAuthentication reference (https://istio.io/latest/docs/reference/config/security/peer_authentication/)
- Pact docs (https://docs.pact.io/)
- Weekday, 45 Microservices Interview Questions 2026 (https://www.weekday.works/post/microservices-interview-questions)
- ThirstySprout, Microservices interview questions (https://www.thirstysprout.com/post/microservices-interview-questions)
- Second Talent, Advanced microservices architecture questions (https://www.secondtalent.com/?p=31854)
- techinterview.org, Microservices data patterns (https://www.techinterview.org/post/3233474197/)
- OneUptime, Resilience4j circuit breaker (https://oneuptime.com/blog/post/2026-01-30-spring-resilience4j-circuit-breaker/view)

Re-checked by the auditor: microservices.io, Resilience4j docs, Istio, Spring, pact-python, pybreaker, gobreaker, zod. Still from prior knowledge: Fowler's articles, most post-mortems, the Twelve-Factor site, NIST SP 800-207.

Status legend: Covered = explanation plus a runnable cell or exercise. Paths are `content/microservices/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Monolith, modular monolith, microservices | 01/01 | Covered |
| 2 | When not to use microservices | 01/02 | Covered |
| 3 | DDD, bounded contexts, aggregates | 02/01 | Covered |
| 4 | Decomposition | 02/02 | Covered |
| 5 | Strangler fig | 02/03 | Covered |
| 6 | 12-factor | 03/01 | Covered |
| 7 | SRP, coupling, cohesion, autonomy | 03/02 | Covered |
| 8 | Database per service | 03/03 | Covered |
| 9 | Sync vs async | 04/01 | Covered |
| 10 | API gateway, BFF | 04/02 | Covered |
| 11 | Discovery, load balancing | 04/03 | Covered |
| 12 | Timeout, retry | 05/01 | Covered |
| 13 | Circuit breaker | 05/02 | Covered |
| 14 | Bulkhead, rate limit | 05/03 | Covered |
| 15 | Idempotency | 05/04 | Covered |
| 16 | Logs, metrics, traces, correlation IDs | 09/01-03 | Covered |
| 17 | Contracts and versioning | 07/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Distributed transactions, eventual consistency | 06/01 | Covered |
| 2 | Saga orchestration | 06/02 | Covered |
| 3 | Saga choreography | 06/03 | Covered |
| 4 | Outbox, CDC | 06/04 | Covered |
| 5 | CQRS | 06/05 | Covered |
| 6 | Event sourcing | 06/06 | Covered |
| 7 | Consumer-driven contracts | 07/02 | Covered |
| 8 | Service mesh | 08/01 | Covered |
| 9 | mTLS, OAuth, zero trust | 08/02 | Covered |
| 10 | SLOs, burn rate | 09/02 | Covered |
| 11 | Testing strategy | 10/01 | Covered |
| 12 | Data migration | 10/02 | Covered |
| 13 | Conway, Team Topologies | 11/01 | Covered |
| 14 | Failure stories, metastable failure | 11/02 | Covered |

## Top 20 interview questions
All 20 are answered in 12/01, with depth in the lesson for each pattern.

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | Availability of a call chain | 01/01 |
| 2 | Change-coupling analysis | 02/02 |
| 3 | Shadow compare | 02/03 |
| 4 | Dependency cycle detection | 03/02 |
| 5 | Hash ring | 04/03 |
| 6 | Retry, breaker, bucket, bulkhead | 05/01-03 |
| 7 | Idempotency and inbox | 05/04 |
| 8 | Saga, outbox relay, projection, event store | 06/02-06 |
| 9 | Token verification and policy | 08/02 |
| 10 | Error budget | 09/02 |
| 11 | Reconciliation | 10/02 |
| 12 | Design and debug scenarios | 12/03 |

## Auditor additions

Sources: Weekday and Second Talent interview lists, microservices.io patterns index, AWS cell-based architecture guidance, Google SRE Workbook, Istio reference, Spring Framework reference, USENIX ;login: on metastable failures.

### Core
| # | Topic | Lesson | Status |
|---|---|---|---|
| 18 | REST, gRPC, GraphQL | 04/04 | Covered |
| 19 | Messaging operations | 04/05 | Covered |
| 20 | Caching and stampedes | 05/06 | Covered |
| 21 | Deployment strategies, flags | 10/03 | Covered |

### Senior
| # | Topic | Lesson | Status |
|---|---|---|---|
| 15 | Backpressure, shedding | 05/05 | Covered |
| 16 | Locks, fencing, leader election | 06/07 | Covered |
| 17 | Reconciliation | 06/07 | Covered |
| 18 | Event schema evolution | 07/03 | Covered |
| 19 | Multi-tenancy | 08/03 | Covered |
| 20 | Authorisation models, BOLA | 08/03 | Covered |
| 21 | Multiwindow alerts, incidents | 09/04 | Covered |
| 22 | Telemetry debugging, cost | 09/05 | Covered |
| 23 | Chaos, load testing | 10/04 | Covered |
| 24 | Cells, regions, static stability | 11/03 | Covered |
| 25 | Platform, chassis, readiness | 11/04 | Covered |

### Hands-on
| # | Task | Lesson |
|---|---|---|
| 13 | Log redaction | 09/01 |
| 14 | Histogram quantile | 09/02 |
| 15 | Span self time | 09/03 |
| 16 | Saga failure injection | 10/01 |
| 17 | Snapshot plus CDC merge | 10/02 |
| 18 | Fencing and reconciliation | 06/07 |
| 19 | Priority shedding | 05/05 |
| 20 | Canary analysis, sticky flags | 10/03 |
| 21 | Multiwindow alert | 09/04 |
| 22 | Cell routing, ledger, flash sale | 11/03, 12/05 |
