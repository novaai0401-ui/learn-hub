---
title: Shadow and canary for models
description: "Shadow traffic, canary with automated rollback, A/B tests for models, and what makes LLM rollout different."
minutes: 12
objectives:
  - Compare shadow, canary and A/B
  - Implement a canary decision
  - Identify shadow's side-effect traps
---

| Pattern | Users see new? | Answers | Risk |
|---|---|---|---|
| Offline | No | Quality on the set | None |
| Shadow | No, it runs alongside | Quality and latency on real traffic | Cost; side effects |
| Canary | A small share | Real outcomes at low exposure | Limited harm |
| A/B | Split | Causal effect on business metrics | Slow, needs samples |
| Feature flag | Controlled | Instant rollback | Ops discipline |

**Shadow traps:** an agent in shadow must not send email or issue refunds. Stub write tools, or run read-only. Costs double. It cannot see user reaction, as nobody sees the output.

**LLM-specific:** the new thing may be a prompt, model, retriever or tool, so version the bundle together. Stick users to one version within a conversation, or you measure a mix and may confuse them. Provider capacity counts too.

```python run
def canary(steps, baseline, max_drop=0.02, max_lat=1.2):
    for pct, quality, lat, n in steps:
        if n < 200:
            print(pct, "hold: not enough traffic")
            continue
        if quality < baseline["q"] - max_drop or lat > baseline["lat"] * max_lat:
            print(pct, "ROLLBACK")
            return "rolled back"
        print(pct, "promote")
    return "full rollout"

base = {"q": 0.90, "lat": 2.0}
print(canary([(1, 0.91, 2.1, 300), (10, 0.89, 2.2, 800), (50, 0.90, 2.2, 5000)], base))
print(canary([(1, 0.91, 2.1, 100), (1, 0.90, 2.1, 400), (10, 0.85, 2.2, 900)], base))
```

## Compare shadow outputs

Text rarely matches exactly, so measure agreement of structured parts (intent, tool, cited doc), and send disagreements to a judge or human.

## Exercise: shadow disagreement

```python exercise id=shadow
# pairs: (prod_tool, shadow_tool, shadow_side_effect). Return (agreement rate rounded to 4,
# count of shadow side effects). Any side effect must fail the rollout, so also return
# "blocked" if the count > 0, else "ok".
pairs = [("search", "search", False), ("refund", "search", False),
         ("email", "email", True), ("search", "search", False)]

def analyse(pairs):
    return 0.0, 0, ""  # TODO

print(analyse(pairs))
```
```python solution id=shadow
pairs = [("search", "search", False), ("refund", "search", False),
         ("email", "email", True), ("search", "search", False)]

def analyse(pairs):
    agree = sum(a == b for a, b, _ in pairs) / len(pairs)
    fx = sum(s for _, _, s in pairs)
    return round(agree, 4), fx, "blocked" if fx else "ok"

print(analyse(pairs))
```
```text expect id=shadow
(0.75, 1, 'blocked')
```

## Interview check

**Q: Shadow versus canary?**
> Shadow runs the new version with outputs hidden, safe but blind to user reaction. Canary exposes a small share for real outcomes.

**Q: What is the danger of shadowing an agent?**
> Real side effects, as it may act twice. Stub writes or run with read-only tools.

**Q: Which metrics decide a canary?**
> Guardrail metrics: error rate, latency, cost, refusal rate, sampled quality, escalations, with automatic rollback.

**Q: How do you A/B test a model?**
> Randomise by user, keep assignment sticky, set a primary metric and n in advance, watch guardrails, avoid peeking.

**Q: Rollback for a prompt?**
> Serve prompts by version from a registry or flag so it needs no deploy, and test the rollback path.

