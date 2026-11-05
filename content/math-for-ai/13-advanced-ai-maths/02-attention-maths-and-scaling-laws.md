---
title: Attention maths and fitting scaling laws
description: Attention as a kernel smoother, why scale by sqrt(d), softmax saturation and entropy, cost O(n^2 d), the 6ND training-FLOPs rule, power laws on log-log axes, fitting L(N, D) = E + A/N^a + B/D^b, and compute-optimal (Chinchilla) allocation.
minutes: 18
objectives:
  - Derive the variance argument for 1/sqrt(d) and attention's compute and memory costs
  - Fit a power law by linear regression in log space and with an offset
  - Derive compute-optimal N and D under C = 6ND
---

LLM internals covers attention mechanics in [queries, keys, values](/learn/llm-internals/04-attention/01-queries-keys-values) and scaling results in [scaling laws](/learn/llm-internals/09-pretraining-at-scale/03-scaling-laws-and-emergence). This lesson is the maths underneath both.

## Explain it like I'm 10

**Attention**: in a classroom, every word in a sentence asks a question ("who is doing the action?"). Every other word holds up a
sign describing itself. The asking word looks at all the signs, pays more attention to the ones that match its question, and
collects a mix of their information. Matching is a dot product; "pay more attention" is softmax.

**Scaling laws**: bigger models and more reading make the AI's mistakes go down, but each doubling helps a little less, in a very
regular way. Plot it with a special ruler (log scale) and the points fall on a straight line. That line lets you predict how good
a giant model will be before spending money to train it.

## Formal statements

* `Attn(Q, K, V) = softmax(QK^T/√d_k) V`, with `Q ∈ ℝ^{n×d_k}`, `K ∈ ℝ^{m×d_k}`, `V ∈ ℝ^{m×d_v}`. Each output row is a convex combination of value rows: a **kernel smoother** with kernel `exp(q·k/√d)` (Nadaraya-Watson).
* If `q_i, k_i` are independent with mean 0, variance 1: `Var(q·k) = d_k`. Dividing by `√d_k` restores unit variance; without it, logits grow with `d_k` and softmax saturates to one-hot (vanishing gradients, since the softmax Jacobian `diag(s) − ss^T → 0`).
* Temperature: `softmax(z/T)`; entropy falls as logit scale grows.
* Cost per layer: `QK^T` and `AV` cost `≈ 4n²d` FLOPs; projections `≈ 8nd²`; MLP `≈ 16nd²` (4× expansion). Memory for scores `O(n²)` per head unless computed in tiles (FlashAttention, online softmax).
* **Training compute** `C ≈ 6ND` FLOPs (2 forward + 4 backward per parameter per token).
* **Power law** `L = a N^{−α}` ⇔ `log L = log a − α log N`: a line on log-log axes; fit by least squares on logs. With an irreducible term `L = E + A N^{−α}` fit non-linearly (or grid over `E` then linear fit).
* **Chinchilla form** `L(N, D) = E + A/N^α + B/D^β`. Minimise subject to `6ND = C` (Lagrange, module 10): `N_opt ∝ C^{β/(α+β)}`, `D_opt ∝ C^{α/(α+β)}`. With `α ≈ β`, both scale like `√C`: roughly 20 tokens per parameter in Hoffmann et al. (2022).
* The published numbers: Hoffmann et al. fit `E = 1.69`, `A = 406.4`, `B = 410.7`, `α = 0.34`, `β = 0.28`, which gives `N_opt ∝ C^{0.46}`, `D_opt ∝ C^{0.54}` (approach 3); their other two approaches give `0.50/0.50` and `0.49/0.51`. The earlier Kaplan et al. (2020) laws were `L ∝ N^{−0.076}`, `L ∝ D^{−0.095}`, `L ∝ C_min^{−0.050}`, with `N_opt ∝ C^{0.73}`: they recommended spending most extra compute on parameters, the conclusion Chinchilla overturned (partly because Kaplan used a fixed learning-rate schedule and counted non-embedding parameters). Note how small the exponents are: halving the reducible loss needs roughly `2^{1/0.05} ≈ 10^6` times the compute.

## Worked example by hand

`d_k = 64`: unscaled logits have standard deviation 8; two keys differing by one standard deviation get softmax weight ratio `e^8 ≈ 2981` instead of `e ≈ 2.7`.

Compute-optimal with `α = β`: substitute `D = C/(6N)` into `A N^{−α} + B D^{−α}` and set the derivative in `N` to zero: `αA N^{−α−1} = αB (6/C)^α N^{α−1}`, so `N^{2α} = (A/B)(C/6)^α` and `N ∝ C^{1/2}`. A 10× compute budget means about 3.16× more parameters and 3.16× more tokens.

```python run
import numpy as np
rng = np.random.default_rng(0)
for d in [16, 64, 256]:
    q, k = rng.normal(size=(20_000, d)), rng.normal(size=(20_000, d))
    print(f"d={d:>3}: var(q.k) {np.var(np.sum(q * k, 1)):.1f}, var(q.k/sqrt d) {np.var(np.sum(q * k, 1) / np.sqrt(d)):.3f}")
def softmax(z): e = np.exp(z - z.max()); return e / e.sum()
logits = rng.normal(size=10)
for scale in [1, 8]:
    p = softmax(scale * logits)
    print(f"logit scale {scale}: max weight {p.max():.3f}, entropy {-(p * np.log(p + 1e-30)).sum():.3f} nats")
# attention as a kernel smoother: outputs are convex combinations of values
Q, K, V = rng.normal(size=(4, 8)), rng.normal(size=(6, 8)), rng.normal(size=(6, 3))
S = Q @ K.T / np.sqrt(8); A = np.exp(S - S.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
print("rows of A sum to 1:", np.allclose(A.sum(1), 1), " output inside value range:", bool(((A @ V) <= V.max(0) + 1e-12).all()))
# fit a power law with an irreducible loss
N = np.array([1e6, 3e6, 1e7, 3e7, 1e8, 3e8, 1e9])
L = 1.7 + 400 * N ** -0.34 * np.exp(rng.normal(0, 0.01, N.size))
best = None
for E in np.linspace(0, 2.0, 201):
    if (L - E).min() <= 0: continue
    slope, icpt = np.polyfit(np.log(N), np.log(L - E), 1)
    resid = np.sum((np.log(L - E) - (icpt + slope * np.log(N))) ** 2)
    if best is None or resid < best[0]: best = (resid, E, -slope, np.exp(icpt))
print(f"fitted E={best[1]:.2f}, alpha={best[2]:.3f}, A={best[3]:.0f}   (true 1.70, 0.340, 400)")
print("predicted loss at N=1e10:", round(float(best[1] + best[3] * 1e10 ** -best[2]), 4))
print("training FLOPs for a 7e9-param model on 2e12 tokens:", f"{6 * 7e9 * 2e12:.2e}")
```

## Where it is used in ML/AI

* Every transformer layer; long-context methods attack the `n²` term (FlashAttention, sparse/linear attention, sliding windows).
* QK-normalisation and logit soft-capping control logit growth (the `√d` argument in practice).
* Planning training runs: fitting small-model scaling curves and extrapolating; choosing model size vs tokens for a compute budget; inference-aware variants train smaller models on more tokens.

## Exercise: log-log fit

Fit `L = a·C^{−b}` to the points below by linear regression on logs. Print `b` and `a` rounded to 3 decimals.

```python exercise id=powerlaw
import numpy as np
C = np.array([1e18, 1e19, 1e20, 1e21])
L = np.array([4.0, 3.2, 2.56, 2.048])
# TODO
print(0)
print(0)
```

```text expect id=powerlaw
0.097
222.045
```

```python solution id=powerlaw
import numpy as np
C = np.array([1e18, 1e19, 1e20, 1e21])
L = np.array([4.0, 3.2, 2.56, 2.048])
slope, icpt = np.polyfit(np.log10(C), np.log10(L), 1)
print(f"{-slope:.3f}")
print(f"{10 ** icpt:.3f}")
```

By hand: each 10× compute multiplies loss by 0.8, so `b = −log10 0.8 ≈ 0.097`; `log10 a = log10 4 + 18 · 0.09691 ≈ 2.3464`, so `a ≈ 222.0` (the intercept is very sensitive to `b`: using the rounded 0.097 would give ≈ 222.9).

## Exercise: compute-optimal split

With `C = 6ND` and the rule of thumb `D = 20N`, print the compute-optimal parameter count and token count for `C = 1.2e23` FLOPs, in scientific notation with 2 decimals.

```python exercise id=chinchilla
import math
C = 1.2e23
# TODO: C = 6 * N * 20N
print(0)
print(0)
```

```text expect id=chinchilla
3.16e+10
6.32e+11
```

```python solution id=chinchilla
import math
C = 1.2e23
N = math.sqrt(C / 120)
print(f"{N:.2e}")
print(f"{20 * N:.2e}")
```

By hand: `N² = 1e21`, `N ≈ 3.16e10`, `D ≈ 6.32e11`.

## Interview check

**Q: Why scale attention logits by `1/√d_k`?**
> `q·k` of unit-variance components has variance `d_k`; scaling restores unit variance so the softmax stays in a regime with useful gradients instead of saturating.

**Q: What is the complexity of self-attention?**
> `O(n²d)` time and `O(n²)` memory for the score matrix per head; FlashAttention keeps the FLOPs but avoids materialising the matrix by tiling with an online softmax.

**Q: Where does `6ND` come from?**
> A forward pass costs about 2 FLOPs per parameter per token (multiply and add); backward costs about twice the forward (input and weight gradients), totalling about 6.

**Q: How do you fit a scaling law robustly?**
> Fit `E + A N^{−α}` (with the irreducible term) in log space or with Huber loss on log residuals, using a range of sizes spanning orders of magnitude, then check extrapolation on a held-out larger run.

**Q: What does Chinchilla say about allocation?**
> With comparable exponents for parameters and data, compute-optimal `N` and `D` both grow like `√C`, about 20 tokens per parameter; earlier models were undertrained for their size.
