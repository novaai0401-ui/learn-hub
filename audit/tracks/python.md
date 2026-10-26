# Python track: finishing audit

Scope: `content/python/` (13 modules, 62 lessons). Checklist: `## Python` in `audit/interview-topics.md`.
This audit runs the four checks from the original-track brief: hands-on coverage, run cells against their prose, hand-checked `expect` blocks, and a fact check.

## 1. Hands-on coverage

The task list is the 10 "Common coding / hands-on tasks" in the checklist, plus 4 tasks added from current sources:

- Sliding-window rate limiter with an `isAllowed`/`allow` API, from interviewing.io (Google Python rate-limiter mock), Hello Interview's rate-limiter breakdown and a 2026 Glassdoor MongoDB report. All three also ask the thread-safety follow-up.
- A memoising decorator that keeps its cache on the function object, from the G-Node Advanced Python exercises and techinterview.org.
- An asyncio producer/consumer with a queue, and thread-safe shared state with a lock. Both come from the techinterview.org and educative.io system-design question sets already cited in the checklist, and the 2026 Glassdoor "make the visited set thread-safe" follow-up.

### Score

| Round | Covered | Partial | Missing | Total | Covered % |
|---|---|---|---|---|---|
| R1 (before fills) | 9 | 4 | 1 | 14 | 64.3% |
| R2 (after fills, re-graded) | 14 | 0 | 0 | 14 | 100% |

### Per-task grades

| # | Task | R1 | R2 | Evidence |
|---|---|---|---|---|
| 1 | Retry decorator, N times with backoff | Partial: the retry logic in `10/02 retry` and `11/03 retry` is not a decorator and has no backoff; `@retry(3)` appears only as a prose factory | **Covered** | New `exercise id=backoff` in `03-functions/04-decorators.md`: a parameterised `retry(times, base, exceptions, sleep)` with `base * 2**n` delays, an injected sleep, a re-raise after the last attempt, and no retry for unlisted exceptions |
| 2 | Lazy primes / Fibonacci generator | Covered | Covered | `07/02 fib`, `07/02 primes` |
| 3 | LRU cache without `lru_cache` | Covered | Covered | `04/04 lru` (OrderedDict) |
| 4 | Context manager, class-based and `@contextmanager` | Covered | Covered | `07/04 patched` (class), `07/04 txn` (`@contextmanager`), `Timer` run cell |
| 5 | Singleton via metaclass or decorator, thread safety | Partial: metaclass singleton run cell in `06/06`; thread safety only in prose | **Covered** | New `exercise id=singleton` in `06-oop/06-metaclasses-and-class-creation.md`: a decorator with double-checked locking on a `threading.Lock` |
| 6 | Flatten nested list/dict; deep-merge | Partial: `02/03 flatten` is one level deep; nested-dict flattening is missing; `04/02 deepmerge` is covered | **Covered** | New `exercise id=flatten` in `07-iterators-generators-context-managers/01-iteration-protocol.md`: recursive `yield from` flatten with strings as leaves, plus a dotted-key `flatten_dict`; `04/02 deepmerge` |
| 7 | Group/aggregate with defaultdict/Counter; multi-key sort | Covered | Covered | `04/04 topwords`, `04/05 leaderboard`, `09/02 groupby` |
| 8 | Concurrent downloader, `ThreadPoolExecutor` and `asyncio.gather` + semaphore | Partial: the ThreadPoolExecutor code is a static snippet; the semaphore appears only in a run cell | **Covered** | New `exercise id=pooldl` in `10/01-gil-threads-processes.md` (`submit`, a future-to-url map, `as_completed`, `f.result()` re-raising, and an `Executor` subclass standing in for the pool because Pyodide has no threads) and new `exercise id=boundeddl` in `10/02-asyncio.md` (Semaphore, `return_exceptions=True`, input-order results, peak concurrency checked at 2 and 6) |
| 9 | Lazy log parsing pipeline, top-N | Covered | Covered | `07/02 logtopn` |
| 10 | pytest fixtures and `mock.patch` for an external call | Covered | Covered | `11/03 fixture`, `11/03 notify`, `11/03 retry` |
| 11 | Sliding-window rate limiter (added) | Missing | **Covered** | New `exercise id=ratelimit` in `10-concurrency-and-performance/03-big-o-of-builtins.md`: a per-client deque log with an injected clock; the boundary case (a hit exactly `window` old has expired) and rejected requests not being recorded are both checked |
| 12 | Memoising decorator with its cache on the function (added) | Covered | Covered | `Memo` class decorator run cell in `03/04` (`fib(30)`, `len(fib.cache)`); `count_calls` run cell |
| 13 | asyncio producer/consumer queue (added) | Covered | Covered | Producer/consumer with a sentinel run cell in `10/02` |
| 14 | Thread-safe shared state with a lock (added) | Covered | Covered | `10/01 simlock` (a lock simulated over interleaved bytecode steps), plus the new `singleton` lock |

## 2. Run cells against their prose

I read all 258 run cells in the dump (`--dump-run-cells`). I found two mismatches and fixed both. The re-dump confirms the fixes.

| Lesson | Problem | Fix |
|---|---|---|
| `04-data-structures/05-sorting-and-key-functions.md` run#2 | The comment said `# stable: Apple stays before date (both length 5)`. "date" has length 4, and the output puts `date` first. | Comment now reads `# stable: banana stays before cherry (both length 6)`, which matches the output `['date', 'Apple', 'banana', 'cherry']`. |
| `04-data-structures/02-dicts.md` run#6 | `print(d.keys() & {...})` and `print(d.keys() - {"a"})` printed sets of strings, whose order depends on `PYTHONHASHSEED`. The output was not deterministic, against the format rule. | Both are wrapped in `sorted()`. The output is now `['a', 'c']` and `['b', 'c']`. |

Observations that needed no change:

- `01/03` run#5 prints `caf�` in the local dump. This is the Windows console encoding in the verifier. Pyodide prints `café`, and the prose ("5 bytes for 4 characters") is right.
- The `06/04` ABC message and the `03/03` UnboundLocalError message use 3.11 wording. No prose quotes them.

## 3. Expected outputs checked by hand

I worked out 18 exercises from language semantics before comparing them with their `expect` blocks. All 18 match. No existing exercise was wrong.

| Exercise | Reasoning |
|---|---|
| `01/04 andor` | `[] or {} or "fallback"` gives the last operand; `"first" and "second"` gives `second`; `0 and 1/0` gives `0` and never divides; `None or 0 or False` gives `False` |
| `01/05 ident` | Tuples holding a list are built at run time, so the result is `== True`, `is False`; an alias gives `True True` |
| `03/03 latebind` | The default `i=i` binds each value, so the output is 0, 1, 2 |
| `03/03 legb` | The enclosing scope gives `outer`; `global` then rebinds the name to `changed` |
| `06/03 mro` | C3 for `D(B, C)` gives D B C A object, and the cooperative `super()` chain is D B C A |
| `12/03 predict` | `[] or {}` is `{}`; `"a" and 0` is `0`; the chain `1<2>1` is True; `True+True` is 2; `not [] == []` is `not ([] == [])`, which is False |
| `12/03 classscope` | Only the outermost iterable `[factor]` is evaluated in class scope, so the result is `{1: 1000, 2: 2000, 3: 3000}` |
| `12/02 keys` | `1 == 1.0 == True` with equal hashes: the first key is kept and the last value wins, giving `{1: 'yes'}`; the set `{1, 1.0, True, "1"}` has 2 elements |
| `10/02 gather` | Sleeps of 0.05 down to 0.01 make the finish order `[4, 3, 2, 1, 0]`, and `gather` keeps argument order, so the results are `[0, 2, 4, 6, 8]` |
| `10/02 retry` | Calls 1 and 2 sleep 0.05 > 0.01 and time out, so the first run gives up; call 3 sleeps 0 and returns `ok after 3` |
| `11/03 retry` | `side_effect` list: two errors then `"data"` gives `data 3`; with `n=2` the second error propagates after 2 calls |
| `04/04 lru` | `get(1)` makes 1 most recent; `put(3)` evicts 2, so `-1 c [1, 3]` |
| `03/04 backoff` (new) | Delays are `0.1*2**0` and `0.1*2**1`, giving `[0.1, 0.2]` and 3 calls; with base 0.5 over 3 tries the delays are `[0.5, 1.0]`; ValueError is not retried |
| `07/01 flatten` (new) | Tuples are recursed into, `"ab"` stays a leaf and `[]` yields nothing; an empty dict stays a value |
| `06/06 singleton` (new) | The second call ignores `"test"`, so `building prod` is printed once, then `True prod Settings` (`wraps` copies `__name__`) |
| `10/01 pooldl` (new) | c.com is not in PAGES; sizes are `len("<a>")`=3, `len("<bb>")`=4, `len("<dddd>")`=6 |
| `10/02 boundeddl` (new) | Lengths are 4, 6, 5, 4, 7, and bad.io becomes `ConnectionError`; with limit 2 the peak is 2; with limit 10 all 6 run at once, so the peak is 6 |
| `10/03 ratelimit` (new) | At t=10 the hit at 0 has expired (`<= now - window`), so Y; at t=11 and t=12 the hits at 1 and 2 expire, so Y; at 12.5 the log is [10, 11, 12], full, so N; 3 entries remain |

## 4. Fact check

I checked these against python.org release notes, discuss.python.org and the InfoWorld and The Register coverage of 3.14.

| Claim (location) | Verdict | Action |
|---|---|---|
| The cycle GC is generational with three generations (`10/07-cpython-internals.md`) | Incomplete. 3.14.0 shipped an incremental two-generation collector without a PEP; **3.14.5 (May 2026) reverted it** to the 3.13 generational GC, and 3.15 was reverted too | Added a version note to the GC section |
| The JIT is "off by default (`--enable-experimental-jit`)" (`10/07`) | Correct for 3.13 builds, but incomplete: since 3.14 the official Windows and macOS binaries include the JIT, off unless `PYTHON_JIT=1`; it is still experimental and not supported on the free-threaded build | Extended the bullet |
| Free-threading: experimental in 3.13 (PEP 703), officially supported in 3.14 (PEP 779), still opt-in (`10/01`) | Correct | None |
| PEP 734 `concurrent.interpreters` and `InterpreterPoolExecutor` in 3.14 (`10/01`) | Correct | None |
| `datetime.utcnow()` deprecated in 3.12 (`08/03`) | Correct | None |
| `bisect` `key=` 3.10, `itertools.pairwise` 3.10, dataclass `slots`/`kw_only` 3.10, `zip(strict=)` 3.10, `tomllib` 3.11, ExceptionGroup/`except*`/TaskGroup 3.11 | Correct | None |
| pymalloc arena 1 MiB and pool 16 KiB since 3.10; 16-byte blocks (`10/07`) | Correct | None |
| Switch interval 5 ms (`10/07`) | Correct, and checked by a run cell | None |

## Verify

`npm run verify:content -- python --run-cells` gives `62 lessons, 144 exercises, 144 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

Sources: interviewing.io/mocks/google-python-rate-limiter, hellointerview.com/learn/low-level-design/problem-breakdowns/rate-limiter, fr.glassdoor.ch (MongoDB interview review), portal.g-node.org advanced_python exercises, techinterview.org/post/3233460381/python-interview-questions, discuss.python.org/t/reverting-the-incremental-gc-in-python-3-14-and-3-15/107014, pydevtools.com/blog/python-3145-rolls-back-the-incremental-garbage-collector, python.org/downloads/release/python-3141 (JIT in official binaries), infoworld.com/article/3975624, theregister.com/2025/10/08/python-314-released-with-cautious-free-threaded-support.
