---
title: Axioms, conditional probability and Bayes' rule
description: Sample spaces and the Kolmogorov axioms, conditional probability, independence, the law of total probability, Bayes' rule with the base-rate fallacy, and naive Bayes as an application.
minutes: 16
objectives:
  - Apply the axioms, total probability and Bayes' rule to word problems
  - Distinguish independence from conditional independence
  - Explain the base-rate fallacy with numbers
---

## Explain it like I'm 10

A bag has 3 red marbles and 1 blue one. The chance of pulling red is 3 out of 4. **Probability** is a number from 0
(never) to 1 (always) saying how often something happens if you repeat it many times.

**Conditional probability** means "now that I know something, what are the chances?" If someone tells you "the marble
is not blue", the chance of red becomes 1.

**Bayes' rule** is how detectives update their guess with a clue. Suppose 1 in 100 kids has a rare cold, and a test is
right 90% of the time. Your test says "sick". Are you probably sick? Picture 1000 kids: 10 are sick and 9 of them test
positive; 990 are healthy and 99 of them *also* test positive by mistake. Of the 108 positives only 9 are sick: about 8%.
The rarer the thing, the more a clue can mislead you. That is the **base-rate** lesson.

## Formal statements

* A **sample space** `Ω` (all outcomes), **events** `A ⊆ Ω`, and a probability `P` with the **Kolmogorov axioms**:
  `P(A) ≥ 0`, `P(Ω) = 1`, and `P(∪A_i) = Σ P(A_i)` for disjoint events.
  Consequences: `P(A^c) = 1 − P(A)`, `P(A ∪ B) = P(A) + P(B) − P(A ∩ B)`.
* **Conditional**: `P(A | B) = P(A ∩ B)/P(B)` for `P(B) > 0`. **Product rule**: `P(A ∩ B) = P(A|B)P(B)`.
* **Independence**: `P(A ∩ B) = P(A)P(B)`. **Conditional independence** `A ⟂ B | C`: `P(A ∩ B | C) = P(A|C)P(B|C)`. Neither implies the other.
* **Law of total probability**: `P(A) = Σ_i P(A | B_i)P(B_i)` for a partition `{B_i}`.
* **Bayes' rule**: `P(H | E) = P(E | H)P(H) / P(E)`: posterior = likelihood × prior / evidence.
  Odds form: `posterior odds = likelihood ratio × prior odds`.

## Worked example by hand

The test above: prior `P(S) = 0.01`, sensitivity `P(+|S) = 0.9`, false-positive rate `P(+|¬S) = 0.1`.
`P(+) = 0.9·0.01 + 0.1·0.99 = 0.108`. `P(S|+) = 0.009/0.108 = 0.0833`.

```python run
import numpy as np
prior, sens, fpr = 0.01, 0.9, 0.1
evidence = sens * prior + fpr * (1 - prior)
print("P(+) =", round(evidence, 4), " P(sick|+) =", round(sens * prior / evidence, 4))
# simulate a million people to check
rng = np.random.default_rng(0)
sick = rng.random(1_000_000) < prior
pos = np.where(sick, rng.random(sick.size) < sens, rng.random(sick.size) < fpr)
print("simulated P(sick|+):", round(float(sick[pos].mean()), 3))
# a second independent positive test: posterior becomes the new prior
p1 = sens * prior / evidence
p2 = sens * p1 / (sens * p1 + fpr * (1 - p1))
print("after two positives:", round(p2, 4))
# independence vs conditional independence: two coin flips X, Y and Z = X xor Y
X, Y = rng.integers(0, 2, 200_000), rng.integers(0, 2, 200_000)
Z = X ^ Y
print("P(X=1,Y=1) vs P(X=1)P(Y=1):", round(float(((X == 1) & (Y == 1)).mean()), 3), round(float((X == 1).mean() * (Y == 1).mean()), 3))
m = Z == 1
print("given Z=1, P(X=1,Y=1):", round(float(((X == 1) & (Y == 1))[m].mean()), 3), " (independent X, Y become dependent given Z)")
```

## Where it is used in ML/AI

* Classifiers estimate `P(y | x)`; generative models estimate `P(x | y)` and use Bayes to classify ([naive Bayes in AI 1](/learn/ml-foundations/08-classic-algorithms/06-naive-bayes)).
* Precision is `P(positive | predicted positive)`: base rates make it collapse on rare classes (fraud, rare disease), even with good recall.
* Language models factor sequences with the product rule: `P(w_1..w_T) = Π P(w_t | w_<t)`.
* Bayesian inference and posteriors (module 08), calibration, spam filters.

## Exercise: Bayes with a spam filter

20% of email is spam. The word "free" appears in 60% of spam and 5% of non-spam. Print `P(spam | "free")` to 4 decimals, then the posterior odds (spam : not spam) to 4 decimals.

```python exercise id=spam
p_spam, p_w_s, p_w_h = 0.2, 0.6, 0.05
# TODO
print(0)
print(0)
```

```text expect id=spam
0.7500
3.0000
```

```python solution id=spam
p_spam, p_w_s, p_w_h = 0.2, 0.6, 0.05
num = p_w_s * p_spam
post = num / (num + p_w_h * (1 - p_spam))
print(f"{post:.4f}")
print(f"{(p_w_s / p_w_h) * (p_spam / (1 - p_spam)):.4f}")
```

By hand: `0.12/(0.12 + 0.04) = 0.75`; odds `= 12 × 0.25 = 3`.

## Interview check

**Q: State Bayes' rule and name each term.**
> `P(H|E) = P(E|H)P(H)/P(E)`: posterior, likelihood, prior, evidence (the normaliser from total probability).

**Q: A test is 99% accurate and the disease affects 1 in 10,000. You test positive. Probability you are sick?**
> About `0.99·0.0001/(0.99·0.0001 + 0.01·0.9999) ≈ 0.98%`. Base rates dominate.

**Q: Does independence imply conditional independence?**
> No. Two independent coins become dependent once you condition on their XOR (explaining away). Conversely, conditionally independent symptoms are dependent marginally through the shared cause.

**Q: Why is naive Bayes "naive"?**
> It assumes features are conditionally independent given the class, so `P(x|y) = Π P(x_j|y)`; wrong but often good enough for ranking, poorly calibrated.

**Q: What is the product (chain) rule for many variables?**
> `P(x_1, …, x_n) = Π_i P(x_i | x_1, …, x_{i−1})`, the factorisation used by autoregressive language models.
