# REST API design track: independent audit

Auditor pass on 2026-10-29. Every lesson in `content/rest/` (47 after the fill, 46 before) was read in full.
Every `run` cell was executed with `python -I -c` (lesson `setup` prepended) on two stacks:
FastAPI 0.135.2 / Starlette 1.0.0 / Pydantic 2.12 (the verifier's) and FastAPI 0.115.6 / Starlette 0.41.3 /
Pydantic 2.14 (the version Pyodide installs). Output was identical on both stacks for all 61 run cells, and
each was compared against the prose around it. All 63 solutions also pass on FastAPI 0.115.6.

Final verify line:
`47 lessons, 63 exercises, 63 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Score table

Counts are graded against the strengthened checklist (author items plus the "Auditor additions" in
`audit/topics/rest.md`).

| Category | Round 1 (before fill) | Round 2 (after fill, final) |
|---|---|---|
| Core (24) | 24 Covered / 0 Partial / 0 Missing = 100% | 24 / 0 / 0 = **100%** |
| Senior (18 + 5 added = 23) | 18 Covered / 2 Partial (A3, A4) / 3 Missing (A1, A2, A5) = 78.3% | 23 / 0 / 0 = **100%** |
| Top-20 questions (20) | 20 / 0 / 0 = 100% | 20 / 0 / 0 = **100%** |
| Hands-on (19 + 7 added = 26) | 19 Covered / 1 Partial (A12, prose only) / 6 Missing (A6 to A11) = 73.1% | 26 / 0 / 0 = **100%** |

Two loop rounds: the first audit found the gaps above, and re-grading after the fill found nothing short of Covered.

## Per-item grades (final)

### Core
| # | Topic | Evidence | Grade |
|---|---|---|---|
| 1 | API as contract, REST as a style | 01/01 "An API is a contract", "Hyrum's law", contract exercise | Covered |
| 2 | HTTP/1.1 message format and framing | 01/02 wire format, parser cell, smuggling, new chunked + trailers exercise | Covered |
| 3 | Methods, safety, idempotency | 01/03 definitions table, state experiment, PUT/PATCH/POST, QUERY | Covered |
| 4 | Status codes | 01/04 classes, code table, ordered decision procedure, `pick` exercise | Covered |
| 5 | Headers and content negotiation | 01/05 role table, q-value parser, Vary, `negotiate` exercise | Covered |
| 6 | HTTP/1.1 vs 2 vs 3 | 01/06 comparison table, HOL model, design implications | Covered |
| 7 | Fielding constraints | 02/01 table, uniform-interface sub-constraints, stateless experiment | Covered |
| 8 | Richardson maturity model | 02/02 levels, log scorer, `score` exercise | Covered |
| 9 | HATEOAS | 02/03 FastAPI state-driven links, formats, why few use it | Covered |
| 10 | Resource and URI design | 03/01 shapes table, RFC 3986 pitfalls, encoded-slash cell | Covered |
| 11 | Naming conventions | 03/02 field-value table, lint cells, Spectral rule | Covered |
| 12 | Nested vs flat | 03/03 rules, enforcement cell (BOLA), `nest` exercise | Covered |
| 13 | Filtering, sorting, fieldsets | 04/01 conventions, allow-list executor, sort exercise, new typed filter-parser exercise | Covered |
| 14 | Pagination | 04/02 rows-scanned measurement, drift experiment, cursor exercise, new signed-cursor exercise | Covered |
| 15 | Merge Patch vs JSON Patch | 04/03 both appliers from scratch, RFC 7396 example, two exercises | Covered |
| 16 | Problem Details | 05/01 members table, FastAPI handlers incl. crash path, builder exercise | Covered |
| 17 | Validation, 400 vs 422 | 05/02 layers, Pydantic to problem errors cell, business-rule exercise | Covered |
| 18 | Versioning strategies | 06/01 mechanism table, Stripe-style transforms, resolve + new request-upgrade exercise | Covered |
| 19 | ETags, conditional requests | 07/01 validators, precedence, FastAPI 304 cell, `cget` + new strong/weak exercise | Covered |
| 20 | Cache-Control | 07/03 RFC 9111 model, directive table, evaluator, `decide` exercise | Covered |
| 21 | API keys, OAuth 2.0, OIDC | 09/01 flows table, PKCE vector, OIDC, PKCE + new key-store exercise | Covered |
| 22 | CORS with preflight | 09/03 simple vs preflighted, header table, CORSMiddleware cell, preflight exercise | Covered |
| 23 | OpenAPI 3.1 | 11/01 annotated document, 3.0 to 3.1 changes, generated-spec cell, walker exercise | Covered |
| 24 | REST vs GraphQL vs gRPC vs tRPC | 13/01 comparison table, protobuf bytes, resolver cell, `recommend` exercise | Covered |

### Senior
| # | Topic | Evidence | Grade |
|---|---|---|---|
| 1 | Bulk and batch | 04/04 bulk vs batch, atomic vs partial, 207, checklist, `bulk` exercise | Covered |
| 2 | Long-running operations | 04/05 202 + operation resource FastAPI cell, rules, cancel exercise | Covered |
| 3 | Evolution and deprecation | 06/02 breaking table, expand/contract, Deprecation/Sunset middleware, new `lifecycle` exercise | Covered |
| 4 | Optimistic concurrency | 07/02 lost update, FastAPI If-Match/412/428, SQL CAS cell, `cwrite` exercise | Covered |
| 5 | CDNs, s-maxage, Vary, SWR, purging | 07/03 CDN section, surrogate keys, new cache-key exercise | Covered |
| 6 | Idempotency keys | 08/01 Stripe behaviour, IETF draft codes, store cell, middleware sketch, `idem` exercise | Covered |
| 7 | Retries, backoff, jitter, budgets | 08/02 retry table, jitter simulation (fixed), budgets, `policy` + new `deadline` exercise | Covered |
| 8 | Rate limiting | 08/03 algorithm table, token bucket, fixed-window flaw, draft-11 fields (corrected), Redis Lua, sliding + new `bucket` and `rlheaders` exercises | Covered |
| 9 | JWT pitfalls and scopes | 09/02 from-scratch signer, alg none, pitfalls table, strict verifier exercise | Covered |
| 10 | OWASP API Top 10 2023 | 09/04 all ten with exploit and fix (names checked against OWASP), 2019 to 2023 changes, `owasp` exercise | Covered |
| 11 | BOLA, mass assignment | 09/05 exploit cell, scoped repository, schemas, `bola` exercise | Covered |
| 12 | Webhooks | 10/01 Standard Webhooks signing, raw-body demo, delivery rules, receiver exercise | Covered |
| 13 | Async APIs (polling, SSE, webhooks) | 10/02 options table, SSE wire format, FastAPI SSE with Last-Event-ID, parser exercise | Covered |
| 14 | Spec-first vs code-first, contract testing | 11/02 workflow table, Pact, provider test cell, schema validator exercise | Covered |
| 15 | Docs, DX, SDK design | 11/03 TTFC, SDK table, mini SDK cell, auto-pagination exercise | Covered |
| 16 | Gateways and BFF | 12/01 responsibilities, Gateway API YAML, pipeline and BFF cells, routing exercise | Covered |
| 17 | Observability | 12/02 traceparent anatomy, middleware cell (version-checked), traceparent exercise | Covered |
| 18 | Performance | 12/03 compression measured, N+1 cell, latency budget, `nplus1` exercise | Covered |
| A1 | File uploads and range requests | 04/06 (new lesson): approaches table, presigned flow, resumable protocols, security, FastAPI 206/416/If-Range cell, `range` and `presign` exercises, 5 Q&A | Covered |
| A2 | Application-side caching | 07/03 "Behind the API": cache-aside code, choices table (invalidate vs update, jitter, stampede, negative caching), single-flight cell | Covered |
| A3 | Circuit breakers, deadlines | 08/02 "Circuit breakers": state table, resilience4j config, breaker cell traced in prose; `deadline` exercise | Covered |
| A4 | CSRF for cookie APIs | 09/03 "CSRF: the attack CORS does not stop", layered defences, `csrf` exercise | Covered |
| A5 | Health endpoints | 12/02 "Health endpoints": liveness vs readiness table, restart-storm failure mode, draining, `ready` exercise | Covered |

### Top 20 questions
All twenty are answered in 14/01 with a follow-up, and each points at a lesson whose passage was read and
graded Covered above (02/01, 01/03, 04/03, 01/04, 05/02, 04/02, 06/01, 06/02, 02/03, 08/01, 07/01, 07/03,
07/02, 08/03, 09/01, 09/02, 09/03, 09/05, 05/01, 13/01, 04/05, 10/01, 14/04). 20/20 Covered.

### Hands-on tasks
| # | Task | Exercise or cell | Grade |
|---|---|---|---|
| 1 | HTTP/1.1 parser | 01/02 `parse`, `chunked` | Covered |
| 2 | Content negotiation | 01/05 `negotiate` | Covered |
| 3 | HATEOAS links | 02/03 `links` | Covered |
| 4 | Filter/sort/fields parser | 04/01 `sort`, `filters` | Covered |
| 5 | Offset vs keyset, cursors | 04/02 run cells, `cursor` | Covered |
| 6 | Merge Patch and JSON Patch | 04/03 `merge`, `jsonpatch` | Covered |
| 7 | 202 + operation resource | 04/05 run cell, `cancel` | Covered |
| 8 | Problem Details handler | 05/01 run cell, `problem` | Covered |
| 9 | ETag / If-None-Match / If-Match | 07/01 `cget`, `etagcmp`; 07/02 `cwrite` | Covered |
| 10 | Cache-Control evaluator | 07/03 `decide` | Covered |
| 11 | Idempotency-key store | 08/01 `idem` | Covered |
| 12 | Backoff with jitter | 08/02 run cell, `policy` | Covered |
| 13 | Token bucket / sliding window + RateLimit headers | 08/03 `sliding`, `bucket`, `rlheaders` | Covered |
| 14 | HS256 JWT verifier | 09/02 `jwt` | Covered |
| 15 | CORS preflight evaluator | 09/03 `preflight` | Covered |
| 16 | HMAC webhook verification | 10/01 `webhook` | Covered |
| 17 | OpenAPI validator / contract test | 11/02 run cell, `schema` | Covered |
| 18 | traceparent propagation | 12/02 run cell, `traceparent` | Covered |
| 19 | API review drill | 14/05 `review` | Covered |
| A6 | Range parser, presigned URLs | 04/06 `range`, `presign` | Covered |
| A7 | Single-flight cache, CDN key | 07/03 run cell, `cachekey` | Covered |
| A8 | Circuit breaker, deadline retries | 08/02 run cell, `deadline` | Covered |
| A9 | CSRF guard | 09/03 `csrf` | Covered |
| A10 | Readiness evaluator | 12/02 `ready` | Covered |
| A11 | Signed cursor | 04/02 `signedcursor` | Covered |
| A12 | SSRF normalisation | 09/04 `ssrf` | Covered |

## Fact corrections and cell fixes

1. **01/02** static wire example: `Content-Length: 15` for the 18-byte body `{"sku":"A1","q":2}`. Corrected to 18.
2. **08/02** jitter cell contradicted its prose: measured per one-second bucket, full jitter gave a *higher* peak (1241) than no jitter (1000), because every jittered first retry lands in `[0, 1)`. The prose claimed "flattens the peak by an order of magnitude". The cell now measures 100 ms slots (1000 vs 173), and the prose states the real ratio (about 6x) and explains why the bucket size matters.
3. **04/02** prose said "page 5000 touches 100,000 rows" while the cell printed page 4999 (99,980). The cell now prints page 5000.
4. **08/03** RateLimit draft (checked against draft-ietf-httpapi-ratelimit-headers-11, 23 May 2026, still an Internet-Draft): `t` was described as "seconds until reset". The draft defines it as the effective window, the time within which no more than `r` may be used. Now also covered: the optional `qu` and `pk` parameters, multiple policies in one Structured Field List, and `Retry-After` taking precedence.
5. **11/01** OpenAPI: "3.2 (released 2025)" and "3.1.1 patch" were made precise. 3.2.0 was published 19 September 2025, the same day as 3.1.2 (OpenAPI Initiative release record), and 3.1.1 dates from 2024.
6. **12/02** observability cell reads `scope["route"]`. It was verified to print identically on FastAPI 0.115.6 / Starlette 0.41.3 and 0.135.2 / Starlette 1.0.0. The lesson now says where the value comes from and that it is absent for unmatched routes.

Verified correct, no change needed: RFC 9457 (July 2023, obsoletes 7807, `about:blank` title rule, `errors` extension); RFC 9110 (422 "Unprocessable Content", 413 "Content Too Large", treating an unknown code as x00, the conditional-request precedence in 13.2.2, strong comparison for If-Match, POST cacheable only with explicit freshness and Content-Location); RFC 9111 (shared caches and `Authorization`, the 10% heuristic, `Age`); RFC 9745 (March 2025, structured Date `@1767225600` = 2026-01-01T00:00:00Z, `rel="deprecation"`); RFC 8594 (HTTP-date, `rel="sunset"`); OWASP API Security Top 10 2023 (all ten names and the 2019 to 2023 merges); RFC 7636 PKCE test vector; RFC 5789 PATCH error codes.

## Expected outputs checked by hand (not by running the solution)

Each was worked out from first principles: `sort` (stable multi-key, all four specs), `cursor` (desc order of o1 to o7), `sliding` (weights 0.75 and 0.25, final `120 5 1`), `policy` (all nine delays), `decide` (heuristic 1000 s and Expires 30 s rows), `cget`, `cwrite`, `jsonpatch` (array trace), `merge`, `capture` (order of checks), `booking` (expiry at 700, half-open intervals), `load`, `negotiate`, and the new `range` (RFC 9110 suffix and clip rules), `deadline`, `bucket` (refill arithmetic), `lifecycle` (epoch 1772323200 = 2026-01-01 epoch + 59 days; 2027-03-01 is a Monday), `upgrade`, `etagcmp` (RFC 9110 8.8.3.2 table), `csrf` and `ssrf`. No wrong `expect` blocks were found in the original 47 exercises.

## Exercises added (16; total 47 to 63)

`chunked` (01/02), `filters` (04/01), `signedcursor` (04/02), `range` and `presign` (04/06, new lesson), `upgrade` (06/01), `lifecycle` (06/02), `etagcmp` (07/01), `cachekey` (07/03), `deadline` (08/02), `bucket` and `rlheaders` (08/03), `apikeys` (09/01), `csrf` (09/03), `ssrf` (09/04), `ready` (12/02). New run cells: the range download (04/06), single-flight (07/03) and circuit breaker (08/02).

## Checklist additions

These are recorded under "## Auditor additions" in `audit/topics/rest.md`: senior topics A1 to A5 (file uploads and ranges, application caching and stampedes, circuit breakers and deadlines, CSRF for cookie APIs, health endpoints), the file-upload interview question, and hands-on tasks A6 to A12.
