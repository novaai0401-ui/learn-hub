---
title: Logarithms and exponentials
description: Exponent rules, log rules, change of base, e and the natural log, log-space arithmetic, and why ML lives in log space (log-likelihood, perplexity, learning-rate grids).
minutes: 12
objectives:
  - Apply the exponent and log identities without hesitation
  - Convert between bases, bits and nats
  - Explain why ML computes in log space
---

## Explain it like I'm 10

Fold a sheet of paper in half: 2 layers. Fold again: 4. Again: 8. Each fold *multiplies* by 2. Counting
"how many times did I multiply by 2" is an **exponent**: `2^3 = 8` means "three folds".

A **logarithm** asks the question backwards: "I see 8 layers, how many folds did that take?" Answer: 3, written `log2(8) = 3`.

The magic trick: logs turn multiplying into adding. 4 layers (2 folds) times 8 layers (3 folds) is 32 layers, and 2 + 3 = 5 folds.
Computers struggle when they multiply many tiny chances together (like 0.01 × 0.01 × … a thousand times): the
number gets so small it rounds to zero. Adding the logs instead keeps everything a sensible size. That is why AI
code is full of `log`.

`e` (about 2.718) is just a special base that makes the calculus tidy; `ln` means "log with base e".

## Intuition

`b^x` is "multiply `b` by itself `x` times"; `log_b(y)` answers "what power of `b` gives `y`?". Exponentials turn
addition into multiplication; logs turn multiplication into addition. ML multiplies thousands of probabilities
(likelihoods, sequence probabilities), which underflow to 0.0 in floating point, so it adds their logs instead.

## Formal statements

| Exponent rule | Log rule |
|---|---|
| `b^x · b^y = b^(x+y)` | `log(xy) = log x + log y` |
| `(b^x)^y = b^(xy)` | `log(x^k) = k log x` |
| `b^(−x) = 1/b^x` | `log(1/x) = −log x` |
| `b^0 = 1` | `log 1 = 0` |

* Change of base: `log_b(x) = ln(x) / ln(b)`. Bits use `log2`, nats use `ln`; `1 nat = 1/ln 2 ≈ 1.4427 bits`.
* `e = lim (1 + 1/n)^n ≈ 2.71828`, with `d/dx e^x = e^x` and `d/dx ln x = 1/x`.
* Small-`x` approximations: `ln(1 + x) ≈ x`, `e^x ≈ 1 + x`. `np.log1p` and `np.expm1` compute them without rounding loss.

## Worked example by hand

A model assigns probability `0.5, 0.25, 0.125` to three tokens. Sequence probability `= 1/64`, and
`log2(1/64) = −6 = −(1 + 2 + 3)`. Average negative log-likelihood = 2 bits per token, so perplexity
`= 2^2 = 4`: the model is as unsure as a uniform choice among 4 tokens.

```python run
import math
import numpy as np
p = np.array([0.5, 0.25, 0.125])
print("product:", p.prod(), " log2 sum:", np.log2(p).sum())
nll_bits = -np.log2(p).mean()
print("bits/token:", nll_bits, " perplexity:", 2 ** nll_bits)
print("same perplexity from nats:", round(float(np.exp(-np.log(p).mean())), 4))
probs = np.full(2000, 0.01)          # 2000 tokens at p = 0.01
print("naive product:", probs.prod(), " log-sum:", round(float(np.log(probs).sum()), 2))
print("log1p(1e-17):", math.log1p(1e-17), " log(1+1e-17):", math.log(1 + 1e-17))
print("change of base log2(10):", round(math.log(10) / math.log(2), 4))
```

## Where it is used in ML/AI

* Log-likelihood and cross-entropy losses; log-probabilities summed in beam search.
* Perplexity `= exp(mean NLL)` ([perplexity and benchmarks](/learn/llm-internals/12-multimodal-and-evaluation/02-perplexity-and-benchmarks)).
* Learning rates and weight decay are searched on a log grid; scaling laws are straight lines on log-log axes (module 13).
* Softmax is `exp` then normalise; log-sum-exp (module 11) keeps it stable.

## Exercise: perplexity

Per-token probabilities `[0.9, 0.6, 0.3, 0.8]`. Print the mean NLL in nats and the perplexity, both to 4 decimals.

```python exercise id=ppl
import numpy as np
p = np.array([0.9, 0.6, 0.3, 0.8])
# TODO
print(0)
print(0)
```

```text expect id=ppl
0.5108
1.6667
```

```python solution id=ppl
import numpy as np
p = np.array([0.9, 0.6, 0.3, 0.8])
nll = -np.log(p).mean()
print(f"{nll:.4f}")
print(f"{np.exp(nll):.4f}")
```

## Exercise: doubling time

Something grows by 7% per step. Print the smallest whole number of steps to at least double (use logs, not a loop).

```python exercise id=doubling
import math
# TODO: smallest n with 1.07**n >= 2
print(0)
```

```text expect id=doubling
11
```

```python solution id=doubling
import math
print(math.ceil(math.log(2) / math.log(1.07)))
```

By hand: `ln 2 / ln 1.07 ≈ 0.6931 / 0.0677 ≈ 10.24`, so 11 steps. The rule of 72 gives `72/7 ≈ 10.3`.

## Interview check

**Q: Why do we sum log-probabilities instead of multiplying probabilities?**
> Products of many small numbers underflow to zero; sums of logs are stable, and log is monotonic so the argmax is unchanged.

**Q: What is perplexity and how does it relate to cross-entropy?**
> `PPL = exp(H)` where `H` is the mean per-token cross-entropy in nats (or `2^H` in bits): the effective branching factor.

**Q: Convert 1 nat to bits.**
> `1/ln 2 ≈ 1.4427` bits, because `log2 x = ln x / ln 2`.

**Q: Why use `log1p` and `expm1`?**
> For small `x`, `1 + x` rounds away the low-order bits; `log1p(x)` and `expm1(x)` compute `log(1+x)` and `e^x − 1` without that loss.

**Q: Why search learning rates on a log scale?**
> Their effect is multiplicative: 1e-4 to 2e-4 matters as much as 1e-2 to 2e-2, so sampling uniformly in log space spreads trials evenly across orders of magnitude.
