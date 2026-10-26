# LearnHub coverage audit: senior (10+ yrs) interview readiness

Date: 2026-10-25. Inputs: `audit/interview-topics.md` (checklist), `audit/curriculum-outline.md`, and keyword greps of every track's lesson files in `content/<track>/`. Each checklist bullet was graded Covered, Partial or Missing. A bullet was marked Partial or Missing only after a grep of the lessons, not from the outline alone. Some lessons were read in full and others only in the passages the greps hit. Treat grades within about 5 points of a threshold as judgment calls.

**Scoring:** coverage % = (Covered + 0.5 × Partial) / total items. Core, senior and top-20 are scored separately.

**Verdict rule applied:**
- **Sufficient:** core ≥ 90%, senior ≥ 75% and top-20 ≥ 85%, with no Missing core item.
- **Nearly sufficient:** not Sufficient, but every score is within 10 points of its target (core ≥ 80, senior ≥ 65, top-20 ≥ 75).
- **Insufficient:** anything else.

## Summary

| Track | Lessons | Exercises | Core % | Senior % | Top-20 % | Verdict |
|---|---|---|---|---|---|---|
| Python | 54 | 118 | 96 | 50 | 85 | Insufficient |
| JavaScript | 45 | 91 | 98 | 67 | 100 | Nearly sufficient |
| TypeScript | 36 | 72 | 98 | 73 | 98 | Nearly sufficient |
| Java | 35 | 57 | 90 (89.6) | 63 | 98 | Insufficient |
| Spring Boot | 33 | 42 | 90 (89.6) | 73 | 93 | Nearly sufficient |
| Hibernate / JPA | 35 | 50 | 94 | 83 | 93 | **Sufficient** |
| JSP & Servlets | 25 | 26 | 90 | 58 | 90 | Insufficient |
| PostgreSQL | 39 | 77 | 74 | 50 | 73 | Insufficient |
| MySQL | 25 | 33 | 90 (89.6) | 73 | 80 | Nearly sufficient |
| MongoDB | 30 | 54 | 82 | 68 | 83 | Nearly sufficient |
| Redis | 33 | 61 | 90 | 63 | 95 | Insufficient |

## Overall verdict

The curriculum is not yet sufficient on its own for 10+ year interviews. Only Hibernate/JPA meets every threshold.

Fundamentals are strong across the board: core coverage is 89% or higher in 9 of 11 tracks, and top-20 coverage is at least 80% in all but PostgreSQL. A candidate who works through it will handle most screening and mid-level rounds.

The consistent weakness is the senior layer: internals, operations, security, diagnosis and production tuning. Senior coverage reaches 75% only in Hibernate. Python, PostgreSQL and JSP sit at 58% or below. These are exactly the topics that separate a senior answer from a mid-level one.

PostgreSQL is the weakest track. It has no WAL, backup or replication material and only thin MVCC and bloat coverage.

Five tracks fall short mainly because of 1 to 3 missing lessons, not broad gaps:
- Python: descriptors, metaclasses and profiling.
- Java: serialization, reflection and proxies, and JPMS.
- Redis: security, plus bitmaps and HyperLogLog.
- JSP: async servlets and container internals.
- MySQL: privileges and slow-query diagnosis.

About 20 targeted lessons (the backlog below) would move every track to Sufficient or close to it.

---

## Python (`content\python`)

**Lessons:** 54 | **Exercises:** 118 | **Core:** 96% (24 covered / 0 partial / 1 missing of 25) | **Senior:** 50% (4 / 7 / 4 of 15) | **Top-20:** 85% (16 / 2 / 2 of 20) | **Verdict:** Insufficient (senior below 65%; one Missing core item)

### Strengths
- Core language model is strong: identity/interning/copy traps (content/python/12-idioms-and-gotchas/02-identity-equality-copy-traps.md), closures and late binding (content/python/03-functions/03-scope-legb-closures.md), generators with `send()`/`yield from` (content/python/07-iterators-generators-context-managers/02-generators.md).
- Concurrency covers GIL, race conditions, PEP 703 mention, ThreadPoolExecutor, asyncio gather/tasks/TaskGroup/Semaphore/to_thread (content/python/10-concurrency-and-performance/01-gil-threads-processes.md, 02-asyncio.md).
- Practical data-structure exercises, including an OrderedDict LRU cache (content/python/04-data-structures/04-collections-module.md).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: venv, pip, pyproject.toml, dependency pinning | Missing | prose (no venv in Pyodide); show a sample pyproject.toml and lock/pin strategy | new lesson in 08-exceptions-modules-stdlib |
| Senior: descriptor protocol (`__get__`/`__set__`/`__set_name__`, how property/methods work) | Missing | runnable exercise: write a typed/validated field descriptor; re-implement `property` | new lesson in 06-oop |
| Senior: metaclasses, 3-arg `type()`, `__init_subclass__`, `__class_getitem__` | Missing | runnable exercise: plugin registry via `__init_subclass__`, then same via metaclass; when not to use | new lesson in 06-oop |
| Senior: packaging (wheels, sdist, entry points, reproducible builds) | Missing | prose | new lesson in 08-exceptions-modules-stdlib (with venv lesson) |
| Senior: ORM/DB performance (SQLAlchemy sessions, N+1, async pooling) | Missing | prose plus sqlite3 N+1 demo as runnable exercise | new lesson in 10-concurrency-and-performance |
| Senior: CPython internals (bytecode, `dis`, attribute lookup order) | Partial (dis only shown for `+=` atomicity) | runnable exercise with `dis.dis` and lookup-order demo (data descriptor > instance dict > non-data) | content/python/10-concurrency-and-performance/01-gil-threads-processes.md or new descriptor lesson |
| Senior: memory profiling (`tracemalloc`, objgraph, cycles with `__del__`) | Partial (getrefcount, gc, weakref only) | runnable `tracemalloc` snapshot diff exercise; prose for objgraph | content/python/10-concurrency-and-performance/04-memory-slots-caching.md |
| Senior: profiling (`cProfile`, line_profiler, Cython/NumPy) | Partial (big-O, timeit, py-spy mention) | runnable `cProfile` + `pstats` exercise | content/python/10-concurrency-and-performance/03-big-o-of-builtins.md |
| Senior: free-threaded CPython and sub-interpreters | Partial (one sentence) | prose paragraph: PEP 703 build, PEP 684/734 sub-interpreters, impact on C extensions | content/python/10-concurrency-and-performance/01-gil-threads-processes.md |
| Senior: monkey patching, `__getattr__` vs `__getattribute__` | Partial (only via mock patching) | runnable exercise: lazy-attribute proxy with `__getattr__`, contrast `__getattribute__` recursion | content/python/06-oop/01-classes-and-dunder-methods.md |
| Senior: idiomatic design patterns (module singleton, strategy, registry decorator) | Partial | runnable exercise: registry decorator + strategy dict; singleton-by-module prose | content/python/12-idioms-and-gotchas/04-pythonic-idioms.md |
| Senior: security (`pickle`, `eval`, injection, secrets) | Partial (pickle only re multiprocessing; eval trap) | prose plus `ast.literal_eval`, parameterized sqlite3 query, `secrets` module runnable cell | content/python/12-idioms-and-gotchas/03-evaluation-and-scope-traps.md |
| Top-20 #8: metaclasses | Missing | see metaclass lesson above | new lesson in 06-oop |
| Top-20 #9: descriptors | Missing | see descriptor lesson above | new lesson in 06-oop |
| Top-20 #15: monkey patching | Partial | see `__getattr__` fix; add explicit "monkey patching" definition and risks | content/python/06-oop/01-classes-and-dunder-methods.md |
| Top-20 #17: profile and optimize | Partial | see cProfile fix; add an optimize-workflow Interview check | content/python/10-concurrency-and-performance/03-big-o-of-builtins.md |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Retry decorator with backoff | Yes | content/python/03-functions/04-decorators.md |
| Lazy prime / Fibonacci generator | Partial (primes via loops, not a lazy generator exercise) | content/python/02-control-flow-and-comprehensions/02-loops.md, 07-iterators-generators-context-managers/02-generators.md |
| LRU cache without lru_cache | Yes | content/python/04-data-structures/04-collections-module.md (Exercise 3) |
| Context manager (class + @contextmanager) | Yes | content/python/07-iterators-generators-context-managers/04-context-managers.md |
| Singleton via metaclass/decorator | No | - |
| Flatten nested list / deep-merge dicts | Partial (flatten only, no deep-merge) | content/python/07-iterators-generators-context-managers/02-generators.md |
| Group/aggregate with defaultdict/Counter; multi-key sort | Yes | content/python/04-data-structures/04-collections-module.md, 05-sorting-and-key-functions.md |
| Concurrent downloader (ThreadPoolExecutor and asyncio+semaphore) | Partial (pieces present, no paired exercise; threads must be simulated in Pyodide) | content/python/10-concurrency-and-performance/01-gil-threads-processes.md, 02-asyncio.md |
| Lazy log parsing pipeline + top-N | Partial (pipeline taught, no log/top-N exercise) | content/python/07-iterators-generators-context-managers/02-generators.md |
| pytest fixtures + mock.patch for external API | Partial (pytest fixtures in prose; mocking uses unittest) | content/python/11-testing/02-unittest.md, 03-mocking.md |

### Quality issues
- No confident factual errors found in grepped passages (small-int cache [-5, 256], GIL/I/O release, `x += 1` non-atomic, PEP 703 experimental in 3.13 are all correct).
- content/python/10-concurrency-and-performance/01-gil-threads-processes.md: free-threading is one sentence; should note 3.14 makes the free-threaded build officially supported (PEP 779), no longer just "experimental".
- `ParamSpec` (3.10 typing) not mentioned anywhere in content/python/09-typing; decorator typing lesson would be the natural home.

### Top backlog candidates
- New 06-oop lesson on descriptors (runnable: validated field, re-implement property) - fixes Top-20 #9 and senior item.
- New 06-oop lesson on metaclasses / `__init_subclass__` / registry + singleton - fixes Top-20 #8, design patterns, singleton task.
- Add cProfile/pstats and tracemalloc runnable exercises in module 10 - fixes Top-20 #17 and memory profiling.
- New prose lesson on venv/pip/pyproject/packaging - only Missing core item.
- `__getattr__`/`__getattribute__` + monkey patching exercise in 06-oop/01 - fixes Top-20 #15.


---

## JavaScript (`content/javascript`)

**Lessons:** 45 | **Exercises:** 91 | **Core:** 98% (23 covered / 1 partial / 0 missing of 24) | **Senior:** 67% (6 / 8 / 1 of 15) | **Top-20:** 100% (20 / 0 / 0 of 20) | **Verdict:** Nearly sufficient (senior is 8 points under the 75% target)

### Strengths
- Language fundamentals are deep and spec-driven, with runnable exercises: coercion and equality algorithms (01-values-and-types/02-coercion.md, 03-equality.md), hoisting/TDZ (02-variables-and-scope/02-hoisting-and-tdz.md), this/bind (03-functions/01-this-binding-rules.md, 02-call-apply-bind.md).
- Async is strong: event-loop ordering with starvation and rendering notes (07-async/03-event-loop-and-task-ordering.md), combinators plus AbortController (07-async/04-promise-combinators.md), a promise built from scratch (07-async/05-implementing-a-promise.md).
- Module 10-interview-implementations covers nearly every classic machine-coding task: deep clone with cycles, EventEmitter, LRU two ways, promise pool, bind/map/reduce/Promise.all polyfills.

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: browser rendering (critical rendering path, `defer` vs `async` scripts) | Partial | Add CRP steps (DOM, CSSOM, render tree, layout, paint, composite) and a script-loading table for `defer`/`async`/`type=module`; prose | content/javascript/09-patterns-and-modern-js/04-browser-apis.md |
| Senior: engine internals (JIT tiers Ignition/Sparkplug/Maglev/TurboFan) | Partial | Hidden classes, ICs and deopts are taught; add a JIT-tier pipeline paragraph and a shape-stability exercise (same-order constructor vs ad-hoc properties); prose plus runnable exercise | content/javascript/08-errors-modules-memory/04-performance-and-complexity.md |
| Senior: ordering puzzles with `process.nextTick`/`setImmediate` | Partial | Only a one-paragraph "Node notes"; add a simulated-queue exercise (nextTick queue, microtasks, timers, check) since the worker has no Node APIs; runnable exercise | content/javascript/07-async/03-event-loop-and-task-ordering.md |
| Senior: polyfill `call`, `apply`, `new` | Partial | bind and instanceof are done; add `myCall`/`myApply` (Symbol-keyed temp method) and `myNew` (Object.create, primitive-return rule); runnable exercise | content/javascript/10-interview-implementations/04-polyfills-and-compose.md |
| Senior: Node event loop phases, libuv thread pool, blocking the loop | Missing | Phases diagram (timers, pending, poll, check, close), what uses the thread pool (fs, dns.lookup, crypto, zlib), UV_THREADPOOL_SIZE, how sync CPU work blocks; prose | new lesson in 07-async |
| Senior: streams and backpressure, cancellation patterns | Partial | AbortController is covered; add backpressure (highWaterMark, `write()` returning false, `pipeline`) and a pull-based async-generator simulation; prose plus runnable exercise | new lesson in 07-async |
| Senior: web perf (requestIdleCallback, workers, SharedArrayBuffer/Atomics) | Partial | Workers/long tasks mentioned only; add worker messaging, transferables, SAB + Atomics with COOP/COEP requirement; prose | content/javascript/09-patterns-and-modern-js/04-browser-apis.md |
| Senior: security (XSS, CSRF, CSP, prototype pollution, eval) | Partial | Only passing mentions; add a security lesson with a runnable prototype-pollution exercise (unsafe merge vs `__proto__`/`constructor` guard, `Object.create(null)`) and prose for XSS/CSRF/CSP/SameSite | new lesson in 09-patterns-and-modern-js |
| Senior: reactive patterns (observable implementation) | Partial | Observer/pub-sub exists; add a mini Observable (subscribe/unsubscribe, map/filter operators, teardown); runnable exercise | content/javascript/09-patterns-and-modern-js/03-design-patterns.md |
| Senior: bundling/transpilation (Babel, Webpack/esbuild, polyfills vs transforms, browserslist, source maps) | Partial | Only "Interop and bundlers" section; add prose on syntax transforms vs runtime polyfills (core-js), browserslist targets, source maps; prose | content/javascript/08-errors-modules-memory/02-esm-vs-commonjs.md (or new lesson in 08) |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| debounce / throttle with leading/trailing | Yes | content/javascript/03-functions/06-debounce-throttle-memoize.md |
| Promise.all / allSettled / race / concurrency limit | Yes | 07-async/04-promise-combinators.md, 10-interview-implementations/03-promise-pool-and-async-utilities.md, 10-interview-implementations/04-polyfills-and-compose.md |
| bind / call / apply polyfills | Partial (bind only) | 03-functions/02-call-apply-bind.md, 10-interview-implementations/04-polyfills-and-compose.md |
| Deep clone with cycles, Dates, Maps/Sets | Yes | 10-interview-implementations/01-deep-clone-and-flatten.md |
| curry, compose/pipe, memoize | Yes | 03-functions/05-currying-and-partial-application.md, 09-patterns-and-modern-js/02-functional-patterns.md, 03-functions/06-debounce-throttle-memoize.md |
| Flatten, groupBy, chunk | Yes (chunk not a dedicated exercise) | 10-interview-implementations/01-deep-clone-and-flatten.md, 09-patterns-and-modern-js/05-es2020-plus-features.md |
| EventEmitter and pub-sub | Yes | 10-interview-implementations/02-event-emitter-and-lru-cache.md, 09-patterns-and-modern-js/03-design-patterns.md |
| LRU cache with Map | Yes | 10-interview-implementations/02-event-emitter-and-lru-cache.md |
| Event-loop ordering puzzles | Yes | 07-async/03-event-loop-and-task-ordering.md |
| getElementsByClassName / DOM traversal, delegation | Partial (delegation matcher only, no tree traversal) | 09-patterns-and-modern-js/04-browser-apis.md |
| Retry-with-backoff fetch + AbortController timeout | Partial (retry and abort taught separately) | 07-async/02-async-await.md, 07-async/04-promise-combinators.md |

### Quality issues
- No factual errors found in the passages checked (event loop Node notes, GC description, hidden classes/deopts, Promise.all non-cancellation are all accurate).
- content/javascript/04-objects-and-prototypes/03-classes-and-private-fields.md: the outline shows a truncated objective ("Use.") and only ~4 interview-check items; fix the objective text.
- Interview checks run about 4 items per lesson in modules 04-10; acceptable but thinner than modules 01-03 (~5).

### Top backlog candidates
- New security lesson (XSS/CSRF/CSP plus a runnable prototype-pollution exercise); high frequency for senior front-end loops.
- New Node event-loop/libuv lesson with a simulated nextTick/setImmediate ordering exercise.
- Add `myCall`/`myApply`/`myNew` polyfill exercises to 10-interview-implementations/04-polyfills-and-compose.md.
- Combined `fetchWithRetry` exercise (backoff + AbortSignal.timeout per attempt) in 10-interview-implementations/03-promise-pool-and-async-utilities.md.
- Critical rendering path and `defer`/`async` script table in 09-patterns-and-modern-js/04-browser-apis.md, plus a fake-DOM getElementsByClassName traversal exercise.


---

## TypeScript (`typescript`)

**Lessons:** 36 | **Exercises:** 72 | **Core:** 98% (23 covered / 1 partial / 0 missing of 24) | **Senior:** 73% (8 / 6 / 1 of 15) | **Top-20:** 98% (19 / 1 / 0 of 20) | **Verdict:** Nearly sufficient

### Strengths
- Type-level toolkit is thorough and pairs every type with a runtime function: content/typescript/05-type-level-toolkit/02-mapped-types-and-key-remapping.md, 03-conditional-types-and-infer.md (incl. `[T] extends [U]`), 05-utility-types-reimplemented.md.
- Interview-puzzle module covers type-challenges style work (DeepPartial/DeepReadonly, Flatten, UnionToIntersection, `<const T>`, string manipulation): content/typescript/09-interview-type-puzzles/.
- Variance has a dedicated lesson with `in`/`out` annotations and runnable exercises (content/typescript/04-generics/03-variance-intuition.md); narrowing, discriminated unions, assertion functions and `satisfies` are well covered in content/typescript/03-unions-and-narrowing/.

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: Modules, namespaces, `.d.ts`, triple-slash directives | Partial | Add a section on `/// <reference types|path|lib>` and when it is still needed, plus a short `namespace` example (prose) | content/typescript/06-classes-and-modules/03-modules-declaration-files-and-declare.md |
| Top-20 #10: declaration files and triple-slash directives | Partial | Same as above; add an Interview check Q on triple-slash (prose) | content/typescript/06-classes-and-modules/03-modules-declaration-files-and-declare.md |
| Senior: Generic inference pitfalls (`NoInfer`, inference sites, `<const T>`) | Partial | `NoInfer` (TS 5.4) is absent; add a section on inference sites and `NoInfer<T>` with a runnable exercise (e.g. `createFSM(states, initial: NoInfer<S>)`) | content/typescript/04-generics/01-generic-functions-and-constraints.md |
| Senior: Type-safe APIs (builder/fluent, overload vs generic) | Partial | Event maps covered; add a typed builder that accumulates keys in a generic (runnable exercise) | content/typescript/04-generics/02-generic-interfaces-classes-and-defaults.md |
| Senior: Large-codebase performance (project refs, incremental, skipLibCheck, instantiation explosion) | Partial | Add `incremental`/`tsBuildInfo`, `tsc --extendedDiagnostics`/`--generateTrace`, interface-over-intersection guidance (prose) | content/typescript/10-migration-and-tooling/02-tsconfig-for-real-projects.md |
| Senior: Runtime validation vs static types (zod, `z.infer`) | Partial | Only mentioned in passing; build a mini schema library (`object/string/number` + `Infer<typeof schema>`) as a runnable exercise (no npm needed) | new lesson in 07-async-and-errors or content/typescript/08-react-and-node/03-typing-node-and-express-handlers.md |
| Senior: ESM/CJS interop, `node16`/`bundler`, dual-package hazards | Partial | Add `esModuleInterop`, `exports` conditions, dual-package hazard, `.mts/.cts` (prose) | content/typescript/10-migration-and-tooling/02-tsconfig-for-real-projects.md |
| Senior: Testing types (`tsd`, `expectTypeOf`) | Missing | Teach `Expect<Equal<A,B>>` helpers and `@ts-expect-error` as type tests; mention tsd/vitest `expectTypeOf` (prose plus static examples) | content/typescript/09-interview-type-puzzles/01-deep-partial-and-deep-readonly.md or new lesson in 09-interview-type-puzzles |
| Senior: Decorators and metadata for DI (under the hood) | Partial | Explain `emitDecoratorMetadata` + `reflect-metadata` (`design:paramtypes`) and simulate a tiny DI container with a Map registry (runnable exercise) | content/typescript/06-classes-and-modules/02-abstract-classes-implements-and-decorators.md |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Implement utility types from scratch (MyPartial ... DeepReadonly) | Yes | content/typescript/05-type-level-toolkit/05-utility-types-reimplemented.md; content/typescript/09-interview-type-puzzles/01-deep-partial-and-deep-readonly.md |
| Type guard / assertion function narrowing a union | Yes | content/typescript/03-unions-and-narrowing/04-type-predicates-and-assertion-functions.md |
| State machine / API response with discriminated unions + exhaustive switch | Yes | content/typescript/03-unions-and-narrowing/03-discriminated-unions-and-exhaustiveness.md |
| Generic `fetchJson<T>` and typed event emitter | Partial (emitter yes, no fetchJson exercise) | content/typescript/04-generics/02-generic-interfaces-classes-and-defaults.md; content/typescript/07-async-and-errors/03-typed-async-utilities.md |
| Type `pipe`/`compose` with overloads or variadic tuples | No | (only an untyped middleware pipeline in content/typescript/08-react-and-node/03-typing-node-and-express-handlers.md) |
| Convert JS module to strict TS | Yes | content/typescript/10-migration-and-tooling/01-jsdoc-allowjs-and-checkjs.md; 03-incremental-migration-strategy.md |
| `.d.ts` for untyped lib; augment Express `Request` | Partial (prose/static, exercises are runtime guards) | content/typescript/06-classes-and-modules/03-modules-declaration-files-and-declare.md; content/typescript/08-react-and-node/03-typing-node-and-express-handlers.md |
| Typed form/validator schema with derived type | Partial (validate body exercise, no schema-derived type) | content/typescript/08-react-and-node/03-typing-node-and-express-handlers.md |
| Debug variance error (callback params) | Yes | content/typescript/04-generics/03-variance-intuition.md; content/typescript/02-functions-and-objects/01-function-types-and-parameters.md |

### Quality issues
- content/typescript/09-interview-type-puzzles/01-deep-partial-and-deep-readonly.md: "limit around 50 levels for some paths, 1000 for tail recursion" is vague. More accurate: the instantiation depth limit is 100 for ordinary recursive instantiations, raised to 1000 for tail-recursive conditional types (TS 4.5+); also a 5M instantiation-count cap. Suggest rewording.
- No other factual errors found while grepping. Runtime note is correct: lessons state the in-browser runtime does not type-check, so many type-only topics rely on static snippets; type tests would help verify them.

### Top backlog candidates
- Add a typed `pipe`/`compose` exercise using variadic tuples/overloads (common live-coding ask).
- Add a mini zod-like schema exercise with `Infer<typeof schema>` (runtime validation + derived types).
- Add `NoInfer` and inference-site pitfalls to generics lesson 04/01.
- Add type-testing section (`Expect<Equal<>>`, `@ts-expect-error`, tsd/expectTypeOf).
- Expand tsconfig lesson with ESM/CJS dual-package hazards, `incremental`, and compiler performance tracing; add triple-slash directives to 06/03.


---

## Java (`content/java`)

**Lessons:** 35 | **Exercises:** 57 | **Core:** 89.6% (20 covered / 3 partial / 1 missing of 24) | **Senior:** 63.3% (6 / 7 / 2 of 15) | **Top-20:** 97.5% (19 / 1 / 0 of 20) | **Verdict:** Insufficient (senior below 65%; core has 1 Missing item)

### Strengths
- Collections internals are deep and runnable: bucket arithmetic, treeification, resize, CHM, LRU via access order, fail-fast iterators (content/java/05-collections/02-hashmap-internals-and-concurrenthashmap.md, 03-ordering-lru-and-iterators.md), plus from-scratch HashMap/LRU/bounded buffer (content/java/10-patterns-and-interview-exercises/04-lru-cache-custom-hashmap-and-producer-consumer.md).
- Concurrency track covers JMM happens-before, DCL with volatile, final-field semantics, ReentrantLock/ReadWriteLock, CAS, LongAdder, deadlock conditions and a deadlock-free transfer exercise, CompletableFuture and poison-pill pipeline (content/java/07-concurrency/*).
- Classic gotchas are taught with predict-the-output code: Integer cache 127/128, Long.equals(127), string pool, return-in-finally, suppressed exceptions (content/java/01-syntax-and-types/02-wrappers-and-autoboxing.md, 03-exceptions/02-finally-and-try-with-resources.md).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Serialization (`Serializable`, `serialVersionUID`, `transient`, why discouraged) | Missing | Add lesson with ObjectOutputStream round-trip to a byte array, transient field, serialVersionUID mismatch; runnable exercise | new lesson in 09-modern-java-and-io |
| Object cloning (`Cloneable`, shallow vs deep) | Partial | Add section: broken shallow clone of a mutable list, fix with copy constructor; runnable exercise | content/java/02-oop/05-equals-hashcode-and-immutability.md |
| Reflection, annotations (retention, custom), dynamic proxies | Partial | New lesson: custom `@Retention(RUNTIME)` annotation read via reflection, `java.lang.reflect.Proxy` logging proxy; runnable exercise | new lesson in 08-jvm-and-memory (or 10-patterns) |
| I/O vs NIO, `java.time` | Partial | Add java.time section (Instant vs LocalDateTime vs ZonedDateTime, Duration/Period, immutability, DST); runnable exercise | content/java/09-modern-java-and-io/03-io-and-nio-basics.md |
| GC tuning/selection, reading GC logs, G1 mixed collections | Partial | Add G1 regions/mixed GC, `-Xlog:gc*` sample log walkthrough, Xms=Xmx rationale; prose | content/java/08-jvm-and-memory/02-garbage-collection-and-reference-types.md |
| Thread dump analysis, lock contention, false sharing | Partial | Add annotated jstack excerpt (BLOCKED/WAITING), false sharing + `@Contended`; prose | content/java/07-concurrency/03-locks-atomics-and-deadlock.md |
| Virtual threads: structured concurrency, vs reactive | Partial | Add StructuredTaskScope (preview) and reactive comparison; prose (read-only example) | content/java/09-modern-java-and-io/02-records-sealed-and-pattern-matching.md |
| JIT internals: deoptimization, JMH pitfalls | Partial | Expand with deopt triggers, dead-code elimination, JMH Blackhole; prose | content/java/08-jvm-and-memory/03-class-loading-jit-and-leaks.md |
| Classloader issues (NoClassDefFoundError vs ClassNotFoundException), custom loaders | Partial | Add comparison table and a custom ClassLoader/URLClassLoader demo; runnable exercise | content/java/08-jvm-and-memory/03-class-loading-jit-and-leaks.md |
| Streams performance: boxing, fork-join pitfalls, spliterators | Partial | Add IntStream vs Stream<Integer> boxing, spliterator/source splittability; prose | content/java/06-functional-java/03-streams-and-collectors.md |
| JPMS, strong encapsulation, `--add-opens` | Missing | Add module-info.java, exports vs opens, `--add-opens` for reflection frameworks; prose | new lesson in 09-modern-java-and-io |
| Security: deserialization gadgets, `SecureRandom`, TLS | Missing | Add with serialization lesson: ObjectInputFilter, SecureRandom vs Random, TLS basics; prose | new lesson in 09-modern-java-and-io (serialization) |
| Off-heap, `ByteBuffer`, FFM API | Partial | Add FFM (Java 22 final) Arena/MemorySegment overview; prose | content/java/09-modern-java-and-io/03-io-and-nio-basics.md |
| Top-20 #17 G1 and GC tuning | Partial | Covered by GC tuning fix above | content/java/08-jvm-and-memory/02-garbage-collection-and-reference-types.md |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Thread-safe Singleton (enum, DCL, holder) | Yes | content/java/10-patterns-and-interview-exercises/01-creational-patterns.md |
| Create and fix a deadlock | Yes | content/java/07-concurrency/03-locks-atomics-and-deadlock.md |
| LRU cache (LinkedHashMap / DLL+HashMap) | Yes | content/java/05-collections/03-ordering-lru-and-iterators.md, 10-patterns-and-interview-exercises/04-lru-cache-custom-hashmap-and-producer-consumer.md |
| Producer-consumer (BlockingQueue and wait/notify) | Yes | content/java/07-concurrency/04-completablefuture-and-producer-consumer.md, 10-patterns-and-interview-exercises/04-... |
| Immutable class with defensive copies, equals/hashCode | Yes | content/java/02-oop/05-equals-hashcode-and-immutability.md |
| Stream exercises (groupBy dept, top-N, word freq, flatten) | Yes | content/java/06-functional-java/03-streams-and-collectors.md |
| Reverse string / palindrome / Fibonacci / binary search | Partial (no Fibonacci recursion; binary search only via Arrays) | content/java/10-patterns-and-interview-exercises/03-strings-arrays-and-linked-lists.md |
| Custom HashMap / bucket indexing | Yes | content/java/10-patterns-and-interview-exercises/04-lru-cache-custom-hashmap-and-producer-consumer.md |
| Simple thread pool / Semaphore rate limiter | No | (Semaphore only mentioned in 09-modern-java-and-io/02-...) |
| CompletableFuture.allOf with exception handling | Yes | content/java/07-concurrency/04-completablefuture-and-producer-consumer.md |

### Quality issues
- content/java/08-jvm-and-memory/02-garbage-collection-and-reference-types.md: "ZGC ... generational in 21" is imprecise: Generational ZGC was opt-in in 21 (`-XX:+ZGenerational`), became default in 23, and non-generational mode was removed in 24.
- `CyclicBarrier` absent entirely and `Semaphore` only a one-line mention, though both are core `java.util.concurrent` items.
- No factual errors found in spot checks (Integer cache, TimSort stability, HashMap resize thresholds, pinning before Java 24, G1 default since 9 all correct).

### Top backlog candidates
- Add Serialization + deserialization security lesson (serialVersionUID, transient, ObjectInputFilter) with runnable round-trip exercise.
- Add Reflection/annotations/dynamic proxy lesson with runnable custom-annotation + Proxy exercise (also underpins Spring interview answers).
- Add Semaphore rate limiter / CyclicBarrier / simple thread pool exercise in 07-concurrency.
- Expand GC tuning (G1 regions, mixed GC, GC log reading) and thread-dump analysis prose.
- Add JPMS and java.time sections.


---

## Spring Boot (`content/spring-boot`)

**Lessons:** 33 | **Exercises:** 42 | **Core:** 89.6% (19 covered / 5 partial / 0 missing of 24) | **Senior:** 73.3% (7 / 8 / 0 of 15) | **Top-20:** 92.5% (17 / 3 / 0 of 20) | **Verdict:** Nearly sufficient (core is 0.4 points under 90 and senior is 1.7 points under 75)

### Strengths
- Proxy and transaction internals are deep and runnable. Lessons cover JDK vs CGLIB proxies, self-invocation fixes (split bean, self-injection, `AopContext`, `TransactionTemplate`), propagation including NESTED, savepoints and `TransactionSynchronization`, and rollback rules with isolation: content/spring-boot/05-aop-and-proxies/*.md and content/spring-boot/04-data-access/02-transaction-propagation.md, 03-rollback-rules-and-isolation.md.
- The container is modelled in plain Java: a reflection-based DI container, the lifecycle order, prototype-in-singleton, and cycle detection, in content/spring-boot/01-ioc-and-di/*.md. Auto-configuration has a hand-rolled conditional loader with exclusions in content/spring-boot/02-boot-fundamentals/01-starters-and-auto-configuration.md.
- The production and interview material is strong: retry plus a CLOSED/OPEN/HALF_OPEN circuit breaker, probes and graceful shutdown, JVM sizing in containers, and an idempotency-key and outbox design. See content/spring-boot/09-microservices-production/*.md and content/spring-boot/10-interview/03-design-questions.md.

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: Spring vs Boot, embedded servers (Jetty/Undertow), executable jar | Partial | Prose: how to swap Tomcat for Jetty or Undertow by excluding the starter, the nested executable-jar layout and `JarLauncher` | content/spring-boot/02-boot-fundamentals/01-starters-and-auto-configuration.md |
| Core: `@Component`/`@Service`/`@Repository`/`@Controller`/`@Configuration`, `@Bean` | Partial | Prose plus a small table: `@Repository` exception translation, `@Configuration` full mode vs lite `@Bean` (proxyBeanMethods). A runnable model of the lite-mode double instantiation would help | content/spring-boot/01-ioc-and-di/01-why-spring-and-ioc.md |
| Core: Logging (Logback, per-package levels, structured logging) | Partial | Prose: `logging.level.<pkg>`, `logback-spring.xml` with `<springProfile>`, Boot 3.4 `logging.structured.format.console=ecs` | new lesson in 09-microservices-production (or a section in 02-observability-probes-shutdown.md) |
| Core: DevTools, hot reload, Maven/Gradle plugin, jar vs war | Partial | Prose: DevTools restart classloader, why it is disabled in a packaged jar, `SpringBootServletInitializer` for a war | content/spring-boot/09-microservices-production/03-docker-12-factor-kubernetes.md |
| Core: Spring Boot 3 changes (Jakarta, Java 17, native, observability) | Partial | Prose checklist: the `javax`-to-`jakarta` migration, Java 17 baseline, AOT/native, Micrometer Observation, ProblemDetail, RestClient | content/spring-boot/10-interview/01-rapid-fire-core.md |
| Senior: Custom starter plus auto-config with `@ConfigurationProperties` | Partial | Runnable exercise: an autoconfigure module with `@ConditionalOnProperty` plus a properties record, registered via `AutoConfiguration.imports`, with `@AutoConfigureAfter` ordering (extend the plain-Java loader) | content/spring-boot/02-boot-fundamentals/01-starters-and-auto-configuration.md |
| Senior: Reactive (WebFlux/Reactor/R2DBC), backpressure, virtual threads | Partial | Prose plus a plain-Java backpressure model (a `Flow.Subscriber` with `request(n)`). Add `spring.threads.virtual.enabled` and when not to use reactive | new lesson in 09-microservices-production |
| Senior: Spring Cloud (config, discovery, gateway, tracing, Sleuth replacement) | Partial | Prose: Config Server, Eureka or Kubernetes DNS, Gateway, Sleuth replaced by Micrometer Tracing | content/spring-boot/09-microservices-production/02-observability-probes-shutdown.md |
| Senior: Startup performance (lazy init, CDS, AOT, native reflection hints) | Partial | Prose: `spring.main.lazy-initialization`, `RuntimeHintsRegistrar`, closed-world constraints | content/spring-boot/09-microservices-production/03-docker-12-factor-kubernetes.md |
| Senior: HikariCP tuning, timeouts, open-in-view false, Flyway/Liquibase | Partial | Prose for pool sizing and OSIV. Runnable exercise for a versioned-migration runner model (V1__, V2__, checksum) on SQLite | new lesson in 04-data-access |
| Senior: API versioning, HATEOAS, OpenAPI | Partial | Prose: URI vs header versioning, springdoc-openapi, a brief HATEOAS note | content/spring-boot/10-interview/03-design-questions.md |
| Senior: Boot internals (run sequence, refresh, EnvironmentPostProcessor, SpringApplicationRunListener) | Partial | Prose plus an exercise ordering the run-listener events (starting, environmentPrepared, contextPrepared, started, ready) | content/spring-boot/10-interview/01-rapid-fire-core.md |
| Top-20 #14: Embedded server; disable the web server | Partial | Prose: `spring.main.web-application-type=none`, `WebApplicationType` deduction | content/spring-boot/02-boot-fundamentals/01-starters-and-auto-configuration.md |
| Top-20 #16: New features in Spring Boot 3 | Partial | Same as the Boot 3 core fix | content/spring-boot/10-interview/01-rapid-fire-core.md |
| Top-20 #20: JPA connection plus migrations | Partial | Same as the Flyway fix | new lesson in 04-data-access |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| CRUD REST API with validation, `@ControllerAdvice`, pagination | Partial (the pieces exist separately; there is no end-to-end CRUD exercise) | content/spring-boot/03-mvc-and-rest/02-*.md, 03-exception-handling-and-validation.md |
| Custom auto-config or starter with `@ConditionalOnProperty` and `@ConfigurationProperties` | Partial (conditional loader exercise, but no properties binding in the starter) | content/spring-boot/02-boot-fundamentals/01-starters-and-auto-configuration.md |
| `@Transactional` self-invocation bug; rollback on a checked exception | Yes | content/spring-boot/05-aop-and-proxies/02-self-invocation-pitfall.md, 04-data-access/03-rollback-rules-and-isolation.md |
| JWT authentication with the security filter chain | Yes | content/spring-boot/07-security/02-jwt-bearer-tokens.md |
| Actuator health indicator plus a custom Micrometer metric | Partial (health aggregation exercise; the custom metric is prose only) | content/spring-boot/02-boot-fundamentals/04-actuator-and-health.md, 09-microservices-production/02-*.md |
| `@WebMvcTest` with MockMvc; `@DataJpaTest` with Testcontainers | Partial (modelled in plain Java; real tests need the spring-lab project) | content/spring-boot/08-testing/*.md |
| `OncePerRequestFilter` for correlation IDs | Partial (filter-chain model exists; no correlation-ID exercise) | content/spring-boot/03-mvc-and-rest/04-filters-interceptors-and-cors.md |
| `@Cacheable` plus eviction | Yes | content/spring-boot/06-caching-scheduling-async/01-cache-abstraction.md |
| `@Async` with a custom executor | Yes | content/spring-boot/06-caching-scheduling-async/03-async-and-executors.md |
| Profiles and externalized config for dev/prod | Yes | content/spring-boot/02-boot-fundamentals/02-externalized-configuration-and-profiles.md |

### Quality issues
- No factual errors found in the spot checks. The Boot 2.6 `allow-circular-references=false` default and the Boot 2.0 CGLIB default (`proxyTargetClass=true`) are both stated correctly.
- `jakarta`/`javax` appears in no lesson. For a Boot 3 track this is a conspicuous omission, and it is the most common "what changed in Boot 3" answer.
- `ResponseStatusException` is never mentioned, even though the exception-handling lesson covers ProblemDetail.
- Bulkhead and time limiter are absent from the Resilience4j section in content/spring-boot/09-microservices-production/01-http-clients-and-resilience.md.
- HikariCP and open-in-view appear only as debugging-scenario rows in content/spring-boot/10-interview/02-debugging-scenarios.md. The interview check there is thin; there is no tuning explanation.

### Top backlog candidates
- Add a Spring Boot 3 migration section (Jakarta, Java 17, AOT/native, Observation API, RestClient) to 10-interview/01-rapid-fire-core.md.
- Add a 04-data-access lesson on HikariCP, open-in-view and Flyway/Liquibase, with a runnable migration-runner exercise on SQLite.
- Extend the auto-configuration exercise into a full custom starter (`@ConfigurationProperties` plus `@ConditionalOnProperty` plus `@AutoConfigureAfter`).
- Add a reactive/WebFlux vs virtual-threads lesson with a `Flow` backpressure model.
- Add an end-to-end CRUD exercise (validation, ProblemDetail, paging) plus a correlation-ID `OncePerRequestFilter` exercise.


---

## Hibernate & JPA (`content/hibernate-jpa`)

**Lessons:** 35 | **Exercises:** 50 | **Core:** 94% (22 covered / 3 partial / 0 missing of 25) | **Senior:** 83% (11 / 3 / 1 of 15) | **Top-20:** 93% (17 / 3 / 0 of 20) | **Verdict:** Sufficient

### Strengths
- Performance core is deep and SQL-driven: N+1 detection, JOIN FETCH vs entity graph, `@BatchSize`/SUBSELECT, `MultipleBagFetchException`, cartesian products (content/hibernate-jpa/06-fetching-n-plus-one/*.md, content/hibernate-jpa/09-caching-performance/03-cartesian-products.md).
- ID generation and batching explain why IDENTITY disables JDBC batching, along with pooled optimizers and `order_inserts` (content/hibernate-jpa/02-entity-mapping/01-id-generation-strategies.md, content/hibernate-jpa/09-caching-performance/02-batching-and-indexes.md).
- Concurrency covers `@Version`, retrying on `OptimisticLockException`, `@OptimisticLocking`, pessimistic modes and isolation anomalies (content/hibernate-jpa/08-transactions-concurrency/*.md). The capstone drill diagnoses from logs (content/hibernate-jpa/10-production-and-interview/03-interview-drill.md).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: EntityManager vs Session, EMF vs SessionFactory, thread safety | Partial | Add a section saying EMF/SessionFactory is thread-safe, heavyweight and one per DB, while EM/Session is not thread-safe, cheap and one per unit of work. Prose plus a short interview check | content/hibernate-jpa/01-orm-foundations/01-jpa-vs-hibernate-vs-spring-data.md |
| Core: persist/save/merge/update/saveOrUpdate; get vs load/getReference | Partial | Add a comparison table covering Session `save`/`update`/`saveOrUpdate` (deprecated in Hibernate 6), Spring Data `save` (persist-or-merge via `isNew`), and `find` vs `getReference` (proxy, deferred `EntityNotFoundException`). Needs a runnable exercise predicting the SQL | content/hibernate-jpa/05-persistence-context/01-entity-states-persist-merge.md |
| Core: batching + `StatelessSession` | Partial | Add a `StatelessSession` subsection (no persistence context, no cascades or dirty checking, for bulk loads). Prose | content/hibernate-jpa/09-caching-performance/02-batching-and-indexes.md |
| Senior: multi-tenancy (DATABASE/SCHEMA/DISCRIMINATOR) | Missing | Add a new lesson on the three strategies, `CurrentTenantIdentifierResolver`, `@TenantId` (Hibernate 6) and trade-offs. Prose plus a plain-Java model of a tenant filter | new lesson in 10-production-and-interview |
| Senior: Hibernate 6 changes (SQM, type system, `@JdbcTypeCode`), Jakarta 3.x | Partial | Add a "What changed in 6" section: SQM, `javax`→`jakarta`, removal of the legacy Criteria API, `@SQLRestriction` replacing `@Where`. Prose | content/hibernate-jpa/01-orm-foundations/01-jpa-vs-hibernate-vs-spring-data.md |
| Senior: Hibernate vs jOOQ vs Spring Data JDBC vs JDBC | Partial | Add a "when not to use an ORM" decision table that includes Spring Data JDBC. Prose | content/hibernate-jpa/10-production-and-interview/03-interview-drill.md |
| Senior: HikariCP interplay, statement caching, long transactions | Partial | Add pool sizing, connection held for the whole transaction/OSIV, and lock contention from long transactions. Prose | content/hibernate-jpa/08-transactions-concurrency/01-transactional-and-isolation.md |
| Top-20 Q2: SessionFactory vs Session (thread safety) | Partial | Same fix as the core EM/Session item | content/hibernate-jpa/01-orm-foundations/01-jpa-vs-hibernate-vs-spring-data.md |
| Top-20 Q3: get() vs load()/getReference() | Partial | Same fix as the core persist/save item; `getReference` currently appears only as a code comment in the relationships lesson | content/hibernate-jpa/05-persistence-context/01-entity-states-persist-merge.md |
| Top-20 Q5: persist/save/merge/update | Partial | Same fix as the core persist/save item | content/hibernate-jpa/05-persistence-context/01-entity-states-persist-merge.md |

Minor sub-item omissions inside otherwise Covered bullets (no grade change): `@IdClass`, `@NamedQuery`, `setFirstResult/setMaxResults` (only `Pageable` is shown), `TransactionRequiredException`, streaming results (`getResultStream`).

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Bidirectional @OneToMany/@ManyToOne with helpers | Yes | 03-relationships/01-many-to-one-and-one-to-many.md, 03-relationships/05-bidirectional-sync-equals-hashcode.md |
| Reproduce and fix N+1 | Yes | 06-fetching-n-plus-one/01-03 |
| @Version + retry on OptimisticLockException | Yes | 08-transactions-concurrency/02-optimistic-locking.md, 10-production-and-interview/03-interview-drill.md |
| JOINED vs SINGLE_TABLE SQL comparison | Yes | 04-inheritance/01-single-table.md, 04-inheritance/02-joined.md |
| DTO projection (constructor expression / interface) | Yes | 06-fetching-n-plus-one/04-dto-projections-and-pagination.md |
| Batch inserts with SEQUENCE verified via logs | Yes | 02-entity-mapping/01-id-generation-strategies.md, 09-caching-performance/02-batching-and-indexes.md |
| Spring Data repo: derived, @Query, pagination, Specification | Partial (Specification is prose only) | 07-queries/03-spring-data-derived-queries.md, 07-queries/02-criteria-and-native.md |
| Soft delete with @SQLDelete/@SQLRestriction | Yes | 10-production-and-interview/02-auditing-soft-delete-envers.md |
| @EmbeddedId + @ManyToMany join entity | Yes | 03-relationships/03-many-to-many.md |
| L2 cache hit/miss via statistics | Partial (strategies taught; no exercise reading hit/miss statistics) | 09-caching-performance/01-second-level-and-query-cache.md |

### Quality issues
- I found no factual errors in the passages I sampled: the IDENTITY batching claim, the default `@ManyToOne` EAGER, and the query cache warning are all correct.
- content/hibernate-jpa/01-orm-foundations/01-jpa-vs-hibernate-vs-spring-data.md: the lesson never uses the word `SessionFactory` and never discusses thread safety. Both are among the most-asked Hibernate questions.
- content/hibernate-jpa/05-persistence-context/01-entity-states-persist-merge.md: the lesson covers only the JPA API (persist/merge/remove/detach). It doesn't mention Session `save`/`update`/`saveOrUpdate` or their deprecation in Hibernate 6, which interviewers still ask about.

### Top backlog candidates
- Add `find` vs `getReference` and `save`/`update`/`saveOrUpdate` vs `persist`/`merge`, with a predict-the-SQL exercise (05-persistence-context/01).
- Add SessionFactory/EMF vs Session/EM thread-safety and lifecycle (01-orm-foundations/01).
- Add a new multi-tenancy lesson in 10-production-and-interview.
- Add an L2 cache hit/miss statistics exercise and a runnable `Specification` exercise.
- Add a Hibernate 6 / Jakarta changes section, plus `StatelessSession` and HikariCP/long-transaction prose.


---

## JSP & Servlets (`content/jsp`)

**Lessons:** 25 | **Exercises:** 26 | **Core:** 90% (21 covered / 3 partial / 1 missing of 25) | **Senior:** 58% (5 / 4 / 3 of 12) | **Top-20:** 90% (17 / 2 / 1 of 20) | **Verdict:** Insufficient (senior below 65%, and one core item is Missing: async servlets)

### Strengths
- Servlet fundamentals are thorough: the lifecycle with load-on-startup, thread safety with a racy-counter fix exercise, and ServletConfig vs ServletContext (content/jsp/01-servlet-fundamentals/01-container-and-lifecycle.md, 04-thread-safety.md, 03-context-config-and-deployment.md).
- Sessions and security get real depth: session fixation with `changeSessionId()`, HttpOnly/Secure cookies, and XSS/CSRF with an encoding exercise (content/jsp/02-request-handling/03-cookies-and-sessions.md, content/jsp/07-security-and-performance/01-xss-and-csrf.md, 02-session-hijacking-and-fixation.md).
- The EL/JSTL/custom-tag material is strong and has runnable mini-evaluators and a SimpleTag exercise (content/jsp/04-beans-and-el/*, content/jsp/05-jstl-and-custom-tags/03-custom-tags-and-tag-files.md).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Async servlets (`asyncSupported`, `AsyncContext`), Servlet 3.1 non-blocking I/O (`ReadListener`/`WriteListener`) | Missing | Model `startAsync`/`complete` with an ExecutorService that frees the container thread; add prose on the non-blocking listeners. Runnable exercise | new lesson in 02-request-handling |
| Servlet vs CGI | Partial | Add a short comparison of process-per-request vs one instance with a thread per request. Prose | content/jsp/01-servlet-fundamentals/01-container-and-lifecycle.md |
| File upload (`@MultipartConfig`, `Part`) | Partial | Only mentioned as a cause of null parameters. Add a modelled `Part` handling exercise with size limits (`maxFileSize`). Runnable exercise | content/jsp/02-request-handling/01-parameters-headers-get-post.md |
| JSP actions (`jsp:forward` absent) | Partial | Add `jsp:forward` with `jsp:param`, and say that output already buffered is discarded. Prose | content/jsp/04-beans-and-el/01-javabeans-and-standard-actions.md |
| Container threading model, thread pool tuning, NIO connectors | Missing | Explain Tomcat's maxThreads, acceptCount and NIO connector, and blocking vs async. Prose plus a simulated pool-saturation exercise | content/jsp/06-spring-mvc-with-jsp/03-embedded-tomcat-jasper-and-packaging.md |
| Declarative security (`<security-constraint>`, JAAS/container-managed auth) | Partial | Add web.xml security-constraint, login-config and role mapping. Prose | content/jsp/07-security-and-performance/02-session-hijacking-and-fixation.md |
| Session clustering, sticky sessions, Redis/Spring Session, Serializable attributes | Partial | Only brief mentions exist. Add a section on replication vs sticky vs externalized sessions. Prose | content/jsp/02-request-handling/03-cookies-and-sessions.md |
| Web-app memory leaks (classloader on redeploy, ThreadLocal, static refs, session bloat) | Missing | No hits for classloader or ThreadLocal. Add a section plus a "fix the ThreadLocal leak in a filter" exercise. Runnable exercise | new lesson in 07-security-and-performance |
| Servlet 4.0-6.0 features (HTTP/2 push, which was removed in 6.1) | Partial | SCI/addServlet are covered, HTTP/2 is not. Add a version timeline table. Prose | content/jsp/01-servlet-fundamentals/03-context-config-and-deployment.md |
| Embedded Tomcat connection limits, keep-alive, graceful shutdown | Partial | Add `server.tomcat.*` properties and `server.shutdown=graceful`. Prose | content/jsp/06-spring-mvc-with-jsp/03-embedded-tomcat-jasper-and-packaging.md |
| Testing servlets (Mockito mocks, MockHttpServletRequest, embedded container tests) | Missing | Add a lesson that tests a servlet with hand-rolled fakes or Mockito, plus Spring MockMvc. Runnable exercise (plain Java fakes) | new lesson in 08-migration-and-interview |
| Q1 Servlet vs CGI | Partial | Same fix as the core item above. Prose | content/jsp/01-servlet-fundamentals/01-container-and-lifecycle.md |
| Q11 Async servlets | Missing | Same fix as the async core item. Runnable exercise | new lesson in 02-request-handling |
| Q12 File uploads | Partial | Same fix as the file-upload core item. Runnable exercise | content/jsp/02-request-handling/01-parameters-headers-get-post.md |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Login servlet with HttpSession, logout/invalidate, protected redirect | Partial | content/jsp/02-request-handling/03-cookies-and-sessions.md (exercise rotates the id on login; there is no full protected-page flow) |
| Auth/logging Filter with @WebFilter and ordering | Yes | content/jsp/02-request-handling/04-filters-and-listeners.md (rate-limiting filter); content/jsp/01-servlet-fundamentals/03-context-config-and-deployment.md (matching order) |
| Servlet + JSP MVC CRUD with c:forEach and EL | Partial | content/jsp/05-jstl-and-custom-tags/01-jstl-core.md and content/jsp/06-spring-mvc-with-jsp/* (pieces only, no end-to-end CRUD) |
| File upload with @MultipartConfig | No | none |
| Custom tag (SimpleTagSupport) plus TLD | Yes | content/jsp/05-jstl-and-custom-tags/03-custom-tags-and-tag-files.md |
| Convert a scriptlet JSP to JSTL/EL with escaping | Partial | content/jsp/04-beans-and-el/03-el-operators-empty-and-escaping.md and content/jsp/07-security-and-performance/01-xss-and-csrf.md (escaping is taught; there is no conversion exercise) |
| ServletContextListener to initialize a connection pool | Partial | content/jsp/02-request-handling/04-filters-and-listeners.md (listeners are taught; there is no pool-initialization exercise) |
| Forward vs redirect, request vs session scope | Yes | content/jsp/02-request-handling/02-forward-redirect-include.md (flash attributes across a redirect) |
| Async servlet offloading work to an executor | No | none |

### Quality issues
- No factual errors found in the lessons sampled while grepping.
- The coverage of `jsp:forward` and the JSTL `sql` tag library is thin. That is reasonable, since `sql` is discouraged, but say so in one line in content/jsp/05-jstl-and-custom-tags/01-jstl-core.md.
- Hidden form fields, a classic session-tracking answer, appear nowhere. Add one line to content/jsp/02-request-handling/03-cookies-and-sessions.md.

### Top backlog candidates
- New async-servlet lesson (AsyncContext plus executor, with non-blocking I/O as prose). This fixes the only Missing core item and Q11.
- File-upload exercise with `@MultipartConfig`/`Part` (Q12, and it is a hands-on task).
- Memory leaks and the container threading model (classloader/ThreadLocal leaks, maxThreads/NIO connectors). This is senior-level and high-signal.
- A servlet-testing lesson (fakes or Mockito, plus MockMvc).
- End-to-end login and protected-page flow plus an MVC CRUD exercise.


---

## PostgreSQL (`content/postgres`)

**Lessons:** 39 | **Exercises:** 77 | **Core:** 74% (13 covered / 8 partial / 2 missing of 23) | **Senior:** 50% (3 / 9 / 3 of 15) | **Top-20:** 72.5% (12 / 5 / 3 of 20) | **Verdict:** Insufficient

### Strengths
- SQL querying is thorough and runnable: joins incl. semi/anti and LATERAL (content/postgres/03-joins/*), CTEs and recursive CTEs (content/postgres/05-subqueries-and-ctes/03-recursive-ctes.md), window functions plus gaps-and-islands (content/postgres/06-window-functions/*).
- Modification and concurrency basics are well done: RETURNING, ON CONFLICT and MERGE (content/postgres/07-modification-and-transactions/02-upsert-on-conflict-and-merge.md), an accurate isolation table with SSI/40001 retry and write skew (07/03), SKIP LOCKED queues and advisory locks (07/04).
- Indexing and planning: composite/covering, partial/expression/GIN incl. jsonb_path_ops, EXPLAIN ANALYZE with BUFFERS, pg_stats, CREATE STATISTICS (content/postgres/08-indexing-and-performance/*).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: PG vs MySQL/other RDBMS | Partial | Short comparison table (MVCC impl, extensibility, types, standards) - prose | content/postgres/11-interview-problems/03-rapid-fire-concepts.md |
| Core: Architecture (postmaster, backends, shared buffers, WAL, bgwriter, checkpointer, autovacuum) | Missing | New lesson with process/memory diagram - prose | new lesson in 08-indexing-and-performance (or new 12-internals-and-operations module) |
| Core: MVCC tuple versions, xmin/xmax, visibility, bloat | Partial | Expand beyond one paragraph; runnable cell selecting `xmin, xmax, ctid` before/after UPDATE - runnable exercise | content/postgres/07-modification-and-transactions/03-transactions-savepoints-and-isolation.md |
| Core: VACUUM/autovacuum tuning, wraparound | Partial | Add autovacuum thresholds/scale factors, per-table storage params, wraparound age queries - prose + runnable `age(datfrozenxid)` cell | content/postgres/08-indexing-and-performance/03-explain-analyze-vacuum.md |
| Core: WAL, checkpoints, PITR, pg_dump/pg_basebackup | Missing | New lesson on WAL, checkpoints, backup types and PITR restore flow - prose | new lesson in 12-internals-and-operations |
| Core: Replication (streaming, slots, logical, hot standby, Patroni) | Partial | Expand the one bullet into a lesson (sync/async, slots, logical pub/sub, failover) - prose | new lesson in 12-internals-and-operations |
| Core: Connection pooling, max_connections and memory | Partial | Pool modes (session/transaction/statement), sizing - prose | new lesson in 12-internals-and-operations |
| Core: FTS + extensions (PostGIS, pg_stat_statements, pgcrypto) | Partial | Add extension overview (CREATE EXTENSION, pgcrypto, PostGIS) - prose; FTS ranking exercise | content/postgres/09-postgres-types/04-enums-uuid-and-full-text-search.md |
| Core: Security (roles, GRANT, RLS, pg_hba.conf, SSL) | Partial | New lesson: roles/GRANT/REVOKE, RLS policy runnable exercise, pg_hba prose | new lesson in 10-design-views-functions-triggers |
| Core: Monitoring (pg_stat_activity, pg_stat_user_tables, pg_locks, slow log) | Partial | Runnable queries against stat views + log_min_duration_statement prose | content/postgres/08-indexing-and-performance/03-explain-analyze-vacuum.md |
| Senior: HOT, fillfactor, visibility map, pgstattuple, pg_repack | Partial | Deep-dive section, fillfactor DDL exercise - prose + runnable | content/postgres/08-indexing-and-performance/03-explain-analyze-vacuum.md |
| Senior: Autovacuum per table, vacuum crisis, xmin horizon | Partial | Incident playbook (find long txns, slots, prepared xacts) - prose | new lesson in 12-internals-and-operations |
| Senior: Plan debugging (JIT, parallel query, work_mem spills, pg_hint_plan) | Partial | Add JIT/parallel/plan-instability notes, spill detection in EXPLAIN - prose + runnable | content/postgres/08-indexing-and-performance/03-explain-analyze-vacuum.md |
| Senior: Index strategy (write amplification, REINDEX CONCURRENTLY, Hash/SP-GiST) | Partial | Section on cost of indexes and index bloat - prose | content/postgres/08-indexing-and-performance/02-partial-expression-and-gin-indexes.md |
| Senior: SSI internals, FOR UPDATE vs optimistic concurrency | Partial | Version-column optimistic update exercise - runnable exercise | content/postgres/07-modification-and-transactions/04-locks-deadlocks-and-queues.md |
| Senior: Replication lag, synchronous_commit, CDC/Debezium, split-brain | Missing | Prose in replication lesson | new lesson in 12-internals-and-operations |
| Senior: Partitioning at scale (partition-wise joins, global uniqueness) | Partial | Add pitfalls: unique must include partition key, partition-wise join - prose + runnable | content/postgres/10-design-views-functions-triggers/01-normalization-keys-and-partitioning.md |
| Senior: Sharding (Citus, app-level), FDW | Partial | Prose section on sharding options and postgres_fdw | new lesson in 12-internals-and-operations |
| Senior: Memory/config tuning (shared_buffers, effective_cache_size, max_wal_size...) | Missing | Config tuning lesson - prose | new lesson in 12-internals-and-operations |
| Senior: High write throughput (COPY, unlogged, batching, sequence cache) | Partial | COPY / multi-row insert / unlogged section - prose + runnable batch insert | content/postgres/07-modification-and-transactions/02-upsert-on-conflict-and-merge.md |
| Senior: PgBouncer transaction-pool limitations | Missing | Prepared statements, SET, advisory locks, LISTEN break in txn mode - prose | pooling lesson in 12-internals-and-operations |
| Senior: Version-specific features PG13-18 | Partial | "What's new" table (incremental sort, MERGE, SQL/JSON, async I/O in 18, uuidv7) - prose | content/postgres/11-interview-problems/03-rapid-fire-concepts.md |
| Top20 #1 MVCC | Partial | See core MVCC fix | 07/03 |
| Top20 #7 WAL | Missing | See WAL lesson | new lesson in 12-internals-and-operations |
| Top20 #8 Replication config | Partial | See replication lesson | new lesson in 12-internals-and-operations |
| Top20 #11 Sharding | Partial | See sharding fix | new lesson in 12-internals-and-operations |
| Top20 #15 pg_stat_activity monitoring | Partial | See monitoring fix | 08/03 |
| Top20 #16 pg_hba.conf | Missing | See security lesson | new lesson in 10-design-views-functions-triggers |
| Top20 #17 Backup strategies | Missing | See WAL/backup lesson | new lesson in 12-internals-and-operations |
| Top20 #18 Table bloat detection/fix | Partial | See HOT/pgstattuple fix | 08/03 |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Window function queries (top-N, running totals, gaps/islands) | Yes | content/postgres/06-window-functions/*, content/postgres/11-interview-problems/01-nth-highest-and-top-per-group.md |
| Anti-joins / aggregates | Yes | content/postgres/03-joins/03-semi-and-anti-joins.md, content/postgres/04-aggregation/01-group-by-and-having.md |
| Read EXPLAIN ANALYZE, propose index, verify with BUFFERS | Partial | content/postgres/08-indexing-and-performance/03-explain-analyze-vacuum.md (exercises are on pg_stats, not plan-to-index) |
| Composite/partial index design | Yes | content/postgres/08-indexing-and-performance/01-btree-composite-and-covering.md, 02-partial-expression-and-gin-indexes.md |
| Recursive CTE | Yes | content/postgres/05-subqueries-and-ctes/03-recursive-ctes.md |
| Upsert ON CONFLICT DO UPDATE | Yes | content/postgres/07-modification-and-transactions/02-upsert-on-conflict-and-merge.md |
| PL/pgSQL function/trigger with exception handling | Yes | content/postgres/10-design-views-functions-triggers/03-sql-and-plpgsql-functions.md, 04-triggers-and-audit-logs.md |
| Query and index jsonb | Yes | content/postgres/09-postgres-types/02-jsonb.md |
| Job queue with SKIP LOCKED | Partial | content/postgres/07-modification-and-transactions/04-locks-deadlocks-and-queues.md (single-connection runtime, concurrency on paper) |
| Zero-downtime schema change | Partial | content/postgres/01-relational-basics-and-ddl/04-altering-tables-and-the-catalog.md (NOT VALID, lock_timeout in prose; no exercise) |

### Quality issues
- No factual errors found in the sections spot-checked (isolation table in 07/03, VACUUM/statistics in 08/03, rapid-fire in 11/03).
- Operations topics (replication, pooling) exist only as one-line bullets in content/postgres/11-interview-problems/03-rapid-fire-concepts.md; too thin for a senior grilling.
- Concurrency lessons (07/03, 07/04) cannot demo two sessions; consider a scripted two-session interleaving walkthrough to compensate.

### Top backlog candidates
- New "internals and operations" module: architecture, WAL/checkpoints, backups/PITR, replication (fills 2 core Missing and 3 top-20 Missing).
- Security lesson: roles/GRANT, runnable RLS exercise, pg_hba.conf and SSL.
- MVCC/bloat deep-dive with runnable xmin/xmax/ctid demo, HOT, fillfactor, pgstattuple, autovacuum tuning, wraparound.
- Monitoring and tuning lesson: pg_stat_activity/pg_locks/pg_blocking_pids, pg_stat_statements, memory/config settings.
- PgBouncer pool modes and transaction-mode limitations.


---

## MySQL (`content/mysql`)

**Lessons:** 25 | **Exercises:** 33 | **Core:** 90% (20 covered / 3 partial / 1 missing of 24) | **Senior:** 73% (7 / 8 / 0 of 15) | **Top-20:** 80% (12 / 8 / 0 of 20) | **Verdict:** Nearly sufficient (core is 89.6%, just under 90, and one core item is Missing: users and privileges)

### Strengths
- Very good InnoDB internals and indexing: clustered vs secondary indexes, PK choice and the UUID problem, leftmost prefix, covering indexes, EXPLAIN columns, and a list of reasons an index gets skipped (content/mysql/01-overview-and-architecture/03-innodb-internals.md, content/mysql/07-indexes-and-explain/01-clustered-and-secondary-indexes.md, content/mysql/07-indexes-and-explain/02-composite-covering-and-explain.md).
- Strong concurrency coverage: isolation levels mapped to anomalies, MVCC read views, record/gap/next-key/insert-intention/IX locks, lost update fixes (atomic, FOR UPDATE, optimistic version), SKIP LOCKED, deadlock prevention (content/mysql/08-transactions-and-locking/01-acid-and-isolation.md, content/mysql/08-transactions-and-locking/02-locks-and-deadlocks.md).
- Classic problems are runnable: Nth highest per dept, dedupe, gaps and islands, keyset pagination (content/mysql/10-interview-prep/01-classic-sql-problems.md, content/mysql/10-interview-prep/02-mysql-rapid-fire.md).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: user management and privileges (`GRANT`, roles, auth plugins) | Missing | Prose plus static fences: CREATE USER, GRANT/REVOKE, least privilege, 8.0 roles (CREATE ROLE, SET DEFAULT ROLE), caching_sha2_password vs mysql_native_password. Optional runnable cell that models a privilege table and checks access with a join. | new lesson in 06-modifying-data-and-programmability (or 01-overview-and-architecture) |
| Core: backups (`mysqldump`, `mysqlpump`, XtraBackup, binlog PITR) | Partial | Prose: logical vs physical, `--single-transaction`, PITR flow (restore full backup, replay with `mysqlbinlog --stop-datetime`), restore testing, RPO/RTO. mysqlpump is deprecated in 8.0.34 and removed in 8.4; say so. | new lesson in 09-replication-and-scaling |
| Core: slow query log, performance_schema (query cache removal is covered) | Partial | Prose plus static fences: `slow_query_log`, `long_query_time`, `log_queries_not_using_indexes`, `sys.statement_analysis`, `events_statements_summary_by_digest`, pt-query-digest workflow. | new lesson "Finding slow queries" in 07-indexes-and-explain |
| Core: full-text and spatial indexes | Partial | Prose: `FULLTEXT`, `MATCH ... AGAINST` natural/boolean mode, stopwords, min token size, the ngram parser; SPATIAL R-tree in one paragraph. | content/mysql/07-indexes-and-explain/01-clustered-and-secondary-indexes.md |
| Senior: buffer pool instances, redo log sizing, `sync_binlog` trade-offs | Partial | Prose table: `innodb_buffer_pool_instances`, `innodb_redo_log_capacity` (8.0.30+), the 1/1 "double one" durability setting vs relaxed settings for replicas. | content/mysql/01-overview-and-architecture/03-innodb-internals.md |
| Senior: replication topologies (GR/InnoDB Cluster, split-brain, multi-DC, failover with Orchestrator/ProxySQL) | Partial | Prose: single vs multi-primary GR, quorum and majority loss, why to avoid cross-DC GR (use ClusterSet or async between DCs), failover tooling, fencing. | content/mysql/09-replication-and-scaling/01-replication.md |
| Senior: online schema changes (INPLACE/INSTANT, pt-osc, gh-ost) | Partial | Proper section: the ALGORITHM/LOCK matrix, metadata-lock pile-ups, how pt-osc (triggers) and gh-ost (binlog) differ, cut-over, throttling. | new lesson in 02-ddl-types-and-schema-design |
| Senior: query optimization (hints, histograms, index merge, SELECT *) | Partial | Prose: `ANALYZE TABLE ... UPDATE HISTOGRAM`, `/*+ INDEX() JOIN_ORDER() */` hints, index_merge union/intersection, why SELECT * defeats covering indexes. | content/mysql/07-indexes-and-explain/02-composite-covering-and-explain.md |
| Senior: monitoring (performance_schema, sys schema, pt-query-digest) | Partial | Same new "Finding slow queries" lesson; runnable exercise that ranks a simulated digest table by total latency. | new lesson in 07-indexes-and-explain |
| Senior: charset migration `utf8` to `utf8mb4`, collation performance | Partial | Prose: the 767/3072-byte index prefix limit, ALTER ... CONVERT TO CHARACTER SET, mixed-collation join pitfalls, `_0900_ai_ci` vs `_bin`. | content/mysql/02-ddl-types-and-schema-design/03-dates-enum-charset.md |
| Senior: JSON columns with generated columns and indexes | Partial | Static fence: a `->>` generated column plus an index, a multi-valued index, and when to normalize instead. SQLite runnable cell using `json_extract`. | content/mysql/02-ddl-types-and-schema-design/02-numeric-and-string-types.md |
| Senior: batch processing (chunked deletes, INSERT ... SELECT locking, bulk load) | Partial | Runnable exercise: delete in PK-range batches (loop simulated by repeated statements). Prose on INSERT...SELECT taking S next-key locks on the source, and LOAD DATA tuning. | content/mysql/06-modifying-data-and-programmability/01-upserts-and-modification-patterns.md |
| Top-20 #9: master-slave vs master-master | Partial | Prose: active-active risks (conflicts, auto_increment_increment/offset), and why active-passive is the usual choice. | content/mysql/09-replication-and-scaling/01-replication.md |
| Top-20 #11: Group Replication across data centers | Partial | Covered by the topology fix above. | content/mysql/09-replication-and-scaling/01-replication.md |
| Top-20 #12: triggers per table | Partial | One paragraph: since 5.7.2 you can have several triggers per timing/event, ordered with FOLLOWS/PRECEDES. Before that the limit was 6 per table. | content/mysql/06-modifying-data-and-programmability/02-views-triggers-procedures.md |
| Top-20 #15: fixing "Using filesort"/"Using temporary" | Partial | Prose plus a worked before/after: an index matching GROUP BY/ORDER BY, the equality-then-sort column order, and avoiding mixed ASC/DESC (or using descending indexes). | content/mysql/07-indexes-and-explain/02-composite-covering-and-explain.md |
| Top-20 #17: finding and optimizing slow queries | Partial | Covered by the new "Finding slow queries" lesson. | new lesson in 07-indexes-and-explain |
| Top-20 #18: MySQL vs PostgreSQL | Partial | Comparison table: MVCC design (undo vs heap tuples/VACUUM), clustered PK vs heap, replication, JSON vs JSONB, extensions, upsert syntax. | content/mysql/10-interview-prep/02-mysql-rapid-fire.md |
| Top-20 #19: online schema change | Partial | Covered by the online schema change lesson. | new lesson in 02-ddl-types-and-schema-design |
| Top-20 #20: backup and restore | Partial | Covered by the backups lesson. | new lesson in 09-replication-and-scaling |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Nth highest / top-N per dept (window + correlated) | Yes | content/mysql/10-interview-prep/01-classic-sql-problems.md, content/mysql/05-aggregation-subqueries-windows/03-window-functions.md, content/mysql/05-aggregation-subqueries-windows/02-subqueries-and-ctes.md |
| Find and delete duplicates | Yes | content/mysql/10-interview-prep/01-classic-sql-problems.md |
| GROUP BY/HAVING, GROUP_CONCAT, conditional aggregation | Yes | content/mysql/05-aggregation-subqueries-windows/01-group-by-and-having.md (SUM(CASE) in a runnable cell; there is no exercise with a full pivot) |
| Optimize with EXPLAIN; composite/covering index | Partial | content/mysql/07-indexes-and-explain/02-composite-covering-and-explain.md (EXPLAIN is static only, the SQLite runtime cannot show it) |
| Keyset pagination | Yes | content/mysql/10-interview-prep/02-mysql-rapid-fire.md |
| Upsert with ON DUPLICATE KEY UPDATE | Partial | content/mysql/06-modifying-data-and-programmability/01-upserts-and-modification-patterns.md (ODKU is a static fence; the exercise uses the portable form) |
| Audit trigger; procedure with cursor/loop | Partial | content/mysql/06-modifying-data-and-programmability/02-views-triggers-procedures.md (static trigger and procedure; no cursor or loop anywhere) |
| Deadlock between two sessions and INNODB STATUS | No | Prose only in content/mysql/08-transactions-and-locking/02-locks-and-deadlocks.md. No annotated sample LATEST DETECTED DEADLOCK output. |
| Read replica and SHOW REPLICA STATUS | Partial | content/mysql/09-replication-and-scaling/01-replication.md (static commands plus a heartbeat lag simulation) |
| Chunked delete of millions of rows | No | One Interview check line in content/mysql/06-modifying-data-and-programmability/01-upserts-and-modification-patterns.md |

### Quality issues
- Inconsistent buffer pool sizing. content/mysql/01-overview-and-architecture/03-innodb-internals.md says "roughly 70-80% of RAM", while content/mysql/10-interview-prep/02-mysql-rapid-fire.md says "typically 50-75% of RAM". Pick one range and explain it (about 70-80% on a dedicated host, less when other processes share it).
- content/mysql/08-transactions-and-locking/01-acid-and-isolation.md: the SERIALIZABLE row says plain SELECT "becomes `LOCK IN SHARE MODE`". That only happens when autocommit is disabled. With autocommit on, a plain SELECT stays a consistent non-locking read. Add that qualifier.
- content/mysql/10-interview-prep/02-mysql-rapid-fire.md lists `mysqlpump` as a backup option with no caveat. It was deprecated in 8.0.34 and removed in 8.4. Recommend MySQL Shell dump utilities instead.
- content/mysql/09-replication-and-scaling/01-replication.md: "8.0.22+ renamed MASTER/SLAVE to SOURCE/REPLICA" is roughly right but not exact. SHOW REPLICA STATUS and START REPLICA arrived in 8.0.22. CHANGE REPLICATION SOURCE TO arrived in 8.0.23. SHOW BINARY LOG STATUS arrived in 8.2 (the lesson says 8.4). This is minor.
- The Interview checks are generally solid. The weak spots are on the ops side: backups, monitoring and online DDL each get only one rapid-fire line.

### Top backlog candidates
- New lesson on users, privileges and roles (GRANT/REVOKE, 8.0 roles, auth plugins). This closes the only Missing core item.
- New lesson "Finding slow queries": slow log, performance_schema/sys digests, pt-query-digest, plus fixing filesort/temporary with a worked before/after (Top-20 #15 and #17).
- New ops lesson in 09-replication-and-scaling: backups and PITR, online schema change (INSTANT/INPLACE, gh-ost vs pt-osc), and master-master plus multi-DC Group Replication (Top-20 #9, #11, #19, #20).
- Runnable chunked-delete exercise, and an annotated SHOW ENGINE INNODB STATUS deadlock sample with a reading walkthrough (hands-on gaps).
- MySQL vs PostgreSQL comparison table in rapid-fire, plus a JSON generated-column index example.


---

## MongoDB (`mongodb`)

**Lessons:** 30 | **Exercises:** 54 | **Core:** 82% (15 covered / 6 partial / 1 missing of 22) | **Senior:** 68% (7 / 5 / 2 of 14) | **Top-20:** 83% (14 / 5 / 1 of 20) | **Verdict:** Nearly sufficient

### Strengths
- Indexing and query tuning: full index catalogue with probed rules (partial-index implication, unique+missing field, parallel arrays), ESR, covered queries, explain modes, and planner/plan cache (content/mongodb/05-indexing-and-performance/01-index-types.md, 02-compound-indexes-esr.md, 03-covered-queries-and-explain.md).
- Consistency is taught well: write concern tables (w/j/wtimeout ambiguity), read concern levels, causal sessions, rollback, Raft-like elections, idempotent oplog form (content/mongodb/07-transactions-and-consistency/02-write-read-concern-read-preference.md, content/mongodb/08-replication-and-sharding/01-replica-sets.md).
- Shard key trade-offs (cardinality/frequency/monotonicity, jumbo, hashed vs ranged, resharding/refine) plus a runnable frequency exercise; strong interview-prep puzzles (top-N per group, $elemMatch trap, pivot, keyset pagination, idempotent consumers) (content/mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md, content/mongodb/10-interview-prep/).

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: Aggregation `$merge`/`$out` | Partial | Add `$merge` (whenMatched/whenNotMatched) vs `$out` section with incremental materialized-view exercise (runnable if emulator supports, else prose) | content/mongodb/04-aggregation/04-facet-buckets-windows-optimization.md |
| Core: WiredTiger storage engine (doc-level concurrency, compression, cache sizing, checkpoints, journaling) | Partial | New prose lesson: MVCC/doc-level locking, snappy/zstd/zlib, 50% of (RAM-1GB) cache, 60s checkpoints + journal, MMAPv1 removal in 4.2 | new lesson in 09-operations |
| Core: Change streams, capped collections, TTL collections | Partial | TTL is covered; add capped collection (createCollection capped/size, tailable cursors) and expand change streams (resumeAfter, fullDocument, pre/post images) — prose, emulator lacks watch | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Core: Security (SCRAM, x.509, RBAC, encryption, FLE) | Partial | Expand checklist: SCRAM-SHA-256 default auth, createUser/createRole example, CSFLE vs Queryable Encryption — prose | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Core: Atlas vs self-hosted; Atlas Search, Data Federation | Partial | Add comparison table (managed upgrades, backups, autoscaling, Search/Lucene, Data Federation, cost/control) — prose | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Core: Drivers (connection pooling, retryable writes, maxPoolSize) | Missing | Add section on one MongoClient per process, maxPoolSize/minPoolSize/waitQueueTimeoutMS, retryable writes/reads, serverSelectionTimeoutMS — prose | new lesson in 09-operations |
| Core: MongoDB vs Redis/Cassandra/Postgres JSONB | Partial | Add decision table to "When MongoDB is a good choice" — prose | content/mongodb/10-interview-prep/01-sql-vs-mongo-design-questions.md |
| Senior: Indexing at scale (write amplification, rolling builds, intersection, hidden indexes, collation) | Partial | Add hidden indexes (hideIndex before drop), collation indexes for case-insensitive search, rolling builds, write cost per index — prose | content/mongodb/05-indexing-and-performance/03-covered-queries-and-explain.md |
| Senior: WiredTiger tuning (cache, eviction, compression, checkpoint stalls, tickets) | Missing | Cover in the new WiredTiger lesson: eviction thresholds, dirty cache, read/write tickets (dynamic since 7.0) — prose | new lesson in 09-operations |
| Senior: Change streams for CDC, resume tokens, oplog sizing | Partial | Add CDC/outbox-style consumer with resume-token persistence and oplog window sizing — prose (simulate token store as runnable) | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Senior: Time-series, queryable encryption, clustered collections | Partial | Add time-series collection (timeField/metaField/granularity) vs bucket pattern, clustered collections — prose | content/mongodb/06-schema-design-patterns/01-design-patterns.md |
| Senior: Multi-region, zone sharding, DR | Missing | Add zone sharding (sh.addShardToZone/updateZoneKeyRange), member placement across regions, RPO/RTO — prose | content/mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md |
| Senior: Migration from relational (dual-write/outbox) | Partial | Add migration strategy section: denormalization, dual-write risks, outbox + change streams, backfill/verify — prose | content/mongodb/10-interview-prep/01-sql-vs-mongo-design-questions.md |
| Senior: Capacity planning (working set, IOPS, connections, pool sizing) | Partial | Add sizing worked example (working set vs cache, connections x pool size) — prose | new lesson in 09-operations |
| Top-20 #12: WiredTiger vs MMAPv1 | Missing | Covered by new WiredTiger lesson; include comparison table (collection-level vs document-level locking, no compression, removed 4.2) | new lesson in 09-operations |
| Top-20 #13: Change streams | Partial | See change streams fix above | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Top-20 #14: Capped collections | Partial | Only mentioned via oplog; add dedicated section | content/mongodb/09-operations/01-backup-monitoring-security.md |
| Top-20 #16: Journaling and performance | Partial | Explain WAL journal, commit interval (100ms), j:true latency cost — prose | new lesson in 09-operations |
| Top-20 #18: Sharding vs bigger replica set | Partial | Add "when not to shard" section: vertical scaling limits, operational cost, working set/write throughput triggers | content/mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md |
| Top-20 #20: Atlas vs self-hosted | Partial | See Atlas fix above | content/mongodb/09-operations/01-backup-monitoring-security.md |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Count / average per department with `$group` | Yes | content/mongodb/04-aggregation/02-accumulators-and-expressions.md, content/mongodb/10-interview-prep/01-sql-vs-mongo-design-questions.md |
| Department with highest avg salary (`$group`+`$sort`+`$limit`) | Yes | content/mongodb/10-interview-prep/01-sql-vs-mongo-design-questions.md (second highest salary), 04-aggregation/02-accumulators-and-expressions.md |
| Hires per year (`$year`/`$dateToString`) | Yes | content/mongodb/04-aggregation/02-accumulators-and-expressions.md |
| `$lookup` + `$unwind` + `$project` | Yes | content/mongodb/04-aggregation/03-unwind-and-lookup.md, 10-interview-prep/01 (manager names) |
| `updateMany` with `$set`/`$inc`, `$push`/`$pull`/positional `$` | Yes | content/mongodb/03-updates-and-deletes/01-update-operators.md, 02-array-updates.md |
| Schema design for blog/e-commerce | Yes | content/mongodb/01-document-model/03-embed-vs-reference.md (blog comments exercise) |
| Compound index + verify with explain | Partial | content/mongodb/05-indexing-and-performance/02-compound-indexes-esr.md (emulator has no real explain; conceptual only) |
| Range pagination on `_id` + text search | Partial | Pagination yes: content/mongodb/10-interview-prep/02-pagination-and-idempotency.md; `$text` prose only in 05-indexing-and-performance/01-index-types.md |
| Transaction with session + retry on TransientTransactionError | Partial | content/mongodb/07-transactions-and-consistency/01-atomicity-and-transactions.md (shape shown, not runnable in emulator; exercises use single-doc guards) |
| `$facet` results + counts; `$merge` materialized view | Partial | `$facet` yes: content/mongodb/04-aggregation/04-facet-buckets-windows-optimization.md; `$merge` absent |

### Quality issues
- No factual errors found in the sampled sections (write/read concern tables, election timings, 50 members/7 voting, transaction version limits, index build locking since 4.2, plan cache eviction, sort 100 MB limit all correct).
- content/mongodb/04-aggregation/04-facet-buckets-windows-optimization.md: "Project late, not early" is correct modern guidance but contradicts the common interview phrasing "push $project early"; add one line reconciling the two (drop large fields early, let the optimizer handle dependency tracking).
- content/mongodb/09-operations/01-backup-monitoring-security.md: covers backups, monitoring, security and change streams in one lesson; change streams is a two-sentence stub with no Interview check depth.
- content/mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md: "chunk, or 'range' since 6.0" is loosely phrased; terminology shifted and the balancer moved to range-size-based balancing in 6.0/6.1 — clarify rather than imply a rename.
- WiredTiger is referenced in 5 lessons but never taught; learners meet the term without an explanation.

### Top backlog candidates
- New 09-operations lesson on WiredTiger + journaling (vs MMAPv1, cache, compression, checkpoints, tickets) — closes 1 core, 1 senior, 2 top-20 items.
- Driver connection pooling / retryable writes / capacity sizing section (the only Missing core item).
- Expand change streams + capped collections into a real section with resume tokens and CDC use.
- Add `$merge`/`$out` with an incremental materialized-view exercise in 04-aggregation.
- Zone sharding, multi-region/DR, and "when to shard vs scale up" in 08-replication-and-sharding.


---

## Redis (`redis`)

**Lessons:** 33 | **Exercises:** 61 | **Core:** 90% (18 covered / 2 partial / 1 missing of 21) | **Senior:** 63% (6 / 7 / 2 of 15) | **Top-20:** 95% (18 / 2 / 0 of 20) | **Verdict:** Insufficient (senior below 65%, and one core item is Missing: security)

### Strengths
- The data-structure modules are thorough and each one has runnable exercises: strings, hashes, lists (including reliable queues with LMOVE), sets, and sorted sets (leaderboards, sliding windows, priority queues). See content/redis/03-lists/03-reliable-queues.md and content/redis/05-sorted-sets/03-time-indexed-data-and-sliding-windows.md.
- The distributed patterns are taught at interview depth: SET NX PX locks with Lua release, fencing tokens and the Kleppmann/antirez Redlock debate, idempotency keys, and fixed-window, sliding-log, sliding-window-counter and token-bucket rate limiters. See content/redis/08-distributed-patterns/01-distributed-locks.md and 03-rate-limiters-and-counters.md.
- Caching failure modes are covered: cache-aside, the reason to delete rather than update the cache on write, negative caching, jitter, rebuild locks, probabilistic early refresh, and approximate LRU/LFU with lfu-log-factor. See content/redis/07-caching-patterns/*.md.

### Gaps
| Item | Status | Recommended fix | Location |
|---|---|---|---|
| Core: Data types (Bitmap, HyperLogLog, Geo) | Partial | Teach SETBIT/BITCOUNT/BITOP, PFADD/PFCOUNT/PFMERGE (about 0.81% error, 12 KB) and GEOADD/GEOSEARCH, with a DAU/unique-visitor exercise. Runnable exercise if the emulator supports these commands, otherwise prose plus a JS model | new lesson in 04-sets (or a new module "probabilistic & special types") |
| Core: Security (requirepass, ACL, TLS, protected mode) | Missing | ACL SETUSER with key/command patterns, AUTH, protected mode, TLS, rename-command/disable FLUSHALL, never expose 6379. Prose with an ACL rule-matching exercise | new lesson in 11-performance-and-operations |
| Core: Modules/Stack, licensing, Valkey | Partial | RedisJSON, RediSearch, RedisBloom, TimeSeries; 2024 SSPL/RSAL licence change, Valkey fork, AGPL option in Redis 8. Prose | content/redis/12-interview-prep/01-core-concept-questions.md |
| Senior: Durability math / AOF rewrite / fork spikes | Partial | Add no-appendfsync-on-rewrite, fork latency per GB, BGSAVE COW memory peak, and a loss-window table. Prose | content/redis/10-persistence-and-high-availability/01-rdb-and-aof.md |
| Senior: Sentinel quorum, split-brain, cluster-require-full-coverage, slot migration | Partial | Add cluster-require-full-coverage, how MIGRATING/IMPORTING behave during slot migration, and cluster failover via epoch. Prose plus a MOVED/ASK redirect simulation exercise | content/redis/10-persistence-and-high-availability/02-replication-sentinel-and-cluster.md |
| Senior: Cluster vs proxy sharding vs single big node; Lua in cluster | Partial | Compare Twemproxy/Envoy/client-side sharding, and explain that a Lua script's keys must hash to one slot. Prose | same lesson as above |
| Senior: Fragmentation, jemalloc, maxmemory headroom | Partial | Explain mem_fragmentation_ratio, jemalloc, activedefrag, and why maxmemory should leave headroom for fork COW. Prose | content/redis/11-performance-and-operations/02-latency-memory-and-pooling.md |
| Senior: Cache/DB consistency (versioned keys, dual-write ordering) | Partial | Add delayed double-delete, versioned keys, CDC invalidation flow and an ordering race diagram. Runnable exercise on the emulator with interleaved steps | content/redis/07-caching-patterns/01-cache-aside-and-write-strategies.md |
| Senior: Multi-tenancy, ACL design, SELECT vs prefixes | Missing | Cover per-tenant prefixes with ACL key patterns, why SELECT databases are discouraged and unsupported in Cluster, and noisy-neighbour risks. Prose | new security lesson in 11-performance-and-operations |
| Senior: Scaling reads vs writes; Enterprise/Valkey/KeyDB/Dragonfly threading | Missing | Cover read replicas vs sharding for writes, and the threading models of the multithreaded forks. Prose | content/redis/10-persistence-and-high-availability/02-replication-sentinel-and-cluster.md |
| Senior: Capacity planning, backup/restore, warm-up | Partial | Work through per-key overhead, a growth estimate, RDB copy backup/restore and cache warm-up strategies. Prose with a sizing calculation exercise | new lesson in 11-performance-and-operations |
| Senior: Observability (exporters, key metrics) | Partial | Add redis_exporter/Prometheus, and alert thresholds on hit ratio, evicted_keys, rejected_connections and blocked_clients. Prose | content/redis/11-performance-and-operations/02-latency-memory-and-pooling.md |
| Top-20 Q2: Data types | Partial | Same fix as the core data-types gap | as above |
| Top-20 Q12: Cluster resharding and failover | Partial | Same fix as the slot-migration gap | as above |

### Hands-on task coverage
| Task | Coverage | Where |
|---|---|---|
| Sliding-window rate limiter / token bucket | Yes | content/redis/05-sorted-sets/03-time-indexed-data-and-sliding-windows.md, 08-distributed-patterns/03-rate-limiters-and-counters.md, 12-interview-prep/02-design-questions.md |
| Leaderboard (ZADD/ZREVRANGE/ZRANK/ZINCRBY) | Yes | content/redis/05-sorted-sets/01-leaderboards-and-ranking.md, 12-interview-prep/02-design-questions.md |
| Distributed lock + safe release + fencing | Yes | content/redis/08-distributed-patterns/01-distributed-locks.md |
| Cache-aside + TTL jitter + stampede protection | Yes | content/redis/07-caching-patterns/01-cache-aside-and-write-strategies.md, 02-ttl-jitter-and-stampedes.md |
| Job queue: BRPOP/LMOVE, then Streams consumer groups | Partial (the list queue is runnable; the Streams part is simulated with a list) | content/redis/03-lists/03-reliable-queues.md, 09-pubsub-and-streams/02-streams-and-consumer-groups.md |
| Session store with hashes + expiry | Yes | content/redis/08-distributed-patterns/02-idempotency-keys-and-sessions.md, 01-foundations-keys-and-strings/06-expiry-and-ttl.md |
| HyperLogLog unique visitors / bitmap DAU | No | (HLL is only mentioned in 01/01 and 04/01) |
| Lua check-and-set; WATCH/MULTI optimistic transaction | Yes | content/redis/06-transactions-and-atomicity/02-watch-lua-and-pipelining.md |
| Diagnose a slow instance (SLOWLOG, INFO memory, --bigkeys) | Partial (taught in prose; the exercises cover batching and encodings, not diagnosis) | content/redis/11-performance-and-operations/02-latency-memory-and-pooling.md |
| Design key schema + choose eviction policy | Partial (only a volatile-lru eligibility exercise) | content/redis/07-caching-patterns/03-eviction-and-maxmemory.md |

### Quality issues
- audit/curriculum-outline.md, entry for content/redis/12-interview-prep/02-design-questions.md: the objectives read "[object Object]". The first objective in that lesson's metadata (module.json/frontmatter) is probably an object instead of a string. Fix the data so it is a string.
- No factual errors were confirmed in the passages sampled while grepping. The lessons correctly say that replication is asynchronous and that even appendfsync always plus WAIT does not guarantee zero loss on failover (content/redis/10-persistence-and-high-availability/01-rdb-and-aof.md, 02-replication-sentinel-and-cluster.md).
- The Streams lesson (content/redis/09-pubsub-and-streams/02-streams-and-consumer-groups.md) teaches the "runnable" part through a list analogue. If the emulator supports XADD/XREADGROUP/XACK, use them directly so learners practise the real commands.

### Top backlog candidates
- Add a Security & multi-tenancy lesson (ACL, AUTH, protected mode, TLS, dangerous-command restriction, prefixes vs SELECT). This closes the only Missing core item and one Missing senior item.
- Add a Bitmaps / HyperLogLog / Geo lesson with a DAU and unique-visitor exercise. It fixes a core item, a Top-20 item and a hands-on task.
- Expand the Cluster lesson: MOVED/ASK during slot migration, cluster-require-full-coverage, Lua in cluster, proxy vs cluster, and scaling reads vs writes.
- Add an Operations depth lesson: fragmentation/jemalloc, fork headroom, capacity planning, backup/warm-up, exporters and alert metrics, and a slow-instance diagnosis exercise.
- Add a runnable cache/DB consistency race exercise (delete vs update ordering, versioned keys).

---

## Cross-cutting issues

1. **Senior/operations layer is thin everywhere.** Internals, diagnosis, security and production tuning are the common gap across tracks:
   - Python: profiling, descriptors and metaclasses.
   - Java: serialization, reflection, JPMS and GC tuning.
   - PostgreSQL: WAL, backups, replication and monitoring.
   - MySQL: slow-query workflow and backups/online DDL.
   - MongoDB: WiredTiger and connection pooling.
   - Redis: ACL/TLS and cluster operations.
   - JSP: async servlets and container threading.
2. **Security is missing or prose-only in most tracks.** Areas:
   - JS: XSS/CSRF/CSP and prototype pollution.
   - Python: pickle and eval.
   - Java: deserialization gadget chains.
   - Redis: ACL.
   - PostgreSQL: roles and RLS.
   - MySQL: GRANT and roles.

   A shared security pattern (one lesson per track plus a runnable exercise where the runtime allows it) would close many items at once.
3. **Ops topics live only as rapid-fire one-liners.** Examples are `content/postgres/11-interview-problems/03-rapid-fire-concepts.md`, `content/mysql/10-interview-prep/02-mysql-rapid-fire.md` and `content/spring-boot/10-interview/02-debugging-scenarios.md`. These count as Partial at best. A senior interviewer's follow-up ("how would you tune it / what would you look at first") is not prepared.
4. **Runtime-imposed blind spots.** Some topics cannot run for real here: Pyodide has no threads, the Postgres runtime can't demo two sessions, and the Redis Streams lesson uses a list analogue. Use scripted interleaving walkthroughs or simulated schedulers so these are still practised and not just read.
5. **Factual errors and outdated claims to fix:**
   - `content/java/08-jvm-and-memory/02-garbage-collection-and-reference-types.md`: "ZGC ... generational in 21". **Correct:** generational ZGC was opt-in in JDK 21 (`-XX:+ZGenerational`) and became the default in JDK 23. Non-generational mode was removed in JDK 24.
   - `content/mysql/08-transactions-and-locking/01-acid-and-isolation.md`: says SERIALIZABLE turns a plain SELECT into `LOCK IN SHARE MODE`. **Correct:** that happens only when autocommit is disabled. With autocommit on, a plain SELECT is its own transaction and stays a consistent non-locking read.
   - `content/mysql/10-interview-prep/02-mysql-rapid-fire.md`: lists `mysqlpump` as a backup option. **Correct:** it was deprecated in 8.0.34 and removed in 8.4. Recommend MySQL Shell dump utilities (`util.dumpInstance`), mysqldump, or Percona XtraBackup.
   - `content/mysql/09-replication-and-scaling/01-replication.md`: the rename versions are off. **Correct:**
     - `START REPLICA` and `SHOW REPLICA STATUS` arrived in 8.0.22.
     - `CHANGE REPLICATION SOURCE TO` arrived in 8.0.23.
     - `SHOW BINARY LOG STATUS` arrived in 8.2, not 8.4.
   - The two MySQL lessons contradict each other on buffer pool sizing: `content/mysql/01-overview-and-architecture/03-innodb-internals.md` says 70-80% of RAM and `content/mysql/10-interview-prep/02-mysql-rapid-fire.md` says 50-75%. **Correct framing:** about 70-80% of RAM on a dedicated database host, less when other processes share it.
   - `content/typescript/09-interview-type-puzzles/01-deep-partial-and-deep-readonly.md`: "around 50 levels ... 1000 for tail recursion". **Correct:** the instantiation depth limit is 100 for ordinary recursive instantiations and 1000 for tail-recursive conditional types (TS 4.5+).
   - `content/python/10-concurrency-and-performance/01-gil-threads-processes.md`: calls free-threading experimental. **Update:** it was experimental in 3.13 (PEP 703), and the free-threaded build is officially supported from 3.14 (PEP 779). It is still not the default build.
   - `content/mongodb/08-replication-and-sharding/02-sharding-and-shard-keys.md`: "chunk, or 'range' since 6.0" implies a rename. **Clarify:** since 6.0 the balancer balances by data size per shard rather than chunk count. "Chunk" is still the documented term.
   - `content/mongodb/04-aggregation/04-facet-buckets-windows-optimization.md`: "project late". This is not wrong, but add the reconciliation: filter (`$match`) and drop large fields early, and let the optimizer handle dependency projection.
6. **Missing terms that interviewers expect by name:**
   - `jakarta` (Spring Boot) and `ResponseStatusException`.
   - `SessionFactory` and Session `save`/`update`/`saveOrUpdate` (Hibernate).
   - `ParamSpec` (Python typing) and `NoInfer` (TypeScript).
   - `CyclicBarrier` (Java).
   - Hidden form fields (JSP).
   - WiredTiger is used in 5 MongoDB lessons but never explained.
7. **Metadata and copy bugs:**
   - `content/redis/12-interview-prep/02-design-questions.md` objectives render as "[object Object]" in the outline.
   - `content/javascript/04-objects-and-prototypes/03-classes-and-private-fields.md` has a truncated objective ("Use.").
8. **Thin Interview checks.** About 3-4 items per lesson is typical in later modules (for example JS modules 04-10 and the Hibernate lessons). For a "grill me" senior prep, add 2-3 "why / what breaks / how would you diagnose" follow-ups per lesson.

## Prioritized gap-fix backlog (highest interview impact first)

| # | Fix | Track / location | Type |
|---|---|---|---|
| 1 | Internals and operations module: architecture, WAL and checkpoints, backups/PITR, streaming and logical replication | postgres, new module before 11-interview-problems | prose + runnable catalog queries where supported |
| 2 | MVCC and bloat deep-dive (xmin/xmax/ctid, HOT, fillfactor, autovacuum, wraparound) plus monitoring (pg_stat_activity, pg_blocking_pids, pg_stat_statements) | postgres 08 | runnable exercise |
| 3 | Descriptors and metaclasses (validated field, re-implement `property`, registry/singleton, `__init_subclass__`) | python 06-oop | runnable exercise |
| 4 | Serialization (serialVersionUID, transient, ObjectInputFilter), reflection, custom annotations, dynamic proxies | java, new lessons in 08 or a new module | runnable exercise (JDK 21) |
| 5 | Java concurrency gaps (Semaphore rate limiter, CyclicBarrier, simple thread pool) plus GC tuning and thread-dump reading | java 07-concurrency, 08-jvm-and-memory | runnable + prose |
| 6 | Security lessons: JS XSS/CSRF/CSP and prototype pollution; Redis ACL/TLS; Postgres roles/RLS; MySQL GRANT/roles | javascript 09, redis new, postgres new, mysql new | runnable where possible |
| 7 | Spring Boot 3 changes (Jakarta, Java 17, AOT/native, Observation, RestClient) plus HikariCP, open-in-view and Flyway/Liquibase | spring-boot 10-interview/01, new 04-data-access lesson | prose + runnable migration runner |
| 8 | Python profiling/memory (cProfile, tracemalloc) plus packaging (venv, pip, pyproject, wheels) | python 10, new 08 lesson | runnable (profiling) + prose (packaging) |
| 9 | MySQL slow-query workflow (slow log, performance_schema/sys, EXPLAIN before/after) and ops (backup/PITR, online DDL, gh-ost/pt-osc) | mysql 07, 09 | runnable EXPLAIN on SQLite + prose |
| 10 | Async servlets (AsyncContext + executor), container threading, redeploy memory leaks | jsp 02-request-handling | runnable plain-Java model |
| 11 | Node event-loop phases/libuv (simulated nextTick/setImmediate ordering) | javascript 07-async | runnable simulation |
| 12 | MongoDB WiredTiger/journaling, driver connection pooling, retryable writes | mongodb 09-operations | prose + emulator exercise |
| 13 | Redis bitmaps/HyperLogLog/Geo (DAU exercise) and cluster MOVED/ASK depth | redis new lesson, 10 | runnable on emulator |
| 14 | Hibernate SessionFactory/Session thread safety, `find` vs `getReference`, legacy `save`/`update`, multi-tenancy | hibernate-jpa 01/01, 05/01, 10 | prose + predict-the-SQL exercise |
| 15 | TypeScript typed `pipe` (variadic tuples), zod-like `Infer`, `NoInfer`, type tests | typescript 04, 09 | runnable type-level snippets |
| 16 | Fix the factual and outdated statements in cross-cutting issue 5 | various | prose edits |


---
