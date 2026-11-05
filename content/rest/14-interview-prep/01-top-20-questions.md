---
title: Top 20 REST interview questions, answered in depth
description: The twenty questions that come up most in REST and API design interviews, each with a senior-level answer, the follow-up an interviewer will ask next, and pointers to the lesson that proves it.
minutes: 25
objectives:
  - Answer the most common REST questions with mechanism and trade-off
  - Anticipate the follow-up question for each
  - Self-test with a scored drill
---

## Explain it like I'm 10

This lesson lists the twenty REST and API design questions interviewers ask most, each with a senior answer, the follow-up they are likely to ask next, and a pointer to the lesson that proves it.

Think of revising for a spelling test with the twenty words most likely to come up. If you know those really well, including the tricky follow-ups like "spell it in a sentence", you can handle almost anything the teacher picks.

Tiny example: "PUT or PATCH?" A short answer: PUT replaces, PATCH changes part. The senior answer adds that PUT is idempotent, PATCH may not be, and names merge patch and JSON Patch. The follow-up: "How would you make PATCH safe to retry?" Answer: use If-Match with an ETag or an idempotency key.

A self-check drill at the end helps you practise answering out loud.

Words to know:
- **Senior answer**: covers the why, the trade-offs and the edge cases.
- **Follow-up**: the next, harder question an interviewer asks.
- **Self-check drill**: practising answers without looking.
- **Trade-off**: gaining one benefit by giving up another.

Read the question, answer out loud, then compare. Each answer ends with the **follow-up** a good
interviewer asks next.

**1. What is REST?** An architectural style (Fielding, 2000) defined by constraints: client-server,
stateless, cacheable, uniform interface (resource identification, manipulation through representations,
self-descriptive messages, HATEOAS), layered system, optional code on demand. Most "REST APIs" are
resource-oriented HTTP APIs at Richardson level 2. *Follow-up: is your API RESTful? (Say which
constraints you drop, usually HATEOAS, and why.)* [02/01]

**2. PUT vs PATCH vs POST?** PUT replaces the representation at a client-known URI and is idempotent;
PATCH applies a patch document (merge patch or JSON Patch) and is not idempotent by definition; POST
asks the collection to process data (create with server-assigned id, actions). *Follow-up: how do you
make PATCH safe under concurrency? (If-Match + 412.)* [01/03, 04/03]

**3. Safe and idempotent methods?** Safe: GET, HEAD, OPTIONS, TRACE. Idempotent: those plus PUT and
DELETE. Idempotency is about server state, not identical responses. *Follow-up: second DELETE returns
404, still idempotent? (Yes.)* [01/03]

**4. 400 or 422?** 400 for malformed syntax, 422 for semantically invalid content; consistency and
precise per-field errors matter more than the choice. *Follow-up: show your error body. (Problem
Details with an `errors` array of pointers and codes.)* [05/02]

**5. 401 vs 403?** 401 unauthenticated (send `WWW-Authenticate`), 403 authenticated but forbidden; 404 to
hide other tenants' resources. *Follow-up: valid token, missing scope? (403 insufficient_scope.)* [01/04]

**6. Pagination?** Keyset/cursor for large or changing collections (O(limit) per page, stable under
inserts, opaque cursors with a unique tie-breaker); offset for small admin lists with jump-to-page.
*Follow-up: how do you return a total? (Avoid; `has_more` via limit+1, or opt-in/estimated counts.)* [04/02]

**7. Versioning?** Prefer additive evolution; when breaking, URI majors or date-based header versions
with account pinning (Stripe) and response transforms; deprecation with `Deprecation`/`Sunset` headers
and usage telemetry. *Follow-up: what is breaking? (Removing/renaming/retyping fields, tightening
validation, new required inputs, changed defaults.)* [06/01, 06/02]

**8. HATEOAS?** Responses carry links for available transitions so clients follow rather than build
URIs. Rarely fully adopted because clients are hand-written; valuable for pagination, LRO status and
state-dependent actions. *Follow-up: does a missing link mean the server can skip checks? (Never.)* [02/03]

**9. Making POST safe to retry?** `Idempotency-Key` scoped per account, fingerprint, in-progress lock
(409), replay stored response, 422 on payload mismatch, expiry. *Follow-up: what if the server crashes
mid-way? (Same transaction for key and write; downstream idempotency keys; recovery points.)* [08/01]

**10. Caching?** Validators (ETag, Last-Modified) for conditional requests and 304; `Cache-Control`
(`private`, `no-cache`, `max-age`, `s-maxage`, SWR) for freshness; `Vary`; CDN keys and purging by
surrogate keys. *Follow-up: `no-cache` vs `no-store`?* [07/01, 07/03]

**11. Lost updates?** Optimistic concurrency: strong ETag, `If-Match`, atomic `UPDATE ... WHERE version = ?`,
412 / 428. *Follow-up: 409 vs 412?* [07/02]

**12. Rate limiter design?** Identity-keyed token bucket or sliding window in Redis (atomic Lua) or at the
gateway, cost units, 429 + `Retry-After`, RateLimit headers, fail-open/closed decision. *Follow-up: fixed
window flaw? (2x burst at edges.)* [08/03]

**13. Securing a REST API?** TLS; OAuth 2.0 (auth code + PKCE, client credentials) or API keys; strict
JWT validation (pinned alg, iss, aud, exp); scopes; object-level authorization on every access; input
limits; rate limits; error hygiene; inventory. *Follow-up: JWT revocation?* [09/01, 09/02]

**14. CORS?** Browser-enforced relaxation of the same-origin policy for reading responses; preflight
OPTIONS for non-simple requests; exact origin allow-lists with credentials and `Vary: Origin`; not a
server-side security control. *Follow-up: why does a JSON POST preflight?* [09/03]

**15. BOLA?** Accessing others' objects by changing IDs; fix with principal-scoped queries, central
policy, 404 for foreign objects, authorization tests. *Follow-up: do UUIDs fix it? (No.)* [09/05]

**16. Error design?** RFC 9457 Problem Details: `type` URI clients branch on, `title`, `status`,
`detail`, `instance`, extensions (errors, trace id); no internals leaked. *Follow-up: localisation?
(title/detail localised, type stable.)* [05/01]

**17. REST vs GraphQL vs gRPC?** REST for public, cacheable, broadly consumable APIs; GraphQL for varied
clients over a connected graph; gRPC for internal low-latency/streaming; tRPC for TS monorepos.
*Follow-up: GraphQL caching and N+1?* [13/01]

**18. Long-running operations?** 202 + `Location` to an operation resource (status, progress, error,
result link), `Retry-After`, idempotent create, cancellation, expiry; webhooks optional. *Follow-up:
what does polling a failed job return? (200 with status failed.)* [04/05]

**19. Webhooks?** HMAC over id.timestamp.raw-body, constant-time compare, tolerance window, dedupe ids,
at-least-once retries with backoff, consumers ack fast and process async, ordering not guaranteed.
*Follow-up: why the raw body?* [10/01]

**20. Design an API for X.** Clarify consumers and scale; model resources and state machines; define
endpoints, pagination, errors, idempotency, concurrency, auth/scopes, rate limits, webhooks, versioning;
walk one flow end to end. [14/04]

## Self-check drill

```python run
QUIZ = [
    ("Is PATCH idempotent by definition?", "no"),
    ("Status for a missing If-Match on an endpoint that requires it?", "428"),
    ("Which header wins: If-None-Match or If-Modified-Since?", "if-none-match"),
    ("Merge patch: what does null mean?", "delete"),
    ("Status for valid token lacking scope?", "403"),
    ("Can Access-Control-Allow-Origin be * with credentials?", "no"),
]
my_answers = ["no", "428", "if-none-match", "delete", "403", "no"]     # edit and re-run
score = sum(a.strip().lower() == expected for a, (_, expected) in zip(my_answers, QUIZ))
for (q, expected), a in zip(QUIZ, my_answers):
    print(("OK  " if a.lower() == expected else "MISS"), q)
print(f"score {score}/{len(QUIZ)}")
```

## Exercise: status code lightning round

Return the status code for each situation.

```python exercise id=lightning
def code(s):
    table = {
        # TODO
    }
    return table.get(s)

for s in ["created, Location sent", "accepted for async processing", "deleted, no body", "cached copy still valid",
          "unauthenticated", "authenticated, not allowed", "method not supported on this resource",
          "If-Match failed", "duplicate unique email", "rate limited", "upstream timed out", "body too large"]:
    print(code(s), s)
```

```text expect id=lightning
201 created, Location sent
202 accepted for async processing
204 deleted, no body
304 cached copy still valid
401 unauthenticated
403 authenticated, not allowed
405 method not supported on this resource
412 If-Match failed
409 duplicate unique email
429 rate limited
504 upstream timed out
413 body too large
```

```python solution id=lightning
def code(s):
    table = {
        "created, Location sent": 201, "accepted for async processing": 202, "deleted, no body": 204,
        "cached copy still valid": 304, "unauthenticated": 401, "authenticated, not allowed": 403,
        "method not supported on this resource": 405, "If-Match failed": 412, "duplicate unique email": 409,
        "rate limited": 429, "upstream timed out": 504, "body too large": 413,
    }
    return table.get(s)

for s in ["created, Location sent", "accepted for async processing", "deleted, no body", "cached copy still valid",
          "unauthenticated", "authenticated, not allowed", "method not supported on this resource",
          "If-Match failed", "duplicate unique email", "rate limited", "upstream timed out", "body too large"]:
    print(code(s), s)
```

## Interview check

**Q: In one sentence each: what does a senior answer add over a junior one?**
> The mechanism (why it works), the trade-off (what it costs), and the failure mode (what breaks and how you would notice), plus a concrete example from production.

**Q: Name three things every list endpoint needs.**
> Cursor pagination with a maximum page size, a deterministic sort with a unique tie-breaker, and allow-listed filters; plus object-level scoping of results.

**Q: Name three things every write endpoint needs.**
> Input validation with limits and unknown-field policy, authorization of the object and fields, and retry safety (idempotency key for POST, If-Match for updates).

**Q: What headers would you expect on a well-designed 429?**
> `Retry-After`, RateLimit headers describing the policy and remaining quota, `Content-Type: application/problem+json`, and a request/trace id.

**Q: What headers would you expect on a cacheable public GET?**
> `Cache-Control` with `max-age`/`s-maxage` (and maybe `stale-while-revalidate`), `ETag`, `Vary: Accept-Encoding` (plus any negotiated headers), and `Content-Encoding` when compressed.
