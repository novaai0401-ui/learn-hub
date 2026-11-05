---
title: The LLM gateway - rate limits, fallbacks, caching and cost/latency maths
description: A central gateway in front of model providers - token-based rate limits and quotas, routing and fallbacks, exact, prompt and semantic caching, observability, and the arithmetic of tokens, cost, time to first token and throughput.
minutes: 21
objectives:
  - Design an LLM gateway with per-tenant token quotas, routing, retries and provider fallbacks
  - Estimate cost per request and per month from token counts, and the latency of a streamed answer
  - Decide when exact, prompt-prefix and semantic caches are safe, and check a semantic cache hit
---

## Explain it like I'm 10

An LLM gateway is one shared front door that all of a company's apps use to talk to AI model providers. It handles keys, limits, retries, switching to a backup model, caching and cost tracking, so every team does not build these separately.

Think of a school's single phone line to a busy expert helpline. A receptionist makes sure no class uses up the whole month's call minutes, sends easy questions to a cheaper helper, calls a backup expert if the first is busy, and keeps a notebook of answers to questions asked word for word before.

Tiny example: a request sends 4,500 tokens in and gets 400 out. An output token costs five times an input token here and they come out one at a time, so cutting 200 from the answer saves five times more than cutting 200 from the question, and finishes sooner.

Words to know:
- **Token**: a small chunk of text, the unit models count and charge by.
- **Gateway**: a central service in front of model providers.
- **TPM / RPM**: tokens per minute / requests per minute limits.
- **Fallback chain**: the ordered list of backup models to try.
- **Prompt-prefix caching**: reusing the provider's work on an identical start of a prompt.
- **Semantic cache**: reusing an answer for a question with very similar meaning.
- **TTFT**: time to first token, how long before the answer starts appearing.
- **Prefill / decode**: reading the input all at once / producing output one token at a time.

Where the picture stops working: a semantic cache is riskier than a word-for-word notebook, because two similar-sounding questions can need different answers.

## Why a gateway

Once several teams call LLMs, each one reimplementing keys, retries, quotas, logging and provider switching is waste and risk. An **LLM gateway** is an API gateway specialised for model traffic: one internal endpoint, many providers and models behind it.

```text
apps (chat, RAG, agents, batch jobs)
   -> LLM gateway
        authn (service identity), tenant + budget lookup
        guardrails (input), PII redaction                               (lesson 04)
        cache lookup: exact -> semantic                                  (this lesson)
        prompt template + version resolution
        router: model choice by task/cost/latency; fallback chain
        rate limits: requests/min AND tokens/min per tenant and per provider key
        call provider (streaming), retries with backoff on 429/5xx, timeouts
        guardrails (output), usage metering (tokens, cost), traces, logs (sampled, redacted)
   -> providers: hosted APIs (several vendors, several regions) | self-hosted models (vLLM, TGI) on GPUs
```

Open-source and commercial gateways exist (LiteLLM, Kong and Envoy AI gateways, cloud provider gateways); the design questions are the same.

## Requirements and estimates

"Gateway for 40 internal apps, 2M LLM calls/day, average 3k input and 400 output tokens."

```text
calls:   2M/day ~ 23/s average, ~100/s peak
tokens:  input 2M x 3,000 = 6B/day; output 2M x 400 = 0.8B/day
         -> ~70k input tokens/s and ~9k output tokens/s at average load
cost:    at example prices of $3 per 1M input and $15 per 1M output tokens
         6,000 x $3 + 800 x $15 = $18,000 + $12,000 = $30,000/day  (~$900k/month)
```

Cost, not QPS, is the scaling problem: 100 requests per second is trivial for an API gateway, but $900k a month gets executive attention. **Every design choice below is also a cost decision.** Output tokens cost several times more than input tokens and are generated sequentially, so they dominate both price and latency.

## Rate limits and quotas: count tokens, not requests

Providers enforce **requests per minute and tokens per minute** per key and model, and answer `429` when exceeded. The gateway therefore needs:

- Per-tenant **token budgets** (daily/monthly spend caps) and **TPM limits** with token buckets (module 03), charged with an estimate before the call (input tokens + `max_tokens`) and corrected with actual usage afterwards.
- A shared view of each provider key's remaining TPM so 40 apps do not collectively trip the provider limit; spread load over several keys/regions.
- **Priorities**: interactive chat before batch summarisation; batch traffic goes to provider batch APIs (cheaper, slower) or off-peak.
- `max_tokens` on every request: the cheapest output token is the one never generated.

## Routing and fallbacks

- **Route by task**: a small, cheap model for classification, extraction and routing; a large model for hard reasoning. A router (rules or a classifier) can cut cost dramatically with little quality loss, if evaluation proves it (lesson 04).
- **Fallback chain**: primary model → same model in another region/provider → a different model of similar quality → degraded answer. Fallbacks change behaviour, so prompts must be tested on every model in the chain.
- **Retries** only on retryable errors (429, 5xx, timeouts), with backoff and jitter, honouring `Retry-After`; a circuit breaker per provider stops hammering an outage (module 08).
- **Timeouts** on time to first token, not only total time: a stream that has not started after 10 s should fail over.

```js run
// Fallback chain with a per-provider circuit breaker. Deterministic scripted responses.
const script = { "primary": [429, 429, 503, 503, 503], "secondary": [200, 200, 200], "small-model": [200] };
const breaker = {};
function call(provider) { return (script[provider] || []).shift() ?? 200; }
function complete(reqId) {
  for (const p of ["primary", "secondary", "small-model"]) {
    const b = (breaker[p] ||= { fails: 0, open: false });
    if (b.open) continue;                                   // skip providers whose breaker is open
    const status = call(p);
    if (status === 200) { b.fails = 0; return `${reqId}: ${p}`; }
    if (++b.fails >= 3) b.open = true;
  }
  return `${reqId}: all providers failed`;
}
for (const r of ["r1", "r2", "r3", "r4"]) console.log(complete(r));
console.log("primary breaker open:", breaker.primary.open);
```

## Caching

| Cache | Key | Safe when | Saves |
|---|---|---|---|
| Exact response cache | hash(model, prompt version, full messages, parameters) | deterministic settings, non-personal answers | the whole call |
| Provider prompt caching | the provider caches a long, stable **prefix** (system prompt, tools, documents) | always (same output semantics) | discounted input tokens and lower time to first token |
| Semantic cache | embedding of the (normalised) user question, nearest neighbour above a similarity threshold | FAQ-like, non-personalised questions, same tenant, same model and prompt version | the whole call, for paraphrases |

**Semantic caching** is the risky one: "How do I cancel my order?" and "How do I cancel my subscription?" can be very similar in embedding space and need different answers. Use a high threshold, scope keys by tenant, locale, model and prompt version, exclude personalised or retrieval-dependent answers (or include the retrieved document versions in the key), give entries a TTL, and measure false-hit rate with sampled human or LLM review.

For **prompt-prefix caching**, put stable content first (system prompt, tool definitions, long documents) and variable content last, so the prefix stays byte-identical across calls.

## Latency maths

A streamed answer's latency has two parts:

```text
time to first token (TTFT) = network + queueing + prefill (processing all input tokens)
total time                 = TTFT + output_tokens / decode_speed (tokens per second per stream)
```

Prefill is parallel over the input and fast per token; decode is sequential, one token at a time. So **output length drives total latency**, and long inputs drive TTFT. Streaming (lesson 03) hides most of the total time from users because they start reading at TTFT.

```js run
// Latency of a streamed answer for two model choices (illustrative numbers, not vendor benchmarks).
const models = {
  large: { ttftMs: 900, tokPerSec: 50 },
  small: { ttftMs: 300, tokPerSec: 150 },
};
for (const outTokens of [100, 400, 1000]) {
  const row = Object.entries(models).map(([m, s]) => `${m}: first token ${s.ttftMs} ms, done ${(s.ttftMs + outTokens / s.tokPerSec * 1000).toFixed(0)} ms`);
  console.log(`${outTokens} output tokens -> ${row.join(" | ")}`);
}
```

Levers: shorter outputs (instructions, `max_tokens`, structured output), smaller models where quality allows, prompt caching (cuts prefill), fewer sequential calls (agents and chains multiply TTFT), parallel calls where steps are independent, and regions close to users.

**Self-hosting** (vLLM, TGI on GPUs) trades per-token prices for GPU capacity planning: throughput comes from **continuous batching** of many streams on one GPU, so latency per stream rises with load; you size by tokens per second per GPU at your target latency, and you own utilisation (idle GPUs are expensive).

## Observability and governance

Log per call: tenant, app, model, prompt version, input/output tokens, cost, TTFT, total latency, cache hit type, fallback used, guardrail actions, and a trace id. Redact or avoid storing raw prompts with personal data; set retention. Dashboards per team on spend vs budget turn cost into an owned metric.

## Exercise: token cost estimation

A RAG answer sends an 800-token system prompt, 6 chunks of 500 tokens, 600 tokens of history and a 100-token question, and generates 400 output tokens. Prices (example): $3 per 1M input tokens, $15 per 1M output tokens, and cached input at 10% of the input price. Print the cost per request without caching and with the system prompt served from the provider's prompt cache (4 decimals), and the daily cost of 500k requests for each (whole dollars).

```js exercise id=sd-llm-cost
const tokens = { system: 800, chunks: 6 * 500, history: 600, question: 100, output: 400 };
const price = { input: 3 / 1e6, output: 15 / 1e6, cachedInput: 0.3 / 1e6 };
const perDay = 500_000;
// TODO
console.log("no cache  per request $" + "0.0000", "per day $" + 0);
console.log("cached sys per request $" + "0.0000", "per day $" + 0);
```

```text expect id=sd-llm-cost
no cache  per request $0.0195 per day $9750
cached sys per request $0.0173 per day $8670
```

```js solution id=sd-llm-cost
const tokens = { system: 800, chunks: 6 * 500, history: 600, question: 100, output: 400 };
const price = { input: 3 / 1e6, output: 15 / 1e6, cachedInput: 0.3 / 1e6 };
const perDay = 500_000;
const input = tokens.system + tokens.chunks + tokens.history + tokens.question;
const plain = input * price.input + tokens.output * price.output;
const cached = (input - tokens.system) * price.input + tokens.system * price.cachedInput + tokens.output * price.output;
console.log("no cache  per request $" + plain.toFixed(4), "per day $" + (plain * perDay).toFixed(0));
console.log("cached sys per request $" + cached.toFixed(4), "per day $" + (cached * perDay).toFixed(0));
```

> 4,500 input tokens cost $0.0135 and 400 output tokens $0.0060. Caching the 800-token prefix saves only 11% here because the chunks and the output dominate; caching pays most when a long, stable prefix (tool definitions, a policy document) is reused on every call.

## Exercise: a semantic-cache hit check

Cache entries hold a question embedding, the tenant and an answer id. A query is a **hit** only if an entry of the **same tenant** has cosine similarity ≥ 0.95; otherwise it is a miss. Print `hit <entry> <similarity>` or `miss best <similarity|none>` (3 decimals) for each query.

```js exercise id=sd-semantic-cache
const cache = [
  { id: "e1", tenant: "t1", vec: [1, 0, 0] },      // "how do I reset my password"
  { id: "e2", tenant: "t1", vec: [0, 1, 0] },      // "what is the refund policy"
];
const queries = [
  { id: "q1", tenant: "t1", vec: [0.99, 0.1, 0] },
  { id: "q2", tenant: "t1", vec: [0.9, 0.4, 0] },
  { id: "q3", tenant: "t2", vec: [0.99, 0.1, 0] },
  { id: "q4", tenant: "t1", vec: [0.1, 0.98, 0.1] },
];
const THRESHOLD = 0.95;
const cos = (a, b) => { const d = a.reduce((s, x, i) => s + x * b[i], 0); return d / (Math.hypot(...a) * Math.hypot(...b)); };
function lookup(q) {
  // TODO
  return "miss best none";
}
for (const q of queries) console.log(q.id, lookup(q));
```

```text expect id=sd-semantic-cache
q1 hit e1 0.995
q2 miss best 0.914
q3 miss best none
q4 hit e2 0.990
```

```js solution id=sd-semantic-cache
const cache = [
  { id: "e1", tenant: "t1", vec: [1, 0, 0] },
  { id: "e2", tenant: "t1", vec: [0, 1, 0] },
];
const queries = [
  { id: "q1", tenant: "t1", vec: [0.99, 0.1, 0] },
  { id: "q2", tenant: "t1", vec: [0.9, 0.4, 0] },
  { id: "q3", tenant: "t2", vec: [0.99, 0.1, 0] },
  { id: "q4", tenant: "t1", vec: [0.1, 0.98, 0.1] },
];
const THRESHOLD = 0.95;
const cos = (a, b) => { const d = a.reduce((s, x, i) => s + x * b[i], 0); return d / (Math.hypot(...a) * Math.hypot(...b)); };
function lookup(q) {
  const scored = cache.filter(e => e.tenant === q.tenant).map(e => [e.id, cos(q.vec, e.vec)]).sort((a, b) => b[1] - a[1]);
  if (!scored.length) return "miss best none";
  const [id, s] = scored[0];
  return s >= THRESHOLD ? `hit ${id} ${s.toFixed(3)}` : `miss best ${s.toFixed(3)}`;
}
for (const q of queries) console.log(q.id, lookup(q));
```

> q3 is the same question as q1 from another tenant: tenant scoping turns a would-be hit into a miss, which is the point. Answers can depend on tenant data, policies or permissions.

## Interview check

**Q: Why put a gateway in front of LLM providers?**
> Central keys and auth, per-tenant token quotas and budgets, routing and fallbacks across models and providers, caching, guardrails, and uniform metering, tracing and logging. Without it every team rebuilds these, and nobody can see or cap total spend.

**Q: How do you rate limit LLM traffic?**
> By tokens as well as requests: token buckets per tenant and per provider key, charged up front with input tokens plus `max_tokens` and corrected with actual usage, with priorities so interactive traffic wins over batch, and with backoff on provider 429s using `Retry-After`.

**Q: When is a semantic cache dangerous, and how do you make it safer?**
> When similar-looking questions need different answers, or answers depend on the user, tenant or retrieved data. Use a high similarity threshold, scope keys by tenant, model and prompt version, exclude personalised and retrieval-dependent responses (or key on document versions), add TTLs and measure false hits.

**Q: Estimate the monthly cost of an assistant: 1M requests/day, 3k input and 500 output tokens, $3/$15 per million.**
> Per request 3,000 × $3/1M = $0.009 plus 500 × $15/1M = $0.0075, so $0.0165; × 1M = $16.5k per day, about $495k per 30-day month. Biggest levers: shorter outputs, smaller models for easy requests, fewer retrieved tokens, caching.

**Q: Users say the assistant feels slow. What do you look at?**
> Split TTFT from total time. TTFT: queueing, prompt size (prefill), provider region, missing prompt caching, sequential pre-calls (rewrite, retrieval, guardrails). Total: output length and model decode speed, sequential agent steps. Stream tokens to the UI, cap outputs, route easy requests to faster models and parallelise independent steps.
