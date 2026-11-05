---
title: How teams build and ship AI products (2026)
description: The standard stack and workflow, from prototype to evals to production, and a token-cost model you can use in a design interview.
minutes: 15
objectives:
  - Describe the typical 2026 AI product stack and workflow
  - Estimate monthly cost from traffic and token counts, including caching
  - Name the failure modes teams hit in production
---

## Explain it like I'm 10

Building an AI app today is a bit like opening a restaurant where you do not grow your own food. Most teams do not build
their own AI brain. They **rent** one from a big company through an **API** (a way for programs to talk to each other over
the internet) and pay per **token** (a token is a chunk of a word, about three-quarters of a word in English). Their job
is to write good instructions (**prompts**), give the model the right documents to read (**RAG**, retrieval-augmented
generation), connect tools, and test carefully that answers are good before customers see them.

**Example:** a help-desk bot answers 10,000 questions a day. Each question plus documents is 2,000 tokens in and 300 out.
At a few dollars per million tokens, that is a few hundred to a few thousand dollars a month.

Now the full adult version, **as of 5 November 2026**.

## The typical stack

| Layer | Common choices | Track |
|---|---|---|
| Model | Hosted API (OpenAI, Anthropic, Google, plus cloud resellers such as Bedrock and Vertex) or self-hosted open weights (vLLM, SGLang, llama.cpp) | [serving](/learn/llm-internals/11-quantization-and-serving/03-batching-and-pagedattention) |
| Context | RAG over a vector or hybrid index, prompt caching, context engineering | [RAG](/learn/rag/01-foundations/01-why-rag) |
| Tools | Function calling, MCP servers | [MCP](/learn/mcp/01-foundations/01-what-is-mcp) |
| Orchestration | Plain code, or LangChain/LangGraph, provider agent SDKs | [LangGraph](/learn/langgraph/01-orientation/01-why-graphs) |
| Quality | Golden sets, LLM-as-judge, regression evals in CI, tracing | [testing AI](/learn/testing-ai/01-foundations/02-the-eval-landscape) |
| Ops | Observability, cost and latency budgets, guardrails, fallbacks across providers | [agents ops](/learn/agents/11-reliability-ops/04-cost-and-latency) |

## The workflow that works

1. **Start with the task and a metric**, not the model. Collect 30 to 100 real examples with expected outcomes.
2. **Prototype with the strongest model** to learn whether the task is feasible at all.
3. **Build evals** from the examples and from failures; make them run in CI.
4. **Optimise**: prompt, retrieval, tools. Fine-tune only when prompting and RAG plateau
   ([fine-tune, prompt or RAG](/learn/fine-tuning/01-orientation/01-fine-tune-prompt-or-rag)).
5. **Step down in cost**: try smaller or cheaper models against the same evals; route easy requests to cheap models.
6. **Ship behind monitoring**: tracing, online sampling of quality, human feedback loops, a kill switch.

**Level: established practice**, described consistently in provider guides and practitioner write-ups through 2025 and
2026. The most common failure is skipping step 3 and shipping on "vibes".

## A cost model

```python run
def monthly_cost(requests_per_day, in_tokens, out_tokens, price_in, price_out, cached_fraction=0.0, cache_discount=0.9):
    # prices in dollars per million tokens; cached input is billed at (1 - cache_discount) of the input price
    daily_in = requests_per_day * in_tokens
    billed_in = daily_in * (1 - cached_fraction) + daily_in * cached_fraction * (1 - cache_discount)
    daily = billed_in / 1e6 * price_in + requests_per_day * out_tokens / 1e6 * price_out
    return round(daily * 30, 2)

# illustrative prices, not any vendor's list price
tiers = {"frontier": (5.0, 25.0), "mid": (1.0, 5.0), "small": (0.1, 0.4)}
for name, (pi, po) in tiers.items():
    print(f"{name:8} no cache: ${monthly_cost(10_000, 2_000, 300, pi, po):>9,.2f}   "
          f"80% cached: ${monthly_cost(10_000, 2_000, 300, pi, po, cached_fraction=0.8):>9,.2f}")
```

The prices are illustrative (real list prices change often; check the provider pages). The shape is what matters:
output tokens cost several times input tokens, **prompt caching** of a long fixed prefix cuts input cost sharply, and a
cheaper tier can be 10 to 50 times cheaper. Reasoning models add hidden thinking tokens billed as output, which can
multiply cost per request.

## Exercise: routing savings

Route a share of traffic to the small tier and the rest to frontier (no caching). With 10,000 requests a day, 2,000 in
and 300 out, print the monthly cost for routing 0%, 50% and 80% to small, using the same prices.

```python exercise id=routing
def cost(req, tin, tout, pi, po):
    return req * (tin * pi + tout * po) / 1e6 * 30
frontier, small = (5.0, 25.0), (0.1, 0.4)
for share in [0.0, 0.5, 0.8]:
    total = 0.0  # TODO: share of requests on small, the rest on frontier
    print(share, round(total, 2))
```

```python solution id=routing
def cost(req, tin, tout, pi, po):
    return req * (tin * pi + tout * po) / 1e6 * 30
frontier, small = (5.0, 25.0), (0.1, 0.4)
for share in [0.0, 0.5, 0.8]:
    total = cost(10_000 * share, 2_000, 300, *small) + cost(10_000 * (1 - share), 2_000, 300, *frontier)
    print(share, round(total, 2))
```

```text expect id=routing
0.0 5250.0
0.5 2673.0
0.8 1126.8
```

Check: frontier per request is 2000 x 5 + 300 x 25 = 17,500 micro-dollars, or $0.0175; times 300,000 requests a month is
$5,250.

## Production failure modes

- Quality regressions when the provider updates a model alias: pin model versions and rerun evals before switching.
- Cost blow-ups from agent loops and reasoning tokens: per-request budgets and step limits.
- Latency: time to first token, long contexts, tool round trips. Stream, cache, parallelise tool calls.
- Prompt injection through retrieved content and tools ([lethal trifecta](/learn/agents/10-safety/01-prompt-injection-and-the-lethal-trifecta)).
- Data governance: what you send to a third-party API, retention settings, regional hosting.

## Interview check

**Q: How would you start an AI feature?**
> Define the task and metric, gather real examples, prototype with the strongest model to test feasibility, build evals, then optimise prompt and retrieval, step down to cheaper models against the evals, and ship with tracing and monitoring.

**Q: What drives LLM cost?**
> Tokens: input, output (several times pricier) and hidden reasoning tokens, times traffic. Levers are prompt caching, shorter context, routing to smaller models, batching for offline work, and output limits.

**Q: When would you fine-tune?**
> When prompting and RAG plateau on a well-defined task, for consistent format or style, for latency and cost with a smaller model, or for distillation. Not to add frequently changing knowledge, which RAG handles better.

**Q: How do you protect against provider model updates?**
> Pin dated model versions, keep a regression eval suite, run it before switching, and keep a fallback provider or model behind an abstraction.

**Q: What is the most common mistake teams make?**
> Shipping without evals and tracing, so they cannot tell whether a change made things better or worse.
