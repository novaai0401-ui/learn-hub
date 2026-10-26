# Design Principles & Patterns track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/design-principles.md` (25 core + 3 added, 15 senior + 15 added, 20 top questions, 10 hands-on + 15 added).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (28) | 25 Covered, 1 Partial, 2 Missing = 89.3% | 28 Covered = **100%** |
| Senior (30) | 15 Covered, 11 Partial, 4 Missing = 50.0% | 30 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (25) | 10 Covered, 0 Partial, 15 Missing = 40.0% | 25 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 25/25, senior 15/15, top-20 20/20 and hands-on 10/10. Every author item graded Covered held up on a full read. The gaps were all in items the author's checklist did not list.

Final verify line: `50 lessons, 78 exercises, 78 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | OOP pillars | Covered | 01/02 all sections |
| 2 | Composition, fragile base class | Covered | 01/03 "The fragile base class" |
| 3 | SRP | Covered | 02/01 |
| 4 | OCP | Covered | 02/02 incl. "When the switch is fine" |
| 5 | LSP | Covered | 02/03 contract table, Square, method bivariance |
| 6-7 | ISP, DIP | Covered | 02/04 |
| 8-9 | DRY, KISS, YAGNI | Covered | 03/01 |
| 10-11 | Coupling, cohesion, connascence, SoC | Covered | 03/02 |
| 12 | Demeter, tell-don't-ask | Covered | 03/03 |
| 13-14 | Purity, functional core | Covered | 04/01, 04/02 |
| 15-17 | Creational | Covered | 05/01-05/03 |
| 18-20 | Structural | Covered | 06/01-06/03 |
| 21-25 | Behavioral | Covered | 07/01-07/05 |
| 26 | (added) Interpreter | Covered (R1 Partial: one Q&A in 12/01) | 07/06 new lesson |
| 27 | (added) GRASP | Covered (R1 Missing) | 03/04 "GRASP" |
| 28 | (added) REP/CCP/CRP/ADP/SDP/SAP | Covered (R1 Missing) | 03/04 "Package (component) principles" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1-3 | Front-end patterns, DI | Covered | 08/01-08/03 |
| 4-7 | Clean code, errors, smells, testability | Covered | 09/01-09/04 |
| 8-10 | API design, DDD | Covered | 10/01-10/03 |
| 11-14 | Parking lot, LRU/limiter, elevator/vending, notifications | Covered | 11/01-11/04 |
| 15 | When not to use a pattern | Covered | 12/02 scenario 2, 03/01 |
| 16 | (added) Hexagonal/clean boundaries in code | Covered (R1 Partial: one paragraph in 04/02, DIP in 02/04) | 10/04 "Three names, one rule", rule enforcement |
| 17 | (added) In-codebase event-driven design | Covered (R1 Partial: 10/03 dispatch-after-commit only) | 10/04 "Event-driven design inside one codebase" |
| 18 | (added) Anti-corruption layer | Covered (R1 Partial: a table row in 06/01) | 10/04 "Anti-corruption layer" |
| 19 | (added) Extensibility vs over-engineering | Covered (R1 Partial: YAGNI arguments, no decision criteria) | 10/04 "Extensibility vs over-engineering" |
| 20 | (added) LLD concurrency simulated | Covered (R1 Partial: prose only in 11/01, 11/02) | 11/05 new lesson, three simulations |
| 21 | (added) Server Components | Covered (R1 Partial: two sentences in 08/01) | 08/01 "Server Components: the split, moved across the network" |
| 22 | (added) Express 5 semantics | Covered (R1 Partial: one sentence in 07/04) | 07/04 "Express 4 vs Express 5" |
| 23-24 | (added) Splitwise, library | Covered (R1 Missing: names only in 12/03 practice list) | 11/06 |
| 25 | (added) Ticket booking, seat locking | Covered (R1 Partial: one Q&A in 12/03) | 11/07 |
| 26, 30 | (added) Tic-tac-toe/chess, snake and ladder | Covered (R1 Missing) | 11/08 |
| 27 | (added) Logger framework | Covered (R1 Partial: a composition exercise in 01/03) | 11/09 "Logger framework" |
| 28 | (added) Pub/sub | Covered (R1 Partial: observer vs pub/sub in 07/02) | 11/09 "Pub/sub system" |
| 29 | (added) TTL cache | Covered (R1 Partial: one line in 11/02 extensions) | 11/10 |

Top-20: all Covered in both rounds. Q1 02/*; Q2 02/04, 09/04; Q3 05/03; Q4 01/03; Q5 01/02; Q6 07/03; Q7 06/02; Q8 05/01; Q9 07/02; Q10 02/03; Q11 03/01; Q12 03/03; Q13 11/01 (now with simulated gates in 11/05); Q14-15 11/02; Q16 11/03; Q17 09/03; Q18 10/02-10/03; Q19 08/02; Q20 09/04.

Hands-on
| # | Task | Exercise |
|---|---|---|
| 1-10 | (author's) | `srp-user`, `ocp-rules`, `user-builder`, `macro-command`, `emitter-once`, `vending-fsm`, `map-lru`, `fixed-window`, `onion-order`/`support-chain`, `account-aggregate` |
| 11 | Interpreter | 07/06 `calc-interpreter`, `query-interpreter` |
| 12 | GRASP, package metrics | 03/04 `grasp-refactor`, `package-metrics` |
| 13 | Architecture rule, ACL, events | 10/04 `dependency-rule`, `acl-translator`, `event-queue-order` |
| 14-16 | Mutex, CAS, atomic store script | 11/05 `async-mutex`, `cas-vending`, `redis-token-bucket` |
| 17-18 | Splitwise, library | 11/06 `splitwise-simplify`, `shares-split`, `library-holds` |
| 19 | Seat locking | 11/07 `seat-hold`, `concurrent-holds` |
| 20 | Board games | 11/08 `ttt-counters`, `snake-ladder`, `knight-moves` |
| 21-22 | Logger, pub/sub | 11/09 `logger-levels`, `async-appender`, `pubsub-offsets` |
| 23 | TTL cache | 11/10 `ttl-lazy`, `ttl-sweep`, `single-flight` |
| 24 | Express async errors | 07/04 `express-async-handler` |
| 25 | RSC boundary | 08/01 `rsc-boundary` |

Each new LLD lesson follows requirements → entities → interfaces → patterns → extensions, with a run cell and checked exercises.

## Fact corrections

1. 07/05: iterator helpers support listed Chrome 122+, Firefox 131+ and Node 22+ only. Added Safari 18.4+ and Edge, listed the full method set plus `Iterator.from`, and noted that `Iterator.concat`/`zip` are not part of ES2025.
2. 07/04: "Express 5 (stable since 2024)" was right but imprecise. Now gives 5.0.0 released 9 Sep 2024, npm `latest` from 5.1.0 on 31 Mar 2025, Node 18+, and the real changes (async rejection forwarding, path-to-regexp 8 syntax, removed APIs, `req.body` undefined, `req.query` getter).
3. 07/02 mediator cell (output did not match the prose rule): the initial US state had `taxRate: 0` although the mediator's own rule sets US to 0.07. Fixed the initial state.

Confirmed correct, no change: TS 5.0 standard decorators and legacy `experimentalDecorators` (06/02); `useUnknownInCatchVariables` in `strict` since TS 4.4 (09/02); decorators still TC39 stage 3; React 19 error boundaries still class-only; RFC 9110 idempotency list.

## Expected outputs checked by hand

All 52 original exercises were derived by hand from the semantics, including the arithmetic, ordering and rounding. All 52 were correct: isolate-varies, temperature, payroll, compose-logger, srp-user, ocp-rules, lsp-birds, isp-store, dip-alert, dry-tax, control-coupling, stamp-coupling, tell-cart, pure-reducer, functional-core, validate-pipeline, parser-factory, user-builder, desingleton, promisify-adapter, dto-adapter, counter-decorator, menu-composite, payment-strategy, macro-command, emitter-once, traffic-light, support-chain, onion-order, paginate, count-visitor, observer-hook, with-defaults, greeter-di, guard-clauses, parse-age, param-object, feature-envy, fake-repo, cursor-pagination, email-vo, account-aggregate, pricing-strategies, map-lru, fixed-window, vending-fsm, elevator-dispatch, backoff-jitter, pref-chain, classify-change, write-through, kv-transactions.

The 26 new exercises' `expect` blocks were written by hand before I ran the solutions. Running them caught four of my own hand errors, each re-derived and corrected: the package-metrics table, the token-bucket line format, the greedy settlement order in `splitwise-simplify`, and a snake-ladder start position.

## Run-cell output vs prose check

All 87 TypeScript run cells across all 50 lessons were run from a scratchpad script with `npx tsx`, and each output was compared with what the surrounding text and comments claim.

- Existing lessons: 1 mismatch, the 07/02 mediator tax rate (fixed, see above). Everything else matched: the fragile base class count of 6, Square 16, the singleton SSR leak, decorator ordering, LOOK travel of 11, parking fees 9/18, LRU eviction order, and the others.
- New lessons, fixed before publishing: 11/09 pub/sub prose named the wrong worker for the retried message; 11/08 chess script made a white move on black's turn (it printed "illegal"); 11/05 actor demo left two stops unserved; the 11/08 snake-and-ladder log printed only the post-jump square; and a "fool's mate" comment that was really a back-rank mate.

## Checklist additions

Listed under "## Auditor additions" in `audit/topics/design-principles.md`: 3 core, 15 senior and 15 hands-on items.

## New and changed files

New lessons: 03/04 GRASP and package principles; 07/06 Interpreter; 10/04 Hexagonal, ACL and in-process events; 11/05 Concurrency in LLD; 11/06 Splitwise and library; 11/07 Ticket booking with seat locking; 11/08 Board games; 11/09 Logger and pub/sub; 11/10 TTL cache.

Expanded lessons: 07/04 (Express 4 vs 5 section, run cell, exercise); 08/01 (Server Components section, run cell, exercise); 07/05 (iterator helpers fact); 07/02 (mediator fix). The module.json descriptions were updated for 03, 07, 10 and 11.
