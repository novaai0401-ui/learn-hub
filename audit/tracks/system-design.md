# System Design track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/system-design.md` (23 core + 6 added, 14 senior + 8 added, 20 top questions + 14 added case studies, 10 hands-on + 18 added).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (29) | 25 Covered, 4 Partial, 0 Missing = 86.2% | 29 Covered = **100%** |
| Senior (22) | 15 Covered, 2 Partial, 5 Missing = 68.2% | 22 Covered = **100%** |
| Top asked (34) | 20 Covered, 10 Partial, 4 Missing = 58.8% | 34 Covered = **100%** |
| Hands-on (28) | 10 Covered, 2 Partial, 16 Missing = 35.7% | 28 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was 23/23 core, 14/14 senior, 20/20 top-20 and 10/10 hands-on: every original item was Covered on reading the passages. The gaps were all in the strengthened checklist (the author's flagged weak spots plus additions from current sources).

Final verify line: `66 lessons, 91 exercises, 91 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (before: 49 lessons, 57 exercises).

## Per-item grades (final)

Core (original 1-23, all Covered in round 1 and final)
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Interview method | Covered | 01/02 "The eight steps" |
| 2 | Estimation | Covered | 01/03 "The recipe", calculator, 2 exercises |
| 3 | DNS, TCP/UDP | Covered | 02/01 |
| 4 | HTTP versions, TLS 1.3 | Covered | 02/02 table, "TLS 1.3" |
| 5 | Polling, SSE, WebSockets | Covered | 02/03 |
| 6 | REST/gRPC/GraphQL | Covered | 02/04 |
| 7 | Scaling, statelessness | Covered | 03/01 |
| 8 | LB L4/L7, algorithms | Covered | 03/02 |
| 9 | Proxies, gateways | Covered | 03/03 |
| 10 | CDNs | Covered | 03/04 |
| 11 | Rate-limit algorithms | Covered | 03/05 |
| 12 | Cache strategies | Covered | 04/01 |
| 13 | Invalidation, eviction, stampede | Covered | 04/02 |
| 14 | Hit-ratio maths | Covered | 04/03 |
| 15 | SQL vs NoSQL | Covered | 05/01 |
| 16 | Replication | Covered | 05/02 |
| 17 | Sharding, consistent hashing | Covered | 05/03 |
| 18 | Indexing at scale | Covered | 05/04 |
| 19 | CAP, PACELC | Covered | 06/01 |
| 20 | Consistency models | Covered | 06/02 |
| 21 | Quorums | Covered | 06/03 |
| 22 | Raft | Covered | 06/04 |
| 23 | Queues vs logs | Covered | 07/04 |
| 24 | (added) Object storage, uploads, media | Covered (R1 Partial: a table row in 05/01 and one line on pre-signed uploads in 11/04) | 11/15 "Upload and processing pipeline", 11/16 "Chunking and dedupe" |
| 25 | (added) ID generation | Covered | 11/01 table + Snowflake exercise; 11/15 "IDs that carry their shard" |
| 26 | (added) Geospatial indexing | Covered | 11/05 "Geospatial indexing"; 11/19 sections 6-7 |
| 27 | (added) Search, BM25, scatter-gather | Covered (R1 Partial: inverted index only, no ranking or sharded serving) | 11/13 sections 6-7, 2 exercises |
| 28 | (added) Time-series storage | Covered (R1 Partial: a table row and one bullet in 12/03) | 11/12 section 7, 2 exercises |
| 29 | (added) Work queues | Covered (R1 Partial: DLQ paragraph in 07/04 only) | 11/11 sections 6-8 |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | 2PC | Covered | 07/01 |
| 2 | Sagas | Covered | 07/02 |
| 3 | Outbox, CDC, idempotency | Covered | 07/03 |
| 4 | Monolith to microservices | Covered | 08/01 |
| 5 | EDA, CQRS, ES | Covered | 08/02 |
| 6 | Hexagonal | Covered | 08/03 |
| 7 | Discovery, breakers, bulkheads, retries | Covered | 08/04 |
| 8 | C4, ADRs, ATAM-lite | Covered | 08/05 |
| 9 | Observability, SLOs | Covered | 09/01 |
| 10 | Security | Covered | 09/02 |
| 11 | Availability, DR | Covered | 09/03 |
| 12 | RADIO, rendering | Covered | 10/01 |
| 13 | State, micro-frontends | Covered | 10/02 |
| 14 | Budgets, PWA, design systems | Covered | 10/03, 10/04 |
| 15 | (added) RAG | Covered (R1 Missing) | 13/01 all sections, 2 exercises, 2 run cells |
| 16 | (added) LLM gateway | Covered (R1 Missing) | 13/02 "Rate limits", "Routing and fallbacks", "Caching" |
| 17 | (added) LLM cost and latency maths | Covered (R1 Missing) | 13/02 estimates, "Latency maths", sd-llm-cost |
| 18 | (added) Streaming to UI, chat FE | Covered (R1 Partial: one table cell in 02/03) | 13/03 all sections |
| 19 | (added) Evals, guardrails | Covered (R1 Missing) | 13/04 "Evaluation", "Guardrails" |
| 20 | (added) Agents, tool calling | Covered (R1 Missing) | 13/04 "Agents and tool calling", sd-agent-loop |
| 21 | (added) Leases and fencing for workers | Covered | 06/04 "Fencing tokens"; 11/10 section 6 |
| 22 | (added) Anti-entropy, gossip, handoff | Covered (R1 Partial: bullets in 06/03) | 11/14 sections 6, 8, 2 exercises |

Top asked
| # | Question | Grade | Evidence |
|---|---|---|---|
| 1-20 | original list | Covered | lessons listed in the checklist; each passage read |
| 21 | Ticket booking | Covered (R1 Partial: outline in 12/03) | 11/08 |
| 22 | Web crawler | Covered (R1 Partial: outline) | 11/09 |
| 23 | Task scheduler | Covered (R1 Partial: outline) | 11/10 |
| 24 | Metrics platform | Covered (R1 Partial: outline) | 11/12 |
| 25 | Google Docs back end | Covered (R1 Partial: one persistence paragraph in 11/07) | 11/20 |
| 26 | Search engine | Covered (R1 Partial) | 11/13 |
| 27 | Dynamo KV store | Covered (R1 Partial: pieces across 05/03, 06/02, 06/03) | 11/14 |
| 28 | Instagram | Covered (R1 Missing) | 11/15 |
| 29 | Dropbox | Covered (R1 Missing) | 11/16 |
| 30 | Checkout and inventory | Covered (R1 Partial: saga sim 07/02, FE outline 12/03) | 11/17 |
| 31 | Leaderboard | Covered (R1 Missing) | 11/18 |
| 32 | Proximity (Yelp) | Covered (R1 Partial: geohash in 11/05) | 11/19 |
| 33 | Job queue | Covered (R1 Partial) | 11/11 |
| 34 | LLM chat / RAG system | Covered (R1 Missing) | 13/01-04 |

Hands-on: original 1-10 Covered (exercise ids in the checklist). Additions 11-28 are all Covered by the exercise ids listed in the checklist; in round 1, 11 (12/03 had a run cell, no exercise) and 23 (11/05 nearest-driver haversine, not cell search) were Partial and the rest Missing.

Every new lesson follows the brief: requirements, estimates, API, data model, high-level design, deep dives, bottlenecks and trade-offs (case studies), at least one run cell, 2 checked exercises, and an Interview check with 5 Q&A.

## New and changed files

New: `11-case-studies/08` to `20` (13 lessons), `13-genai-systems/` (module.json + 4 lessons).
Changed: 01/01 (track map, Kafka link), 05/03 (run-cell reading note), 06/04 and 07/03 (Kafka links), 07/04 (Kafka links replacing plain "Kafka track" text), 11/07 (link to back-end lesson), 11/module.json, 12/03 (links to full case studies, description).

GenAI went in a new module 13 rather than renumbering interview prep, so no existing lesson URL changes.

## Fact check

All six facts the coordinator asked about are correct as written. I made no fact corrections.
- HTTP/2 server push removed in Chrome 106 (02/02): correct.
- INP replaced FID in March 2024 (10/03): correct.
- Gateway API v1.0 GA in October 2023 (03/03): correct.
- RFC 9700, OAuth 2.0 Security BCP, January 2025 (09/02): correct.
- KRaft production-ready in Kafka 3.3, ZooKeeper removed in 4.0 (06/04): correct.
- Next.js 15 `fetch` no longer cached by default (10/01): correct.

I also checked the facts in the new content: RFC 9309 robots.txt cache guidance, NGINX `proxy_buffering` default, Redis reverse-lex tie order in `ZREVRANGE`, Cassandra `gc_grace_seconds` default 10 days, SQS `maxReceiveCount` DLQ semantics, Lucene BM25 default since 6, the Gorilla paper's 1.37 bytes per sample, Instagram's 41/13/10 id layout, and MCP's introduction in late 2024.

## Expected outputs checked by hand

I recomputed these existing exercises from first principles, not from the author's solution: sd-avail-chain, sd-shortener-est, sd-base62-len, sd-dns-cache, sd-h1-h2, sd-sse-resume, sd-keyset, sd-hpa (against the real HPA formula and its 0.1 tolerance), sd-swrr (against NGINX smooth WRR), sd-prefix-route, sd-sliding-window, sd-token-cost, sd-cache-aside, sd-lfu, sd-cache-key, sd-size-cache (Zipf harmonic sums), sd-ryw, sd-salt, sd-inverted, sd-pacelc, sd-siblings, sd-quorum-table, sd-quorum-overlap, sd-fencing, sd-commit-index, sd-2pc-recover, sd-saga, sd-idem-key, sd-alo, sd-breaker, sd-retry, sd-shared-db, sd-projection, sd-slo, sd-snowflake (bit arithmetic), sd-receipts, sd-quiz-grade, sd-rubric. That is 38 exercises, and all were correct.

I derived every new exercise's expected output by hand before running it. Examples: the sd-bm25 idf is ln 2 and d1 scores 1.386; sd-downsample gives 240/9 = 26.67 against 22.50 for the average of averages; sd-llm-cost is 4,500 × $3/M + 400 × $15/M = $0.0195; and sd-semantic-cache scores q1 at 0.99/√0.9901 = 0.995.

## Run-cell output against the prose

I extracted and ran the run cells of every lesson with node (scratchpad script `sd_runcells.mjs`) and compared each output with the surrounding text: all 66 lessons, including every changed lesson.

Mismatches and fixes:
1. 05/03 consistent hashing: the text implies that adding a fifth node moves about 1/(N+1) = 20% of keys. The cell prints 25.6% with 100 vnodes and 7.6% with 1 vnode, where the load is badly skewed. I added a note that reads the output and explains the variance.
2. 11/20 (new): the rendezvous-hashing cell gave a lopsided 488/125 load because plain FNV-1a has weak avalanche, which contradicted the point of the lesson. I added the murmur3 finalizer used elsewhere in the track, and the loads are now 224 to 279.
3. 11/14 (new): the stale read printed `null`. The replicas now start at `cart[]`, so the stale value is visible.
4. 13/03 (new): the cancellation cell counted tokens with a side-effecting `map`, so the count was misleading. It now counts the tokens the generator actually yielded (4 of 11).

The cells in every other lesson match their prose. Examples: 11/01 gives `ZCpdjxe` (7 chars), 11/05 shows different geohash prefixes at the meridian, 12/02 gives 64 calls at 100% failure, and 05/04 measures a 0.80% false-positive rate against a ~1% claim.

## Checklist additions

See "## Auditor additions" in `audit/topics/system-design.md`: 6 core, 8 senior, 14 top-asked case studies and 18 hands-on tasks.
