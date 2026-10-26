# System Design & Architecture: topic checklist (acceptance test)

Track id: `system-design`. Runtime: JavaScript simulations of mechanisms. Target: senior/lead (13+ yrs), front-end-heavy role on K8s/OpenShift.

## Sources consulted

- DesignGurus, common system design questions for senior roles: https://www.designgurus.io/answers/detail/common-system-design-interview-questions-for-senior-software-roles
- DesignGurus, system design interviews at Google/Meta/Amazon: https://www.designgurus.io/blog/system-design-interviews-at-google-meta-amazon
- Educative, senior software engineer system design questions: https://www.educative.io/blog/senior-software-engineer-system-design-interview-questions
- Kore1, system design interview questions (trade-off focus): https://www.kore1.com/system-design-interview-questions/
- GreatFrontEnd, RADIO framework and front-end question types: https://greatfrontend.com/front-end-system-design-playbook/framework , https://www.greatfrontend.com/system-design/types-of-questions
- donnemartin/system-design-primer (CAP, consistency and availability patterns): https://github.com/donnemartin/system-design-primer
- Abadi, Consistency Tradeoffs in Modern Distributed Database System Design (PACELC, 2012): https://www.odbms.org/2012/01/consistency-tradeoffs-in-modern-distributed-database-system-design/
- Chris Richardson, microservices.io transactional outbox / saga: https://microservices.io/patterns/data/transactional-outbox
- Raft paper (Ongaro and Ousterhout, 2014): https://raft.github.io/
- Google SRE book, SLOs and error budgets: https://sre.google/sre-book/service-level-objectives/

## Core topics (all Covered)

| # | Topic | Lesson |
|---|---|---|
| 1 | Interview method: requirements, estimates, API, data model, HLD, deep dives, bottlenecks, trade-offs | 01/02 |
| 2 | Back-of-envelope estimation (QPS, storage, bandwidth, peak factor), runnable calculator | 01/03 |
| 3 | DNS resolution, TTLs, TCP vs UDP | 02/01 |
| 4 | HTTP/1.1 vs HTTP/2 vs HTTP/3 (QUIC), TLS 1.3 handshake | 02/02 |
| 5 | Long polling, SSE, WebSockets | 02/03 |
| 6 | REST vs gRPC vs GraphQL | 02/04 |
| 7 | Vertical vs horizontal scaling, statelessness | 03/01 |
| 8 | Load balancing L4/L7, algorithms (RR, weighted, least-conn, P2C, hash) | 03/02 |
| 9 | Reverse proxies and API gateways | 03/03 |
| 10 | CDNs (push/pull, cache keys, edge) | 03/04 |
| 11 | Rate-limiting algorithms (token bucket, leaky bucket, fixed/sliding window) | 03/05 |
| 12 | Cache strategies (aside, read/write-through, write-behind) | 04/01 |
| 13 | Invalidation and eviction (TTL, LRU, LFU, stampede) | 04/02 |
| 14 | Cache hit-ratio maths | 04/03 |
| 15 | SQL vs NoSQL choice | 05/01 |
| 16 | Replication (leader-follower, multi-leader, leaderless, lag) | 05/02 |
| 17 | Sharding + consistent hashing with virtual nodes | 05/03 |
| 18 | Indexing at scale (B-tree vs LSM, secondary indexes on shards) | 05/04 |
| 19 | CAP and PACELC | 06/01 |
| 20 | Consistency models (strong, eventual, causal, read-your-writes) | 06/02 |
| 21 | Quorums N/R/W | 06/03 |
| 22 | Raft concepts, leader election | 06/04 |
| 23 | Messaging: queues vs logs, delivery semantics, backpressure | 07/04 |

## Senior topics (all Covered)

| # | Topic | Lesson |
|---|---|---|
| 1 | 2PC and its blocking problem | 07/01 |
| 2 | Sagas (orchestration vs choreography, compensation) | 07/02 |
| 3 | Transactional outbox, CDC, idempotency keys | 07/03 |
| 4 | Monolith, modular monolith, microservices, SOA | 08/01 |
| 5 | Event-driven, CQRS, event sourcing | 08/02 |
| 6 | Hexagonal / clean architecture | 08/03 |
| 7 | Service discovery, circuit breakers, bulkheads, retries with jitter | 08/04 |
| 8 | C4, ADRs, ATAM-lite, NFRs | 08/05 |
| 9 | Observability: logs, metrics, traces, SLI/SLO/error budget | 09/01 |
| 10 | Security: authn/authz, OAuth2/OIDC, JWT, mTLS, zero trust | 09/02 |
| 11 | Availability: redundancy, failover, multi-region, DR, RPO/RTO | 09/03 |
| 12 | Front-end: RADIO, CSR/SSR/SSG/ISR/streaming | 10/01 |
| 13 | Front-end: state at scale, micro-frontends | 10/02 |
| 14 | Front-end: performance budgets, offline/PWA, design systems | 10/03, 10/04 |

## Top 20 asked questions

1. Design a URL shortener (DesignGurus, Educative) — 11/01
2. Design a rate limiter (DesignGurus, Kore1) — 11/01, 03/05
3. Design a news feed (DesignGurus, GreatFrontEnd) — 11/02, 11/07
4. Design WhatsApp/chat (DesignGurus) — 11/03
5. Design a notification service (DesignGurus) — 11/02
6. Design typeahead/autocomplete (DesignGurus, GreatFrontEnd) — 11/04, 11/07
7. Design YouTube/Netflix (DesignGurus, Educative) — 11/04
8. Design Uber (DesignGurus) — 11/05
9. Design a distributed cache (DesignGurus) — 11/06
10. Design a payment system (Educative) — 11/06
11. Design a collaborative editor (DesignGurus, GreatFrontEnd) — 11/07
12. Explain CAP; where is your system on it? (system-design-primer) — 06/01
13. L4 vs L7 load balancer, and why (Kore1) — 03/02
14. How do you keep a cache consistent with the DB? — 04/02
15. How do you shard, and what about hot keys/resharding? — 05/03
16. How do you do a transaction across services? (microservices.io) — 07/01-03
17. Exactly-once delivery: is it possible? — 07/04
18. Monolith vs microservices for a new product? — 08/01
19. Define SLO and error budget; how do they drive releases? (Google SRE) — 09/01
20. SSR vs CSR vs SSG vs ISR for a given page (GreatFrontEnd) — 10/01

## Hands-on tasks (all as JS simulations)

1. Capacity estimator (01/03)
2. Consistent hashing ring with virtual nodes, measuring key movement (05/03)
3. Token bucket and leaky bucket limiters (03/05)
4. Quorum read with read repair (06/03)
5. Raft-like election timeline (06/04)
6. Saga with compensation (07/02)
7. Cache hit-ratio and LRU simulator (04/02, 04/03)
8. Retry with exponential backoff + jitter and circuit breaker state machine (08/04)
9. Error-budget burn-rate calculator (09/01)
10. Load-balancer algorithms comparison (03/02)

## Auditor additions

Added by the independent audit (2026-10-26) after checking against DesignGurus and Educative senior question lists, KORE1 (AI/LLM rounds now in about half of 2026 loops), Exponent, Hello Interview problem breakdowns (Ticketmaster, job scheduler, web crawler, metrics monitoring), and GenAI interview guides (DataTalks.Club, KDnuggets, DesignGurus RAG service).

Core
| # | Topic | Lesson |
|---|---|---|
| 24 | Object/blob storage, pre-signed uploads, media variants and CDN delivery | 11/15, 11/16 |
| 25 | Distributed ID generation (Snowflake, shard-embedded ids) | 11/01, 11/15 |
| 26 | Geospatial indexing (geohash, quadtree, S2/H3, PostGIS) | 11/05, 11/19 |
| 27 | Full-text search: inverted index, BM25, sharded scatter-gather | 05/04, 11/13 |
| 28 | Time-series storage: compression, downsampling, retention, cardinality | 11/12 |
| 29 | Work queues: visibility timeout, acks, DLQ, delayed and priority jobs | 07/04, 11/11 |

Senior
| # | Topic | Lesson |
|---|---|---|
| 15 | RAG: chunking, embeddings, vector indexes (IVF/HNSW), hybrid retrieval, re-ranking, ACLs | 13/01 |
| 16 | LLM gateway: token rate limits, routing, fallbacks, exact/prompt/semantic caching | 13/02 |
| 17 | LLM cost and latency maths (tokens, TTFT, decode speed) | 13/02 |
| 18 | Streaming LLM output to the UI; chat UI front-end concerns | 13/03 |
| 19 | LLM evaluation and guardrails, prompt injection | 13/04 |
| 20 | Agents and tool calling at architecture level (budgets, approvals, durable state, MCP) | 13/04 |
| 21 | Leases and fencing for workers and schedulers | 06/04, 11/10 |
| 22 | Anti-entropy (Merkle trees), gossip, hinted handoff | 06/03, 11/14 |

Top asked case studies (beyond the original 20)
| # | Question | Lesson |
|---|---|---|
| 21 | Ticket booking (Ticketmaster) | 11/08 |
| 22 | Web crawler | 11/09 |
| 23 | Distributed task scheduler | 11/10 |
| 24 | Metrics / monitoring platform | 11/12 |
| 25 | Google Docs back end | 11/20 (front end 11/07) |
| 26 | Search engine | 11/13 |
| 27 | Distributed key-value store (Dynamo) | 11/14 |
| 28 | Instagram / photo sharing | 11/15 |
| 29 | Dropbox / Google Drive file sync | 11/16 |
| 30 | E-commerce checkout and inventory | 11/17 |
| 31 | Leaderboard | 11/18 |
| 32 | Proximity service (Yelp) | 11/19 |
| 33 | Job queue | 11/11 |
| 34 | LLM chat assistant / RAG system | 13/01-04 |

Hands-on
| # | Task | Exercise id |
|---|---|---|
| 11 | Seat hold with expiry and fencing | sd-seat-hold |
| 12 | URL frontier politeness | sd-crawl-politeness |
| 13 | Scheduler with leases and fencing | sd-sched-lease |
| 14 | Time-series downsampling | sd-downsample |
| 15 | Cosine top-k retrieval | sd-rag-cosine |
| 16 | Token cost estimation | sd-llm-cost |
| 17 | Semantic-cache hit check | sd-semantic-cache |
| 18 | Visibility timeout and DLQ | sd-jobq-visibility |
| 19 | BM25 ranking | sd-bm25 |
| 20 | Merkle-tree anti-entropy | sd-merkle |
| 21 | Inventory reservation with expiry | sd-inventory |
| 22 | Leaderboard ranks with ties | sd-leaderboard-ties |
| 23 | Grid radius search | sd-proximity-grid |
| 24 | Content-defined chunking dedupe | sd-cdc |
| 25 | Server-side OT sequencing | sd-collab-server-ot |
| 26 | SSE stream parsing across chunks | sd-sse-parse |
| 27 | Agent loop with budget and approval | sd-agent-loop |
| 28 | Retrieval evaluation (recall@k, MRR) | sd-llm-eval |
