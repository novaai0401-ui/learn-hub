---
title: Rapid-fire drill
description: Forty one-line REST questions with crisp answers, plus predict-the-output cells that run the from-scratch pieces built in this track.
minutes: 20
objectives:
  - Answer common REST questions in one or two sentences
  - Predict protocol behaviour without running code
  - Spot the trap in each question
---

## Explain it like I'm 10

This lesson is quick-fire practice: forty short REST questions with crisp one-line answers, grouped by topic, plus small code cells where you predict the output of tools built earlier in the track.

Think of times-table practice. You do not explain multiplication every time; you just answer "7 times 8? 56!" quickly. That speed frees your mind for the harder questions later in the interview.

Tiny example: "Is DELETE idempotent?" Yes. "What does 304 mean?" Not modified, use your cached copy. "What header carries a rate-limit wait?" Retry-After. A predict-the-output cell runs the merge patch function from earlier and asks what {"tags":["a","b"]} becomes after the patch {"tags":["c"]} (the whole list is replaced).

Words to know:
- **Rapid fire**: short questions with fast, one-line answers.
- **Predict the output**: guessing what a piece of code prints before running it.
- **Crisp answer**: short, exact and correct.
- **From-scratch pieces**: small tools built earlier in this track, such as parsers and limiters.

Cover the answer column and go fast.

## HTTP

| # | Question | Answer |
|---|---|---|
| 1 | Where does an HTTP/1.1 body end? | chunked terminator, else Content-Length, else connection close (responses) |
| 2 | Both TE and CL present? | reject: request smuggling risk |
| 3 | Is GET with a body OK? | no defined semantics; use POST /searches or QUERY |
| 4 | Header names case-sensitive? | no |
| 5 | Unknown status 299? | treat as 200 (class x00) |
| 6 | 301 vs 308? | 308 preserves method and body |
| 7 | 302 vs 303 vs 307? | 303 says "GET this"; 307 keeps the method; 302 is ambiguous historically |
| 8 | 406 vs 415? | can't produce Accept vs can't consume Content-Type |
| 9 | HTTP/2 removes HOL blocking? | at HTTP level only; TCP still blocks; HTTP/3 fixes |
| 10 | Why `Vary: Accept`? | caches must key negotiated responses on Accept |

## Design

| # | Question | Answer |
|---|---|---|
| 11 | Verbs in URIs? | no; methods are the verbs; actions become nouns or custom methods |
| 12 | Plural or singular collections? | plural |
| 13 | IDs as numbers? | strings (JS precision, future formats) |
| 14 | Money type? | integer minor units + currency, or decimal string |
| 15 | Deep nesting? | max one level; canonical flat item URIs |
| 16 | Top-level array response? | avoid; object allows metadata later |
| 17 | Sort tie-breaker? | always append the unique id |
| 18 | Unknown filter param? | 400, never silently ignore |
| 19 | Null in merge patch? | delete the member |
| 20 | Set a field to null with patch? | JSON Patch replace with null |

## Reliability and caching

| # | Question | Answer |
|---|---|---|
| 21 | Idempotency key reused with new body? | 422 |
| 22 | Concurrent request same key? | 409 |
| 23 | Who generates the key? | the client, once per logical operation |
| 24 | Jitter why? | de-synchronise retries |
| 25 | Retry a 422? | no |
| 26 | `no-cache` means? | store but revalidate every use |
| 27 | `s-maxage`? | freshness for shared caches only |
| 28 | Weak ETag in If-Match? | never matches (strong comparison) |
| 29 | If-None-Match: * on PUT? | create only if absent |
| 30 | Fixed window flaw? | double burst at the boundary |

## Security and ops

| # | Question | Answer |
|---|---|---|
| 31 | OWASP API1 2023? | BOLA |
| 32 | API3 2023? | broken object property level authorization (exposure + mass assignment) |
| 33 | JWT `alg` from header? | never; pin algorithms |
| 34 | ID token to call APIs? | no; access tokens only |
| 35 | Flow for SPA? | auth code + PKCE, ideally via BFF |
| 36 | CORS protects the API? | no; browsers only |
| 37 | Webhook replay defence? | signed timestamp + tolerance + id dedupe |
| 38 | Metrics label? | route template |
| 39 | Gateway does object authz? | no |
| 40 | Deprecation headers? | Deprecation (RFC 9745), Sunset (RFC 8594), Link rel=deprecation |

## Predict the output

```python run
import copy

def merge_patch(target, patch):
    if not isinstance(patch, dict):
        return copy.deepcopy(patch)
    result = copy.deepcopy(target) if isinstance(target, dict) else {}
    for k, v in patch.items():
        if v is None:
            result.pop(k, None)
        else:
            result[k] = merge_patch(result.get(k), v)
    return result

# Predict each line before running
print(merge_patch({"tags": ["a", "b"], "n": 1}, {"tags": ["c"]}))
print(merge_patch({"a": {"b": {"c": 1}}}, {"a": {"b": None}}))
print(merge_patch({"a": 1}, {"a": {"x": None}}))
print(merge_patch([1, 2], {"a": 1}))
```

## Exercise: true or false

Return the list of booleans for the statements.

```python exercise id=tf
STATEMENTS = [
    "DELETE is idempotent",
    "POST responses are never cacheable",
    "A 304 response has a body",
    "PUT can create a resource",
    "Access-Control-Max-Age caches preflights",
    "422 is defined in RFC 9110",
    "OAuth 2.1 keeps the implicit grant",
    "The Sunset header carries an HTTP-date",
]

def answers():
    # TODO: return a list of 8 booleans
    return []

print(answers())
```

```text expect id=tf
[True, False, False, True, True, True, False, True]
```

```python solution id=tf
STATEMENTS = [
    "DELETE is idempotent",
    "POST responses are never cacheable",
    "A 304 response has a body",
    "PUT can create a resource",
    "Access-Control-Max-Age caches preflights",
    "422 is defined in RFC 9110",
    "OAuth 2.1 keeps the implicit grant",
    "The Sunset header carries an HTTP-date",
]

def answers():
    return [True, False, False, True, True, True, False, True]

print(answers())
```

"POST responses are never cacheable" is false: RFC 9110 allows caching a POST response with explicit
freshness and `Content-Location`, though almost no cache does it. Traps like this are why you should say
"in practice" when you mean it.

## Interview check

**Q: What is the fastest way to tell an RPC-over-HTTP API from a REST-style one?**
> Look at the URIs and status codes: verbs in paths and 200-for-everything means RPC tunnelling (level 0/1); nouns, correct methods and meaningful status codes means level 2.

**Q: Give three headers that make a response cache-correct.**
> `Cache-Control`, a validator (`ETag` or `Last-Modified`) and `Vary` for any request header that changed the representation.

**Q: Three headers that make a write safe?**
> `If-Match` (concurrency), `Idempotency-Key` (retries) and `Content-Type` (correct parsing, 415 otherwise).

**Q: Name two RFCs you would cite in an API style guide.**
> RFC 9110 (HTTP semantics) and RFC 9457 (Problem Details); also RFC 6902/7396 for PATCH, RFC 8594 and 9745 for Sunset and Deprecation, RFC 6750 for bearer tokens.

**Q: Why is "200 OK with an error body" a red flag?**
> It defeats caching, monitoring, retries and every generic client; errors must use 4xx/5xx statuses with a machine-readable body.
