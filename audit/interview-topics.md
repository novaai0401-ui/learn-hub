# Senior (10+ yrs) Interview Topic Checklist — Evidence-Based

Compiled 2026-10-25 from public interview-question banks (GitHub lists, InterviewBit, GeeksforGeeks, Baeldung, DigitalOcean, DataCamp, Hyring, InterviewKickstart, Dev.to, Glassdoor-style reports, official docs/blogs). Purpose: grade a curriculum for coverage gaps. Each subject has: Core topics, Senior/advanced topics, Top 20 frequently asked questions (short, verbatim-ish, with source), Common coding/hands-on tasks, Sources.

Legend for sources used in question lists: [IK]=InterviewKickstart, [IB]=InterviewBit, [GFG]=GeeksforGeeks, [SJ]=sudheerj GitHub, [HY]=Hyring, [HTDIJ]=HowToDoInJava, [DO]=DigitalOcean, [MH]=MangoHost, [DC]=DataCamp, [DI]=Devinterview-io GitHub, [TI]=techinterview.org, [ST]=SecondTalent, [GLC]=GoLinuxCloud, [PH]=PracHub, [OU]=OneUptime, [RB]=Redis blog.

---

## Python

### Core topics
- Mutable vs immutable types; `is` vs `==`; interning of small ints/strings
- List/dict/set comprehensions and generator expressions; when each is appropriate
- Iterators vs generators (`__iter__`/`__next__`, `yield`, `yield from`, generator send/close)
- Decorators (function and class), `functools.wraps`, decorators with arguments, stacking order
- `*args`/`**kwargs`, keyword-only and positional-only parameters, default-argument mutability pitfall
- Closures, `nonlocal`/`global`, LEGB scope rule, late-binding closures in loops
- `@staticmethod` vs `@classmethod` vs instance methods; `cls` as alternative constructor
- Dunder/magic methods (`__repr__` vs `__str__`, `__eq__`/`__hash__` contract, `__len__`, `__getitem__`, `__call__`, `__enter__`/`__exit__`)
- Context managers and `with`; `contextlib.contextmanager`, `ExitStack`
- Exception hierarchy, `try/except/else/finally`, custom exceptions, exception chaining (`raise ... from`)
- Shallow vs deep copy (`copy.copy`/`copy.deepcopy`)
- Multiple inheritance and MRO (C3 linearization), `super()` cooperative calls, diamond problem
- Abstract base classes (`abc`), duck typing, Protocols (structural typing)
- `__slots__` and memory footprint of instances
- Python memory management: reference counting, generational GC, cycles, `gc` module, `weakref`
- GIL: what it is, why CPU-bound threads don't speed up, I/O-bound threading, `multiprocessing` vs `threading` vs `asyncio`
- `asyncio` fundamentals: coroutines, event loop, `await`, `gather`, tasks, blocking-call hazards
- Modules/packages, `__init__.py`, `__name__ == "__main__"`, relative imports, import caching (`sys.modules`)
- String formatting (f-strings), bytes vs str, encodings
- Standard library staples: `collections` (defaultdict, Counter, deque, namedtuple), `itertools`, `functools` (`lru_cache`, `partial`, `reduce`), `dataclasses`
- Type hints, `typing` module, `mypy`; hints not enforced at runtime
- Lambda, `map`/`filter`/`zip`/`enumerate`, `sorted` with `key`, stability of sort
- `with open` file handling, pathlib, JSON/CSV
- Virtual environments, `pip`, `pyproject.toml`, dependency pinning
- Unit testing with `pytest`/`unittest`, fixtures, mocking (`unittest.mock.patch`)

### Senior / advanced topics
- Descriptor protocol (`__get__`/`__set__`/`__set_name__`); how `property`, methods and `classmethod` are implemented on top of it
- Metaclasses, `type()` three-arg form, `__init_subclass__`, `__class_getitem__`; when metaclasses are the wrong tool
- CPython internals: bytecode, `dis`, frame objects, `__dict__` vs slots, attribute lookup order (data descriptors > instance dict > non-data descriptors)
- Memory profiling and leak hunting (`tracemalloc`, `objgraph`, `sys.getrefcount`); reference cycles with `__del__`
- Performance: profiling (`cProfile`, `py-spy`, `line_profiler`), big-O of built-in operations, C extensions / Cython / NumPy vectorization
- Concurrency design: thread pools vs process pools vs asyncio; `concurrent.futures`; backpressure and bounded concurrency in async services; `asyncio.Semaphore`, `run_in_executor`
- Free-threaded CPython (PEP 703, 3.13+) and sub-interpreters; what changes for the GIL story
- Monkey patching, dynamic attribute injection, `__getattr__` vs `__getattribute__`
- Generators as coroutines/pipelines; lazy evaluation and memory-efficient streaming
- Immutability and hashing: `dataclass(frozen=True)`, `__hash__` and dict/set behaviour, `functools.total_ordering`
- Packaging and distribution (wheels, sdist, entry points), dependency resolution, reproducible builds
- Python version differences (3.8–3.13 features: walrus, pattern matching, `TypedDict`, `ParamSpec`, exception groups, `TaskGroup`)
- Design patterns idiomatic in Python (singleton via module, strategy via first-class functions, registry via decorators)
- Security: `pickle` risks, `eval`, injection, secrets handling
- ORM/DB performance (SQLAlchemy sessions, N+1), connection pooling in async apps

### Top 20 frequently asked questions
1. What is the Global Interpreter Lock (GIL) and how does it affect multithreading? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
2. What is the difference between multiprocessing and multithreading in Python? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
3. State the importance of decorators in Python with an example. — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
4. What are generators and how do they differ from regular functions? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
5. How does Python manage memory? / How does garbage collection work internally? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
6. What are context managers and the `with` statement? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
7. What is the difference between deepcopy() and copy()? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
8. What are metaclasses in Python? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
9. What are Python descriptors? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
10. How does multiple inheritance work in Python? What is MRO? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
11. What is the difference between `is` and `==`? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
12. What is the difference between @staticmethod, @classmethod and regular methods? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
13. What are `__slots__` and when should you use them? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
14. What are Python coroutines, and how do they relate to async/await? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
15. What is monkey patching in Python? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
16. Are type hints enforced at runtime? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
17. How do you profile and optimize Python code? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
18. Explain `*args` and `**kwargs`. — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
19. What is the difference between a generator and an iterator? — https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
20. Why does the GIL matter less for I/O-bound web servers, and how do you keep an asyncio event loop from blocking? — https://www.techinterview.org/post/3233460381/python-interview-questions/ and https://www.educative.io/blog/python-system-design-interview-questions

### Common coding / hands-on tasks
- Implement a decorator that retries a function N times (with backoff) [IK]
- Write a generator that yields prime numbers / Fibonacci lazily [IK]
- Implement an LRU cache (without `functools.lru_cache`) using `OrderedDict` or dict + doubly linked list
- Write a context manager (class-based and `@contextmanager`) for timing or resource cleanup
- Implement a singleton via metaclass or decorator; discuss thread safety
- Flatten a nested list/dict; deep-merge two dicts
- Group/aggregate records with `defaultdict`/`Counter`; sort by multiple keys
- Produce a concurrent downloader: once with `ThreadPoolExecutor`, once with `asyncio.gather` + semaphore
- Parse a large log file lazily (generator pipeline) and compute top-N
- Write unit tests with `pytest` fixtures and `mock.patch` for an external API call

### Sources
- https://www.interviewkickstart.com/blogs/interview-questions/advanced-python-interview-questions
- https://www.techinterview.org/post/3233460381/python-interview-questions/
- https://www.educative.io/blog/python-system-design-interview-questions
- https://www.secondtalent.com/?p=31031
- https://github.com/softwaredeveloperhub01/Python-Interview-Questions-and-Answers
- https://hipeople.io/interview-questions/advanced-python-interview-questions
- https://www.golinuxcloud.com/python-developer-interview-questions/

---

## JavaScript

### Core topics
- Execution context, call stack, hoisting of `var`/function declarations, Temporal Dead Zone for `let`/`const`
- Scope (function vs block), closures and their practical uses (private state, memoization, once)
- `this` binding rules (default, implicit, explicit via call/apply/bind, `new`, arrow functions)
- Prototypes and the prototype chain; `__proto__` vs `prototype`; `Object.create`; class syntax as sugar
- `==` vs `===`, type coercion, truthy/falsy, `typeof`/`instanceof` quirks (`typeof null`)
- `var`/`let`/`const` differences; `const` vs `Object.freeze`
- Event loop: macrotasks vs microtasks, `setTimeout(0)` vs `Promise.then` vs `queueMicrotask`, `requestAnimationFrame`
- Promises: states, chaining, error propagation, `Promise.all/allSettled/race/any`, unhandled rejections
- `async/await` semantics, sequential vs parallel awaits, top-level await
- Callbacks and callback hell; error-first convention
- ES modules vs CommonJS, dynamic `import()`, tree-shaking implications
- Array methods (`map/filter/reduce/find/some/every/flat/flatMap`), immutability patterns, spread/rest, destructuring
- Shallow vs deep copy, `structuredClone`, JSON clone limitations
- `Map`/`Set`/`WeakMap`/`WeakSet`, `Symbol`, iterators and generators
- Higher-order functions, currying, composition, pure functions
- Debounce and throttle; when to use each
- Event delegation, bubbling/capturing, `stopPropagation` vs `preventDefault`
- DOM/BOM basics, `localStorage` vs `sessionStorage` vs cookies
- Error handling, custom errors, `try/catch` with async code
- Strict mode, IIFE, module pattern
- Memory leaks in JS (detached DOM nodes, forgotten timers, closures over large objects)
- `Object.defineProperty`, getters/setters, `Proxy`/`Reflect`
- JSON parsing edge cases, `Number` precision (`0.1 + 0.2`), `BigInt`
- Browser rendering basics: reflow/repaint, critical rendering path, `defer` vs `async` scripts

### Senior / advanced topics
- Engine internals: hidden classes/inline caches, JIT tiers (V8 Ignition/TurboFan), deopts caused by shape changes
- Garbage collection in V8 (generational, scavenger vs mark-sweep), identifying leaks with heap snapshots
- Microtask starvation; ordering puzzles mixing `setTimeout`, `setImmediate`, `process.nextTick`, promises
- Implementing `Promise` from scratch (then-able semantics, A+ spec), custom `Promise.all`
- Polyfilling `bind`, `call`, `apply`, `new`, `instanceof`
- Node.js event loop phases (timers, poll, check), libuv thread pool, blocking the loop
- Streams and backpressure (Node), `AbortController`, cancellation patterns
- Module systems in depth: circular imports, live bindings in ESM, interop with CJS
- Web performance: long tasks, `requestIdleCallback`, web workers, `SharedArrayBuffer`/Atomics
- Security: XSS, CSRF, CSP, prototype pollution, `eval`/`new Function`
- Design patterns in JS (observer/pub-sub, module, factory, singleton, mediator) and when they're anti-patterns
- Functional programming: immutability, transducers, lazy sequences with generators
- Reactive patterns (RxJS-like observable implementation)
- Tagged templates, `Symbol.iterator`/`Symbol.asyncIterator`, `for await`
- Bundling/transpilation (Babel, Webpack/ESBuild), polyfills vs transforms, browserslist, source maps

### Top 20 frequently asked questions
1. What is the event loop? What are tasks/microtasks? — https://github.com/sudheerj/javascript-interview-questions
2. What are closures and what are their uses? — https://github.com/sudheerj/javascript-interview-questions
3. What is a prototype chain? Difference between `__proto__` and `prototype`? — https://github.com/sudheerj/javascript-interview-questions
4. What is hoisting? What is the Temporal Dead Zone? — https://github.com/sudheerj/javascript-interview-questions
5. What is the difference between `let`, `var` and `const`? — https://github.com/sudheerj/javascript-interview-questions
6. What is the purpose of the `this` keyword? — https://github.com/sudheerj/javascript-interview-questions
7. What is the difference between `call`, `apply` and `bind`? How do you create your own `bind`? — https://github.com/sudheerj/javascript-interview-questions
8. What is a promise? Explain its three states and promise chaining. — https://github.com/sudheerj/javascript-interview-questions
9. What is `Promise.all`? Does it cancel the other promises? What does `Promise.race` do? — https://github.com/sudheerj/javascript-interview-questions
10. What are the pros and cons of promises over callbacks? How do you prevent promises swallowing errors? — https://github.com/sudheerj/javascript-interview-questions
11. What is an async function? What is top-level await? — https://github.com/sudheerj/javascript-interview-questions
12. What is debouncing? What is throttling? — https://github.com/sudheerj/javascript-interview-questions
13. What is currying? What is memoization? — https://github.com/sudheerj/javascript-interview-questions
14. What is the difference between `==` and `===`? — https://github.com/sudheerj/javascript-interview-questions
15. What is the difference between shallow and deep copy? What is `structuredClone`? — https://github.com/sudheerj/javascript-interview-questions
16. What are modules? What are dynamic imports? — https://github.com/sudheerj/javascript-interview-questions
17. What are generator functions and how do they work? Sync vs async generators? — https://github.com/sudheerj/javascript-interview-questions
18. What is a WeakMap and how does it differ from Map? — https://github.com/sudheerj/javascript-interview-questions
19. What is a Proxy object and what traps can it intercept? — https://github.com/sudheerj/javascript-interview-questions
20. Classic `setTimeout` in a `for` loop with `var` vs `let` — what prints and why? — https://static.glassdoor.de/Interview/sr-web-developer-interview-questions-SRCH_KO0,16_IP67.htm (Glassdoor report) and https://www.adaface.com/blog/javascript-interview-questions

### Common coding / hands-on tasks
- Implement `debounce` and `throttle` (with leading/trailing options) — https://www.greatfrontend.com/questions/javascript-interview-questions/quiz
- Implement `Promise.all` / `Promise.allSettled` / `Promise.race` and a promise with concurrency limit
- Implement `Function.prototype.bind`, `call`, `apply` polyfills [SJ]
- Deep clone an object handling cycles, Dates, Maps/Sets
- Implement `curry`, `compose`/`pipe`, `memoize`
- Flatten a nested array (recursive and iterative), `groupBy`, `chunk`
- Implement an `EventEmitter` (on/off/emit/once) and a pub-sub
- Write an LRU cache using `Map`
- Predict output of event-loop ordering puzzles (`setTimeout` vs `Promise.then` vs `async/await`)
- Implement `getElementsByClassName` / DOM traversal, event delegation for a dynamic list
- Build a retry-with-backoff wrapper for `fetch` with `AbortController` timeout

### Sources
- https://github.com/sudheerj/javascript-interview-questions
- https://www.greatfrontend.com/questions/javascript-interview-questions/quiz
- https://anywhere.epam.com/en/blog/senior-javascript-developer-interview-questions
- https://www.adaface.com/blog/javascript-interview-questions
- https://static.glassdoor.de/Interview/sr-web-developer-interview-questions-SRCH_KO0,16_IP67.htm
- https://static.glassdoor.com.mx/Interview/senior-ui-engineer-interview-questions-SRCH_KO0,18_IP49.htm

---

## TypeScript

### Core topics
- Primitive types, `any` vs `unknown` vs `never` vs `void`; when each is correct
- Type annotations vs type inference; contextual typing
- `interface` vs `type` alias: declaration merging, extends vs intersection, performance of each
- Union and intersection types; discriminated (tagged) unions with exhaustiveness checking via `never`
- Type narrowing: `typeof`, `instanceof`, `in`, equality, truthiness, custom type guards (`x is T`), assertion functions
- Literal types, string/number literal unions, `as const`
- Tuples (incl. optional/rest/named elements) vs arrays; `readonly` arrays and properties
- Enums (numeric, string, `const enum`) and why unions of literals are often preferred
- Generics: type parameters, constraints (`extends`), defaults, generic functions/classes/interfaces
- `keyof`, indexed access types `T[K]`, `typeof` in type positions
- Built-in utility types: `Partial`, `Required`, `Readonly`, `Pick`, `Omit`, `Record`, `Exclude`, `Extract`, `NonNullable`, `ReturnType`, `Parameters`, `Awaited`
- Mapped types (`[K in keyof T]`), key remapping with `as`, modifiers `-?`/`+readonly`
- Conditional types (`T extends U ? X : Y`), `infer`, distributive conditional types
- Template literal types
- Optional chaining `?.`, nullish coalescing `??`, non-null assertion `!`
- Type assertions (`as`, angle-bracket), `satisfies` operator
- Classes: access modifiers, `abstract`, `implements`, parameter properties, `readonly`, static members
- Function overloads; `this` parameter typing
- Structural typing vs nominal; excess property checks; branded types
- Modules, namespaces, declaration files (`.d.ts`), `declare`, triple-slash directives, `@types`
- `tsconfig.json` essentials: `strict`, `strictNullChecks`, `noImplicitAny`, `target`, `module`, `moduleResolution`, `paths`, `isolatedModules`
- Decorators (experimental vs TC39 stage 3) and `reflect-metadata`
- Type-only imports/exports, `import type`
- Working with third-party untyped libraries; module augmentation

### Senior / advanced topics
- Variance: covariance/contravariance, `strictFunctionTypes`, method bivariance, why `Array<Dog>` assignable to `Array<Animal>` is unsound
- Recursive conditional types and type-level programming (e.g., `DeepPartial`, `DeepReadonly`, `Paths<T>`, tuple manipulation); recursion depth limits
- Distributive vs non-distributive conditionals (`[T] extends [U]`), `infer` with constraints and variadic tuple types
- Generic inference pitfalls: inference sites, `NoInfer`, const type parameters (`<const T>`)
- Type-safe APIs: builder patterns, fluent interfaces, overload vs generic trade-offs, function type inference for event maps
- Discriminated unions vs class hierarchies for domain modelling; exhaustive `switch` with `assertNever`
- Declaration merging, module augmentation, global augmentation (`declare global`)
- Compiler internals: type checking is erased at runtime, `isolatedModules`, `const enum` inlining issues, `verbatimModuleSyntax`
- Performance of large codebases: project references, incremental builds, `skipLibCheck`, type instantiation explosion, avoiding deep conditional types in hot paths
- Migration strategy JS→TS, strictness ramp-up, `// @ts-expect-error` vs `@ts-ignore`
- Runtime validation vs static types (zod/io-ts), deriving types from schemas (`z.infer`)
- ESM/CJS interop, `moduleResolution: bundler/node16`, dual-package hazards
- Testing types (`tsd`, `expectTypeOf`), type-level unit tests
- `unknown` in catch clauses, `useUnknownInCatchVariables`, error typing patterns
- Decorators and metadata for DI frameworks (Angular/NestJS) — how they work under the hood

### Top 20 frequently asked questions
1. What is `any` type and when to use it? What is `unknown` and how does it differ? — https://www.interviewbit.com/typescript-interview-questions/
2. Explain the purpose of the `never` type. — https://www.interviewbit.com/typescript-interview-questions/
3. What are union types and intersection types? — https://www.interviewbit.com/typescript-interview-questions/
4. What are type aliases? Interface vs type? — https://www.interviewbit.com/typescript-interview-questions/
5. What are conditional types? How do you create them? — https://www.interviewbit.com/typescript-interview-questions/
6. List some utility types provided by TypeScript and explain their usage. — https://www.interviewbit.com/typescript-interview-questions/
7. What are template literal types? What are string literal types? — https://www.interviewbit.com/typescript-interview-questions/
8. How to enforce strict null checks? What is the purpose of `noImplicitAny`? — https://www.interviewbit.com/typescript-interview-questions/
9. What are type assertions? — https://www.interviewbit.com/typescript-interview-questions/
10. What is a type declaration file? What are triple-slash directives? — https://www.interviewbit.com/typescript-interview-questions/
11. Provide the syntax to create function overloads. — https://www.interviewbit.com/typescript-interview-questions/
12. What is type inference? What is contextual typing? — https://www.interviewbit.com/typescript-interview-questions/
13. What are abstract classes? When should you use one? — https://www.interviewbit.com/typescript-interview-questions/
14. How to make object properties immutable (`readonly`)? — https://www.interviewbit.com/typescript-interview-questions/
15. Explain enums; why prefer union literal types? — https://www.interviewbit.com/typescript-interview-questions/
16. Describe how to use the `infer` keyword in conditional types. What problem does it solve? — https://blocks-images-prod.btw.so/98-typescript-interview-questions-to-hire-top-developers-17588589401411de.pdf
17. Explain mapped types and how `Partial`/`Pick`/`Omit` are implemented. — https://www.secondtalent.com/?p=36302
18. What are distributive conditional types? How does variance apply to function parameters? — https://www.secondtalent.com/?p=36302
19. Write a generic `getProperty<T, K extends keyof T>(obj, key)` and explain the constraint. — https://www.techinterview.org/post/3233460485/typescript-interview-questions/
20. What is the purpose of `tsconfig.json`? Which `strict` flags matter most? — https://www.interviewbit.com/typescript-interview-questions/

### Common coding / hands-on tasks
- Implement utility types from scratch: `MyPartial`, `MyPick`, `MyOmit`, `MyReturnType`, `MyAwaited`, `DeepReadonly` (type-challenges style)
- Write a type guard / assertion function and use it to narrow a union
- Model a state machine or API response with discriminated unions and exhaustive `switch`
- Write a generic, typed `fetchJson<T>` wrapper and typed event emitter (`on<K extends keyof Events>`)
- Type a `pipe`/`compose` function with overloads or variadic tuples
- Convert a JS module to strict TS, fixing `noImplicitAny` and null errors
- Create a `.d.ts` for an untyped library; augment a module (e.g., add a field to Express `Request`)
- Build a typed form/validator schema and derive its type with `infer`
- Debug a type error involving variance (callback parameter assignability)

### Sources
- https://www.interviewbit.com/typescript-interview-questions/
- https://www.greatfrontend.com/questions/typescript-interview-questions/quiz
- https://www.techinterview.org/post/3233460485/typescript-interview-questions/
- https://www.secondtalent.com/?p=36302
- https://blocks-images-prod.btw.so/98-typescript-interview-questions-to-hire-top-developers-17588589401411de.pdf
- https://dev.to/rishabhtpt/top-typescript-interview-questions-and-answers-for-2025-2naf
- https://github.com/topics/typescript-tech-interview

---

## Java (core)

### Core topics
- JDK vs JRE vs JVM; bytecode, class loading (bootstrap/platform/app loaders, parent delegation), JIT compilation
- Stack vs heap; object layout; escape analysis basics
- `==` vs `equals()`; `equals`/`hashCode` contract and consequences in `HashMap`/`HashSet`
- String immutability, string pool, `String` vs `StringBuilder` vs `StringBuffer`; `char[]` for passwords
- Primitive vs wrapper, autoboxing pitfalls, `Integer` cache (`==` on 127 vs 128)
- OOP: abstract class vs interface (default/static/private methods), overloading vs overriding, covariant returns, `super`/`this`, constructor chaining
- Access modifiers, `static`, `final`, `finally`, `finalize` (deprecated)
- Exceptions: checked vs unchecked, hierarchy, try-with-resources, suppressed exceptions, custom exceptions, `finally` with `System.exit`
- Generics: type erasure, bounded types, wildcards (`? extends`/`? super`, PECS), why no generic arrays
- Collections framework: `ArrayList` vs `LinkedList`, `HashMap` internals (buckets, treeification at 8, load factor, resize), `TreeMap`, `LinkedHashMap` (LRU via access order), `HashSet`, `PriorityQueue`, `ArrayDeque`
- Fail-fast vs fail-safe iterators, `ConcurrentModificationException`
- `Comparable` vs `Comparator`; `Collections.sort` stability (TimSort)
- Immutability: making a class immutable, defensive copies, `List.of`, unmodifiable vs immutable
- Java 8+: lambdas, functional interfaces, method references, Streams (intermediate vs terminal, lazy, `collect`, `groupingBy`, parallel streams caveats), `Optional`
- Java 9–21 features: modules (JPMS), `var`, records, sealed classes, switch expressions/pattern matching, text blocks, virtual threads (21)
- Threads: `Thread` vs `Runnable` vs `Callable`, lifecycle, `synchronized` (method/block, intrinsic locks), `wait/notify`, `volatile`
- `java.util.concurrent`: `ExecutorService`, thread pools and sizing, `Future` vs `CompletableFuture`, `CountDownLatch`, `CyclicBarrier`, `Semaphore`, `ConcurrentHashMap`, `CopyOnWriteArrayList`, `BlockingQueue`, `ReentrantLock`/`ReadWriteLock`, atomics
- Deadlock, livelock, starvation; how to detect and avoid; `ThreadLocal` and its leaks in pools
- Serialization (`Serializable`, `serialVersionUID`, `transient`), and why it's discouraged
- Object cloning (`Cloneable`), shallow vs deep
- Reflection, annotations (retention, custom annotations), dynamic proxies
- I/O vs NIO, `java.time` API
- Design patterns commonly asked: Singleton (enum/DCL with volatile), Factory, Builder, Strategy, Observer, Decorator
- Garbage collection basics: generations, minor/major GC, GC roots, Serial/Parallel/G1/ZGC

### Senior / advanced topics
- Java Memory Model: happens-before, visibility vs atomicity, `volatile` semantics, safe publication, double-checked locking correctness, final-field semantics
- GC tuning and selection (G1 regions/mixed collections, ZGC/Shenandoah low-pause), reading GC logs, `-Xmx`/`-Xms`/`MaxGCPauseMillis`, metaspace
- Diagnosing memory leaks and OOMs: heap dumps (`jmap`, `jcmd`), Eclipse MAT, JFR/JMC, VisualVM, async-profiler; common leak sources (static maps, listeners, `ThreadLocal`, classloader leaks)
- Thread dump analysis, deadlock detection, lock contention, false sharing, `LongAdder` vs `AtomicLong`
- `ConcurrentHashMap` internals (CAS + synchronized bins, no global lock), `HashMap` race/resize corruption, why `HashMap` isn't thread-safe
- Virtual threads (Project Loom): pinning, structured concurrency, when they beat reactive stacks
- JIT internals: tiered compilation, inlining, escape analysis, deoptimization; microbenchmarking with JMH and its pitfalls
- Classloader hierarchy issues (NoClassDefFoundError vs ClassNotFoundException), hot reloading, custom loaders
- Immutability and defensive design for concurrency; `record` and value-based classes
- `CompletableFuture` composition, exception handling, custom executors, avoiding common-pool starvation
- Streams performance: boxing, parallel stream fork-join pitfalls, spliterators
- Java module system (JPMS) and strong encapsulation, `--add-opens`
- Security: deserialization gadget chains, `SecureRandom`, TLS in Java
- Off-heap memory, `ByteBuffer`, Foreign Function & Memory API
- API design: equals/hashCode/compareTo consistency, exceptions in APIs, backward compatibility, Effective Java items

### Top 20 frequently asked questions
1. What is the difference between JDK, JRE, and JVM? What is a JIT compiler? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
2. Explain the difference between `equals()` and `==`. Why are Strings immutable? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
3. What is the difference between String, StringBuilder, and StringBuffer? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
4. What is the difference between Stack and Heap memory? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
5. What is the difference between an abstract class and an interface? When prefer one? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
6. Difference between ArrayList and LinkedList? HashMap and TreeMap? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
7. What are fail-fast and fail-safe iterators? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
8. What is the difference between HashMap and ConcurrentHashMap? Why is HashMap not thread-safe? — https://www.interviewkickstart.com/interview-questions/java-interview-questions and https://www.intervue.io/blog/faang-java-mock-interview-questions
9. What is the `volatile` keyword? Why does volatile not guarantee atomicity? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
10. What is synchronization? What is deadlock and how do you create/avoid one? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
11. What is a thread pool? How do you size it? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
12. What are checked and unchecked exceptions? Difference between final, finally and finalize? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
13. What is a ClassLoader? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
14. What are Generics and why are they used (type erasure)? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
15. What is the Stream API? What is Optional? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
16. What are Records and Sealed Classes? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
17. What is the G1 Garbage Collector? How does GC tuning work? — https://www.interviewkickstart.com/interview-questions/java-interview-questions
18. How does the Java Memory Model support multithreading (happens-before, volatile, synchronized)? — https://blog.emb.global/senior-java-developer-interview-questions
19. How would you diagnose a memory leak in production (heap dumps, MAT, JFR)? — https://hackajob.com/talent/technical-assessment/java-technical-interview-preparation-guide
20. CompletableFuture vs Future; synchronized vs Lock; ThreadLocal use cases? — https://www.intervue.io/blog/faang-java-mock-interview-questions

### Common coding / hands-on tasks
- Implement a thread-safe Singleton (enum, DCL with volatile, holder idiom) [IK]
- Create and then fix a deadlock scenario [IK]
- Implement an LRU cache with `LinkedHashMap` (accessOrder) or custom DLL + HashMap
- Producer–consumer with `BlockingQueue` and with `wait/notify`
- Implement a custom immutable class with defensive copies and correct `equals`/`hashCode`
- Stream exercises: group employees by department, top-N salaries, frequency count of words, flatten nested lists
- Reverse a string / check palindrome / Fibonacci recursion / binary search [IK]
- Write a custom `HashMap` or explain/implement `hashCode` bucket indexing
- Implement a simple thread pool / rate limiter with `Semaphore`
- Parallel processing with `CompletableFuture.allOf` and exception handling

### Sources
- https://www.interviewkickstart.com/interview-questions/java-interview-questions
- https://www.intervue.io/blog/faang-java-mock-interview-questions
- https://hackajob.com/talent/technical-assessment/java-technical-interview-preparation-guide
- https://blog.emb.global/senior-java-developer-interview-questions
- https://vikas-newsletter-2dac00.beehiiv.com/p/25-java-questions-every-senior-developer-should-answer-without-google
- https://github.com/codecaf-edu/java-interview-codes
- https://www.datacamp.com/blog/java-interview-questions

---

## Spring Boot

### Core topics
- Spring vs Spring Boot; opinionated defaults, starters, embedded servers (Tomcat/Jetty/Undertow), executable jar
- `@SpringBootApplication` = `@Configuration` + `@EnableAutoConfiguration` + `@ComponentScan`
- Auto-configuration mechanism: `AutoConfiguration.imports` (Boot 3) / `spring.factories` (Boot 2), `@Conditional*` annotations, ordering (`@AutoConfigureAfter`), excluding auto-config, `/actuator/conditions` and `--debug` report
- IoC/DI: constructor vs field vs setter injection, `@Autowired`, `@Qualifier`, `@Primary`, circular dependency resolution
- Bean scopes (singleton, prototype, request, session), proxying prototype into singleton
- Bean lifecycle: instantiation → populate → `Aware` callbacks → `BeanPostProcessor` → `@PostConstruct`/`InitializingBean` → ready → `@PreDestroy`; `BeanFactoryPostProcessor`
- `@Component` vs `@Service` vs `@Repository` vs `@Controller` vs `@Configuration`; `@Bean`
- Externalized configuration: `application.yml`, profiles (`@Profile`, `spring.profiles.active`), property precedence, `@Value` vs `@ConfigurationProperties`, relaxed binding, config server
- REST: `@RestController` vs `@Controller`, `@RequestMapping`/`@GetMapping`, `@PathVariable`/`@RequestParam`/`@RequestBody`, `ResponseEntity`, content negotiation
- Exception handling: `@ControllerAdvice`, `@ExceptionHandler`, `ProblemDetail` (RFC 7807), `ResponseStatusException`
- Validation with Bean Validation (`@Valid`, `@Validated`, groups)
- Spring Data JPA integration: repositories, derived queries, `@Query`, paging/sorting, transactions
- `@Transactional`: proxies, propagation, isolation, rollback rules, self-invocation pitfall, checked exceptions not rolling back
- AOP: proxies (JDK vs CGLIB), aspects/advice/pointcuts, limitations (final, private, self-calls)
- Filters vs interceptors vs AOP; `OncePerRequestFilter`, `HandlerInterceptor`
- Actuator: health, metrics, info, env; Micrometer, Prometheus
- Logging configuration (Logback), log levels per package, structured logging
- Spring Security basics: filter chain, authentication vs authorization, JWT/OAuth2 resource server, CSRF, CORS, method security
- Testing: `@SpringBootTest`, `@WebMvcTest`, `@DataJpaTest`, `MockMvc`, `@MockBean`, Testcontainers, test slices
- DevTools, hot reload; Spring Boot Maven/Gradle plugin, packaging as jar/war
- Caching abstraction (`@Cacheable`, `@CacheEvict`), cache providers
- Scheduling (`@Scheduled`, `@Async`, executor configuration)
- HTTP clients: `RestTemplate` (deprecated direction) vs `WebClient` vs `RestClient`; Feign
- Spring Boot 3 changes: Jakarta namespace, Java 17 baseline, native images (GraalVM), observability

### Senior / advanced topics
- Writing a custom starter and auto-configuration with conditions and `@ConfigurationProperties`
- Proxy internals: why `@Transactional`/`@Cacheable`/`@Async` fail on self-invocation, private or final methods; `AopContext`, `@Lazy` self-injection, `TransactionTemplate`
- Transaction propagation deep-dive (REQUIRES_NEW, NESTED, savepoints), read-only optimizations, `@Transactional` on interfaces vs classes, `TransactionSynchronization` callbacks
- Reactive stack (WebFlux, Reactor, R2DBC) vs MVC; backpressure; when not to use reactive; virtual threads with Boot 3.2+
- Resilience patterns: Resilience4j circuit breaker, retries, bulkhead, time limiter; idempotency keys
- Microservices with Spring Cloud: config, service discovery, gateway, distributed tracing (Micrometer Tracing/OpenTelemetry), Sleuth replacement
- Graceful shutdown, readiness/liveness probes, Kubernetes deployment, container-aware JVM settings
- Startup performance: lazy init, CDS/AppCDS, AOT processing, GraalVM native image constraints (reflection hints)
- Security hardening: stateless JWT validation, OAuth2 client/resource server, method-level security, CORS/CSRF trade-offs, secret management
- Event-driven: `ApplicationEventPublisher`, `@TransactionalEventListener`, Kafka/RabbitMQ integration, outbox pattern
- Connection pool tuning (HikariCP), timeouts, `open-in-view` false, database migrations (Flyway/Liquibase)
- API versioning, HATEOAS, OpenAPI generation, backwards compatibility
- Observability: custom metrics, health indicators, structured logs with correlation IDs
- Spring Boot internals: `SpringApplication.run` sequence, `ApplicationContext` refresh, `Environment` post-processors, `ApplicationListener`s, `SpringApplicationRunListener`
- Testing strategy for large apps: context caching, slice tests, Testcontainers, contract testing

### Top 20 frequently asked questions
1. What is Spring Boot? How is it different from Spring Framework? — https://www.baeldung.com/spring-boot-interview-questions
2. What is AutoConfiguration? How to enable or disable a certain configuration? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
3. What does `@SpringBootApplication` do internally? — https://www.interviewbit.com/blog/web-stories/spring-boot-interview-questions-for-beginners-to-experts
4. What are starter dependencies? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
5. Explain `@Transactional` and how Spring creates proxies to manage transaction boundaries. — https://aloa.co/blog/advanced-spring-boot-interview-questions-for-experienced-developers
6. What is the pitfall of calling a `@Transactional` method from within the same class? — https://www.secondtalent.com/?p=31033
7. Explain propagation and isolation levels in Spring transactions. — https://aloa.co/blog/advanced-spring-boot-interview-questions-for-experienced-developers
8. Difference between `@RestController` and `@Controller`? `@RequestMapping` vs `@GetMapping`? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
9. Describe the flow of an HTTP request through a Spring Boot application. — https://www.interviewbit.com/blog/web-stories/spring-boot-interview-questions-for-beginners-to-experts
10. What is Spring Actuator? What are its advantages? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
11. What are Spring Profiles? How do you define and load properties? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
12. What are relaxed bindings / `@ConfigurationProperties`? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
13. How do you add a Filter to an application? Filter vs Interceptor? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
14. Explain embedded server support; can we disable the default web server? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
15. How to perform unit testing and integration testing (`@SpringBootTest`, `@WebMvcTest`, `MockMvc`)? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
16. What are the new features in Spring Boot 3? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
17. Explain CORS and CSRF handling in Spring Boot. — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
18. What is the bean lifecycle and bean scopes? What is a `BeanPostProcessor`? — https://www.golinuxcloud.com/spring-boot-interview-questions-experienced/
19. How does `@Conditional` work (`@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty`)? — https://www.secondtalent.com/?p=31033
20. How do you connect to a database using JPA and handle migrations? — https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/

### Common coding / hands-on tasks
- Build a CRUD REST API with validation, `@ControllerAdvice` error handling, pagination
- Write a custom auto-configuration / starter with `@ConditionalOnProperty` and `@ConfigurationProperties`
- Demonstrate and fix the `@Transactional` self-invocation bug; show rollback on checked exception
- Implement JWT authentication with Spring Security filter chain
- Add Actuator health indicator and custom Micrometer metric
- Write `@WebMvcTest` with `MockMvc` and `@DataJpaTest` with Testcontainers
- Implement a custom `OncePerRequestFilter` for correlation IDs / logging
- Add caching with `@Cacheable` and eviction
- Implement async processing with `@Async` and a custom executor
- Configure profiles and externalized config for dev/prod

### Sources
- https://www.baeldung.com/spring-boot-interview-questions
- https://howtodoinjava.com/interview-questions/spring-boot-interview-questions/
- https://www.interviewbit.com/blog/web-stories/spring-boot-interview-questions-for-beginners-to-experts
- https://aloa.co/blog/advanced-spring-boot-interview-questions-for-experienced-developers
- https://www.secondtalent.com/?p=31033
- https://www.golinuxcloud.com/spring-boot-interview-questions-experienced/
- https://www.codingshuttle.com/blogs/100-spring-boot-interview-questions-with-answers-for-2-to-5-years-experienced-java-developers

---

## Hibernate / JPA

### Core topics
- ORM concept; JPA (spec) vs Hibernate (implementation); `EntityManager` vs `Session`, `EntityManagerFactory` vs `SessionFactory` (thread safety)
- Entity requirements (`@Entity`, `@Id`, no-arg constructor), `@Table`, `@Column` attributes
- Primary key generation strategies (IDENTITY, SEQUENCE, TABLE, AUTO, UUID) and their batching implications
- Entity lifecycle states: transient/new, managed/persistent, detached, removed
- `persist` vs `save` vs `merge` vs `update` vs `saveOrUpdate`; `get` vs `load`/`getReference`
- Persistence context / first-level cache; identity guarantee; dirty checking and automatic flush
- Flush modes (AUTO, COMMIT, ALWAYS, MANUAL) and when flush happens
- Associations: `@OneToOne`, `@OneToMany`, `@ManyToOne`, `@ManyToMany`; owning side vs `mappedBy`; join tables/columns
- Default fetch types per association (ToOne EAGER, ToMany LAZY); lazy vs eager trade-offs
- `LazyInitializationException`: causes and fixes
- N+1 select problem: detection and fixes (JOIN FETCH, `@EntityGraph`, `@BatchSize`, subselect fetching)
- Cascade types (PERSIST, MERGE, REMOVE, ALL) and `orphanRemoval`
- Inheritance mapping: SINGLE_TABLE, JOINED, TABLE_PER_CLASS, `@MappedSuperclass`
- `@Embeddable`/`@Embedded`, `@ElementCollection`, composite keys (`@EmbeddedId`, `@IdClass`)
- JPQL/HQL vs native SQL vs Criteria API; named queries; projections and DTOs
- Pagination (`setFirstResult/setMaxResults`), pagination with JOIN FETCH warning (in-memory)
- Transactions: `@Transactional` boundaries, read-only, rollback; `TransactionRequiredException`
- Optimistic locking with `@Version`; pessimistic locking modes (`PESSIMISTIC_READ/WRITE`)
- Second-level cache (Ehcache/Infinispan/Hazelcast), cache concurrency strategies; query cache and its catch
- Hibernate dialects and configuration (`hibernate.hbm2ddl.auto` and why not in prod), `show_sql`
- `equals`/`hashCode` on entities (business key vs id, proxy issues)
- Bidirectional association synchronization helper methods
- Spring Data JPA: repositories, derived queries, `@Modifying`, `@Query`, specifications, `open-in-view`
- Auditing (`@CreatedDate`, Envers), `@Converter`, enum mapping, JSON column mapping
- Batching inserts/updates (`hibernate.jdbc.batch_size`, `order_inserts`), `StatelessSession`

### Senior / advanced topics
- Diagnosing slow pages: SQL logging, statistics (`hibernate.generate_statistics`), p6spy/datasource-proxy, query counting in tests
- Why Hibernate may issue an unexpected UPDATE before SELECT (auto-flush and dirty detection of mutable collections/`@Temporal` etc.)
- Persistence context size management: `clear`/`detach`, read-only queries, DTO projections, streaming results
- Second-level cache concurrency strategies (READ_ONLY, NONSTRICT_READ_WRITE, READ_WRITE, TRANSACTIONAL) and cache invalidation in clusters
- Open Session In View anti-pattern and its alternatives
- Isolation levels and Hibernate (repeatable read semantics via first-level cache vs DB), lost updates, phantom reads
- Optimistic vs pessimistic locking at scale; `OptimisticLockException` retry strategies; `@OptimisticLocking(type=ALL/DIRTY)`
- ID generation performance: `SEQUENCE` with pooled optimizers vs `IDENTITY` disabling batch inserts
- Fetching strategies deep-dive: join vs select vs subselect vs batch; `MultipleBagFetchException`; `Set` vs `List` (bag) semantics
- Cascade and `orphanRemoval` pitfalls on large graphs; `CascadeType.REMOVE` vs `orphanRemoval`
- Multi-tenancy strategies (DATABASE, SCHEMA, DISCRIMINATOR)
- Envers/auditing, soft deletes (`@SQLDelete`, `@Where`/`@SQLRestriction`)
- Hibernate 6 changes (SQM, type system, `@JdbcTypeCode`), Jakarta Persistence 3.x
- Hibernate vs jOOQ vs Spring Data JDBC vs plain JDBC: when not to use an ORM
- Connection pooling (HikariCP) interplay, statement caching, long transactions and lock contention

### Top 20 frequently asked questions
1. What is the difference between Hibernate and JPA? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
2. What is the difference between SessionFactory and Session (thread safety)? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
3. What is the difference between `session.get()` and `load()`/`getReference()`? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
4. What are the entity states (lifecycle) in Hibernate? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
5. What do `persist()`, `save()`, `merge()`, and `update()` do? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
6. What is the difference between lazy and eager loading? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
7. What causes a LazyInitializationException? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
8. What is the N+1 select problem and how do you fix it? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
9. What is the first-level cache? What is the second-level cache and when should you use it? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
10. What is the query cache and what is its catch? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
11. When do you use JOIN FETCH versus an entity graph? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
12. What does flushing mean and what are the flush modes? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
13. How does optimistic locking work with `@Version`? Optimistic vs pessimistic locking? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
14. What inheritance mapping strategies does Hibernate support? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
15. What are cascade types? What is `orphanRemoval` vs `CascadeType.REMOVE`? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
16. How should you implement `equals()` and `hashCode()` on entities? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
17. What is the open-session-in-view pattern and why is it controversial? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
18. What is dirty checking? Why does Hibernate sometimes run an UPDATE before a SELECT? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
19. A page loads slowly and you suspect Hibernate. Walk through diagnosing it. — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
20. Should you let Hibernate generate the schema in production? — https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate

### Common coding / hands-on tasks
- Map a bidirectional `@OneToMany`/`@ManyToOne` with correct owning side and helper methods
- Reproduce N+1 in a test and fix with `JOIN FETCH` / `@EntityGraph` / `@BatchSize`
- Implement optimistic locking with `@Version` and retry on `OptimisticLockException`
- Map inheritance with JOINED vs SINGLE_TABLE and compare generated SQL
- Write a DTO projection query (JPQL constructor expression / interface projection)
- Configure batch inserts with SEQUENCE and verify via SQL logs
- Write a Spring Data repository with derived queries, `@Query`, pagination, `Specification`
- Implement soft delete with `@SQLDelete`/`@SQLRestriction`
- Map a composite key with `@EmbeddedId` and a `@ManyToMany` with extra columns (join entity)
- Enable second-level cache for a read-mostly entity and demonstrate hit/miss via statistics

### Sources
- https://hyring.com/jobseeker-toolkit/interview-questions/technical/hibernate
- https://www.digitalocean.com/community/tutorials/hibernate-interview-questions-and-answers
- https://www.hiration.com/blog/hibernate-interview-questions/
- https://www.codingshuttle.com/mock-tests/spring-data-jpa-for-interviews/lazy-vs-eager-loading--n1-problem_138
- https://www.wecreateproblems.com/interview-questions/hibernate-interview-questions
- https://www.simplilearn.com/hibernate-interview-questions-article

---

## JSP & Servlets

### Core topics
- What a servlet is; servlet vs CGI; servlet container (Tomcat/Jetty) responsibilities
- Servlet lifecycle: class loading → instantiation → `init(ServletConfig)` → `service()` → `destroy()`; single instance, multi-threaded `service`
- `GenericServlet` vs `HttpServlet`; `doGet`/`doPost`/`doPut`/`doDelete`; GET vs POST differences
- `ServletConfig` vs `ServletContext`; init parameters; context attributes
- Request/response objects: headers, parameters vs attributes, `getParameter` vs `getAttribute`, content type, status codes
- `RequestDispatcher.forward()` vs `include()` vs `sendRedirect()`
- Session management: cookies, URL rewriting, hidden fields, `HttpSession`; session timeout, invalidation, `JSESSIONID`
- Cookies vs session; secure/HttpOnly flags
- Servlet filters: `Filter`/`FilterChain`, use cases (auth, logging, compression, encoding), ordering
- Listeners: `ServletContextListener`, `HttpSessionListener`, `ServletRequestListener`
- Deployment descriptor `web.xml` vs annotations (`@WebServlet`, `@WebFilter`, `@WebListener`); `load-on-startup`; URL patterns
- Servlet thread safety: instance variables, `SingleThreadModel` (deprecated), synchronizing on session
- Exception/error handling: `<error-page>`, error codes, exception types
- File upload (`@MultipartConfig`, `Part`)
- Asynchronous servlets (`asyncSupported`, `AsyncContext`), non-blocking I/O (Servlet 3.1)
- JSP: translation to servlet, JSP lifecycle (`jspInit`, `_jspService`, `jspDestroy`), compilation
- JSP elements: directives (`page`, `include`, `taglib`), scriptlets, expressions, declarations, comments
- Implicit objects (request, response, session, application, out, config, pageContext, page, exception)
- JSP actions (`jsp:useBean`, `jsp:setProperty`, `jsp:getProperty`, `jsp:include`, `jsp:forward`, `jsp:param`)
- Expression Language (EL) and implicit EL objects; scopes (page, request, session, application)
- JSTL core/fmt/sql/functions tags; custom tag libraries (TLD, `SimpleTag`), tag files
- Static include (directive) vs dynamic include (action)
- JavaBeans in JSP; MVC (Model 2) with servlet controller + JSP view
- `isErrorPage`/`errorPage`; exception handling in JSP
- Jakarta EE namespace change (`javax.servlet` → `jakarta.servlet`)

### Senior / advanced topics
- Servlet container threading model and thread pool tuning; blocking vs async servlets; NIO connectors
- Security: XSS/CSRF in JSP, output escaping (`<c:out>`, `fn:escapeXml`), session fixation, secure cookies, `HttpOnly`, declarative security (`<security-constraint>`), JAAS/container-managed auth
- Session clustering/replication, sticky sessions, externalized sessions (Redis), serialization of session attributes
- Filter chain design and ordering; wrapping request/response (`HttpServletRequestWrapper`) for body caching/compression
- Performance: JSP precompilation, buffer size, `autoFlush`, avoiding scriptlets, caching fragments, GZIP
- Memory leaks in web apps: classloader leaks on redeploy, `ThreadLocal`, static references, session bloat
- Servlet 4.0/5.0/6.0 features: HTTP/2 push, Jakarta migration, `ServletContext.addServlet` programmatic registration, `ServletContainerInitializer`
- Comparison with modern stacks: Spring MVC `DispatcherServlet` built on servlets; JSP vs Thymeleaf/REST + SPA; migration strategies for legacy JSP apps
- Character encoding handling (`setCharacterEncoding`, `CharacterEncodingFilter`)
- Error handling strategy, custom error pages, logging/correlation IDs via filters
- Embedded Tomcat configuration, connection limits, keep-alive, graceful shutdown
- Testing servlets (Mockito mocks of request/response, embedded container tests)

### Top 20 frequently asked questions
1. What is a servlet and how does it differ from CGI? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
2. Explain the servlet lifecycle. — https://mangohost.net/blog/servlet-interview-questions-and-answers/
3. What is the difference between GET and POST methods? doGet vs doPost? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
4. How do you manage sessions in servlets? What are the session tracking mechanisms? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
5. What are the differences between session and cookies? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
6. What are servlet filters and how do they work? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
7. How do you configure servlets using web.xml vs annotations? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
8. Difference between ServletConfig and ServletContext? — https://www.scribd.com/document/881293914/JSP-Servlet-Interview-Questions
9. Difference between `forward()` and `sendRedirect()`? — https://www.digitalocean.com/community/tutorials/servlet-interview-questions-and-answers
10. Are servlets thread-safe? How do you handle concurrency in servlets? — https://www.digitalocean.com/community/tutorials/servlet-interview-questions-and-answers
11. How do you implement asynchronous servlets? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
12. How do you handle file uploads in servlets? — https://mangohost.net/blog/servlet-interview-questions-and-answers/
13. What is JSP and how does it work? How does JSP processing / translation take place? — https://www.interviewbit.com/jsp-interview-questions/
14. Explain the JSP lifecycle (`jspInit`, `_jspService`, `jspDestroy`); which methods can be overridden? — https://www.interviewbit.com/jsp-interview-questions/
15. What are implicit JSP objects? — https://www.interviewbit.com/jsp-interview-questions/
16. What are the types of elements in JSP (directives, scriptlets, expressions, declarations)? — https://www.interviewbit.com/jsp-interview-questions/
17. What are the various action tags used in JSP? What is mandatory in `<jsp:useBean>`? — https://www.interviewbit.com/jsp-interview-questions/
18. What is JSP Expression Language (EL)? What is JSTL and what are the core tags used for? — https://www.interviewbit.com/jsp-interview-questions/
19. What is MVC in JSP? JavaBeans vs custom tags? — https://www.interviewbit.com/jsp-interview-questions/
20. What security measures should you implement in servlets/JSP (XSS, CSRF, session)? — https://mangohost.net/blog/servlet-interview-questions-and-answers/

### Common coding / hands-on tasks
- Write a login servlet with `HttpSession`, logout/invalidate, and a protected page redirect
- Implement an authentication/logging `Filter` with `@WebFilter` and ordering
- Build a servlet + JSP (MVC) CRUD page using JSTL `<c:forEach>` and EL
- Implement file upload with `@MultipartConfig`
- Write a custom JSP tag (`SimpleTagSupport`) and a TLD
- Convert a scriptlet-heavy JSP to JSTL/EL with proper escaping
- Implement a `ServletContextListener` to initialize a connection pool
- Demonstrate forward vs redirect and request vs session scope attributes
- Write an async servlet that offloads a slow task to an executor

### Sources
- https://mangohost.net/blog/servlet-interview-questions-and-answers/
- https://www.digitalocean.com/community/tutorials/servlet-interview-questions-and-answers
- https://www.interviewbit.com/jsp-interview-questions/
- https://www.digitalocean.com/community/tutorials/servlet-jsp-tutorial
- https://www.scribd.com/document/881293914/JSP-Servlet-Interview-Questions
- https://www.udemy.com/course/600-jsp-interview-questions-practice-test

---

## PostgreSQL

### Core topics
- PostgreSQL vs MySQL/other RDBMS: extensibility, standards compliance, MVCC, rich types
- Architecture: postmaster, backend per connection, shared buffers, WAL, background writer, checkpointer, autovacuum
- Data types: `serial`/identity, `uuid`, arrays, `jsonb` vs `json`, `hstore`, range types, enums, `numeric` vs `float`, `timestamptz` vs `timestamp`
- DDL: schemas, constraints (PK, FK, UNIQUE, CHECK, EXCLUDE), `RETURNING`, generated columns
- Joins (inner/left/full/cross/lateral), subqueries, CTEs (and `MATERIALIZED` behaviour), recursive CTEs
- Window functions (`ROW_NUMBER`, `RANK`, `LAG/LEAD`, frames)
- Aggregates, `GROUP BY`/`HAVING`, `FILTER`, `DISTINCT ON`, `GROUPING SETS`
- Index types: B-tree, Hash, GIN, GiST, SP-GiST, BRIN; partial, expression, covering (`INCLUDE`), multicolumn index column order
- `EXPLAIN`/`EXPLAIN ANALYZE`: reading plans (Seq Scan, Index Scan, Index Only Scan, Bitmap, Nested Loop/Hash/Merge Join), estimated vs actual rows, `BUFFERS`
- Statistics (`ANALYZE`, `pg_stats`, `default_statistics_target`), planner cost settings
- Transactions and isolation levels (Read Committed default, Repeatable Read, Serializable/SSI); anomalies
- MVCC: tuple versions, xmin/xmax, visibility, dead tuples, bloat
- VACUUM vs VACUUM FULL vs ANALYZE; autovacuum tuning; transaction ID wraparound
- Locking: row locks (`FOR UPDATE/SHARE`, `SKIP LOCKED`), table locks, deadlock detection, advisory locks
- Views, materialized views (`REFRESH CONCURRENTLY`), functions/stored procedures (PL/pgSQL), triggers, exception handling in PL/pgSQL
- Partitioning (range/list/hash), partition pruning, declarative vs inheritance
- WAL, checkpoints, PITR, `pg_dump`/`pg_basebackup`, backup strategies
- Replication: streaming (sync/async), replication slots, logical replication, hot standby, failover (Patroni)
- Connection pooling (PgBouncer, pool modes), `max_connections` and memory
- Full-text search (`tsvector`, `tsquery`, GIN), `pg_trgm`, extensions (`PostGIS`, `pg_stat_statements`, `pgcrypto`)
- Upserts (`INSERT ... ON CONFLICT`), `MERGE` (15+), `COPY` for bulk load
- Security: roles, `GRANT`, row-level security, `pg_hba.conf`, SSL
- Monitoring: `pg_stat_activity`, `pg_stat_statements`, `pg_stat_user_tables`, `pg_locks`, slow query log

### Senior / advanced topics
- MVCC deep-dive: HOT updates, fill factor, visibility map and index-only scans, bloat measurement (`pgstattuple`), `pg_repack`
- Autovacuum tuning per table, vacuum crisis response, wraparound prevention, long-running transactions holding xmin horizon
- Plan debugging: bad estimates (correlated columns → extended statistics `CREATE STATISTICS`), JIT, parallel query, `work_mem` spills, `random_page_cost`, plan instability and `pg_hint_plan`
- Index strategy: selectivity, write amplification, partial indexes for hot subsets, BRIN for append-only, GIN for jsonb (`jsonb_path_ops`), index bloat and REINDEX CONCURRENTLY
- Serializable Snapshot Isolation internals and retry handling; `SELECT FOR UPDATE` vs optimistic concurrency
- Lock contention diagnosis (`pg_locks`, `pg_blocking_pids`), DDL locks and zero-downtime migrations (adding columns/indexes `CONCURRENTLY`, `NOT VALID` constraints, lock_timeout)
- Replication lag causes and monitoring, synchronous_commit trade-offs, logical replication for upgrades/CDC (Debezium), failover and split-brain
- Partitioning at scale: pruning, partition-wise joins, detaching old partitions, pitfalls with global uniqueness
- Sharding options (Citus, application-level), foreign data wrappers
- Memory/config tuning: `shared_buffers`, `effective_cache_size`, `work_mem`, `maintenance_work_mem`, checkpoint tuning (`max_wal_size`, `checkpoint_completion_target`), huge pages
- JSONB design trade-offs vs normalized columns; indexing JSONB; schema-less anti-patterns
- High write throughput: `COPY`, unlogged tables, batching, sequence caching, UUID v7 vs v4 index locality
- Connection management under load: PgBouncer transaction pooling limitations (prepared statements, session state)
- Version-specific features (PG 13–17/18): incremental sort, `MERGE`, logical replication improvements, async I/O
- Postgres as queue (`SKIP LOCKED`), LISTEN/NOTIFY, advisory locks for distributed coordination

### Top 20 frequently asked questions
1. Explain the concept of MVCC in PostgreSQL. — https://www.geeksforgeeks.org/postgresql-interview-questions
2. What is VACUUM in PostgreSQL? Why is autovacuum needed? — https://www.geeksforgeeks.org/postgresql-interview-questions
3. What is EXPLAIN ANALYZE and how do you read a query plan? — https://www.geeksforgeeks.org/postgresql-interview-questions
4. What are the different types of indexes available in PostgreSQL (B-tree, GIN, GiST, BRIN, Hash)? — https://www.geeksforgeeks.org/postgresql-interview-questions
5. What are the different isolation levels in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
6. How do you handle deadlocks in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
7. What is WAL (Write-Ahead Logging) and how does it work? — https://www.geeksforgeeks.org/postgresql-interview-questions
8. How do you configure replication in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
9. Explain the query planner and optimizer. — https://www.geeksforgeeks.org/postgresql-interview-questions
10. How do you implement partitioning in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
11. How do you implement sharding in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
12. Explain JSON/JSONB data types and when to use them. — https://www.geeksforgeeks.org/postgresql-interview-questions
13. What are CTEs? How do you use window functions? — https://www.geeksforgeeks.org/postgresql-interview-questions
14. How do you optimize queries in PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
15. How do you use `pg_stat_activity` to monitor PostgreSQL? — https://www.geeksforgeeks.org/postgresql-interview-questions
16. What is the `pg_hba.conf` file and its purpose? — https://www.geeksforgeeks.org/postgresql-interview-questions
17. What are the backup strategies (pg_dump, pg_basebackup, PITR)? — https://www.geeksforgeeks.org/postgresql-interview-questions
18. What is table bloat and how do you detect/fix it (HOT updates, pg_repack)? — https://prachub.com/resources/postgresql-interview-questions-mvcc-indexes-query-plans-and-transactions
19. Estimated vs actual rows differ wildly in a plan — what do you check first (statistics, ANALYZE, extended stats)? — https://prachub.com/resources/postgresql-interview-questions-mvcc-indexes-query-plans-and-transactions
20. What is the RETURNING clause? How does `INSERT ... ON CONFLICT` (upsert) work? — https://www.geeksforgeeks.org/postgresql-interview-questions

### Common coding / hands-on tasks
- Write queries with window functions (top-N per group, running totals, gaps/islands) [GFG query section]
- Find employees not assigned to any task / department with most employees (anti-joins, aggregates) [GFG]
- Read an `EXPLAIN ANALYZE` output and propose an index; verify with `BUFFERS`
- Design a composite/partial index for a given WHERE/ORDER BY pattern
- Write a recursive CTE (org hierarchy / graph traversal)
- Implement upsert with `ON CONFLICT DO UPDATE`
- Write a PL/pgSQL function/trigger with exception handling (audit trail)
- Query and index a `jsonb` column (`@>`, `->>`, GIN)
- Implement a job queue with `SELECT ... FOR UPDATE SKIP LOCKED`
- Perform a zero-downtime schema change (add NOT NULL column with default, create index CONCURRENTLY)

### Sources
- https://www.geeksforgeeks.org/postgresql-interview-questions
- https://prachub.com/resources/postgresql-interview-questions-mvcc-indexes-query-plans-and-transactions
- https://www.datacamp.com/blog/top-postgresql-interview-questions-for-all-levels
- https://www.golinuxcloud.com/postgresql-interview-questions/
- https://www.interviewquery.com/p/postgresql-interview-questions
- https://dev.to/truongpx396/30-common-postgresql-interview-questions-1bc6

---

## MySQL

### Core topics
- MySQL logical architecture: connection layer, parser/optimizer, storage-engine API, pluggable engines
- Storage engines: InnoDB vs MyISAM (transactions, row locking, crash recovery, FK support); Memory, Archive
- Data types: `INT` sizes, `DECIMAL` vs `FLOAT`, `CHAR` vs `VARCHAR`, `TEXT`/`BLOB`, `DATETIME` vs `TIMESTAMP`, `ENUM`, `JSON`
- Character sets and collations (`utf8mb4`), case sensitivity
- DDL/DML basics, `AUTO_INCREMENT`, `ON DUPLICATE KEY UPDATE`, `REPLACE`, `INSERT IGNORE`
- Joins, subqueries, derived tables, CTEs and window functions (8.0+)
- Indexes: clustered (primary key) vs secondary indexes in InnoDB; secondary index stores PK
- Composite index column order and leftmost prefix rule; covering indexes; index selectivity/cardinality
- `EXPLAIN` / `EXPLAIN ANALYZE` (8.0.18+): `type` (ALL, index, range, ref, eq_ref, const), `key`, `rows`, `Extra` (Using index, Using filesort, Using temporary)
- Transactions, ACID, isolation levels (REPEATABLE READ default), autocommit
- InnoDB locking: row locks, gap locks, next-key locks, intention locks, deadlock detection, `SHOW ENGINE INNODB STATUS`
- MVCC and undo logs in InnoDB; consistent reads
- Redo log, doublewrite buffer, buffer pool, change buffer, adaptive hash index
- Views, stored procedures, functions, triggers (count/limitations), events
- Constraints and foreign keys (InnoDB only), referential actions
- Normalization vs denormalization; schema design
- Replication: binary log formats (statement/row/mixed), async vs semi-sync, GTID, master-slave vs master-master, replication lag
- Backups: `mysqldump`, `mysqlpump`, Percona XtraBackup, binlog PITR
- Partitioning (RANGE/LIST/HASH/KEY), limitations (PK must include partition key)
- Query cache removal (8.0) and alternatives; slow query log; `performance_schema`
- User management and privileges (`GRANT`, roles), authentication plugins
- Full-text indexes, spatial indexes
- `sql_mode`, strict mode, `ONLY_FULL_GROUP_BY`
- Common functions (`GROUP_CONCAT`, `IFNULL`, `COALESCE`, date functions), `LIMIT`/`OFFSET` pitfalls

### Senior / advanced topics
- InnoDB internals: B+tree clustered index layout, page size, PK choice (short, monotonically increasing vs UUID), secondary index lookups ("double lookup") and covering indexes
- Isolation level trade-offs in high-concurrency systems: REPEATABLE READ vs READ COMMITTED, phantom reads and gap locks, lock waits, `innodb_lock_wait_timeout`
- Deadlock analysis from `SHOW ENGINE INNODB STATUS`; avoiding via consistent ordering and shorter transactions
- Buffer pool sizing and instances, redo log sizing, `innodb_flush_log_at_trx_commit`, `sync_binlog` durability trade-offs
- Replication topologies: Group Replication / InnoDB Cluster, split-brain, multi-DC latency, semi-sync, read-replica consistency, failover (Orchestrator/ProxySQL)
- Online schema changes (`ALGORITHM=INPLACE/INSTANT`, pt-online-schema-change, gh-ost), large table migrations
- Sharding and scaling strategies (Vitess, application sharding, read/write splitting), connection pooling
- Query optimization: optimizer hints, histograms (8.0), index merge, `ORDER BY ... LIMIT` optimizations, deep pagination (keyset vs OFFSET), avoiding `SELECT *`, implicit conversions killing index use
- When full table scan beats an index; `FORCE INDEX`; invisible indexes; descending indexes; functional indexes
- Monitoring: `performance_schema`, `sys` schema, slow query log + `pt-query-digest`
- Durability and crash recovery: redo/undo, doublewrite, binlog-redo 2PC
- Character set migration (`utf8` → `utf8mb4`), collation performance
- JSON columns with generated columns + indexes; when to normalize instead
- MySQL 8.0 features: CTEs, windows, roles, atomic DDL, instant add column, `EXPLAIN ANALYZE`, hash joins
- Batch processing patterns: chunked deletes, `INSERT ... SELECT` locking implications, bulk load tuning

### Top 20 frequently asked questions
1. What are transaction storage engines in MySQL? InnoDB vs MyISAM? — https://www.interviewbit.com/mysql-interview-questions/
2. Can you explain the logical architecture of MySQL? — https://www.interviewbit.com/mysql-interview-questions/
3. What is sharding in SQL? What is scaling in MySQL? — https://www.interviewbit.com/mysql-interview-questions/
4. Explain clustered vs secondary indexes in InnoDB. — https://www.secondtalent.com/?p=31309
5. Define a covering index. — https://amityonline.com/blog/top-100-mysql-interview-questions.md
6. How does composite index column order affect query performance? — https://blocks-images-prod.btw.so/92-mysql-interview-questions-that-you-should-ask-to-hire-top-engineers-1758678844994vp6.pdf
7. When does a full table scan beat an index lookup? — https://blocks-images-prod.btw.so/92-mysql-interview-questions-that-you-should-ask-to-hire-top-engineers-1758678844994vp6.pdf
8. What are the isolation levels and their trade-offs in a high-transaction environment? — https://www.secondtalent.com/?p=31309
9. Explain the difference between master-slave and master-master replication. — https://www.adaface.com/blog/mysql-interview-questions
10. What is replication lag and how do you monitor it? — https://www.adaface.com/blog/mysql-interview-questions
11. How would you design Group Replication across multiple data centers (latency, split-brain)? — https://www.secondtalent.com/?p=31309
12. What are MySQL triggers? How many triggers are possible per table? — https://www.interviewbit.com/mysql-interview-questions/
13. What are views and how do you create/execute them? — https://www.interviewbit.com/mysql-interview-questions/
14. Difference between CHAR and VARCHAR? DATETIME vs TIMESTAMP? BLOB vs TEXT? — https://www.interviewbit.com/mysql-interview-questions/
15. How do you read `EXPLAIN` output and fix "Using filesort"/"Using temporary"? — https://www.datacamp.com/blog/mysql-interview-questions
16. How does InnoDB implement MVCC and locking (gap/next-key locks)? — https://www.wecreateproblems.com/interview-questions/mysql-interview-questions
17. How do you find and optimize slow queries (slow query log, performance_schema)? — https://www.datacamp.com/blog/mysql-interview-questions
18. What are the differences between MySQL and PostgreSQL? — https://www.datacamp.com/blog/mysql-interview-questions
19. How do you perform an online schema change on a large table? — https://www.wecreateproblems.com/interview-questions/mysql-interview-questions
20. How do you back up and restore MySQL (mysqldump, XtraBackup, binlog PITR)? — https://flexiple.com/mysql/interview-questions

### Common coding / hands-on tasks
- Nth highest salary / top-N per department (window functions and correlated subquery versions)
- Find duplicates and delete them keeping one row
- Write a query with `GROUP BY`/`HAVING`, `GROUP_CONCAT`, conditional aggregation (pivot)
- Optimize a slow query using `EXPLAIN`; add a composite/covering index in the right column order
- Implement keyset pagination instead of `OFFSET`
- Write an upsert with `INSERT ... ON DUPLICATE KEY UPDATE`
- Create a trigger for audit logging; create a stored procedure with a cursor/loop
- Demonstrate a deadlock between two sessions and read `SHOW ENGINE INNODB STATUS`
- Set up a read replica and verify with `SHOW REPLICA STATUS`
- Chunked delete of millions of rows without locking the table

### Sources
- https://www.interviewbit.com/mysql-interview-questions/
- https://www.secondtalent.com/?p=31309
- https://www.datacamp.com/blog/mysql-interview-questions
- https://www.adaface.com/blog/mysql-interview-questions
- https://blocks-images-prod.btw.so/92-mysql-interview-questions-that-you-should-ask-to-hire-top-engineers-1758678844994vp6.pdf
- https://amityonline.com/blog/top-100-mysql-interview-questions.md
- https://www.wecreateproblems.com/interview-questions/mysql-interview-questions
- https://flexiple.com/mysql/interview-questions
- https://github.com/ChinmayKaitade/SQL-MySQL-Interview-Practice

---

## MongoDB

### Core topics
- Document model vs relational; collections, documents, BSON and its types (ObjectId, Decimal128, Date)
- `_id` and ObjectId structure
- CRUD: `insertOne/Many`, `find` with projections, query operators (`$eq/$gt/$in/$regex/$exists/$elemMatch`), update operators (`$set/$inc/$push/$addToSet/$pull`), `updateMany`, `findOneAndUpdate`, `bulkWrite`
- Schema design: embedding vs referencing; one-to-few/many/squillions; document size limit (16MB); schema versioning
- Design patterns: bucket, outlier, computed, extended reference, polymorphic, subset, attribute
- Indexes: single, compound, multikey, text, geospatial (2dsphere), hashed, wildcard, TTL, partial, sparse, unique
- ESR rule (Equality, Sort, Range) for compound index ordering; covered queries
- `explain()` output: COLLSCAN vs IXSCAN, `executionStats`, `totalKeysExamined` vs `nReturned`, SORT in memory
- Aggregation pipeline: `$match`, `$group`, `$project`, `$sort`, `$limit`, `$unwind`, `$lookup`, `$facet`, `$bucket`, `$addFields`, `$merge/$out`; stage ordering for performance
- Replica sets: primary/secondaries, elections, oplog, arbiters, read preferences, write concern (`w`, `j`), read concern (local/majority/snapshot/linearizable)
- Sharding: shard key choice (hashed vs ranged), chunks, balancer, `mongos`, config servers, targeted vs scatter-gather queries, zone sharding
- Transactions: multi-document ACID (4.0+ replica set, 4.2+ sharded), limitations and costs
- WiredTiger storage engine: document-level concurrency, compression, cache sizing, checkpoints, journaling
- Change streams, capped collections, TTL collections
- Schema validation (`$jsonSchema`)
- Security: authentication (SCRAM, x.509), RBAC roles, encryption at rest/in transit, field-level encryption
- Backup/restore: `mongodump`/`mongorestore`, filesystem snapshots, Atlas backups
- Atlas vs self-hosted; Atlas Search, Data Federation
- Drivers: connection pooling, retryable writes, `maxPoolSize`
- Monitoring: `mongostat`, `mongotop`, `db.currentOp()`, profiler, slow query log
- MongoDB vs Redis/Cassandra/Postgres JSONB: when to pick which
- Consistency: how MongoDB handles consistency and durability (majority writes, rollbacks on failover)

### Senior / advanced topics
- Shard key design trade-offs (cardinality, frequency, monotonicity), hotspotting, jumbo chunks, resharding (5.0+), refining shard key
- Read/write concern tuning vs latency; causal consistency sessions; linearizable reads cost; stale reads from secondaries
- Election/failover internals (Raft-like protocol), priority/votes, rollback files, write loss windows
- Aggregation performance: pushing `$match`/`$project` early, index use with `$sort`, `allowDiskUse`, `$lookup` pitfalls (no index on foreign side), memory limits (100MB/stage)
- Indexing at scale: write amplification, index build (background/rolling), index intersection, hidden indexes, `collation`
- WiredTiger tuning: cache size, eviction pressure, compression choices, checkpoint stalls, `ticket` limits
- Schema anti-patterns: unbounded arrays, massive number of collections/indexes, bloated documents, case-insensitive queries without collation
- Transactions at scale: write conflicts, retry logic, 60s limit, avoid long-running transactions, sharded transaction overhead
- Change streams for CDC/event sourcing; resume tokens; oplog sizing
- Time-series collections (5.0+), queryable encryption, clustered collections
- Multi-region deployments, zone sharding for data locality, DR strategy
- Migration from relational: denormalization decisions, dual-write/outbox, data consistency
- Capacity planning: working set vs RAM, IOPS, connection limits, pool sizing
- Query profiling and `$indexStats` for unused indexes; `explain("executionStats")` vs `allPlansExecution`; plan cache behaviour

### Top 20 frequently asked questions
1. How does MongoDB differ from relational databases? — https://www.geeksforgeeks.org/mongodb-interview-questions
2. Explain BSON and its significance. — https://www.geeksforgeeks.org/mongodb-interview-questions
3. Explain the concept of replica sets in MongoDB. — https://www.geeksforgeeks.org/mongodb-interview-questions
4. What is sharding and how does it work? Explain hashed sharding keys. — https://www.geeksforgeeks.org/mongodb-interview-questions
5. What are MongoDB aggregation pipelines and how are they used? — https://www.geeksforgeeks.org/mongodb-interview-questions
6. What is an index and how do you create one? Which index types exist? — https://www.geeksforgeeks.org/mongodb-interview-questions
7. Explain write concern and its importance. — https://www.geeksforgeeks.org/mongodb-interview-questions
8. How does MongoDB handle data consistency? — https://www.geeksforgeeks.org/mongodb-interview-questions
9. How to handle schema design and data modeling (embed vs reference)? — https://www.geeksforgeeks.org/mongodb-interview-questions
10. How to handle transactions in MongoDB? — https://www.geeksforgeeks.org/mongodb-interview-questions
11. What are TTL indexes and how are they used? — https://www.geeksforgeeks.org/mongodb-interview-questions
12. Explain the differences between WiredTiger and MMAPv1 storage engines. — https://www.geeksforgeeks.org/mongodb-interview-questions
13. What are change streams and how are they used? — https://www.geeksforgeeks.org/mongodb-interview-questions
14. What are capped collections and when are they useful? — https://www.geeksforgeeks.org/mongodb-interview-questions
15. How to optimize MongoDB queries for performance (explain plan)? — https://www.geeksforgeeks.org/mongodb-interview-questions
16. What is the role of journaling and how does it impact performance? — https://www.geeksforgeeks.org/mongodb-interview-questions
17. How do you design a compound index using the ESR rule? — https://www.golinuxcloud.com/mongodb-interview-questions/
18. When does sharding beat a bigger single replica set? How do you defend a shard-key choice? — https://www.golinuxcloud.com/mongodb-interview-questions/
19. How to monitor and troubleshoot performance issues in MongoDB? — https://www.geeksforgeeks.org/mongodb-interview-questions
20. What is MongoDB Atlas and how does it differ from self-hosted? — https://www.geeksforgeeks.org/mongodb-interview-questions

### Common coding / hands-on tasks
- Count employees per department / average salary per department with `$group` [GFG query section]
- Find department with the highest average salary (`$group` + `$sort` + `$limit`) [GFG]
- Total employees hired per year using `$year` / `$dateToString` [GFG]
- `$lookup` join between two collections plus `$unwind` and `$project`
- Write an `updateMany` with `$set`/`$inc`, array updates with `$push`/`$pull`/positional `$`
- Design a schema for a blog/e-commerce (embed vs reference) and justify
- Create a compound index for a given query and verify with `explain("executionStats")`
- Implement pagination (range-based on `_id`) and text search
- Run a multi-document transaction with a session and retry on `TransientTransactionError`
- Use `$facet` to return results + counts in one query; `$merge` for incremental materialized views

### Sources
- https://www.geeksforgeeks.org/mongodb-interview-questions
- https://www.interviewbit.com/mongodb-interview-questions/
- https://www.golinuxcloud.com/mongodb-interview-questions/
- https://www.datacamp.com/blog/mongodb-interview-questions
- https://flexiple.com/mongodb/interview-questions
- https://www.wecreateproblems.com/interview-questions/mongodb-interview-questions
- https://www.analyticsvidhya.com/?p=182842

---

## Redis

### Core topics
- What Redis is (in-memory data structure store), typical uses: cache, session store, queue, pub/sub, rate limiting, leaderboards
- Single-threaded command execution model, I/O threads (6.0+), why it's fast (memory, event loop, efficient structures)
- Data types: String, List, Hash, Set, Sorted Set, Bitmap, HyperLogLog, Geospatial, Streams; time complexity of key commands
- Key naming conventions, key expiration (`EXPIRE`, `TTL`, `PERSIST`), expiry mechanics (lazy + active sampling)
- Persistence: RDB snapshots vs AOF (appendfsync always/everysec/no), hybrid RDB+AOF, trade-offs, `BGSAVE` fork/copy-on-write
- Eviction: `maxmemory` and policies (`noeviction`, `allkeys-lru`, `volatile-lru`, `allkeys-lfu`, `volatile-lfu`, `allkeys-random`, `volatile-random`, `volatile-ttl`); approximated LRU
- Atomicity: single commands atomic, `INCR`/`DECR`, `MULTI`/`EXEC` transactions, `WATCH` optimistic locking, Lua scripting (`EVAL`) and functions
- Pipelining vs transactions vs Lua
- Pub/Sub (fire-and-forget) vs Streams (persistent log, consumer groups, `XACK`, `XPENDING`)
- Replication (async), replica reads, `WAIT`, Sentinel for HA/failover
- Redis Cluster: 16384 hash slots, hash tags `{}`, multi-key constraints, resharding, `MOVED`/`ASK`, minimum topology
- Caching patterns: cache-aside, read-through, write-through, write-behind; TTL/jitter; cache invalidation
- Cache problems: stampede/thundering herd, hot keys, big keys, penetration (null caching/Bloom), avalanche
- Distributed locks: `SET NX PX`, release via Lua compare-and-delete, Redlock and its critiques
- Rate limiting (fixed window, sliding window with sorted set, token bucket via Lua)
- Memory optimization: encodings (listpack/ziplist thresholds, intset), `OBJECT ENCODING`, `MEMORY USAGE`, hashes for small objects
- `KEYS` vs `SCAN`; dangerous commands (`FLUSHALL`, `KEYS *` in prod), `SLOWLOG`, `INFO`, `MONITOR`, latency monitoring
- Security: `requirepass`/ACLs (6.0+), TLS, protected mode, no public exposure
- Client-side: connection pooling, timeouts, retries; client-side caching (tracking)
- Redis vs Memcached; Redis vs database; when not to use Redis
- Redis modules/Stack: RedisJSON, RediSearch, RedisBloom, RedisTimeSeries; licensing/Valkey fork context

### Senior / advanced topics
- Persistence durability math: data-loss window per `appendfsync` mode, AOF rewrite, fork latency on large datasets, `BGSAVE` memory spikes, `no-appendfsync-on-rewrite`
- Replication internals: replication backlog, partial vs full resync, `min-replicas-to-write`, async replication data loss during failover; `WAIT` semantics
- Sentinel quorum and failover, split-brain scenarios; Cluster failover, `cluster-require-full-coverage`, slot migration behaviour
- Cluster design: multi-key ops and hash tags, Lua in cluster, cross-slot errors, choosing cluster vs sharded proxies (Twemproxy/Envoy) vs single big node
- Hot key and big key mitigation (local caching, key splitting, `UNLINK`, lazy freeing, `SCAN` + `HSCAN`)
- Latency diagnosis: `--latency`, `LATENCY DOCTOR`, slow Lua, blocking commands (`KEYS`, `SMEMBERS` large), transparent huge pages, swap, fork stalls
- Memory fragmentation (`mem_fragmentation_ratio`, active defrag), jemalloc, `maxmemory` headroom for forks
- Eviction policy selection by workload; LFU tuning (`lfu-log-factor`, `lfu-decay-time`); TTL expiry under load (active expire cycle)
- Streams for event processing: consumer groups, at-least-once, dead-letter handling, `XAUTOCLAIM`, trimming (`MAXLEN`/`MINID`)
- Distributed lock correctness: fencing tokens, clock drift, Redlock debate (Kleppmann vs antirez), lease renewal
- Consistency between cache and DB: dual-write ordering, delete-then-write, CDC-driven invalidation, versioned keys
- Multi-tenancy and key isolation, ACL design, `SELECT` databases vs prefixes
- Scaling reads vs writes; proxy-based sharding; Redis Enterprise/Valkey/KeyDB multithreading differences
- Capacity planning: memory per key overhead, dataset growth, backup/restore (RDB copy) and warm-up strategies
- Observability: exporters, key metrics (hit ratio, evicted_keys, connected_clients, blocked_clients, rejected_connections)

### Top 20 frequently asked questions
1. What is Redis and what do you use it for? — https://github.com/Devinterview-io/redis-interview-questions
2. What data types can you store in Redis? — https://github.com/Devinterview-io/redis-interview-questions
3. How does Redis handle data persistence? Explain the difference between RDB and AOF. — https://github.com/Devinterview-io/redis-interview-questions
4. How do you set an expiration on Redis keys? How are expired keys actually removed? — https://github.com/Devinterview-io/redis-interview-questions
5. How do you handle atomic operations in Redis (MULTI/EXEC, WATCH, Lua)? — https://github.com/Devinterview-io/redis-interview-questions
6. What is pipelining and when would you use it? — https://github.com/Devinterview-io/redis-interview-questions
7. Describe the Pub/Sub model and how it's implemented in Redis. Pub/Sub vs Streams? — https://github.com/Devinterview-io/redis-interview-questions
8. How would you implement a simple counter / rate limiter in Redis? — https://github.com/Devinterview-io/redis-interview-questions
9. What are hashes and lists in Redis and their common operations? — https://github.com/Devinterview-io/redis-interview-questions
10. What happens when Redis reaches `maxmemory`? Explain the eviction policies (noeviction, LRU, LFU, random, TTL). — https://oneuptime.com/blog/post/2026-03-31-redis-interview-questions-backend-developers/view
11. Why is Redis single-threaded and still fast? — https://www.geeksforgeeks.org/top-25-redis-interview-questions
12. What is Redis Cluster and how does it shard data (hash slots)? How do resharding and failover work? — https://secondtalent.com/?p=31682
13. What is Redis Sentinel and how does failover work? — https://www.dragonflydb.io/blog/redis-interview-questions-for-devops-and-platform-engineers
14. How do you implement a distributed lock in Redis? What is Redlock and its criticisms? — https://www.designgurus.io/answers/detail/what-to-expect-in-the-redis-system-design-interview
15. What is cache stampede / hot key / big key and how do you mitigate them? — https://dev.to/ricky512227/redis-interview-preparation-guide-from-basics-to-hero-2mhn
16. Redis vs Memcached — when to choose which? — https://www.geeksforgeeks.org/top-25-redis-interview-questions
17. How do you keep the cache consistent with the database (cache-aside, write-through, invalidation)? — https://www.designgurus.io/answers/detail/what-to-expect-in-the-redis-system-design-interview
18. `KEYS` vs `SCAN` — why is `KEYS *` dangerous in production? — https://oneuptime.com/blog/post/2026-03-31-redis-interview-questions-backend-developers/view
19. Which Redis commands do you use most, and how do you set TTLs for keys? — https://redis.io/blog/redis-interview-questions/
20. How does Redis replication work and what data can be lost on failover? — https://www.dragonflydb.io/blog/redis-interview-questions-for-devops-and-platform-engineers

### Common coding / hands-on tasks
- Implement a sliding-window rate limiter with a sorted set (or token bucket in Lua)
- Implement a leaderboard with `ZADD`/`ZREVRANGE`/`ZRANK`/`ZINCRBY`
- Implement a distributed lock with `SET NX PX` and Lua-based safe release; add fencing token
- Implement cache-aside with TTL + jitter and stampede protection (lock or probabilistic early expiry)
- Build a job queue with `LPUSH`/`BRPOP` (or reliable queue with `LMOVE`), then with Streams consumer groups
- Session store design with hashes and expiry
- Count unique visitors with HyperLogLog; daily active users with bitmaps (`SETBIT`/`BITCOUNT`)
- Write an atomic "check-and-set" in Lua; use `WATCH`/`MULTI` for optimistic transaction
- Diagnose a slow Redis instance: `SLOWLOG`, `INFO memory`, big key scan with `--bigkeys`
- Design key schema and choose eviction policy for a given workload

### Sources
- https://github.com/Devinterview-io/redis-interview-questions
- https://oneuptime.com/blog/post/2026-03-31-redis-interview-questions-backend-developers/view
- https://www.geeksforgeeks.org/top-25-redis-interview-questions
- https://secondtalent.com/?p=31682
- https://www.dragonflydb.io/blog/redis-interview-questions-for-devops-and-platform-engineers
- https://www.designgurus.io/answers/detail/what-to-expect-in-the-redis-system-design-interview
- https://dev.to/ricky512227/redis-interview-preparation-guide-from-basics-to-hero-2mhn
- https://redis.io/blog/redis-interview-questions/

---

## Method notes
- Sources were discovered via web search (Oct 2026) and, where fetchable, question lists were extracted verbatim (InterviewBit TypeScript/MySQL/JSP, GeeksforGeeks PostgreSQL/MongoDB, Hyring Hibernate, sudheerj JS, InterviewKickstart Python/Java, HowToDoInJava Spring Boot, Devinterview Redis, MangoHost Servlets). Several pages (Baeldung, DigitalOcean) returned 403/empty bodies; their topic coverage was taken from search summaries and is listed as a source but not quoted verbatim.
- "Core" bullets aggregate items that recur across most lists for the subject; "Senior/advanced" bullets come from experienced-level sections and senior-focused write-ups plus well-known production-internals topics interviewers probe at 10+ years.
- Total distinct source URLs listed: 73.
