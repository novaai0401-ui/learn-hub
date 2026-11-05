---
title: Sums, products, sets and notation
description: Sigma and Pi notation, index manipulation, geometric series, sets, argmax, indicator functions and the standard symbols of ML papers.
minutes: 12
objectives:
  - Read and manipulate Σ and Π expressions and turn them into vectorised numpy
  - Use set notation, indicators and argmax correctly
  - Decode the standard symbols of ML papers
---

## Explain it like I'm 10

Maths symbols are shorthand for things you already do.

* **Σ** (a Greek capital S, "sigma") means "add up a list". Your scores in 3 games were 2, 5 and 3; `Σ` of them is 10.
* **Π** (capital P, "pi") means "multiply a list together".
* A **set** is a bag of different things with no order: `{cat, dog}`. **∈** means "is in the bag". **∩** (intersection) is
  "in both bags", **∪** (union) is "in either bag".
* **argmax** means "which one won", not "what was the winning score": if Ana scored 5 and Ben 9, the max is 9 but the argmax is Ben.
* An **indicator** `𝟙[...]` is a light switch: 1 if the sentence inside is true, 0 if false. Count how many lights are on and you have counted the true cases.

Reading a formula is like reading a recipe: each symbol is one instruction.

## Intuition

Notation is compression. `Σ_{i=1}^{n} x_i` is a for-loop that adds; `Π` is a loop that multiplies; `argmax` returns
*where* the max is, not the max. Once you read these as code, every loss function becomes a one-liner in numpy.

## Formal statements

* **Linearity of sums**: `Σ (a x_i + b y_i) = a Σ x_i + b Σ y_i`. Constants factor out: `Σ_{i=1}^n c = nc`.
* **Double sums** swap when finite: `Σ_i Σ_j a_ij = Σ_j Σ_i a_ij`, and `(Σ_i x_i)² = Σ_i Σ_j x_i x_j`.
* Closed forms: `Σ_{i=1}^n i = n(n+1)/2`; geometric `Σ_{k=0}^{n−1} r^k = (1−r^n)/(1−r)`, and for `|r| < 1` the infinite sum is `1/(1−r)`.
* **Sets**: `∈` member, `⊆` subset, `∪` union, `∩` intersection, `A \ B` difference, `|A|` size, `ℝ^n` real n-vectors, `ℝ^{m×n}` matrices.
* **Indicator** `𝟙[condition]` is 1 if true else 0. Accuracy `= (1/n) Σ 𝟙[ŷ_i = y_i]`.
* `argmax_x f(x)` is the input that maximizes `f`. Also: `:=` defines, `∝` proportional to, `~` distributed as, `E[·]` expectation, `‖x‖` norm, `x^T` transpose, `∇` gradient, `⊙` element-wise product, `≜` "equal by definition".

## Worked example by hand

Mean squared error `MSE = (1/n) Σ (y_i − ŷ_i)²` for `y = [1, 2, 3]`, `ŷ = [1, 3, 5]`: errors `0, −1, −2`, squares
`0, 1, 4`, sum 5, so MSE `= 5/3 ≈ 1.6667`. An RL agent with `γ = 0.9` and reward 1 forever has return
`Σ γ^t = 1/(1−0.9) = 10`.

```python run
import numpy as np
y, yhat = np.array([1.0, 2, 3]), np.array([1.0, 3, 5])
print("MSE:", round(float(((y - yhat) ** 2).mean()), 4))
n = 100
print("sum 1..n:", sum(range(1, n + 1)), " formula:", n * (n + 1) // 2)
gamma = 0.9
print("discounted return (500 steps):", round(sum(gamma ** t for t in range(500)), 4))
x = np.array([1.0, 2, 3])
print("(sum x)^2 vs sum_i sum_j x_i x_j:", x.sum() ** 2, np.outer(x, x).sum())
scores = np.array([0.1, 2.5, 0.7])
print("max:", scores.max(), " argmax:", int(scores.argmax()))
preds, labels = np.array([1, 0, 1, 1]), np.array([1, 1, 1, 0])
print("accuracy via indicator:", (preds == labels).mean())
A, B = {"cat", "dog", "emu"}, {"dog", "emu", "fox"}
print("A & B:", sorted(A & B), " |A | B|:", len(A | B), " Jaccard:", round(len(A & B) / len(A | B), 4))
```

## Where it is used in ML/AI

* Every loss is an average `(1/n) Σ ℓ(f(x_i), y_i)`, the empirical risk; vectorise with `.mean()`.
* Likelihood `Π p(x_i | θ)` becomes `Σ log p(x_i | θ)`.
* RL return `Σ γ^t r_t` (module 13); the geometric series bounds it by `r_max/(1−γ)`.
* Jaccard similarity over sets drives MinHash dedup of pretraining data ([data pipelines](/learn/llm-internals/09-pretraining-at-scale/01-data-pipelines-and-dedup)).

## Exercise: translate notation into numpy

Compute `L = (1/n) Σ_i 𝟙[y_i = 1] · (−log p_i)` for the data below and print it to 4 decimals.

```python exercise id=notation
import numpy as np
y = np.array([1, 0, 1, 1, 0])
p = np.array([0.9, 0.2, 0.5, 0.8, 0.4])
# TODO
print(0)
```

```text expect id=notation
0.2043
```

```python solution id=notation
import numpy as np
y = np.array([1, 0, 1, 1, 0])
p = np.array([0.9, 0.2, 0.5, 0.8, 0.4])
print(f"{((y == 1) * -np.log(p)).mean():.4f}")
```

## Interview check

**Q: What is the difference between max and argmax?**
> `max` is the largest value of the function; `argmax` is the input (index) that achieves it. A classifier predicts `argmax_k p(k|x)`.

**Q: What does `∝` mean in `p(θ|x) ∝ p(x|θ)p(θ)`?**
> Equal up to a factor that does not depend on `θ` (here `1/p(x)`), which is fixed by normalisation.

**Q: Give the sum of a geometric series and an ML use.**
> `Σ_{k≥0} r^k = 1/(1−r)` for `|r|<1`; it bounds discounted RL returns, gives the effective horizon `1/(1−γ)`, and explains the bias correction in Adam's moving averages.

**Q: Why prefer `x.mean()` over a Python loop?**
> It runs in C over contiguous memory (and in parallel on a GPU); loops are 10–100× slower and frameworks cannot fuse or differentiate them efficiently.

**Q: What is an indicator function used for?**
> Turning conditions into numbers: accuracy, 0-1 loss, masks, and counting events for empirical probabilities.
