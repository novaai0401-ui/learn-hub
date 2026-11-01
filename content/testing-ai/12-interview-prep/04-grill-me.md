---
title: Grill me
description: "A mock round with follow-ups that keep pushing."
minutes: 20
objectives:
  - Survive chained follow-ups
---

Answer aloud before reading on.

**Round 1.** *"Your eval went from 88 to 90. Ship?"*
On how many cases? Same dataset version? Same judge? Paired CI? Any must-pass or slice regressions?
*Follow-up: n = 50.* The paired CI almost certainly includes zero; look at flips.
*Follow-up: flips are 4 to 3.* Noise. Do not claim a win. Ship only on non-inferiority grounds, if the change has another reason.

**Round 2.** *"Your judge says 95%. Users are angry."*
Judge leniency, or wrong criterion. Compare with human labels; calculate TNR; read thumbs-down traces.
*Follow-up: TNR is 0.4.* The judge misses 60% of failures. Rewrite the rubric with failure examples, correct estimates.
*Follow-up: why not just majority vote three judges?* That removes noise, not bias.

**Round 3.** *"Zero red-team breaches. Safe?"*
Bounds only: 0 of 200 gives roughly 1.5% upper bound for those attacks. Adaptive attackers differ.
*Follow-up: what would you actually rely on?* Least privilege, allow-lists, approvals, canaries, monitoring, all tested on the assumption that the model is fooled.

**Round 4.** *"The agent's tests are all green and the PR is 3,000 lines."*
Who wrote the tests? Review test diffs for tampering; mutation test; property checks; request smaller PRs.
*Follow-up: no time.* Then risk-tier: critical paths get human review; ship the rest behind a flag with monitoring.

**Round 5.** *"PSI on embeddings' first principal component is 0.4. Page someone?"*
Check pipeline first, then segments, then quality metrics. Drift without harm is a ticket, not a page.

**Round 6.** *"The healer repaired 40 tests overnight."*
Were any heals bugs? Review heals by PR; check the rejected share. A sudden spike means a UI change or a real regression.

```python run
import math
print("0/200 upper bound:", round(1 - 0.05 ** (1 / 200), 4))
print("flips 4 v 3 p:", round(min(1, 2 * sum(math.comb(7, i) for i in range(4)) / 2 ** 7), 4))
```

## Exercise: Round 1 verdict

```python exercise id=grill
# Exact McNemar two-sided p for flips (b, c), capped at 1. Print rounded to 4.
import math

def p(b, c):
    return 1.0  # TODO

print(round(p(4, 3), 4))
print(round(p(12, 3), 4))
print(round(p(6, 0), 4))
```
```python solution id=grill
import math

def p(b, c):
    n, k = b + c, min(b, c)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)

print(round(p(4, 3), 4))
print(round(p(12, 3), 4))
print(round(p(6, 0), 4))
```
```text expect id=grill
1.0
0.0352
0.0312
```

## Interview check

**Q: How do you handle a score rise with thin evidence?**
> Say it is unproven, and use flips and CIs.

**Q: A judge disagrees with users. Who wins?**
> Neither blindly. Humans label a sample, then you fix the judge or the product.

**Q: Which number do you bring to leadership?**
> A corrected estimate with an interval, a trend, and the top failure categories.

**Q: What would you do in your first 30 days?**
> Read traces, build error categories, a small golden set, one CI gate, one monitor.

**Q: Where are you least confident?**
> Be honest: for example, generalising from one company's results on AI testing, or bounds against adaptive attackers.
