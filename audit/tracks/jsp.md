# JSP & Servlets track audit (four finishing checks)

Auditor: independent pass, 2026-10-26. Checklist: `audit/interview-topics.md` section `## JSP & Servlets` (9 hands-on tasks, plus 3 added below). Core, senior and top-20 were already at 100% (`audit/coverage-audit-v1.md`, `audit/coverage-audit.md`) and were not re-graded here.

Final verify line: `31 lessons, 39 exercises, 39 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (`npm run verify:content -- jsp --run-cells`)

## 1. Hands-on coverage

| Round | Covered | Partial | Missing | Score |
|---|---|---|---|---|
| Round 1 (12 tasks) | 6 | 5 | 1 | 6/12 = 50.0% |
| Round 2 (after 6 new exercises) | 12 | 0 | 0 | 12/12 = **100%** |

Added tasks were found with WebSearch (Spring `CharacterEncodingFilter` javadoc, OmniFaces filter package and Jetty `GzipFilter` for request/response wrapping; kodejava and GeeksforGeeks for the active-session listener; mangohost, DigitalOcean and moldstud interview lists for testing servlets and a small filter/session/form app).

| # | Task | Round 1 | Final | Evidence |
|---|---|---|---|---|
| 1 | Login servlet with `HttpSession`, logout/invalidate, protected redirect | Covered | Covered | 08/03 `login-flow-test`; run cell "Fakes in plain Java" |
| 2 | Auth/logging filter with ordering | Partial: the chain run cell had auth and logging, but the only exercise was a rate limiter, and ordering was never practised | Covered | 02/04 new `filter-order` (FilterRegistrationBean order and how it changes what gets logged) |
| 3 | Servlet + JSP MVC CRUD with `c:forEach` and EL | Partial: forEach (05/01), detail view in Lab06 and a form row (06/02), no create/update/delete flow | Covered | 06/02 new `jsp-crud-prg` (list, create, update, delete, PRG, flash, escaping); Lab06 for the real JSP view |
| 4 | File upload with `@MultipartConfig` | Covered | Covered | 02/06 `upload-validate` + part-parser run cell |
| 5 | Custom tag (`SimpleTagSupport`) and a TLD | Partial: the handler was practised (`jsp-custom-tag-body`), the TLD only shown | Covered | 05/03 new `jsp-tld-validate` (required, rtexprvalue, unknown attribute, empty body) |
| 6 | Convert a scriptlet JSP to JSTL/EL with escaping | Partial: classification and escaping were practised separately, never a conversion | Covered | 03/02 new `scriptlet-to-jstl` |
| 7 | `ServletContextListener` initialising a connection pool | Partial: a static snippet only (07/05 "Cleanup on contextDestroyed") | Covered | 07/05 new `pool-listener` (init/destroy order, connection leak on failure) |
| 8 | Forward vs redirect, request vs session scope | Covered | Covered | 02/02 `flash-scope` + dispatch run cell (cell fixed, see below); 08/02 `jsp-interview-trace` |
| 9 | Async servlet offloading to an executor | Covered | Covered | 02/05 run cell "Modelling the hand-off" (FakeExecutor) + `async-complete-once` |
| 10 | (added) Encoding filter and request wrapper for body caching | Missing | Covered | 02/04 new `encoding-wrapper` |
| 11 | (added) `HttpSessionListener` active-session counter | Covered | Covered | 02/04 `rate-limit-filter` part 2 |
| 12 | (added) Unit-test servlets with fake/mocked request and response | Covered | Covered | 08/03 run cell + `login-flow-test` |

Every new exercise's expected output was produced by its solution on the local JDK and then checked by hand. While writing them, two of my own drafts were wrong and were fixed before insertion. The CRUD render left the flash message unescaped (an XSS hole). The converter turned `books.isEmpty()` into `${books.empty}`, which fails on a `List`, so it now emits `${empty books}`.

## 2. Run cells against their prose

32 run cells dumped and read in full (`dump-jsp.md`). Mismatches fixed:

| Lesson | Problem | Fix |
|---|---|---|
| 02/02 forward-redirect-include | The model printed `attributes lost: false` after a redirect. It printed `isEmpty()` of the *old* request, which still held `flash`, so the output contradicted the lesson's point. | The cell now prints `old request had [flash], the new GET started empty`. Re-dumped and confirmed. |
| 01/04 thread-safety | The third line (`yes, observed` / `not this time`) depended on a real race, so the output was not deterministic. The prose said it "may flip". | The nondeterministic line was removed. The prose now tells the learner to print `unsafe()` themselves, and the cell prints only the two invariants. |
| 03/02 directives-and-scripting | `declaration counter exact: no - lost updates` depended on a real race. | The cell now prints `declaration counter <= 100000: true (the exact value varies run to run)`. |

The other 29 cells match their prose (counts, order, branches, "notice" claims). One note: the 05/02 `de_DE` currency line prints the euro sign as a replacement character on the Windows console. That comes from the console, not the cell, and the prose makes no claim about it.

## 3. Expected outputs checked by hand (24 exercises)

Worked out from real Servlet, JSP, EL, JSTL and Spring behaviour, then compared with `expect`:

`url-mapping` (exact, then longest path-prefix, then extension: `/books/x.jsp` goes to the prefix servlet), `lifecycle-counter` (load-on-startup), `rest-servlet` (default `doPut` gives 405), `session-fixation` (changeSessionId keeps attributes), `form-params` (`name=` gives `""`), `upload-validate`, `error-dispatch` (nearest superclass in `<error-page>`; committed response), `jsp-translate`, `el-evaluator` (List coerced via toString), `el-operators` (`'1'+'2'`=3, `/` is double, `eq` coerces String to Long), `jsp-jstl-choose` (1,4,7,10; first `when` wins), `jsp-jstl-url` (URLEncoder `c%2B%2B+%26+java`), `jsp-fn-functions` (12), `jsp-fmt-bundle` (de_DE, then de, then base; `???key???`), `jsp-sec-js-encode`, `jsp-sec-idle-timeout`, `jsp-perf-recompile`, `pool-wait` (hand-simulated both pools), `threadlocal-filter`, `jsp-interview-trace`, `rate-limit-filter`, `async-complete-once`, `jsp-spring-form-row`, `set-property-star`.

**Wrong: `jsp-spring-form-row`.** It claimed to emit "what `form:input` + `form:errors` render", but Spring's `InputTag` always writes `type="text"`, and `ErrorsTag` gives the span `id="<path>.errors"`. The prose, the expect block and the solution were all fixed, so the expect block now shows the real output: `<input id="title" name="title" type="text" value="..."/>` and `<span id="publishedYear.errors" class="err">`.

## 4. Fact check

| Where | Was | Now | Source |
|---|---|---|---|
| 02/03 cookies-and-sessions | Spring Security default is `sessionFixation().migrateSession()` | Default is `changeSessionId()` on Servlet 3.1+; `migrateSession()` only on 3.0 and older | Spring Security reference, session management |
| 06/03 embedded-tomcat | Only Spring Boot 3 = Jakarta EE 10 listed | Added Spring Boot 4 (Nov 2025) = Jakarta EE 11 / Servlet 6.1 / JSP 4.0 / EL 6.0 on Tomcat 11 or Jetty 12.1 | Spring Boot 4.0 migration guide; Tomcat 11 presentation |
| 06/03 | "Undertow does not support JSP" | Also: Spring Boot 4 removes Undertow entirely (it does not implement Servlet 6.1) | Spring Boot 4.0 migration guide |
| 01/05 pluggability | Tomcat mapping stopped at Spring Boot 3 | Added that Boot 4 needs a Servlet 6.1 container | as above |
| 01/04 thread-safety | `SingleThreadModel` "deprecated since 2.4" | Now also says it was removed in Servlet 6.0 (01/05 already said so) | Jakarta Servlet 6.0 spec |

Verified as correct, no change: Servlet 6.1 deprecates HTTP/2 push and adds ByteBuffer I/O and redirect control; Tomcat 11 = Servlet 6.1 and 10.1 = 6.0; Tomcat defaults `maxThreads` 200, `maxConnections` 8192, `acceptCount` 100; `spring.threads.virtual.enabled` from Boot 3.2; `jakarta.tags.*` JSTL URIs; JSP-in-jar limitation.
