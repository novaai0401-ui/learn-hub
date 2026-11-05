---
title: Model selection and open vs closed
description: A decision procedure for picking a model, the real trade-offs between hosted closed models and self-hosted open weights, and a break-even calculation.
minutes: 14
objectives:
  - Choose a model with a weighted, eval-driven decision matrix
  - Compute the break-even point between API and self-hosting
  - Argue open vs closed with evidence, not ideology
---

## Explain it like I'm 10

Choosing an AI model is like choosing a car. The fastest sports car is not always best: you think about price, how many
people it carries, how much fuel it uses, and whether you can fix it yourself. **Closed** models are like taxis: very good,
no maintenance, you pay every trip, and you cannot open the bonnet. **Open-weight** models are like buying your own car:
more work and a big upfront cost, but cheap per trip if you drive a lot, and you control everything.

**Example:** if you only need a few trips a week, a taxi is cheaper. If you drive all day every day, owning wins. The
number of trips where they cost the same is the **break-even point**.

Now the full adult version, **as of 5 November 2026**.

## A selection procedure

1. Hard constraints first: data residency, privacy, licence, on-device or air-gapped needs, latency limits.
2. Shortlist 3 to 5 models from current public evaluations (provider cards, independent leaderboards), treated as
   **claims** for your task.
3. Run **your** eval set on each. Measure quality, latency (p50 and p95), and cost per successful task, not per token.
4. Score with weights that match the product.

```python run
models = {   # illustrative scores from your own eval, 0..1, and costs in $ per 1k tasks
    "closed-frontier": {"quality": 0.92, "latency": 0.6, "cost": 22.0, "control": 0.3},
    "closed-mid":      {"quality": 0.86, "latency": 0.8, "cost": 4.0,  "control": 0.3},
    "open-large-moe":  {"quality": 0.84, "latency": 0.7, "cost": 3.0,  "control": 1.0},
    "open-small":      {"quality": 0.74, "latency": 0.95, "cost": 0.5, "control": 1.0},
}
weights = {"quality": 0.5, "latency": 0.15, "cost": 0.2, "control": 0.15}
max_cost = max(m["cost"] for m in models.values())
def score(m):
    cost_score = 1 - m["cost"] / max_cost
    return (weights["quality"] * m["quality"] + weights["latency"] * m["latency"]
            + weights["cost"] * cost_score + weights["control"] * m["control"])
for name, m in sorted(models.items(), key=lambda kv: -score(kv[1])):
    print(f"{name:16} {score(m):.3f}")
```

Change the weights (for example quality 0.8) and the winner changes. The point to make in an interview: the decision
depends on the product's weights and on your own eval, not on a leaderboard.

## Open vs closed: the evidence

| Factor | Closed (API) | Open weights (self-hosted or third-party hosted) |
|---|---|---|
| Peak capability | Usually leads at the frontier; the Stanford AI Index 2026 (published April 2026, technical performance chapter) puts the top closed model 3.3 points ahead of the top open model on the Arena leaderboard as of March 2026, up from 0.5 points in August 2024: the gap briefly almost closed in 2024 and reopened in 2025 | Close behind; leads in some niches |
| Cost | Pay per token, no fixed cost | GPU fixed cost; cheap at high, steady utilisation; also available from hosted inference providers |
| Control | Model can change or be retired; limited tuning | Pin versions forever, fine-tune fully, inspect internals |
| Data | Sent to provider (enterprise terms, regional options) | Stays in your infrastructure |
| Ops burden | Minimal | Serving, scaling, security patches, evals of each upgrade |
| Safety | Provider safeguards and monitoring | You own safeguards; safety tuning can be fine-tuned away |

Many teams use both: closed for the hardest requests, open for high-volume simple ones or sensitive data.

## Exercise: break-even

Self-hosting costs a fixed `gpu_month` dollars and can serve up to `capacity` million tokens a month. The API costs
`api_price` dollars per million tokens. Print the break-even volume (millions of tokens a month) `gpu_month / api_price`,
and whether it fits within capacity, for (gpu 8000, api 2.0, cap 6000) and (gpu 8000, api 0.5, cap 6000).

```python exercise id=breakeven
for gpu_month, api_price, capacity in [(8000, 2.0, 6000), (8000, 0.5, 6000)]:
    breakeven = 0.0  # TODO
    print(breakeven, "self-host can win" if breakeven <= capacity else "API always cheaper at this capacity")
```

```python solution id=breakeven
for gpu_month, api_price, capacity in [(8000, 2.0, 6000), (8000, 0.5, 6000)]:
    breakeven = gpu_month / api_price
    print(breakeven, "self-host can win" if breakeven <= capacity else "API always cheaper at this capacity")
```

```text expect id=breakeven
4000.0 self-host can win
16000.0 API always cheaper at this capacity
```

With cheap API prices, self-hosting only pays off at very high, steady volume, which is why control and data reasons,
not cost, often decide it. Real calculations also include engineers' time, idle capacity and redundancy.

## Interview check

**Q: How do you pick a model?**
> Apply hard constraints, shortlist from public evals treated as claims, run my own eval for quality, latency and cost per successful task, then weight by product needs. Re-run when new models ship.

**Q: When does self-hosting open weights make sense?**
> High, steady volume that keeps GPUs busy, strict data or residency needs, need to pin or deeply fine-tune a model, offline or on-device use. Otherwise APIs are usually cheaper once ops cost is counted.

**Q: Is the open-closed gap closing?**
> It nearly closed in 2024 (0.5 points in August 2024) and reopened to about 3.3 points by March 2026 per the 2026 AI Index (Arena leaderboard); six of the top ten Arena models were closed. The frontier still tends to be closed. The gap varies by task, so test on yours.

**Q: What does "open weights" not give you?**
> Usually not the training data or full training code, and often not an OSI-approved licence. You can run and fine-tune but not fully reproduce it.

**Q: What is the risk of depending on one closed provider?**
> Model changes or deprecations, price changes, outages and policy shifts. Mitigate with an abstraction layer, pinned versions, evals and a tested fallback.
