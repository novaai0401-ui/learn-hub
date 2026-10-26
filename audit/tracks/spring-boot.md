# Spring Boot track audit (2026-10-26)

Auditor: independent finishing pass under `original-audit-brief.md`, track `spring-boot`. Its section in `audit/interview-topics.md` is
`## Spring Boot`. Core, senior and top-20 were already at 100% (see `audit/coverage-audit-v1.md` and `audit/coverage-audit.md`).
This pass ran the four checks that had never been run on the track. Cells are plain-Java models. Real Spring practice lives in
`workbench/spring-lab`, and its labs count as hands-on coverage where a lesson points to them. The workbench was not modified.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list as given | 10 | 6 | 4 | 0 | 60.0% |
| 1, after checklist additions (before fill) | 15 (10 + 5 added) | 10 | 4 | 1 | 66.7% |
| 2, after fill (re-graded) | 15 | 15 | 0 | 0 | **100%** |

### Tasks added to the list

I checked these against current sources: the secondtalent advanced question list (secondtalent.com/?p=31033), a DEV Community
article on production issues Spring developers should know before becoming senior (dev.to/vinod_erramsetty_191b3e05), and interview-guide
material on rate limiting, idempotency and optimistic locking (secondtalent.com/interview-guide/spring-boot-developers). The track's
own sources list (Baeldung, howtodoinjava, codingshuttle) was the baseline. One caveat: the search found no source that sets out a fixed
2026 senior hands-on syllabus. All the sources present these as design and debugging prompts, which is how I graded them.

11. Retry with backoff plus a circuit breaker (Resilience4j style)
12. Idempotent POST with an idempotency key
13. Optimistic locking with `@Version` under concurrent update
14. Transactional outbox / reliable event publishing
15. Rate limiting an endpoint (token bucket filter returning 429)

## Per-task grades (final)

| # | Task | Round 0/1 | Final | Evidence |
|---|---|---|---|---|
| 1 | CRUD REST API with validation, `@ControllerAdvice`, pagination | P (pagination not practised) | C | 03/03 exercises `mini-bean-validation`, `local-before-global`; 03/02 `response-entity-builder`, `request-param-binding`; Lab 02 (pointed from 03/01); **new** 04/01 exercise `page-request` |
| 2 | Custom auto-configuration / starter with `@ConditionalOnProperty` + `@ConfigurationProperties` | C | C | 02/01 `match-if-missing`, `imports-loader`; 02/05 `starter-props` and run cells; 02/03 `default-value` |
| 3 | `@Transactional` self-invocation bug; rollback on checked exception | C | C | 05/02 run cell and `self-invocation-fix`; 04/03 `rollback-decision` and run cell; Lab 04 (pointed from 04/03) |
| 4 | JWT authentication in the Security filter chain | C | C | 07/02 run cell (HS256 sign/verify) and `jwt-claims`; 07/01 run cell and `first-match-rule` |
| 5 | Actuator health indicator + custom Micrometer metric | P (metric only in prose) | C | 02/04 run cell, `health-groups`; 09/02 `health-aggregate`; **new** 09/02 exercise `custom-meter` |
| 6 | `@WebMvcTest` + `MockMvc`, `@DataJpaTest` + Testcontainers | P (Testcontainers only in prose) | C | 08/01 `context-cache`, Lab 02 (MockMvc); 08/02 workbench pointer (`@WebMvcTest` + `@MockitoBean` on `BookControllerTest`); workbench `BookRepositoryTest` (`@DataJpaTest`); 08/03 `contract-fix`; **new** 08/03 exercise `dynamic-properties` (static container, `@DynamicPropertySource`, context cache) |
| 7 | `OncePerRequestFilter` for correlation IDs | C | C | 09/04 `correlation-filter`; 03/04 run cell (filter chain) |
| 8 | Caching with `@Cacheable` and eviction | C | C | 06/01 run cell (miss/hit/stale/evict) and `simple-key` |
| 9 | `@Async` with a custom executor | P (executor sizing not practised) | C | 06/03 run cell and `task-decorator`; **new** 06/03 exercise `executor-queue` (core, then queue, then max, then rejection) |
| 10 | Profiles and externalized config for dev/prod | C | C | 02/02 run cell, `relaxed-binding`, `profile-matching`; 09/03 `env-var-name` |
| 11 | Retry with backoff + circuit breaker (added) | C | C | 09/01 run cell (circuit breaker) and `retry-backoff` |
| 12 | Idempotency key for POST (added) | C | C | 10/03 run cell (stored response, 422 on reuse) |
| 13 | Optimistic locking (added) | C | C | Lab 05 `Lab05_OptimisticLocking`, pointed from 04/03 |
| 14 | Transactional outbox (added) | C | C | 10/03 `outbox-relay` |
| 15 | Rate-limiting filter (added) | M | C | **new** 03/04 exercise `rate-limit-filter` (token bucket, 429 + `Retry-After`) |

Re-grade after the fill: each new exercise is checked (exercise + expect + solution), its starter compiles, and the verifier passes it.
I worked out every expected line by hand before running the solution (see below). No task stays below Covered.

## Run-cell output vs prose

`--dump-run-cells` listed 39 `run` cells across the 37 lessons. I read all of them with the prose before and after.

Mismatch fixed:

- **03/01 DispatcherServlet router**: the cell prints `GET /api/books/42 -> 200 book null` and `DELETE /api/books/42 -> 200 deleted null`.
  The prose said the cell "sidesteps" the `-parameters` problem "by using the only variable", which is false: the stock `javac` build gives
  `arg0` and the lookup returns `null`. I rewrote the paragraph to point at the two `null` lines as the live demonstration of why
  Spring 6.1 requires `-parameters` or an explicit `@PathVariable("id")`. It now leads into Exercise 1, which fixes exactly that.
  Re-dump confirmed the output is unchanged and the new prose describes it.

Cell text corrected for accuracy (fact, not output):

- **10/01 `SpringApplication.run` list**: step 9 said `onRefresh()` creates **and starts** Tomcat. Since Boot 2.2 the server is created in
  `onRefresh` but starts listening in `finishRefresh` (via `WebServerStartStopLifecycle`), after the singletons. I fixed the cell line and the
  matching numbered prose in 10/04.

All other cells matched their claims. Examples I checked line by line: prototype `false` in 01/01; creation order
CasualGreeter → Clock → GreetingService in 01/02; lifecycle 1–9 in 01/03; `@Primary`/`@Qualifier` picks in 01/04; skip/create order and
the user DataSource winning in 02/01; `9090` and `prod-db:5432/app` in 02/02; HTTP 503 with paymentGateway DOWN in 02/04; full vs lite mode
1 vs 2 DataSources in 02/05; XML for the browser Accept header in 03/02; NumberFormatException at depth 1 in 03/03; the filter onion and the
401 short-circuit in 03/04; tx3 committing after tx5 rolls back in 04/02; the rule table in 04/03; pool wait/timeout/reuse in 04/04;
`instanceof DefaultOrderService: false` in 05/01; no BEGIN in the self-call block in 05/02; the cache hit still wrapped by tx in 05/03;
`db calls = 5` in 06/01; fixedRate/fixedDelay timelines in 06/02; circuit breaker trace t=0…26 in 09/01; t=15 drain in 09/02; 25/60/90%
heap rows in 09/03; request(2) batches in 09/04.

## Expected outputs checked by hand (14 exercises)

I derived each answer from how Spring, the JDK or the protocol really behaves. Only then did I compare it with the `expect` block.

| Exercise | Real behaviour used | Result |
|---|---|---|
| 01/03 `prototype-scope` | prototype injected into a singleton is resolved once (ids 1, 2, then 3 and 3) | correct |
| 02/01 `match-if-missing` | `matchIfMissing`, missing property means no match, a mismatched value means skip | correct |
| 02/01 `imports-loader` | `AutoConfiguration.imports` ignores `#` comments and blank lines; `exclude` removes | correct |
| 02/02 `relaxed-binding` | env-var and kebab/camel forms bind to one property | correct |
| 02/02 `profile-matching` | `@Profile` array is OR; `!prod` negation | correct |
| 03/04 `interceptor-chain` | `preHandle` in order, `postHandle` reversed, `afterCompletion` only for interceptors whose `preHandle` returned true | correct |
| 03/04 `cors-preflight` | `DefaultCorsProcessor`: accepted preflight is **200** (not 204), `Access-Control-Allow-Headers` echoes the **requested** headers only, rejection 403 "Invalid CORS request" | **wrong: fixed** (status 204 → 200; Allow-Headers listed the whole configured set `Authorization, Content-Type`, now `Content-Type`). Starter TODO, prose, expect and solution updated |
| 04/02 `rollback-only` | inner REQUIRED marks rollback-only; outer commit throws `UnexpectedRollbackException` | correct |
| 04/03 `rollback-decision` | default rollback on RuntimeException/Error only; `rollbackFor` matches subclasses | correct |
| 06/01 `simple-key` | `SimpleKeyGenerator`: 0 args `SimpleKey []`, 1 arg the arg itself, n args `SimpleKey [a,b]` | correct |
| 06/02 `cron-match` | six-field Spring cron, `*/15`, `9-17` inclusive, seconds field must be 0 | correct |
| 07/02 `jwt-claims` | valid signature + wrong `iss` is 401 (issuer validator); missing role is 403; tampered signature is 401 | correct |
| 09/01 `retry-backoff` | `base * 2^(n-1)`, no wait after the last attempt, non-retryable exception passes straight through | correct |
| 09/02 `health-aggregate` | `SimpleStatusAggregator` order DOWN, OUT_OF_SERVICE, UP, UNKNOWN; empty group is UNKNOWN | correct |
| 09/03 `env-var-name` | Boot docs: `.` → `_`, drop `-`, `[0]` → `_0_`, uppercase | correct |

I also derived the 5 new exercises' expected output by hand before running them (zero-based pages and a 2000 clamp; Micrometer meter
identity by name+sorted tags; ThreadPoolExecutor core→queue→max→reject; token-bucket refill and `Retry-After` rounding; one static container
across two cached contexts). All matched.

## Fact corrections

| Where | Was | Now | Source |
|---|---|---|---|
| 02/02 profiles | "Spring 5.1+ supports profile groups" | **Boot 2.4+** | spring.io blog "Config file processing in Spring Boot 2.4"; Boot Config Data Migration Guide |
| 09/01 client table and interview answer | `RestTemplate` "maintenance mode" / "receives no new features" | deprecation announced Sept 2025, `@Deprecated` from Spring Framework 7.1; migrate to `RestClient` | spring.io blog "The state of HTTP clients in Spring" (2025-09-30); Framework 7.1 reference "REST Clients" |
| 10/04 Boot 3 table | `RestTemplate` "in maintenance mode" | deprecated from Framework 7.1 | same |
| 08/01 test snippet | `@MockitoBean // Boot 3.4+: replaces @MockBean` | Spring Framework 6.2 / Boot 3.4+; `@MockBean` removed in Boot 4.0 | Boot 3.4.0 deprecated-API list; Boot 4.0 migration guide |
| 10/01 and 10/04 run sequence | web server "created and started" in `onRefresh` | created in `onRefresh`, started in `finishRefresh` | Boot `ServletWebServerApplicationContext` / `WebServerStartStopLifecycle` |

Confirmed unchanged: constructor autowiring for a single constructor (Spring 4.3); circular references off by default (Boot 2.6);
`proxyTargetClass=true` default (Boot 2.0); bean overriding disabled (Boot 2.1); `AutoConfiguration.imports` (2.7/3.0); `-parameters`
requirement (Framework 6.1); trailing-slash matching off (6.0); `HandlerMethodValidationException` (6.1); `@ServiceConnection` (Boot 3.1);
structured logging (Boot 3.4); virtual threads (Boot 3.2 + Java 21); one scheduler thread and core-size 8 with an unbounded queue by default.

## New exercises

- 03/04 `rate-limit-filter`
- 04/01 `page-request`
- 06/03 `executor-queue`
- 08/03 `dynamic-properties`
- 09/02 `custom-meter`

No lesson exceeds 3 exercises. No new lesson was needed.

## Verify and flakiness

| Run | Result |
|---|---|
| baseline, before changes (with dump) | 37 lessons, 47 exercises, 47 passed, 0 failed, 0 structural problems, 0 run-cell warnings |
| 1 after changes | 37 lessons, 52 exercises, 52 passed, 0 failed, 0 structural problems, 0 run-cell warnings |
| 2 | same |
| 3 | same |
| 4 (re-dump) | same; the dump confirms the 03/01 prose now describes the `null` lines |

**No flakiness seen.** All 5 runs were identical. I could not reproduce the 3 unexplained failures from the past run. Likely reasons:
the only cell that uses real threads (06/03 fan-out) joins with `thenCombine` rather than printing from workers, and it has a 2 s
`orTimeout` that only a heavily loaded machine would hit. The JWT and PBKDF2 cells are deterministic (fixed key and salt). A run takes
about 5 minutes on this machine, mostly javac start-up per cell, so a slow or contended machine is the most plausible cause.

Process note: the lesson edits were applied with small Python replace scripts in the scratchpad (`spring-boot-facts.py`,
`spring-boot-insert.py`), not with the Write tool. Each script asserted a single exact match and wrote UTF-8 without changing line endings.
