---
title: Shadow and canary for models
description: "Shadow traffic, canary with automated rollback, A/B tests for models, and what makes LLM rollout different."
minutes: 12
objectives:
  - Compare shadow, canary and A/B
  - Implement a canary decision
  - Identify shadow's side-effect traps
---

## Explain it like I'm 10

These are safe ways to release a new model. In shadow mode, the new model answers real requests in secret, but users only see the old answer. In a canary, a small share of users get the new model, and it is rolled back automatically if things go wrong. A/B tests compare the two fairly.

It is like trying a new cook. First they cook alongside the old cook, but only the old cook's food is served, so you compare. Then they serve one table in twenty. If that table complains, the old cook takes over at once.

Tiny example: in shadow mode the models disagree on 12 out of 100 requests, so you study those 12. In the canary, user 42 always gets the same model each visit, even as the share grows from 5 to 20 percent.

Words to know:
- Shadow traffic: copying real requests to a new model without showing its answers.
- Canary: releasing to a small share of users first.
- Rollback: switching back to the old version.
- A/B test: randomly splitting users to compare two versions.
- Sticky assignment: a user keeps getting the same version.
- Ramp: gradually increasing the share of users on the new version.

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

## Exercise: sticky, ramp-safe assignment

```python exercise id=sticky
# bucket: sha256 of the user id, as an int, mod 100. in_canary: bucket < pct.
# A hash keeps a user in one arm across requests, and raising pct only adds users.
import hashlib

def bucket(user):
    return 0  # TODO

def in_canary(user, pct):
    return False  # TODO

users = [f"u{i}" for i in range(2000)]
print(all(in_canary(u, 10) == in_canary(u, 10) for u in users))
print(all(in_canary(u, 50) for u in users if in_canary(u, 10)))
print(0.07 < sum(in_canary(u, 10) for u in users) / len(users) < 0.13)
```
```python solution id=sticky
import hashlib

def bucket(user):
    return int(hashlib.sha256(user.encode()).hexdigest(), 16) % 100

def in_canary(user, pct):
    return bucket(user) < pct

users = [f"u{i}" for i in range(2000)]
print(all(in_canary(u, 10) == in_canary(u, 10) for u in users))
print(all(in_canary(u, 50) for u in users if in_canary(u, 10)))
print(0.07 < sum(in_canary(u, 10) for u in users) / len(users) < 0.13)
```
```text expect id=sticky
True
True
True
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

