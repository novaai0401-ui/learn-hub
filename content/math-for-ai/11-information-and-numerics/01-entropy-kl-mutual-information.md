---
title: Entropy, cross-entropy, KL divergence and mutual information
description: Information content and entropy, cross-entropy as the training loss, KL divergence with Gibbs' inequality and its asymmetry (forward vs reverse KL), Jensen-Shannon, mutual information, and where each appears (distillation, RLHF, VAEs, InfoNCE).
minutes: 18
objectives:
  - Compute entropy, cross-entropy and KL by hand and prove KL is non-negative
  - Explain forward vs reverse KL (mode covering vs mode seeking)
  - Compute mutual information and relate it to contrastive learning
---

AI 1 introduces these in [entropy, cross-entropy, KL, MLE](/learn/ml-foundations/02-math/04-entropy-cross-entropy-kl-mle). Here: proofs, asymmetry and mutual information.

## Explain it like I'm 10

Playing "guess my animal" with yes/no questions. If I always pick "cat", you need zero questions: no surprise. If I pick
fairly among 8 animals, you need 3 questions (8 → 4 → 2 → 1). **Entropy** is the average number of yes/no questions needed:
a measure of surprise or uncertainty.

**Cross-entropy**: you plan your questions for one belief about how I choose, but I actually choose differently. You end up
needing more questions than necessary. The extra questions are the **KL divergence**: the cost of having the wrong belief.
Training a language model means making its beliefs cost as few extra questions as possible.

**Mutual information** is how many questions one thing saves you about another: knowing it is raining saves you questions about whether I carry an umbrella.

## Formal statements

* Information content `−log p(x)` (bits with `log2`, nats with `ln`). **Entropy** `H(p) = −Σ p(x) log p(x)`, `0 ≤ H ≤ log K`, maximal for uniform.
* **Cross-entropy** `H(p, q) = −Σ p log q`. **KL** `D_KL(p‖q) = Σ p log(p/q) = H(p, q) − H(p)`.
* **Gibbs' inequality** `D_KL ≥ 0`, equality iff `p = q`. Proof: `−D_KL = Σ p log(q/p) ≤ log Σ p (q/p) = log 1 = 0` by Jensen (log is concave).
* Minimising cross-entropy over `q` with `p` fixed (the data) is minimising `D_KL(p‖q)`, which is MLE.
* **Asymmetric**: forward `D_KL(p‖q)` (fit `q` to data `p`) punishes `q ≈ 0` where `p > 0`: **mode covering**, mass-spreading.
  Reverse `D_KL(q‖p)` punishes `q > 0` where `p ≈ 0`: **mode seeking**, used in variational inference.
* **Jensen-Shannon** `JS = ½KL(p‖m) + ½KL(q‖m)`, `m = (p+q)/2`: symmetric and bounded by `log 2` (the original GAN objective).
* **Joint and conditional entropy** `H(X, Y)`, `H(Y | X) = H(X, Y) − H(X)`.
  **Mutual information** `I(X; Y) = H(Y) − H(Y | X) = D_KL(p(x, y) ‖ p(x)p(y)) ≥ 0`, zero iff independent.
* Gaussians: `H(N(μ, σ²)) = ½ log(2πeσ²)`; `KL(N(μ,σ²) ‖ N(0,1)) = ½(σ² + μ² − 1 − log σ²)` (the VAE term).

## Worked example by hand

`p = (0.5, 0.25, 0.25)`: `H = 0.5·1 + 0.25·2 + 0.25·2 = 1.5` bits. With `q = (1/3, 1/3, 1/3)`: `H(p, q) = log2 3 ≈ 1.585`,
so `KL(p‖q) ≈ 0.085` bits. Reverse: `KL(q‖p) = (1/3)[log2((1/3)/0.5) + 2 log2((1/3)/0.25)] ≈ 0.0817` bits. Different.

```python run
import numpy as np
H = lambda p: -np.sum(p * np.log2(p))
CE = lambda p, q: -np.sum(p * np.log2(q))
KL = lambda p, q: np.sum(p * np.log2(p / q))
p, q = np.array([0.5, 0.25, 0.25]), np.full(3, 1 / 3)
print("H(p):", round(float(H(p)), 4), " H(p,q):", round(float(CE(p, q)), 4), " KL(p||q):", round(float(KL(p, q)), 4), " KL(q||p):", round(float(KL(q, p)), 4))
# forward vs reverse KL: fit one Gaussian to a bimodal target on a grid
x = np.linspace(-8, 8, 2001); dx = x[1] - x[0]
gauss = lambda m, s: np.exp(-(x - m) ** 2 / (2 * s * s)) / (s * np.sqrt(2 * np.pi))
target = 0.5 * gauss(-3, 0.7) + 0.5 * gauss(3, 0.7) + 1e-300
def kl(a, b): return float(np.sum(a * (np.log(a + 1e-300) - np.log(b + 1e-300))) * dx)
best_f = min(((kl(target, gauss(m, s)), m, s) for m in np.linspace(-4, 4, 33) for s in np.linspace(0.5, 4, 36)))
best_r = min(((kl(gauss(m, s), target), m, s) for m in np.linspace(-4, 4, 33) for s in np.linspace(0.5, 4, 36)))
print(f"forward KL fit: mean {best_f[1]:+.2f}, std {best_f[2]:.2f}   (covers both modes)")
print(f"reverse KL fit: mean {best_r[1]:+.2f}, std {best_r[2]:.2f}   (locks onto one mode)")
# mutual information of a joint table
P = np.array([[0.3, 0.1], [0.1, 0.5]])
px, py = P.sum(1), P.sum(0)
mi = np.sum(P * np.log2(P / np.outer(px, py)))
print("I(X;Y) bits:", round(float(mi), 4), " = H(Y) - H(Y|X):", round(float(H(py) - (H(P.ravel()) - H(px))), 4))
mu, s2 = 1.0, 0.5
print("KL(N(1,0.5)||N(0,1)) nats:", round(0.5 * (s2 + mu ** 2 - 1 - np.log(s2)), 4))
```

## Where it is used in ML/AI

* Cross-entropy is the loss of every classifier and language model; perplexity is its exponential.
* KL to a reference policy in RLHF/PPO and DPO; KL distillation from teacher to student logits (with temperature).
* The VAE loss is reconstruction + `KL(q(z|x) ‖ p(z))` (module 12). Reverse KL drives variational inference.
* InfoNCE (CLIP, SimCLR) maximises a lower bound on mutual information: `I ≥ log N − L_InfoNCE`.
* Decision trees split by information gain = mutual information between feature and label.

## Exercise: label smoothing cost

True one-hot label over 4 classes; a model predicts `q = [0.7, 0.1, 0.1, 0.1]`. With label smoothing `ε = 0.1`, the target becomes `(1−ε)·onehot + ε/4`. Print the cross-entropy in nats against the hard label and against the smoothed target, both to 4 decimals.

```python exercise id=smooth-ce
import numpy as np
q = np.array([0.7, 0.1, 0.1, 0.1])
onehot = np.array([1.0, 0, 0, 0])
# TODO
print(0)
print(0)
```

```text expect id=smooth-ce
0.3567
0.5026
```

```python solution id=smooth-ce
import numpy as np
q = np.array([0.7, 0.1, 0.1, 0.1])
onehot = np.array([1.0, 0, 0, 0])
smooth = 0.9 * onehot + 0.1 / 4
print(f"{-np.sum(onehot * np.log(q)):.4f}")
print(f"{-np.sum(smooth * np.log(q)):.4f}")
```

By hand: hard `−ln 0.7 ≈ 0.3567`; smoothed `0.925·0.3567 + 3·0.025·2.3026 ≈ 0.3299 + 0.1727 = 0.5026`.

## Interview check

**Q: Prove that KL divergence is non-negative.**
> By Jensen on the concave log: `−KL = E_p[log(q/p)] ≤ log E_p[q/p] = log Σ q = 0`, with equality iff `q = p` almost everywhere.

**Q: Why is minimising cross-entropy the same as MLE?**
> `H(p_data, q_θ) = −E_data[log q_θ(x)]`, the average NLL; and it differs from `KL(p_data‖q_θ)` only by the constant `H(p_data)`.

**Q: Forward vs reverse KL?**
> Forward `KL(p‖q)` is mode covering (q must put mass wherever p does); reverse `KL(q‖p)` is mode seeking (q avoids regions where p is small), which is why VI underestimates variance.

**Q: What is mutual information and where is it used?**
> `I(X;Y) = KL(p(x,y)‖p(x)p(y))`, the reduction in uncertainty of one variable from knowing the other; information gain in trees, InfoNCE bounds in contrastive learning, feature selection.

**Q: Why is KL used as a penalty in RLHF?**
> It keeps the fine-tuned policy close to the reference model, preventing reward hacking and collapse of language quality; the optimal KL-regularised policy is `π_ref · exp(r/β)` normalised.
