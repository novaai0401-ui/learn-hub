# Design Principles & Patterns track: topic checklist (acceptance test)

Sources consulted:
- techinterview.org, Coding Interview: OOP Design Patterns and SOLID: https://www.techinterview.org/post/3233474138/coding-interview-oop-design-patterns-strategy-observer-factory-singleton-decorator-adapter-solid-principles/
- Adaface, SOLID principles interview questions: https://adaface.com/blog/solid-principles-interview-questions
- Indeed, SOLID Principles Interview Questions: https://in.indeed.com/career-advice/interviewing/solid-principles-interview-questions
- KindaTechnical, SOLID interview questions with examples: https://kindatechnical.com/technical-interview-preparation/solid-principles-interview-questions-with-examples.html
- DesignGurus, How to answer LLD questions: https://designgurus.io/answers/detail/how-to-answer-lld-questions-in-interview
- InterviewBit, Critical low-level design interview questions: https://www.interviewbit.com/blog/web-stories/12-critical-low-level-design-interview-questions/
- Hyring, Top 50 Low Level Design Interview Questions (2026): https://hyring.com/jobseeker-toolkit/interview-questions/technical/low-level-design
- Refactoring Guru pattern and smell catalog (structure via scraped mirror and the community TS repo): https://github.com/scraggo/design-patterns-refactoring-guru
- Syncfusion, essential React design patterns: https://www.syncfusion.com/blogs/post/react-design-patterns
- SecondTalent, Advanced DDD interview questions: https://www.secondtalent.com/interview-guide/ddd/
- DZone, DDD building blocks: https://dzone.com/articles/ddd-part-ii-ddd-building-blocks
- Hanselman, interview questions for senior engineers (style reference): https://www.hanselman.com/blog/NewInterviewQuestionsForSeniorSoftwareEngineers.aspx

Locations are `module/lesson`.

## Core topics
1. OOP pillars: encapsulation, abstraction, inheritance, polymorphism in TS — 01/02 — Covered
2. Composition over inheritance, fragile base class — 01/03 — Covered
3. SRP (reasons to change / actors) with refactor — 02/01 — Covered
4. OCP via polymorphism / strategy registry — 02/02 — Covered
5. LSP: Rectangle/Square, contracts (pre/postconditions) — 02/03 — Covered
6. ISP: fat interfaces split by client — 02/04 — Covered
7. DIP: depend on abstractions, constructor injection — 02/04 — Covered
8. DRY (knowledge, not text), rule of three, wrong abstraction — 03/01 — Covered
9. KISS and YAGNI — 03/01 — Covered
10. Coupling (kinds) and cohesion (kinds), connascence — 03/02 — Covered
11. Separation of concerns — 03/02 — Covered
12. Law of Demeter and tell-don't-ask — 03/03 — Covered
13. Immutability, pure functions, referential transparency — 04/01 — Covered
14. Side-effect isolation: functional core, imperative shell — 04/02 — Covered
15. Creational: factory method, abstract factory — 05/01 — Covered
16. Creational: builder, prototype — 05/02 — Covered
17. Singleton and why it is often an anti-pattern — 05/03 — Covered
18. Structural: adapter, facade — 06/01 — Covered
19. Structural: decorator, proxy — 06/02 — Covered
20. Structural: composite, bridge, flyweight — 06/03 — Covered
21. Behavioral: strategy, command — 07/01 — Covered
22. Behavioral: observer, mediator — 07/02 — Covered
23. Behavioral: state, memento — 07/03 — Covered
24. Behavioral: template method, chain of responsibility — 07/04 — Covered
25. Behavioral: iterator, visitor — 07/05 — Covered

## Senior topics
1. Front-end: container/presentational, hooks as strategy/observer — 08/01 — Covered
2. HOC as decorator, render props — 08/02 — Covered
3. Module pattern, DI in TypeScript (manual composition root, tokens) — 08/03 — Covered
4. Clean code: naming and functions — 09/01 — Covered
5. Error handling: exceptions vs Result, fail fast — 09/02 — Covered
6. Code smells and Fowler refactoring catalogue — 09/03 — Covered
7. Testability, seams, test doubles, DI — 09/04 — Covered
8. API design principles (least astonishment, consistency, versioning, idempotency) — 10/01 — Covered
9. DDD entities and value objects — 10/02 — Covered
10. DDD aggregates, repositories, domain events — 10/03 — Covered
11. LLD approach: requirements → entities → interfaces → patterns → extension; parking lot — 11/01 — Covered
12. LRU cache and rate limiter — 11/02 — Covered
13. Elevator and vending machine state machine — 11/03 — Covered
14. Notification system (observer + strategy + retry) — 11/04 — Covered
15. Pattern trade-offs: when NOT to use a pattern — 12/02 — Covered

## Top 20 asked questions
1. Explain SOLID with an example of each. (techinterview.org, Indeed) — 02/*
2. Give an example of DIP improving testability. (Adaface) — 02/04, 09/04
3. Why is Singleton considered an anti-pattern; what replaces it? (techinterview.org) — 05/03
4. Composition vs inheritance: when to use each? (KindaTechnical) — 01/03
5. Abstract class vs interface? (Glassdoor, via Hanselman-style lists) — 01/02
6. Strategy vs State difference? (techinterview.org) — 07/03
7. Decorator vs Proxy vs Adapter? (techinterview.org) — 06/02
8. Factory method vs abstract factory? (Refactoring Guru) — 05/01
9. Observer pattern and its memory-leak pitfalls? (techinterview.org) — 07/02
10. What is the Liskov Substitution Principle violation in Square extends Rectangle? (KindaTechnical) — 02/03
11. DRY vs WET; when is duplication acceptable? (Adaface) — 03/01
12. What is the Law of Demeter? (Adaface) — 03/03
13. Design a parking lot. (DesignGurus, InterviewBit) — 11/01
14. Design an LRU cache. (InterviewBit) — 11/02
15. Design a rate limiter. (InterviewBit) — 11/02
16. Design a vending machine / elevator. (Hyring) — 11/03
17. Name common code smells and the refactorings for them. (Refactoring Guru) — 09/03
18. Entity vs value object; what is an aggregate root? (SecondTalent, DZone) — 10/02, 10/03
19. HOCs vs render props vs hooks? (Syncfusion) — 08/02
20. How do you make code testable? (Adaface) — 09/04

## Hands-on tasks
1. Refactor an SRP-violating report class — 02/01
2. Replace a switch with an OCP strategy registry — 02/02
3. Builder with validation — 05/02
4. Undoable command stack — 07/01
5. Typed event emitter with unsubscribe — 07/02
6. Vending machine state pattern — 11/03
7. LRU cache O(1) — 11/02
8. Token-bucket rate limiter with injected clock — 11/02
9. Middleware chain of responsibility — 07/04
10. Money value object and Order aggregate invariants — 10/02, 10/03

## Auditor additions

Added 2026-10-26 by the independent audit after checking against: Larman's GRASP as summarised in
university course notes (CTU FEL GRASP slides, Tuebingen SE lecture 5) and jopr.org; Martin's
component principles (Clean Architecture, 2017); LLD question lists (levelup.gitconnected "Common
LLD questions in 2025", topmate "15 most-asked LLD problems", workat.tech machine-coding problems,
LeetCode interview reports); Express release notes (expressjs.com 2025-03-31 v5.1 post, changelog);
iterator-helpers support (openreplay guide, es-iterator-helpers README).

Core
26. Interpreter pattern (roles, tokenizer + recursive-descent parser, interpreter vs visitor) — 07/06
27. GRASP (Expert, Creator, Controller, Low Coupling, High Cohesion, Polymorphism, Pure Fabrication, Indirection, Protected Variations) — 03/04
28. Package/component principles REP, CCP, CRP, ADP, SDP, SAP with I/A/D metrics — 03/04

Senior
16. Hexagonal/clean architecture boundaries at code level, enforced dependency rule — 10/04
17. Event-driven design within one codebase (in-process bus, after-commit, ordering, isolation) — 10/04
18. Anti-corruption layer and context-map relationships — 10/04
19. Extensibility vs over-engineering decision criteria — 10/04
20. Concurrency in LLD, simulated (gates, distributed limiter, vending, elevator) — 11/05
21. React Server Components as the container/presentational boundary — 08/01
22. Express 5 middleware and async error semantics — 07/04
23. LLD: Splitwise — 11/06
24. LLD: library management — 11/06
25. LLD: movie ticket booking with seat locking — 11/07
26. LLD: tic-tac-toe and chess — 11/08
27. LLD: logger framework — 11/09
28. LLD: pub/sub system — 11/09
29. LLD: cache with TTL — 11/10
30. LLD: snake and ladder — 11/08

Hands-on
11. Interpreter: calculator and search-query interpreters — 07/06
12. GRASP refactor; package metrics and SDP — 03/04
13. Dependency-rule checker; ACL translator; queued event dispatch — 10/04
14. Async mutex — 11/05
15. Optimistic CAS for the last vending item — 11/05
16. Atomic token-bucket script for a shared store — 11/05
17. Splitwise debt simplification and shares split — 11/06
18. Library hold queue — 11/06
19. All-or-nothing seat hold with expiry; concurrent holds — 11/07
20. O(1) tic-tac-toe win, snake-and-ladder rules, knight moves — 11/08
21. Hierarchical logger levels; bounded async appender — 11/09
22. Pub/sub subscriber offsets — 11/09
23. TTL lazy expiry, stale-deadline sweeper, single-flight — 11/10
24. Express 4 async handler (what Express 5 does natively) — 07/04
25. RSC client-bundle boundary analysis — 08/01
