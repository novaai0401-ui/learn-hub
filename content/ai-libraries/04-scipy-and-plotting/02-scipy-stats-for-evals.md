---
title: scipy.stats for A/B tests and model evals
description: Distributions, t-tests, chi-square, Mann-Whitney, bootstrap confidence intervals and McNemar's test for comparing two models.
minutes: 15
objectives:
  - Use frozen distributions (pdf, cdf, ppf, rvs)
  - Decide whether model B really beats model A on an eval set
  - Report a confidence interval, not just a point estimate
---

## Explain it like I'm 10

**What it is for:** telling real differences from luck.

**Analogy:** you flip a coin 10 times and get 7 heads. Is the coin unfair, or were you just lucky? Statistics
answers "how often would a fair coin do this by chance". That chance is the **p-value**. A small p-value (say below
0.05) means "luck alone rarely does this, so something real is probably going on".

A **confidence interval** is a range like "between 62% and 71%" that probably contains the true value, like saying
"the bus comes between 8:05 and 8:15" rather than "8:10". **Bootstrap** means estimating that range by re-drawing your
own data many times with replacement, like pulling marbles from a bag and putting each one back.

**Tiny example:** model A scores 70% and model B scores 72% on 200 questions. A test tells you whether those 2
points are real or noise. (On 200 questions, they are usually noise.)

## Distributions

Every distribution in `scipy.stats` has the same methods: `pdf`/`pmf`, `cdf`, `ppf` (inverse cdf), `sf` (1 - cdf),
`rvs` (random samples), and `fit`. "Freeze" one by passing parameters.

```python run
from scipy import stats
z = stats.norm(loc=0, scale=1)
print(round(z.cdf(1.96), 4), round(z.ppf(0.975), 4))
b = stats.binom(n=10, p=0.5)
print(round(b.pmf(7), 4), round(b.sf(6), 4))          # P(X=7), P(X>=7)
print(round(stats.binomtest(7, 10, 0.5).pvalue, 4))   # two-sided
```

7 heads out of 10 has a two-sided p-value of 0.34. That is nowhere near evidence of an unfair coin.

## Comparing two models on the same eval set

Both models answered the **same** questions, so the samples are **paired**. Use a paired test. McNemar's test looks
only at the questions where the models disagree.

```python run
import numpy as np
from scipy import stats

rng = np.random.default_rng(0)
n = 400
a = rng.random(n) < 0.70                   # model A correct?
b = a.copy()
flip = rng.random(n) < 0.15                # B differs on ~15% of questions
b[flip] = rng.random(flip.sum()) < 0.80
print("acc A", round(a.mean(), 4), "acc B", round(b.mean(), 4))

only_b = int((~a & b).sum()); only_a = int((a & ~b).sum())
p = stats.binomtest(only_b, only_a + only_b, 0.5).pvalue   # exact McNemar
print("disagreements", only_a, only_b, "p =", round(p, 4))

# bootstrap CI of the accuracy difference, paired: resample question indices
res = stats.bootstrap(((b.astype(float) - a.astype(float)),), np.mean,
                      n_resamples=2000, method="percentile", random_state=0)
lo, hi = res.confidence_interval
print("95% CI of B-A:", round(lo, 4), round(hi, 4))
```

If the confidence interval includes 0, you cannot claim B is better. This is the single most useful statistics idea
for LLM evals. Small eval sets give wide intervals, so "we improved by 1.5 points on 200 questions" usually means nothing.

## Other tests you should name

| Question | Test |
|---|---|
| Means of two independent groups | `ttest_ind(a, b, equal_var=False)` (Welch) |
| Means of paired measurements | `ttest_rel` |
| Distributions differ, not normal | `mannwhitneyu` (independent), `wilcoxon` (paired) |
| Conversion rate A vs B | `chi2_contingency` on the 2x2 table, or a two-proportion z-test |
| Same distribution? (drift) | `ks_2samp` |
| Rank agreement | `spearmanr`, `kendalltau` |

## Exercise: chi-square on a conversion test

Variant A converted 120 of 1000 users and variant B converted 150 of 1000. Build the 2x2 table
`[[conv, not_conv], ...]`, run `stats.chi2_contingency` (default Yates correction), and print the conversion rates,
the p-value rounded to 4 places, and whether it is significant at 0.05.

```python exercise id=chi
from scipy import stats

def ab(conv_a, n_a, conv_b, n_b):
    # TODO: return (rate_a, rate_b, p_rounded, significant)
    return None

print(ab(120, 1000, 150, 1000))
```

```text expect id=chi
(0.12, 0.15, 0.0577, False)
```

```python solution id=chi
from scipy import stats

def ab(conv_a, n_a, conv_b, n_b):
    table = [[conv_a, n_a - conv_a], [conv_b, n_b - conv_b]]
    chi2, p, dof, expected = stats.chi2_contingency(table)
    return (conv_a / n_a, conv_b / n_b, round(float(p), 4), bool(p < 0.05))

print(ab(120, 1000, 150, 1000))
```

## Exercise: McNemar on two models

Two models answered the same 10 questions (1 = correct). Write `mcnemar(a, b)` that counts the questions only A got
right and only B got right, and returns `(only_a, only_b, p)` where `p` is the exact two-sided McNemar p-value
(`stats.binomtest(only_b, only_a + only_b, 0.5)`), rounded to 4 places.

```python exercise id=mcnemar
from scipy import stats

def mcnemar(a, b):
    # TODO
    return None

a = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1]
b = [1, 1, 1, 1, 1, 1, 0, 1, 1, 1]
print("acc", sum(a) / len(a), sum(b) / len(b))
print(mcnemar(a, b))
```

```text expect id=mcnemar
acc 0.7 0.9
(1, 3, 0.625)
```

```python solution id=mcnemar
from scipy import stats

def mcnemar(a, b):
    only_a = sum(1 for x, y in zip(a, b) if x and not y)
    only_b = sum(1 for x, y in zip(a, b) if y and not x)
    p = stats.binomtest(only_b, only_a + only_b, 0.5).pvalue
    return only_a, only_b, round(float(p), 4)

a = [1, 1, 0, 1, 0, 1, 1, 0, 1, 1]
b = [1, 1, 1, 1, 1, 1, 0, 1, 1, 1]
print("acc", sum(a) / len(a), sum(b) / len(b))
print(mcnemar(a, b))
```

By hand: B is 20 points better (0.9 against 0.7), but only 4 questions disagree, 1 for A and 3 for B. Under the null
each disagreement is a fair coin, so P(3 or more of 4, or 1 or fewer) = (1 + 4 + 4 + 1) / 16 = 0.625. Twenty points
on ten questions is noise.

## Interview check

**Q: Why use a paired test to compare two models on one eval set?**
> Each question has its own difficulty, and both models see the same questions. A paired test (McNemar, paired bootstrap, `ttest_rel`) removes that shared variance, so it detects real differences with fewer questions than an unpaired test would.

**Q: What does a p-value of 0.03 mean?**
> If there were truly no difference, data at least this extreme would appear about 3% of the time. It is not the probability that the null hypothesis is true, and it says nothing about the size of the effect. Report an effect size with a confidence interval as well.

**Q: You compare 20 prompt variants and one has p = 0.04. Ship it?**
> No. With 20 comparisons, about one would hit p < 0.05 by chance. Correct for multiple comparisons (Bonferroni or Holm via `scipy.stats.false_discovery_control` for Benjamini-Hochberg), then confirm the winner on a fresh held-out set.

**Q: How many eval questions do you need?**
> It depends on the difference you want to detect. The standard error of an accuracy near 0.7 on n questions is about `sqrt(0.21/n)`, roughly 3.2 points at n=200 and 1.4 points at n=1000. Detecting a 2-point gain reliably usually needs a thousand or more paired questions.

**Q: When is bootstrap better than a formula?**
> When the statistic has no simple formula (F1, a median latency, a win rate with ties) or the assumptions behind the formula are doubtful. Resample the evaluation units, which for LLM evals means questions or conversations, not tokens.
