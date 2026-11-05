---
title: Top 20 maths questions for ML and AI interviews
description: The twenty maths questions that come up most in ML engineer, research engineer and applied scientist interviews, each with a model answer, the likely follow-up, and a pointer to the lesson that goes deeper.
minutes: 30
objectives:
  - Answer each top-20 question crisply, then survive the follow-up
  - Know which lesson to revisit for each weak spot
  - Verify key numeric answers in code
---

## Explain it like I'm 10

An interview is like a quiz where the teacher keeps asking "why?" after every answer. The trick is to answer in three layers:
a one-sentence answer, a tiny example with real numbers, and then the "why" underneath. If you can explain it to a 10-year-old
*and* write the formula, you really know it.

## The 20 questions

**1. What is an eigenvector, and where does it appear in ML?** A direction `v` with `Av = λv`. PCA (covariance eigenvectors), PageRank (eigenvalue 1), Hessian curvature, RNN stability (spectral radius). *Follow-up:* symmetric matrices have orthonormal eigenvectors (spectral theorem). [Module 03](/learn/math-for-ai/03-matrix-structure/02-eigenvalues-and-eigenvectors)

**2. Explain SVD and its relationship to PCA.** `A = UΣV^T`; for centred `X`, `V` holds principal axes, `σ²/(n−1)` the variances; truncation is optimal (Eckart-Young). *Follow-up:* why SVD instead of eigendecomposition of `X^T X`? Squared condition number. [04/01](/learn/math-for-ai/04-decompositions-and-tensors/01-svd)

**3. Derive the normal equations; why not invert `X^T X`?** Residual orthogonal to columns: `X^T(y − Xw) = 0`. Use QR/Cholesky/lstsq; `κ(X^TX) = κ(X)²`; ridge if singular. [03/04](/learn/math-for-ai/03-matrix-structure/04-projections-and-least-squares)

**4. What is a positive-definite matrix and why do we care?** `x^TAx > 0` for `x ≠ 0`; covariances, kernels, Hessians at minima, Cholesky. [03/03](/learn/math-for-ai/03-matrix-structure/03-positive-definite-quadratic-forms)

**5. Derive backprop for a linear layer.** `dW = X^T G`, `db = ΣG`, `dX = GW^T`. *Follow-up:* softmax-CE gives `G = P − Y`. [06/01](/learn/math-for-ai/06-matrix-calculus-and-autodiff/01-matrix-calculus)

**6. Forward vs reverse mode autodiff?** JVP per input vs VJP per output; reverse for scalar losses; memory of activations; checkpointing. [06/02](/learn/math-for-ai/06-matrix-calculus-and-autodiff/02-autodiff-forward-and-reverse)

**7. Why does the gradient point uphill?** `D_u f = ∇f·u = ‖∇f‖cos θ`. [05/02](/learn/math-for-ai/05-calculus/02-partials-and-gradients)

**8. Bayes' rule with a base-rate example.** Rare disease, accurate test, posterior still small. [07/01](/learn/math-for-ai/07-probability/01-axioms-conditional-bayes)

**9. MLE vs MAP; link to losses and regularisation.** MSE = Gaussian NLL, CE = categorical NLL, L2 = Gaussian prior, L1 = Laplace prior. [08/01](/learn/math-for-ai/08-inference/01-mle-and-map)

**10. State the CLT. Why does it matter?** `X̄ ≈ N(μ, σ²/n)`; error bars, A/B tests, SGD noise. *Follow-up:* fails with infinite variance. [07/04](/learn/math-for-ai/07-probability/04-lln-and-clt)

**11. Bias-variance decomposition.** Bias² + variance + noise; derive with add-and-subtract `E f̂`. [09/01](/learn/math-for-ai/09-statistics/01-estimators-and-bias-variance)

**12. What is a p-value? A confidence interval?** `P(as extreme | H0)`, not `P(H0|data)`; CI is a procedure with 95% coverage. [09/02](/learn/math-for-ai/09-statistics/02-hypothesis-tests-and-confidence-intervals)

**13. Is the loss of a neural network convex? Does it matter?** No (symmetries, saddles); SGD still finds good minima; convex surrogates in classical ML. [10/01](/learn/math-for-ai/10-optimization/01-convexity)

**14. Why is the learning rate bounded by `2/λ_max`?** Error along eigendirection multiplied by `1 − ηλ`. [10/02](/learn/math-for-ai/10-optimization/02-gradient-descent-and-variants)

**15. Explain Adam and its bias correction; Adam vs AdamW.** EMA moments, `1 − β^t` correction, decoupled weight decay. [10/02](/learn/math-for-ai/10-optimization/02-gradient-descent-and-variants)

**16. Lagrange multipliers / KKT; support vectors.** Gradient alignment, complementary slackness ⇒ only margin points have `α > 0`. [10/04](/learn/math-for-ai/10-optimization/04-lagrange-kkt-and-constraints)

**17. Entropy, cross-entropy, KL; forward vs reverse KL.** `KL = H(p,q) − H(p) ≥ 0`; mode covering vs mode seeking. [11/01](/learn/math-for-ai/11-information-and-numerics/01-entropy-kl-mutual-information)

**18. Implement a numerically stable softmax / log-sum-exp.** Subtract the max; fused log-softmax; bf16 vs fp16. [11/02](/learn/math-for-ai/11-information-and-numerics/02-floating-point-and-log-sum-exp)

**19. Why divide attention by `√d_k`?** `Var(q·k) = d_k`; prevents softmax saturation. *Follow-up:* attention cost `O(n²d)`. [13/02](/learn/math-for-ai/13-advanced-ai-maths/02-attention-maths-and-scaling-laws)

**20. Derive the ELBO / the policy gradient (log-derivative trick).** Jensen or KL gap; `∇E[f] = E[f ∇log p]`, baseline keeps it unbiased. [12/04](/learn/math-for-ai/12-advanced-structures/04-variational-inference-and-elbo), [13/03](/learn/math-for-ai/13-advanced-ai-maths/03-reinforcement-learning-maths)

## Check the numbers yourself

```python run
import numpy as np
rng = np.random.default_rng(0)
# Q8: base rates
prior, sens, fpr = 1e-4, 0.99, 0.01
print("Q8 posterior:", round(sens * prior / (sens * prior + fpr * (1 - prior)), 4))
# Q14: GD stability threshold
H = np.diag([1.0, 10.0]); w = np.ones(2)
for eta in [0.19, 0.21]:
    v = w.copy()
    for _ in range(100): v = v - eta * H @ v
    print(f"Q14 eta={eta}: |w| after 100 steps {np.linalg.norm(v):.3e}")
# Q17: KL is not symmetric
p, q = np.array([0.9, 0.1]), np.array([0.5, 0.5])
kl = lambda a, b: float(np.sum(a * np.log(a / b)))
print("Q17 KL(p||q), KL(q||p):", round(kl(p, q), 4), round(kl(q, p), 4))
# Q19: variance of dot products
q_, k_ = rng.normal(size=(10_000, 64)), rng.normal(size=(10_000, 64))
print("Q19 var(q.k) with d=64:", round(float(np.var((q_ * k_).sum(1))), 1))
```

## Exercise: rapid self-check

Compute three classic answers: the posterior for Q8 with prior `0.001`, sensitivity `0.95`, false-positive rate `0.05` (4 decimals); the largest stable learning rate for `H = diag(0.5, 4)`; and the entropy in bits of a fair 8-sided die.

```python exercise id=top20
import math
# TODO
print(0)
print(0)
print(0)
```

```text expect id=top20
0.0187
0.5
3.0
```

```python solution id=top20
import math
prior, sens, fpr = 0.001, 0.95, 0.05
print(f"{sens * prior / (sens * prior + fpr * (1 - prior)):.4f}")
print(2 / 4)
print(math.log2(8))
```

## Interview check

**Q: In one sentence, what does the SVD give you that eigendecomposition does not?**
> A decomposition for any rectangular matrix with two orthonormal bases and non-negative singular values, plus optimal low-rank approximations.

**Q: Your training loss explodes at step 200. Which maths explains it?**
> Curvature grew so that `η > 2/λ_max` (edge of stability), or a numerical overflow (unscaled logits, fp16 range). Check gradient norms, warmup, clipping and precision.

**Q: Why is cross-entropy preferred to MSE for classification?**
> It is the categorical NLL (proper scoring rule), convex in the logits for linear models, and its gradient `p − y` does not vanish when the sigmoid/softmax saturates, unlike MSE through a sigmoid.

**Q: What is the single most useful identity in this track?**
> Probably `log p(x) = ELBO + KL` or `E[∇ log p · f] = ∇E[f]`; both underlie VAEs, diffusion, RL and RLHF.

**Q: How would you sanity-check a hand-derived gradient?**
> Central finite differences in float64 on a small random input, comparing relative error (`< 1e-6` is good), with non-trivial values to avoid symmetric cancellations.
