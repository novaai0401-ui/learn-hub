---
title: Rapid-fire drill
description: "Short answers on definitions, numbers and tools."
minutes: 12
objectives:
  - Recall definitions and numbers under time pressure
---

## Explain it like I'm 10

This lesson is a fast drill: short questions on definitions, numbers and tools, each with a one-line answer. Then there are quick calculations to practise.

It is like times-table practice before a maths test. You answer quickly over and over until the facts come without thinking, so in the interview your attention can go to the hard questions.

Tiny example: "Zero failures in 300 runs, what is the likely worst failure rate?" Quick answer: about 3 divided by 300, which is 1 percent. "What does p95 mean?" Quick answer: 95 percent of requests are faster than this.

Words to know:
- Rapid-fire: many short questions answered quickly.
- Definition: a short, exact meaning of a term.
- p95: the value that 95 percent of measurements fall under.
- Confidence interval: a range likely to contain the true value.
- Pass rate: the share of cases that succeed.
- Kappa: agreement between graders after removing chance.

| Question | Answer |
|---|---|
| Rule of three | 0 failures in n: upper bound about 3/n |
| Wald's flaw | Zero width at 0% and 100% |
| Halve margin | 4x data |
| Kappa of an always-pass judge | 0 |
| Rogan-Gladen needs | TPR + TNR > 1 |
| McNemar uses | Only flipped pairs |
| 20 tests at 5% | About 64% chance of a false hit |
| PSI over 0.25 | Significant shift (convention) |
| KS statistic | Max CDF gap |
| Concept drift | P(y\|x) changes |
| MFT, INV, DIR | CheckList's three test kinds |
| Metamorphic origin | Chen, 1998 |
| ML Test Score areas | Data, model, infra, monitoring |
| Four-fifths | Selection ratio below 0.8 flags |
| LLM01:2025 | Prompt Injection |
| LLM06:2025 | Excessive Agency |
| LLM10:2025 | Unbounded Consumption |
| Faithfulness | Supported claims / total claims |
| Playwright agents | Planner, generator, healer |
| Inspect parts | Dataset, solver, scorer |
| Braintrust CLI | `bt eval` |
| DeepEval CLI | `deepeval test run` |
| promptfoo red team | `redteam run` |
| ACH | Meta's LLM mutation system |
| Equivalent mutant | Unkillable, same behaviour |

```python run
import random

CARDS = [("Rule of three, n=100", "3%"), ("Kappa of always-pass", "0"), ("Halve margin", "4x")]
rng = random.Random(1)
rng.shuffle(CARDS)
for q, a in CARDS:
    print(q, "->", a)
```

## Exercise: quick calcs

```python exercise id=rapid
# Print 1 - 0.95**20 rounded to 3, and a McNemar exact two-sided p for flips 5 vs 0, rounded to 4.
import math
print(0)  # TODO
```
```python solution id=rapid
import math
print(round(1 - 0.95 ** 20, 3))
print(round(2 * math.comb(5, 0) / 2 ** 5, 4))
```
```text expect id=rapid
0.642
0.0625
```

So 5 to 0 is not significant at 5%, which surprises people: you need at least 6 flips, all one way.

## Interview check

**Q: 5 of 5 flips favour B. Significant?**
> No: p = 0.0625, two-sided.

**Q: Wilson or Wald?**
> Wilson.

**Q: PSI's bin source?**
> Baseline quantiles.

**Q: Hard check example?**
> Canary leak.

**Q: Bias correction's weak spot?**
> Few labelled failures make TNR noisy.

