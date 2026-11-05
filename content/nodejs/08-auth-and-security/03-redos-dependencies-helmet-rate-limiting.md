---
title: "ReDoS, dependency risk, helmet and rate limiting"
description: Why backtracking regexes can freeze the event loop, supply-chain attacks via npm, the headers helmet sets, and token-bucket rate limiting across instances.
minutes: 17
objectives:
  - Explain catastrophic backtracking and identify vulnerable regex shapes
  - Reduce npm supply-chain risk with lockfiles, audits, install-script policy and provenance
  - Know what helmet sets and why
  - Implement a token-bucket rate limiter and explain why it needs Redis behind a load balancer
---

## Explain it like I'm 10

Some patterns used to check text can take ages on certain inputs, and because Node has one main thread, one bad request can freeze the whole server. Third-party packages can also be risky if one is hijacked. helmet adds safety headers. Rate limiting caps how many requests a client may make, even across many servers.

Think of a riddle that seems simple but makes the solver try millions of combinations. Ask it once and the solver is stuck all day, ignoring everyone else.

Example: the pattern ^(a+)+$ checked against "aaaaaaaaaaaaaaaa!" roughly doubles its work for every extra a, while ^a+$ stays quick. For rate limiting, a token bucket holds 10 tokens and gains 1 per second. Each request spends one. Send 15 at once and 5 are rejected with 429. With several servers, the bucket lives in a shared store like Redis, or each server counts separately and the real limit multiplies.

**Words to know**
- **ReDoS**: regular-expression denial of service caused by catastrophic backtracking.
- **Backtracking**: a regex engine retrying different ways to match.
- **Supply-chain attack**: malicious code delivered through a dependency.
- **helmet**: Express middleware that sets security headers.
- **Rate limiting**: restricting how many requests are allowed per time.
- **Token bucket**: a rate-limiting algorithm with refilling tokens.

## ReDoS: one request, one frozen process

V8's default regex engine (Irregexp) is **backtracking**. For patterns with nested or overlapping quantifiers, a non-matching input can force it to try exponentially many ways to split the string. Since the regex runs synchronously on the main thread, one 30-character string can block every request for seconds or forever. This is a DoS with a single HTTP request.

Dangerous shapes: `(a+)+`, `(a*)*`, `(a|a)*`, `(a|ab)*c`, `(\w+\s?)*$`, and email/URL validators built from them. The trigger is a long run of matching characters followed by **one character that makes the overall match fail**.

The model below is a real backtracking matcher (continuation-passing, greedy, like Irregexp) for a tiny regex subset, instrumented to count steps. It shows the growth without needing a stopwatch, which keeps the output deterministic and the input small enough for the 5 s cell timeout.

```js run
// AST: {c:'a'} char, {seq:[...]}, {plus:node} greedy one-or-more, {end:true} $ anchor.
function makeMatcher(ast) {
  let steps = 0;
  function m(node, s, i, k) {
    steps++;
    if (node.c) return s[i] === node.c && k(i + 1);
    if (node.end) return i === s.length && k(i);
    if (node.seq) { const go = (idx, j) => idx === node.seq.length ? k(j) : m(node.seq[idx], s, j, j2 => go(idx + 1, j2)); return go(0, i); }
    if (node.plus) return m(node.plus, s, i, j => (j > i && m(node, s, j, k)) || k(j));   // try more, then fewer
  }
  return s => { steps = 0; const ok = m(ast, s, 0, () => true); return { ok, steps }; };
}
const catastrophic = makeMatcher({ seq: [{ plus: { plus: { c: "a" } } }, { end: true }] });   // ^(a+)+$
const safe = makeMatcher({ seq: [{ plus: { c: "a" } }, { end: true }] });                     // ^a+$
console.log("n   ^(a+)+$ steps   ^a+$ steps   (input: 'a' * n + '!')");
for (const n of [4, 8, 12, 16]) {
  const s = "a".repeat(n) + "!";
  console.log(`${String(n).padEnd(4)}${String(catastrophic(s).steps).padEnd(16)}${safe(s).steps}`);
}
console.log("matching input 'a'*16:", catastrophic("a".repeat(16)));
```

Steps roughly double with every extra `a` for the nested pattern, and grow linearly for the flat one. At 40 characters the nested one would take longer than the age of your on-call rotation. Note that the **matching** input is fast: tests with valid data never reveal ReDoS.

Defences:

* Rewrite: `^(a+)+$` is just `^a+$`. Avoid nested quantifiers and overlapping alternations; make each repetition unambiguous.
* **Limit input length before matching** (a 254-char cap on emails makes even a bad regex bounded).
* Use a linear-time engine for user-supplied or complex patterns: `re2` (npm binding to Google RE2), or V8's experimental non-backtracking engine (`--enable-experimental-regexp-engine` and the `/l` flag).
* Lint: `eslint-plugin-regexp`, `safe-regex2`, `recheck`.
* Never build regexes from user input without escaping (and preferably not at all).

```js exercise id=token-bucket
// Implement a token bucket: capacity C tokens, refilled at `rate` tokens per second,
// each request costs 1 token. allow(now) returns true/false. Time is in seconds.
// With capacity 3, rate 1/s and these request times the output must be:
// t=0 true
// t=0 true
// t=0 true
// t=0 false
// t=0.5 false
// t=1 true
// t=1.2 false
// t=4 true
// t=4 true
// t=4 true
// t=4 false
function createBucket({ capacity, rate }) {
  let tokens = capacity, last = 0;
  return {
    allow(now) {
      // TODO: refill by (now - last) * rate, capped at capacity; then spend 1 if available
      return tokens-- > 0;
    },
  };
}
const b = createBucket({ capacity: 3, rate: 1 });
for (const t of [0, 0, 0, 0, 0.5, 1, 1.2, 4, 4, 4, 4]) console.log(`t=${t} ${b.allow(t)}`);
```

```text expect id=token-bucket
t=0 true
t=0 true
t=0 true
t=0 false
t=0.5 false
t=1 true
t=1.2 false
t=4 true
t=4 true
t=4 true
t=4 false
```

```js solution id=token-bucket
function createBucket({ capacity, rate }) {
  let tokens = capacity, last = 0;
  return {
    allow(now) {
      tokens = Math.min(capacity, tokens + (now - last) * rate);
      last = now;
      if (tokens >= 1) { tokens -= 1; return true; }
      return false;
    },
  };
}
const b = createBucket({ capacity: 3, rate: 1 });
for (const t of [0, 0, 0, 0, 0.5, 1, 1.2, 4, 4, 4, 4]) console.log(`t=${t} ${b.allow(t)}`);
```

(At t=1 the bucket has 1 token: 0.5 from 0 to 0.5 plus 0.5 from 0.5 to 1. At t=1.2 it has 0.2.)

## Rate limiting in production

* **In-memory limiters are per instance.** Behind a load balancer with 6 pods, a "100 req/min" in-memory limit is really ~600, and resets on every deploy. Use a shared store: Redis with an atomic Lua script or `INCR` + `EXPIRE` (fixed window), sorted sets (sliding log), or `rate-limiter-flexible`.
* Key by the right identity: user/API key when authenticated, IP otherwise, with `trust proxy` set correctly so the IP is the client's, not the LB's.
* Return `429 Too Many Requests` with `Retry-After` and `RateLimit-*` headers.
* Do coarse limiting at the edge too (CDN/WAF, API gateway, ingress-nginx `limit-rps`); Node limiters protect business endpoints like login (credential stuffing) and expensive searches.

```js
import rateLimit from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
app.use("/api/login", rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-7", store: new RedisStore({ sendCommand: (...a) => redis.sendCommand(a) }) }));
```

## helmet

`app.use(helmet())` sets secure defaults for response headers:

| Header | Purpose |
|---|---|
| `Content-Security-Policy` | restricts script/style/img sources; the main XSS mitigation (tune for your front end, use nonces) |
| `Strict-Transport-Security` | browsers only use HTTPS for the domain |
| `X-Content-Type-Options: nosniff` | no MIME sniffing of responses into scripts |
| `X-Frame-Options` / CSP `frame-ancestors` | clickjacking |
| `Referrer-Policy` | limit URL leakage |
| `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` | cross-origin isolation |
| removes `X-Powered-By` | less fingerprinting (also `app.disable("x-powered-by")`) |

It is a baseline, not a security programme; CSP in particular needs real configuration for an SPA.

## Dependency (supply-chain) risk

A typical Node service has 500-1500 transitive packages, each a potential attack path: typosquats (`crossenv`), hijacked maintainer accounts (`event-stream` 2018, `ua-parser-js` 2021), protestware (`node-ipc` 2022), and the 2025 self-propagating npm worm campaigns that stole tokens via `postinstall` scripts.

Controls:

* Commit lockfiles; install with `npm ci` / `--frozen-lockfile`; review lockfile diffs in PRs.
* **Install scripts** are the main execution vector: `npm ci --ignore-scripts` in CI where possible; pnpm (v10+) does not run dependency lifecycle scripts unless allow-listed (`onlyBuiltDependencies`).
* `npm audit --omit=dev`, Dependabot/Renovate, Snyk or Socket for behavioural signals (new install scripts, network access).
* Prefer fewer, well-maintained dependencies; a 10-line utility is cheaper than a new transitive tree.
* Verify provenance (`npm audit signatures`), publish your own packages with `--provenance` and trusted publishing, use 2FA, and scope internal packages to your private registry to prevent dependency confusion.
* Runtime least privilege: non-root container, read-only filesystem, egress restrictions, and optionally Node's permission model (`--permission --allow-fs-read=/app`).

## Interview check

**Q: What is ReDoS and why is Node especially exposed?**
> Regular-expression denial of service: a backtracking engine taking exponential time on crafted input for patterns with nested or ambiguous quantifiers. In Node the regex runs on the single event-loop thread, so one request stalls every request.

**Q: How do you fix a vulnerable regex?**
> Remove nested/overlapping quantifiers (rewrite to an unambiguous form), cap input length before matching, or use a linear-time engine like RE2. Add a regex linter to CI.

**Q: Why is an in-memory rate limiter wrong in Kubernetes?**
> Each pod has its own counter, so the effective limit multiplies by replica count and resets on restarts. Use a shared store (Redis with atomic scripts) or enforce at the gateway.

**Q: Explain the token bucket.**
> A bucket holds up to C tokens and refills at r tokens/s; each request spends one; empty means 429. It allows bursts up to C while enforcing an average rate r. Leaky bucket smooths output instead; fixed windows allow double bursts at boundaries.

**Q: How do you reduce npm supply-chain risk?**
> Lockfiles and `npm ci`, restrict install scripts, automated audits and update bots with review, minimal dependencies, provenance and 2FA for publishing, scoped private registries against dependency confusion, and least-privilege runtime.
