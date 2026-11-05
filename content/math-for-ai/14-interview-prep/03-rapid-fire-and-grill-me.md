---
title: Rapid-fire drill and a grill-me mock round
description: Forty one-line maths questions with answers to drill speed, then a mock interview where each answer triggers harder follow-ups, from dot products to diffusion.
minutes: 30
objectives:
  - Answer core maths facts in under ten seconds each
  - Hold up under three levels of follow-up questions
  - Spot the traps interviewers set
---

## Explain it like I'm 10

Rapid fire is like times tables: you should know them so well you do not have to think. The grill-me round is like a friend
who keeps asking "but why?" until you reach the bottom. Practise both: speed for the basics, depth for the "why".

## Rapid fire (cover the answers, then check)

| # | Question | Answer |
|---|---|---|
| 1 | `d/dx σ(x)` | `σ(1−σ)` |
| 2 | `∇_x x^TAx` | `(A + A^T)x` |
| 3 | `det(AB)` | `det A · det B` |
| 4 | trace = ? of eigenvalues | sum |
| 5 | `(AB)^T` | `B^TA^T` |
| 6 | rank of `uv^T` | 1 (if non-zero) |
| 7 | `‖A‖_2` | largest singular value |
| 8 | `κ(A^TA)` vs `κ(A)` | squared |
| 9 | Var of Bernoulli(p) | `p(1−p)` |
| 10 | Var of sum of independents | sum of variances |
| 11 | SE of a mean | `σ/√n` |
| 12 | KL ≥ 0 because | Jensen / Gibbs |
| 13 | Entropy of uniform over K | `log K` |
| 14 | MLE of Bernoulli | `k/n` |
| 15 | Beta(α,β) + k of n successes | Beta(α+k, β+n−k) |
| 16 | L2 penalty = prior | Gaussian |
| 17 | L1 penalty = prior | Laplace |
| 18 | GD stable iff | `η < 2/λ_max` |
| 19 | Newton step | `−H⁻¹g` |
| 20 | Adam bias correction | divide by `1 − β^t` |
| 21 | Convex + local min ⇒ | global min |
| 22 | KKT slackness | `λ_i g_i = 0` |
| 23 | LSE trick | subtract max |
| 24 | fp16 max | 65504 |
| 25 | bf16 exponent bits | 8 |
| 26 | 1 nat in bits | 1.4427 |
| 27 | Perplexity | `exp(mean NLL)` |
| 28 | Training FLOPs | `≈ 6ND` |
| 29 | Attention cost | `O(n²d)` |
| 30 | Why `/√d_k` | `Var(q·k) = d_k` |
| 31 | Softmax Jacobian | `diag(s) − ss^T` |
| 32 | Reparameterisation | `z = μ + σε` |
| 33 | Score of `N(μ, σ²)` | `−(x−μ)/σ²` |
| 34 | `q(x_t|x_0)` in DDPM | `N(√ᾱ x_0, (1−ᾱ)I)` |
| 35 | Bellman operator is a | γ-contraction |
| 36 | Baseline in REINFORCE | unbiased, lower variance |
| 37 | Optimal GAN D | `p_d/(p_d + p_g)` |
| 38 | Laplacian zero eigenvalues | number of components |
| 39 | Conv output size | `⌊(n + 2p − k)/s⌋ + 1` (dilation 1) |
| 40 | Chinchilla tokens/param | about 20 |

```python run
import numpy as np
import math
checks = {
    "1 sigmoid'(0)": 0.25,
    "13 H(uniform 8) bits": math.log2(8),
    "26 nat->bits": round(1 / math.log(2), 4),
    "24 fp16 max": float(np.finfo(np.float16).max),
    "39 conv(224,k7,p3,s2)": (224 + 6 - 7) // 2 + 1,
    "28 6ND for N=1e9,D=2e10": f"{6 * 1e9 * 2e10:.1e}",
}
for k, v in checks.items():
    print(f"{k:28s} {v}")
```

## Grill-me mock round

Each block starts easy and gets harder. Answer aloud before reading.

**Q1: What is a dot product?** `Σ a_i b_i = ‖a‖‖b‖cos θ`.
> **Follow-up:** why do vector databases often use inner product after normalisation? Because then inner product equals cosine and gives the same ranking as Euclidean distance (`‖a−b‖² = 2 − 2a·b`).
> **Deeper:** why are random high-dimensional vectors nearly orthogonal? The cosine's standard deviation is about `1/√d`.

**Q2: Why does ridge regression help?**
> **Follow-up:** show it numerically: eigenvalues of `X^TX + λI` are `σ_i² + λ`, so `κ` drops and the system becomes invertible.
> **Deeper:** Bayesian reading? MAP with a Gaussian prior of variance `σ²/λ`. **Deepest:** what does gradient descent from zero do without ridge? Converges to the minimum-norm solution (implicit regularisation); early stopping acts like ridge.

**Q3: What is the variance of the mini-batch gradient?**
> `Σ_g/B` for i.i.d. samples. **Follow-up:** so why do linear learning-rate scaling rules break at large batch? Beyond the "critical batch size" the noise is no longer the bottleneck; curvature (`2/λ_max`) limits the step.

**Q4: Explain KL divergence.**
> **Follow-up:** which direction does a VAE minimise and what happens? Reverse `KL(q‖p)`, mode-seeking, under-estimated variance. **Deeper:** in RLHF the KL penalty to the reference model gives the optimal policy `π_ref exp(r/β)/Z`.

**Q5: Why does training in fp16 need loss scaling but bf16 does not?**
> fp16's 5-bit exponent underflows small gradients below ~6e-8; bf16 shares fp32's range. **Follow-up:** what still needs fp32? Accumulations, master weights, optimizer moments, softmax/normalisation reductions.

**Q6: Why is a diffusion model's loss MSE on noise?**
> **Follow-up:** relation to the score: `s = −ε/√(1−ᾱ)`. **Deeper:** why can sampling use far fewer steps than training? The probability-flow ODE is deterministic and can be integrated with large steps (DDIM, higher-order solvers, distillation).

**Q7: Policy gradient has high variance. What do you do?**
> Baselines, advantages with a learned critic, GAE (`λ` trades bias for variance), reward normalisation, larger batches, trust regions (PPO clipping). GRPO uses group-normalised rewards as a baseline without a critic.

**Traps interviewers set:** "Is a p-value the probability the null is true?" (no). "Is zero correlation independence?" (no). "Can a density exceed 1?" (yes). "Is Adam with L2 the same as AdamW?" (no). "Does a 99%-accurate test mean 99% chance of disease?" (base rates).

## Exercise: three quick computations

Print: the softmax Jacobian diagonal for `z = [0, 0]` (list), the conv output size for `n = 64, k = 5, p = 2, s = 2`, and the Laplace-smoothed probability `(k+1)/(n+2)` for 0 successes in 8 trials (4 decimals).

```python exercise id=rapid
import numpy as np
# TODO
print(0)
print(0)
print(0)
```

```text expect id=rapid
[0.25, 0.25]
32
0.1000
```

```python solution id=rapid
import numpy as np
s = np.array([0.5, 0.5])
print((s * (1 - s)).tolist())
print((64 + 4 - 5) // 2 + 1)
print(f"{1 / 10:.4f}")
```

## Interview check

**Q: Why is the softmax Jacobian singular?**
> Adding the same constant to every logit leaves softmax unchanged, so `J·1 = 0`.

**Q: What is the minimum-norm solution and who finds it?**
> `X⁺y`, the least-squares solution with the smallest `‖w‖`; gradient descent from zero converges to it for linear regression.

**Q: Give the variance of the average of `B` i.i.d. gradients.**
> `Σ/B` (standard deviation falls like `1/√B`).

**Q: What breaks if you forget bias correction in Adam?**
> Early steps use moments biased toward zero; the ratio `m/√v` is distorted (often too-large steps because `v` is tiny), which hurts stability at the start; warmup partly hides it.

**Q: Why does reverse KL under-estimate posterior variance?**
> It heavily penalises `q` placing mass where `p` is small, so `q` shrinks inside the bulk of `p` (and picks one mode).
