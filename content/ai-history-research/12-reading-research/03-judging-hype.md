---
title: Judging hype with statistics
description: A paired bootstrap that tells you whether "model B beats model A" is real, the classic hype patterns, and the questions that cut through them.
minutes: 15
objectives:
  - Run a paired bootstrap test on per-item results
  - Recognise common hype patterns from history and today
  - Respond to a bold AI claim credibly in an interview
---

## Explain it like I'm 10

If your friend wins one game of rock-paper-scissors, that does not prove they are better at it. They might be lucky. If
they win 70 games out of 100, now you believe it. Statistics is how we tell **luck** from **real**.

The **bootstrap** is a clever trick: pretend your list of test questions is a bag, pull out questions at random (putting
each back after), and recompute the score many times. If one model is ahead in almost all of those pretend tests, the lead
is probably real.

**Hype** is when people get excited faster than the evidence. A good habit: when you hear a huge claim, ask "compared to
what, measured how, checked by whom?"

Now the full adult version.

## Paired bootstrap

Two models answered the same 200 questions. Because the questions are shared, compare them **per item** (paired), which
cancels out question difficulty.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 200
difficulty = rng.random(n)
a = (rng.random(n) > difficulty * 0.9).astype(int)          # model A
b = (rng.random(n) > difficulty * 0.85).astype(int)         # model B, slightly better
print("A accuracy", a.mean(), " B accuracy", b.mean(), " diff", round(float(b.mean() - a.mean()), 3))

diffs = b - a
boot = np.array([diffs[rng.integers(0, n, n)].mean() for _ in range(2000)])
lo, hi = np.percentile(boot, [2.5, 97.5])
print("95% CI of B - A:", round(float(lo), 3), "to", round(float(hi), 3))
print("share of resamples where B wins:", round(float((boot > 0).mean()), 3))
```

If the interval includes 0, you cannot claim B is better on this evidence. Small benchmarks often cannot separate models
that differ by a few points, which is why leaderboard gaps of one or two points are often noise.

## Hype patterns, then and now

| Pattern | Historical example | Today's version |
|---|---|---|
| Extrapolating a demo | 1958 perceptron "will walk and talk" | One impressive video taken as general capability |
| Fixed timelines | Dartmouth's "one summer"; 1960s MT "in 3 to 5 years" | "AGI by year X" with no definition |
| Benchmark = ability | Deep Blue as "machine intelligence" | Leaderboard rank as product quality |
| Ignoring cost | Expert-system upkeep | Agent demos that cost dollars per task and fail silently |
| Anthropomorphism | ELIZA effect | "The model wants / feels / knows" |
| Dismissal | "Neural nets are dead" (1970s, 1990s) | "LLMs are just autocomplete, so they can't X" without testing X |

Hype runs in both directions. Confident dismissal has as poor a record as confident promotion.

## Questions that cut through

1. Compared to **what** baseline, tuned how?
2. Measured on **which** data; could it be contaminated? Held-out?
3. How **large** is the gain against the noise floor?
4. Checked **by whom**: independent replication or the authors only?
5. At what **cost** (compute, latency, dollars per success)?
6. Does it **transfer** to my task?

## Exercise: is the gain real?

Given per-item results for two models on 20 questions, compute the paired bootstrap 95% interval of `b - a` with 2000
resamples (seeded) and print the mean difference, the interval rounded to 3, and `"real"` if the lower bound is above 0
else `"not shown"`.

```python exercise id=bootstrap
import numpy as np
rng = np.random.default_rng(1)
a = np.array([1,0,1,1,0,1,0,1,1,0,1,1,0,1,0,1,1,0,1,1])
b = np.array([1,1,1,1,0,1,0,1,1,1,1,1,0,1,0,1,1,0,1,1])
diffs = b - a
boot = np.zeros(2000)  # TODO: 2000 resampled means of diffs, indices rng.integers(0, 20, 20)
lo, hi = np.percentile(boot, [2.5, 97.5])
print(round(float(diffs.mean()), 3), round(float(lo), 3), round(float(hi), 3), "real" if lo > 0 else "not shown")
```

```python solution id=bootstrap
import numpy as np
rng = np.random.default_rng(1)
a = np.array([1,0,1,1,0,1,0,1,1,0,1,1,0,1,0,1,1,0,1,1])
b = np.array([1,1,1,1,0,1,0,1,1,1,1,1,0,1,0,1,1,0,1,1])
diffs = b - a
boot = np.array([diffs[rng.integers(0, 20, 20)].mean() for _ in range(2000)])
lo, hi = np.percentile(boot, [2.5, 97.5])
print(round(float(diffs.mean()), 3), round(float(lo), 3), round(float(hi), 3), "real" if lo > 0 else "not shown")
```

```text expect id=bootstrap
0.1 0.0 0.25 not shown
```

B fixed two questions and broke none, a 10-point gain. With only 20 items, the bootstrap lower bound sits at exactly 0
(some resamples contain neither fixed question), so the gain is **not shown** at this sample size even though B never
did worse. More items, or an exact sign test, would be needed. Deeper statistics: [testing AI statistics](/learn/testing-ai/04-statistics/04-paired-tests-and-multiple-comparisons).

## Interview check

**Q: Model B scores 2 points higher on a 100-item benchmark. Is it better?**
> Not shown. The 95% interval on a single accuracy near 80% is about plus or minus 8 points; even a paired test on shared items will rarely separate 2 points at n = 100. I would run a paired bootstrap or McNemar test and add items.

**Q: Why pair the comparison?**
> Both models see the same items, so per-item differences remove the variance due to item difficulty, giving a much tighter interval than comparing two independent accuracies.

**Q: How do you respond to "AGI in two years"?**
> Ask for a definition and a measurable milestone, point to trend evidence that does exist (for example METR time horizons) with its uncertainty, note the history of fixed-date forecasts, and say what evidence would update me.

**Q: How do you respond to "LLMs are just autocomplete"?**
> Accurate about the training objective, misleading about capability: next-token prediction at scale plus post-training yields systems that solve many held-out tasks. The useful question is which tasks they fail and why, tested directly.

**Q: What is your personal rule for hype?**
> Compared to what, measured how, checked by whom, at what cost, and does it transfer to my task. Label the answer established, strong, emerging or claim.
