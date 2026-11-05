---
title: Variational inference and the ELBO
description: Latent-variable models, why the evidence is intractable, the ELBO derived via Jensen and via KL, the gap identity, mean-field VI, the reparameterisation trick, the VAE loss, and the score-function (REINFORCE) estimator compared with reparameterisation.
minutes: 18
objectives:
  - Derive the ELBO two ways and state log p(x) = ELBO + KL(q || posterior)
  - Explain the reparameterisation trick and why it lowers gradient variance
  - Write the VAE objective with its closed-form Gaussian KL
---

## Explain it like I'm 10

Some things we see (a photo of a handwritten "7") were caused by things we cannot see (the writer's style, how slanted, how thick
the pen). Those hidden causes are **latent variables**. We would love to know the exact chances of every hidden cause given the
photo, but that calculation is far too big.

**Variational inference** says: pick a simple, friendly shape of guess (like "a bell curve"), and then adjust it until it is as close as
possible to the true answer. We cannot measure "how close" directly, but we can push up a score called the **ELBO** (evidence lower bound):
pushing it up both makes our guess closer *and* makes the model explain the data better.

The **reparameterisation trick**: instead of "draw a random number from my bell curve" (which you cannot take a slope through), say
"draw a standard random number, then stretch and shift it". Now the stretching and shifting have slopes, so we can train them.

## Formal statements

* Latent-variable model `p_θ(x, z) = p_θ(x | z) p(z)`. Evidence `p_θ(x) = ∫ p_θ(x|z)p(z)dz` and posterior `p_θ(z|x)` are intractable for neural decoders.
* **ELBO via Jensen**: `log p(x) = log E_q[p(x,z)/q(z)] ≥ E_q[log p(x,z) − log q(z)] =: ELBO(q)`.
* **Gap identity**: `log p(x) = ELBO(q) + KL(q(z) ‖ p(z|x))`. Since `log p(x)` does not depend on `q`, maximising the ELBO over `q` minimises the reverse KL to the true posterior.
* Rewritten: `ELBO = E_q[log p(x|z)] − KL(q(z|x) ‖ p(z))` = reconstruction − regularisation.
* **Mean-field** VI: `q(z) = Π_j q_j(z_j)`; coordinate ascent gives `log q_j* = E_{−j}[log p(x, z)] + const`. Reverse KL makes `q` mode seeking and under-dispersed.
* **Amortised** VI (VAE): an encoder outputs `q_φ(z|x) = N(μ_φ(x), diag σ_φ²(x))`.
* **Reparameterisation**: `z = μ + σ ⊙ ε`, `ε ~ N(0, I)`, so `∇_φ E_q[f(z)] = E_ε[∇_φ f(μ + σε)]`: low variance, needs differentiable `f` and continuous `z`.
* **Score-function / REINFORCE** estimator: `∇_φ E_q[f(z)] = E_q[f(z) ∇_φ log q_φ(z)]`: works for discrete `z` and non-differentiable `f`, high variance (use baselines). Same identity as the policy gradient (module 13).
* Gaussian KL to `N(0, I)`: `½ Σ_j (σ_j² + μ_j² − 1 − log σ_j²)`.
* Related: β-VAE weights the KL; diffusion models' training objective is also an ELBO over a fixed noising chain (module 13).

## Worked example by hand

Conjugate check where everything is exact: `z ~ N(0, 1)`, `x | z ~ N(z, 1)`, observe `x = 2`. True posterior `N(1, 0.5)`,
evidence `x ~ N(0, 2)`: `log p(2) = −½ log(4π) − 1 ≈ −2.2655`. With `q = N(1, 0.5)` the ELBO equals this exactly (KL gap 0);
with `q = N(0, 1)` the ELBO is lower by `KL(N(0,1)‖N(1,0.5)) = ½(log(0.5/1) + (1 + 1)/0.5 − 1) = ½(−0.6931 + 3) ≈ 1.1534`.

```python run
import numpy as np
rng = np.random.default_rng(0)
x = 2.0
log_px = -0.5 * np.log(2 * np.pi * 2) - x ** 2 / 4
def elbo(m, s2, n=200_000):
    z = m + np.sqrt(s2) * rng.normal(size=n)                    # reparameterised samples
    log_joint = -0.5 * np.log(2 * np.pi) - z ** 2 / 2 - 0.5 * np.log(2 * np.pi) - (x - z) ** 2 / 2
    log_q = -0.5 * np.log(2 * np.pi * s2) - (z - m) ** 2 / (2 * s2)
    return float(np.mean(log_joint - log_q))
def kl_gauss(m1, v1, m2, v2):
    return 0.5 * (np.log(v2 / v1) + (v1 + (m1 - m2) ** 2) / v2 - 1)
print("log p(x):", round(float(log_px), 4))
for m, s2 in [(1.0, 0.5), (0.0, 1.0), (1.5, 0.2)]:
    e = elbo(m, s2)
    print(f"q=N({m},{s2}): ELBO {e:.4f}, log p - ELBO {log_px - e:.4f}, KL(q||post) {kl_gauss(m, s2, 1.0, 0.5):.4f}")
# gradient variance: reparameterisation vs score function for d/dm E_{z~N(m,1)}[z^2] (= 2m)
m = 1.0
eps = rng.normal(size=(2000, 50))
z = m + eps
reparam = (2 * z).mean(axis=1)                    # d/dm (m + eps)^2
score = (z ** 2 * (z - m)).mean(axis=1)           # f(z) * d/dm log N(z; m, 1)
print(f"true grad 2.0 | reparam mean {reparam.mean():.3f} sd {reparam.std():.3f} | score-function mean {score.mean():.3f} sd {score.std():.3f}")
mu, logvar = np.array([0.5, -0.2]), np.array([-0.3, 0.1])
print("VAE KL term:", round(float(0.5 * np.sum(np.exp(logvar) + mu ** 2 - 1 - logvar)), 4))
```

## Production code

```python
import torch
mu, logvar = encoder(x).chunk(2, dim=-1)
z = mu + torch.exp(0.5 * logvar) * torch.randn_like(mu)          # reparameterisation
recon = decoder(z)
kl = 0.5 * torch.sum(mu.pow(2) + logvar.exp() - 1 - logvar, dim=-1)
loss = (torch.nn.functional.binary_cross_entropy_with_logits(recon, x, reduction="none").sum(-1) + kl).mean()   # negative ELBO
```

## Where it is used in ML/AI

* VAEs and the latent space of latent-diffusion image models (the autoencoder is VAE-trained).
* Bayesian deep learning (Bayes by backprop), topic models (variational LDA), probabilistic programming (Pyro's SVI).
* Diffusion models: the DDPM loss is a reweighted ELBO (module 13). RL as inference uses the same KL algebra.

## Exercise: closed-form ELBO gap

For the model above (`x = 2`, true posterior `N(1, 0.5)`), compute `KL(q ‖ posterior)` in closed form for `q = N(0.5, 0.5)` and print `log p(x) − KL`, i.e. the ELBO, to 4 decimals.

```python exercise id=elbo-gap
import numpy as np
log_px = -0.5 * np.log(2 * np.pi * 2) - 2.0 ** 2 / 4
# TODO: KL(N(m1,v1) || N(m2,v2)) = 0.5*(log(v2/v1) + (v1 + (m1-m2)^2)/v2 - 1)
print(0)
```

```text expect id=elbo-gap
-2.5155
```

```python solution id=elbo-gap
import numpy as np
log_px = -0.5 * np.log(2 * np.pi * 2) - 2.0 ** 2 / 4
kl = 0.5 * (np.log(0.5 / 0.5) + (0.5 + 0.25) / 0.5 - 1)
print(f"{log_px - kl:.4f}")
```

By hand: `KL = ½(0 + 1.5 − 1) = 0.25`, ELBO `≈ −2.2655 − 0.25 = −2.5155`.

## Interview check

**Q: Derive the ELBO.**
> `log p(x) = log ∫ q(z) p(x,z)/q(z) dz ≥ E_q[log p(x,z) − log q(z)]` by Jensen; equivalently `log p(x) = ELBO + KL(q‖p(z|x))`.

**Q: Why does maximising the ELBO give a good approximate posterior?**
> `log p(x)` is fixed in `q`, so raising the ELBO lowers `KL(q ‖ p(z|x))` exactly.

**Q: What is the reparameterisation trick and why does it help?**
> Write `z = g_φ(ε)` with parameter-free noise so gradients pass through the sample; it uses the derivative of `f`, giving far lower variance than the score-function estimator.

**Q: When must you use the score-function estimator?**
> For discrete latents or non-differentiable objectives (e.g. RL rewards); reduce variance with baselines/control variates, or use relaxations like Gumbel-softmax.

**Q: What are the two terms of the VAE loss and what goes wrong with each?**
> Reconstruction `E_q[log p(x|z)]` and `KL(q(z|x)‖p(z))`. A too-strong KL (or powerful decoder) causes posterior collapse (latents ignored); too weak gives an irregular latent space that samples poorly.
