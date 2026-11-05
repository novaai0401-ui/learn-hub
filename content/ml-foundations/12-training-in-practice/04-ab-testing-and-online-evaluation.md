---
title: A/B testing and online evaluation
description: "Why offline metrics are not enough: two-proportion z-tests, p-values, power and sample size, the peeking problem, guardrail metrics, and interleaving and shadow tests."
minutes: 18
objectives:
  - Run a two-proportion z-test and interpret its p-value and confidence interval
  - Compute the sample size needed for a minimum detectable effect
  - Explain peeking, multiple testing, novelty effects and guardrail metrics
---

## Explain it like I'm 10

A model that scores better in the lab might not help real people. An **A/B test** checks fairly: the old version for some users, the new for others, chosen at random, then compare.

Story: you think a new lemonade sells better. Flip a coin per customer: heads get the old recipe (A), tails the new (B). Because the coin decides, the groups are alike in every other way, so a sales gap comes from the recipe or from luck.

The **p-value** answers: "if the recipes were truly the same, how often would a gap this big appear?" Small means luck is unlikely. It is not the chance the new recipe is better.

Plan the number of customers first: to spot an effect half as big you need about four times as many. And do not keep peeking and stop when it looks good; 20 peeks turn a 5% false-alarm rate into about 25%.

Tiny example: 500 of 10,000 buy from A, 560 of 10,000 from B. That looks like a 12% gain, but the p-value is about 0.06: not yet convincing.

Words to know:

- **Control / treatment**: old and new versions.
- **Guardrail metric**: a measure that must not get worse.
- **Alpha**: the "convincing" cut-off, often 0.05.
- **Power / MDE**: chance of detecting a real effect, and the smallest effect worth detecting.
- **z-test**: the calculation comparing two rates.
- **Interleaving / canary**: cheaper or safer online comparisons.

## Offline is a proxy, online is the truth

A better offline AUC does not guarantee a better product. The offline metric may not match the business
goal, the test set may be stale, and a new model changes what users see, which changes the data
(feedback loops). So a model that wins offline is shipped to a random slice of traffic and compared with
the current model on the **business metric**: an **A/B test** (a randomized controlled experiment).

Vocabulary an interviewer expects:

| Term | Meaning |
|---|---|
| unit of randomization | usually the user, not the request, so one person does not see both arms |
| primary metric | the one decision metric, fixed **before** the test (conversion, revenue per user) |
| guardrail metrics | must not get worse: latency, error rate, unsubscribes, revenue |
| α (significance) | false-positive rate you accept, usually 0.05 |
| power (1 - β) | probability of detecting a real effect of the planned size, usually 0.8 |
| MDE | minimum detectable effect: the smallest lift worth detecting |
| p-value | P(a difference at least this big \| no real difference). **Not** P(no effect \| data) |

## The two-proportion z-test

For conversion rates p̂_A and p̂_B with n users per arm, under H₀ (no difference) the pooled rate is
p = (x_A + x_B)/(n_A + n_B) and

`z = (p̂_B - p̂_A) / sqrt(p(1-p)(1/n_A + 1/n_B))`,  two-sided p-value = `2(1 - Φ(|z|))`.

Sample size per arm for baseline p₀, effect δ:

`n ≈ (z_{1-α/2} + z_{1-β})² · (p₀(1-p₀) + p₁(1-p₁)) / δ²`

The 1/δ² is the key fact: **halving the effect you want to detect quadruples the traffic you need.**

```python run
import math
import numpy as np

def z_test(conv_a, n_a, conv_b, n_b):
    """Two-proportion z-test (pooled), two-sided."""
    pa, pb = conv_a / n_a, conv_b / n_b
    p = (conv_a + conv_b) / (n_a + n_b)
    se = math.sqrt(p * (1 - p) * (1 / n_a + 1 / n_b))
    z = (pb - pa) / se
    p_value = math.erfc(abs(z) / math.sqrt(2))            # = 2 * (1 - Phi(|z|))
    return pb - pa, z, p_value

lift, z, pv = z_test(1000, 20000, 1100, 20000)
print(f"control 5.00%, treatment 5.50%: lift {lift:.4f}  z {z:.2f}  p-value {pv:.4f}")

def n_per_arm(p0, mde, alpha=0.05, power=0.8):
    z_a, z_b = 1.959964, 0.841621                         # Phi^-1(1 - alpha/2), Phi^-1(power)
    p1 = p0 + mde
    return math.ceil((z_a + z_b) ** 2 * (p0 * (1 - p0) + p1 * (1 - p1)) / mde ** 2)
print("users per arm to detect 5.0% -> 5.5%:", n_per_arm(0.05, 0.005))
print("users per arm to detect 5.0% -> 5.1%:", n_per_arm(0.05, 0.001))

# Peeking: 1000 A/A tests (no real difference), each checked after every 1000 users per arm
rng = np.random.default_rng(0)
looks = np.arange(1000, 20001, 1000)
A = rng.binomial(1000, 0.05, size=(1000, 20)).cumsum(1)    # conversions so far, arm A, at each look
B = rng.binomial(1000, 0.05, size=(1000, 20)).cumsum(1)
p = (A + B) / (2 * looks); se = np.sqrt(p * (1 - p) * 2 / looks)
sig = np.abs((B - A) / looks / se) > 1.959964                # "significant" at each look
print(f"A/A false positive rate: one planned look {sig[:, -1].mean():.3f}, stop at first of 20 peeks {sig.any(1).mean():.3f}")
```

By hand for the first line: pooled p = 0.0525, standard error = sqrt(0.0525 · 0.9475 · 2/20000) =
0.00223, z = 0.005/0.00223 = 2.24, and p = 0.025. That is significant at α = 0.05. But the test was
**underpowered**: detecting a 0.5-point lift with 80% power needs 31,231 users per arm, and a
0.1-point lift needs 752,700. (z_{0.975} = 1.96 and z_{0.8} = 0.84, so (1.96 + 0.84)² ≈ 7.85.) An
underpowered test that happens to be significant tends to **overestimate** the effect (the "winner's
curse").

**Peeking.** If you look at the p-value after every batch and stop at the first p < 0.05, the
false-positive rate in these A/A tests rises from about 0.05 (0.041 in this simulation of 1000 tests)
to about 0.25. Fixes: fix the sample size in advance and look once, or use a method designed for
continuous monitoring (sequential tests such as group-sequential designs or always-valid p-values).

## Other traps

* **Multiple testing**: 20 metrics at α = 0.05 give about one false "win" by chance. Pick one primary
  metric, and correct for the rest (Bonferroni α/m, or Benjamini-Hochberg for false discovery rate).
* **Novelty and primacy effects**: users react to change itself. Run full weeks, and look at the
  effect over time.
* **Sample ratio mismatch (SRM)**: if a 50/50 split arrives as 50.6/49.4 on a million users, a
  chi-square test flags a bug in assignment or logging. Do not trust the result.
* **Interference**: in marketplaces and social networks, treated users affect control users. Use
  cluster or switchback (time-sliced) randomization.
* **Variance reduction**: CUPED regresses the metric on its pre-experiment value, which often cuts the
  needed sample size substantially.

## Cheaper online comparisons

* **Shadow mode**: the new model scores live traffic but its outputs are not used. It tests latency,
  errors and prediction drift, not business impact.
* **Interleaving** (ranking): mix both rankers' results in one list and see which one's items get
  clicked. It needs far fewer users than an A/B test for ranking changes.
* **Canary**: a small share of traffic first, with automated rollback on guardrails. It is a safety
  rollout, not a statistical comparison.
* **Bandits**: shift traffic towards the winner during the test. Less regret, but harder to get an
  unbiased effect estimate.

## Exercise: is it significant?

Control converts 500 of 10,000 users, treatment 560 of 10,000. Print z rounded to 2 and the two-sided
p-value rounded to 4.

```python exercise id=ztest
import math
# TODO
print(0.0, 0.0)
```

```text expect id=ztest
1.89 0.0583
```
```python solution id=ztest
import math
n = 10000
pa, pb = 500 / n, 560 / n
p = (500 + 560) / (2 * n)
se = math.sqrt(p * (1 - p) * 2 / n)
z = (pb - pa) / se
print(round(z, 2), round(math.erfc(abs(z) / math.sqrt(2)), 4))
```

Not significant at 0.05, even though the lift is 12% relative. 10,000 users per arm is too few.

## Exercise: sample size

Baseline conversion is 10%. How many users per arm are needed to detect an absolute lift of 1 point
(10% → 11%) with α = 0.05 two-sided and 80% power? Use z values 1.959964 and 0.841621 and round up.

```python exercise id=samplesize
import math
# TODO
print(0)
```

```text expect id=samplesize
14749
```
```python solution id=samplesize
import math
p0, p1 = 0.10, 0.11
n = (1.959964 + 0.841621) ** 2 * (p0 * (1 - p0) + p1 * (1 - p1)) / (p1 - p0) ** 2
print(math.ceil(n))
```

## Interview check

**Q: Your new model has better offline AUC. How do you decide whether to ship it?**
> Check that the offline gain is real (same splits, several seeds, a confidence interval) and that the metric matches the goal. Then run a shadow test for latency and errors, and then an A/B test randomized by user. Fix one primary business metric, guardrails and a sample size from a power analysis in advance. Ship if the primary metric improves significantly and no guardrail regresses.

**Q: What does a p-value of 0.03 mean?**
> If there were no real difference, a difference at least this large would appear 3% of the time. It is not the probability that the null is true, and it says nothing about the size or importance of the effect. Report the effect with a confidence interval.

**Q: How do you choose the sample size?**
> From the baseline rate, the minimum detectable effect, α and power: n ≈ (z_{α/2} + z_β)²·(p₀q₀ + p₁q₁)/δ² per arm. Halving the MDE quadruples n. Then translate n into days of traffic and run whole weeks.

**Q: A PM checks the dashboard daily and stops when it turns green. What is wrong?**
> Peeking inflates the false-positive rate: with 20 looks at α = 0.05 it is around 25%, not 5%. Fix the sample size in advance, or use sequential testing designed for repeated looks.

**Q: When can you not run a clean A/B test, and what do you do instead?**
> When there is interference between units (marketplaces, social graphs), when traffic is too small, or when the change is risky. Use cluster or switchback randomization, interleaving for rankers, shadow and canary rollouts for safety, or quasi-experimental methods such as difference-in-differences when randomization is impossible.
