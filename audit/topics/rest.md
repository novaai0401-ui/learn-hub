# REST API design track: topic checklist (acceptance test)

Sources consulted:
- RFC 9110, HTTP Semantics (methods, safety, idempotency, status codes, conditional requests, content negotiation) (https://www.rfc-editor.org/rfc/rfc9110)
- RFC 9111, HTTP Caching (https://www.rfc-editor.org/rfc/rfc9111)
- RFC 9457, Problem Details for HTTP APIs (https://www.rfc-editor.org/rfc/rfc9457)
- RFC 7396 JSON Merge Patch and RFC 6902 JSON Patch (https://www.rfc-editor.org/rfc/rfc7396, https://www.rfc-editor.org/rfc/rfc6902)
- RFC 8594 (Sunset) and RFC 9745 (Deprecation header) (https://www.rfc-editor.org/rfc/rfc8594, https://www.rfc-editor.org/rfc/rfc9745)
- IETF draft-ietf-httpapi-ratelimit-headers-11 (RateLimit-Policy / RateLimit fields) (https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/)
- OWASP API Security Top 10, 2023 edition (https://owasp.org/API-Security/editions/2023/en/0x11-t10/)
- Fielding, "Architectural Styles and the Design of Network-based Software Architectures", ch. 5 (https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm)
- Stripe API docs, idempotent requests (https://docs.stripe.com/api/idempotent_requests)
- OpenAPI Specification 3.1 (https://spec.openapis.org/oas/v3.1.0)
- DataCamp, REST API interview questions (https://www.datacamp.com/blog/rest-api-interview-questions)
- Hyring, Top 50 REST API interview questions 2026 (https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api)
- Educative, 21 REST API interview questions (https://educative.io/blog/rest-api-interview-questions)
- PracHub, Top 10 API design interview questions for 2026 (https://prachub.com/resources/top-10-api-design-interview-questions-for-2026)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/rest/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | What an API is; contracts, consumers, REST as a style | 01/01 | Covered |
| 2 | HTTP/1.1 message format (request line, headers, body, framing) | 01/02 | Covered |
| 3 | Methods, safety and idempotency | 01/03 | Covered |
| 4 | Status codes and choosing the right one | 01/04 | Covered |
| 5 | Headers and content negotiation (Accept, q-values, 406/415) | 01/05 | Covered |
| 6 | HTTP/1.1 vs HTTP/2 vs HTTP/3 | 01/06 | Covered |
| 7 | Fielding's REST constraints | 02/01 | Covered |
| 8 | Richardson maturity model | 02/02 | Covered |
| 9 | HATEOAS and why few use it | 02/03 | Covered |
| 10 | Resource and URI design | 03/01 | Covered |
| 11 | Naming conventions | 03/02 | Covered |
| 12 | Nested vs flat resources | 03/03 | Covered |
| 13 | Filtering, sorting, sparse fieldsets | 04/01 | Covered |
| 14 | Pagination: offset vs cursor/keyset, measured | 04/02 | Covered |
| 15 | PATCH: JSON Merge Patch vs JSON Patch | 04/03 | Covered |
| 16 | Errors with RFC 9457 Problem Details | 05/01 | Covered |
| 17 | Validation and 400 vs 422 | 05/02 | Covered |
| 18 | Versioning strategies | 06/01 | Covered |
| 19 | ETags, Last-Modified, conditional requests | 07/01 | Covered |
| 20 | Cache-Control | 07/03 | Covered |
| 21 | Authentication: API keys, OAuth 2.0, OIDC | 09/01 | Covered |
| 22 | CORS with preflight | 09/03 | Covered |
| 23 | OpenAPI 3.1 basics | 11/01 | Covered |
| 24 | REST vs GraphQL vs gRPC vs tRPC | 13/01 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Bulk and batch operations, partial success | 04/04 | Covered |
| 2 | Long-running operations (202 + status resource) | 04/05 | Covered |
| 3 | Evolution and deprecation (Sunset, Deprecation headers, tolerant reader) | 06/02 | Covered |
| 4 | Optimistic concurrency with If-Match / 412 / 428 | 07/02 | Covered |
| 5 | CDNs, s-maxage, Vary, stale-while-revalidate, purging | 07/03 | Covered |
| 6 | Idempotency keys (Stripe pattern) | 08/01 | Covered |
| 7 | Retries, exponential backoff, jitter, retry budgets | 08/02 | Covered |
| 8 | Rate limiting: token bucket, sliding window, 429 + Retry-After, RateLimit draft | 08/03 | Covered |
| 9 | JWT pitfalls and scopes | 09/02 | Covered |
| 10 | OWASP API Security Top 10 (2023) | 09/04 | Covered |
| 11 | BOLA/IDOR, mass assignment, input validation | 09/05 | Covered |
| 12 | Webhooks: HMAC signing, retries, replay protection | 10/01 | Covered |
| 13 | Async APIs: polling, SSE, webhooks | 10/02 | Covered |
| 14 | Spec-first vs code-first, codegen, contract testing | 11/02 | Covered |
| 15 | Documentation, DX and SDK design | 11/03 | Covered |
| 16 | API gateways and BFF | 12/01 | Covered |
| 17 | Observability: correlation IDs, traceparent | 12/02 | Covered |
| 18 | Performance: compression, N+1 over HTTP, payload size | 12/03 | Covered |

## Top 20 asked questions
| # | Question | Source | Lesson |
|---|---|---|---|
| 1 | What is REST and what are its constraints? | https://educative.io/blog/rest-api-interview-questions | 02/01, 14/01 |
| 2 | PUT vs PATCH vs POST? | https://www.datacamp.com/blog/rest-api-interview-questions | 01/03, 04/03 |
| 3 | Which methods are idempotent / safe? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 01/03 |
| 4 | Which status code for validation failure, 400 or 422? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 01/04, 05/02 |
| 5 | 401 vs 403? | https://www.datacamp.com/blog/rest-api-interview-questions | 01/04 |
| 6 | How do you paginate large collections? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 04/02 |
| 7 | How do you version an API? | https://prachub.com/resources/top-10-api-design-interview-questions-for-2026 | 06/01 |
| 8 | What is HATEOAS? | https://educative.io/blog/rest-api-interview-questions | 02/03 |
| 9 | How do you make POST safe to retry? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 08/01 |
| 10 | How does caching work in REST (ETag, Cache-Control)? | https://www.datacamp.com/blog/rest-api-interview-questions | 07/01, 07/03 |
| 11 | How do you prevent lost updates? | https://www.rfc-editor.org/rfc/rfc9110 | 07/02 |
| 12 | Design a rate limiter for an API | https://prachub.com/resources/top-10-api-design-interview-questions-for-2026 | 08/03 |
| 13 | How do you secure a REST API (OAuth, JWT)? | https://educative.io/blog/rest-api-interview-questions | 09/01, 09/02 |
| 14 | What is CORS and what is a preflight? | https://www.datacamp.com/blog/rest-api-interview-questions | 09/03 |
| 15 | What is BOLA and how do you prevent it? | https://owasp.org/API-Security/editions/2023/en/0x11-t10/ | 09/05 |
| 16 | How do you design error responses? | https://www.rfc-editor.org/rfc/rfc9457 | 05/01 |
| 17 | REST vs GraphQL vs gRPC: when to use which? | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 13/01 |
| 18 | How do you handle long-running operations? | https://prachub.com/resources/top-10-api-design-interview-questions-for-2026 | 04/05 |
| 19 | How do you design reliable webhooks? | https://prachub.com/resources/top-10-api-design-interview-questions-for-2026 | 10/01 |
| 20 | Design an API for X (blog / payments / booking) | https://hyring.com/jobseeker-toolkit/interview-questions/technical/rest-api | 14/04 |

## Hands-on tasks
| # | Task | Lesson |
|---|---|---|
| 1 | HTTP/1.1 request/response parser | 01/02 |
| 2 | Content negotiation with q-values | 01/05 |
| 3 | HATEOAS links driven by state | 02/03 |
| 4 | Filter/sort/fields query parser | 04/01 |
| 5 | Offset vs keyset pagination with opaque cursors, rows scanned measured | 04/02 |
| 6 | JSON Merge Patch and JSON Patch appliers | 04/03 |
| 7 | 202 + operation status resource in FastAPI | 04/05 |
| 8 | Problem Details error handler in FastAPI | 05/01 |
| 9 | ETag / If-None-Match / If-Match logic | 07/01, 07/02 |
| 10 | Cache-Control freshness evaluator | 07/03 |
| 11 | Idempotency-key store | 08/01 |
| 12 | Backoff with full jitter (seeded) | 08/02 |
| 13 | Token bucket and sliding-window limiter with RateLimit headers | 08/03 |
| 14 | HS256 JWT verifier with alg/exp/aud checks | 09/02 |
| 15 | CORS preflight evaluator | 09/03 |
| 16 | HMAC webhook signing with timestamp tolerance | 10/01 |
| 17 | Mini OpenAPI request validator / contract test | 11/02 |
| 18 | Correlation id + traceparent propagation | 12/02 |
| 19 | API review drill | 14/05 |

## Auditor additions

Added by the independent audit (2026-10-29) after checking the list against further current sources:
GreatFrontEnd, "Senior REST API Developer Interview Questions" (https://www.greatfrontend.com/blog/senior-rest-api-developer-interview-questions-advanced-topics-and-answers),
Browserless, "Top REST API Interview Questions and Answers (2026)" (https://www.browserless.io/blog/rest-api-interview-questions-answers),
Merge, "10 critical REST API interview questions" (https://merge.dev/blog/rest-api-interview-questions),
RFC 9110 section 14 (range requests), the IETF draft-ietf-httpapi-ratelimit-headers-11 (https://www.ietf.org/archive/id/draft-ietf-httpapi-ratelimit-headers-11.html)
and the OpenAPI Initiative release record for 3.2.0.

### Senior topics (additions)
| # | Topic | Lesson | Status |
|---|---|---|---|
| A1 | File uploads (multipart vs raw vs presigned URLs, resumable uploads, upload security) and range requests (206, Content-Range, 416, If-Range) | 04/06 (new) | Covered |
| A2 | Application-side caching: cache-aside, invalidate-after-commit, TTL jitter, stampede / single-flight, negative caching | 07/03 | Covered |
| A3 | Circuit breakers (closed / open / half-open) and deadline-bounded retries | 08/02 | Covered |
| A4 | CSRF for cookie-authenticated APIs (SameSite, Origin / Sec-Fetch-Site checks, forcing preflights) | 09/03 | Covered |
| A5 | Health endpoints: liveness vs readiness, draining, degraded optional dependencies | 12/02 | Covered |

### Top-questions note
"How do you handle large file uploads?" appears in two of the added sources; it is answered in 04/06's
interview check. The top-20 table above is kept as the author's twenty.

### Hands-on tasks (additions)
| # | Task | Lesson |
|---|---|---|
| A6 | Range header parser and presigned-URL signer/verifier | 04/06 |
| A7 | Single-flight cache against a stampede; CDN cache-key normaliser | 07/03 |
| A8 | Circuit breaker state machine; retry schedule inside a deadline | 08/02 |
| A9 | CSRF guard (Origin, Sec-Fetch-Site) | 09/03 |
| A10 | Readiness / liveness evaluator | 12/02 |
| A11 | HMAC-signed, query-bound pagination cursor | 04/02 |
| A12 | SSRF address normalisation (decimal, hex, IPv4-mapped IPv6) | 09/04 |
