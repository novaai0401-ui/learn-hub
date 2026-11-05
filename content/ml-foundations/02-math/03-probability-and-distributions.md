---
title: Probability and distributions
description: Random variables, expectation and variance, Bernoulli, categorical, Gaussian and uniform distributions, conditional probability and Bayes' rule, with simulations.
minutes: 15
objectives:
  - Compute expectation and variance and check them by simulation
  - Use the Bernoulli, categorical and Gaussian distributions
  - Apply Bayes' rule, including the base-rate trap
---

## Explain it like I'm 10

Probability is the maths of "how likely". Models rarely say "definitely a cat"; they say "80% cat". To train and judge them you must talk about chances clearly.

A bag holds 7 red and 3 blue marbles, so the chance of red is 7 in 10. A **distribution** is the full description of the bag: every outcome and its chance.

Tiny example: a fair die. The **expectation** (long-run average) is (1+2+3+4+5+6) / 6 = 3.5. You never roll 3.5, but over many rolls the average lands there.

**Bayes' rule** updates a belief after a clue. A test for a rare illness is very accurate, but only 1 in 100 people are ill. Of 1,000 people, about 10 are ill and test positive, but about 50 healthy people also test positive by mistake. So a positive result means only about 1 chance in 6 of being ill.

Words to know:

- **Random variable**: a quantity set by chance, like a die roll.
- **Expectation**: the probability-weighted average.
- **Variance / standard deviation**: how spread out values are.
- **Bernoulli / categorical**: one yes/no flip, or one pick from several options.
- **Gaussian / uniform**: the bell curve, and "every value in a range equally likely".
- **Conditional probability**: the chance of A given B happened.
- **Prior / posterior**: belief before and after the evidence.
- **Central limit theorem**: averages of many independent random things form a bell curve.

## Random variables, expectation, variance

A random variable takes values with given probabilities. **Expectation** `E[X] = Σ x p(x)` is the
probability-weighted average. **Variance** `Var[X] = E[(X - E[X])²] = E[X²] - E[X]²` measures spread;
the standard deviation is its square root. Expectation is linear: `E[aX + bY] = aE[X] + bE[Y]`.
Variance of independent variables adds: `Var[X + Y] = Var[X] + Var[Y]`, so the mean of n samples has
variance `σ²/n`. That is why bigger mini-batches give less noisy gradients.

```python run
import numpy as np
rng = np.random.default_rng(0)
# A fair die
vals = np.arange(1, 7); p = np.full(6, 1/6)
E = (vals * p).sum(); Var = ((vals - E)**2 * p).sum()
print("exact E, Var:", round(E, 4), round(Var, 4))
s = rng.integers(1, 7, size=100_000)
print("simulated:   ", round(float(s.mean()), 2), round(float(s.var()), 2))
# Variance of a mean shrinks as 1/n
for n in [1, 10, 100]:
    means = rng.integers(1, 7, size=(5000, n)).mean(axis=1)
    print(f"var of mean of {n:>3} rolls: {means.var():.3f}  (theory {Var/n:.3f})")
```

## Distributions you need

| Distribution | Models | Parameters | Used for |
|---|---|---|---|
| **Bernoulli** | one yes/no | p | binary labels; logistic regression's output |
| **Categorical** | one of K | p₁..p_K, sum 1 | multi-class labels; softmax output; next token |
| **Binomial** | count of successes in n trials | n, p | A/B test counts |
| **Gaussian (normal)** | continuous, bell shaped | μ, σ² | noise in regression; weight init; VAEs |
| **Uniform** | equal density on [a, b] | a, b | init, random search |

The Gaussian density is `p(x) = 1/√(2πσ²) · exp(-(x-μ)²/(2σ²))`. Sums of many independent effects
tend to Gaussian (**central limit theorem**). About 68% / 95% / 99.7% of mass lies within 1 / 2 / 3 σ.

```python run
import numpy as np
rng = np.random.default_rng(0)
x = rng.normal(loc=0.0, scale=1.0, size=200_000)
for k in [1, 2, 3]:
    print(f"within {k} sigma: {np.mean(np.abs(x) < k):.3f}")
# Sampling from a categorical (this is how an LLM samples the next token)
probs = np.array([0.7, 0.2, 0.1])
draws = rng.choice(3, size=10_000, p=probs)
print("empirical:", np.round(np.bincount(draws) / len(draws), 2))
```

## Joint, conditional, Bayes

* Joint `P(A, B)`; marginal `P(A) = Σ_b P(A, b)`; conditional `P(A | B) = P(A, B) / P(B)`.
* Independent: `P(A, B) = P(A) P(B)`.
* **Bayes' rule**: `P(H | D) = P(D | H) P(H) / P(D)`. Posterior = likelihood x prior / evidence.

The classic interview trap: a test is 99% sensitive and 95% specific, the disease has 1% prevalence.
If you test positive, the chance you are sick is only about 17%, because healthy people vastly
outnumber sick ones. The same base-rate effect is why precision collapses on rare-class problems.

```python run
p_d = 0.01; sens = 0.99; spec = 0.95
p_pos = sens * p_d + (1 - spec) * (1 - p_d)
print("P(disease | positive) =", round(sens * p_d / p_pos, 4))
```

## Exercise: Bayes for spam

1% of emails contain the word "lottery" if legitimate, 40% if spam, and 20% of all email is spam.
Print `P(spam | contains "lottery")` to 4 decimals.

```python exercise id=bayes
p_spam = 0.2
p_word_given_spam = 0.4
p_word_given_ham = 0.01
# TODO
print(0.0)
```

```text expect id=bayes
0.9091
```
```python solution id=bayes
p_spam = 0.2
p_word_given_spam = 0.4
p_word_given_ham = 0.01
p_word = p_word_given_spam * p_spam + p_word_given_ham * (1 - p_spam)
print(round(p_word_given_spam * p_spam / p_word, 4))
```

## Exercise: expectation of a game

You win 10 with probability 0.1, win 1 with probability 0.3, lose 2 otherwise. Print the expected
value and the variance, each rounded to 2 decimals, on one line.

```python exercise id=ev
import numpy as np
vals = np.array([10.0, 1.0, -2.0])
p = np.array([0.1, 0.3, 0.6])
# TODO
print(0.0, 0.0)
```

```text expect id=ev
0.1 12.69
```
```python solution id=ev
import numpy as np
vals = np.array([10.0, 1.0, -2.0])
p = np.array([0.1, 0.3, 0.6])
E = float((vals * p).sum())
V = float(((vals - E) ** 2 * p).sum())
print(round(E, 2), round(V, 2))
```

## Interview check

**Q: Explain Bayes' rule with a practical example.**
> P(H|D) = P(D|H)P(H)/P(D). For a rare disease with an accurate test, a positive result still often means "probably healthy" because the prior is tiny: false positives from the large healthy population outnumber true positives. Naive Bayes classifiers and Bayesian A/B tests are direct applications.

**Q: Why does averaging over a mini-batch reduce gradient noise, and by how much?**
> The mini-batch gradient is a mean of per-example gradients; for independent samples its variance is σ²/B, so the standard deviation falls as 1/√B. Quadrupling the batch only halves the noise, which is one reason very large batches give diminishing returns.

**Q: What distribution does a classifier's output represent?**
> Binary: a Bernoulli with p = sigmoid(logit). Multi-class: a categorical with p = softmax(logits). Training by cross-entropy is maximum likelihood for those distributions.

**Q: What is the central limit theorem and why care?**
> The mean of many independent, finite-variance variables is approximately Gaussian regardless of their distribution. It justifies Gaussian noise assumptions, confidence intervals on metrics, and the normal approximation in A/B tests.

**Q: Independence vs uncorrelated?**
> Independence means the joint factorizes; uncorrelated only means zero covariance (no linear relationship). X and X² for symmetric X are uncorrelated but clearly dependent.
