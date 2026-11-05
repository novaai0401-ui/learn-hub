---
title: Score functions, Langevin dynamics and the SDE view of diffusion
description: The score (gradient of log density), Langevin sampling, denoising score matching and Tweedie's formula, the forward noising process and its closed form, the DDPM epsilon-prediction loss, and the forward/reverse SDE and probability-flow ODE intuition.
minutes: 19
objectives:
  - Define the score and sample with Langevin dynamics
  - Derive the closed-form forward diffusion q(x_t | x_0) and the epsilon-prediction loss
  - Explain the reverse SDE and why predicting noise equals estimating the score
---

## Explain it like I'm 10

Take a sharp photo and sprinkle a little static on it, then a little more, many times, until it is pure TV snow. That is easy.
A **diffusion model** learns to run the film backwards: starting from snow, remove a bit of static at a time until a clear picture appears.

How does it know which way is "less noisy"? It learns, at every spot, an arrow pointing toward "more likely, more picture-like".
That arrow is the **score**. Following the arrows, with a little random jiggle each step so you do not all pile into one spot, is
**Langevin dynamics**. Picture a ball rolling uphill toward likely places while being shaken gently.

Tiny example: if pictures are just numbers and the likely ones are near 0 (a bell curve), the arrow at position 3 points back toward 0 with strength 3.

## Formal statements

* **Score** `s(x) = ∇_x log p(x)`; it does not need the normaliser. For `N(μ, σ²I)`: `s(x) = −(x − μ)/σ²`.
* **Langevin dynamics**: `x_{k+1} = x_k + (η/2) s(x_k) + √η z_k`, `z ~ N(0, I)`; as `η → 0` and `k → ∞` samples follow `p`.
* **Denoising score matching**: perturb `x̃ = x + σε`; the minimiser of `E‖s_θ(x̃) + ε/σ‖²` is the score of the noisy density.
  **Tweedie**: `E[x | x̃] = x̃ + σ² ∇ log p_σ(x̃)`. Denoising and score estimation are the same problem.
* **Forward (DDPM) process**: `q(x_t | x_{t−1}) = N(√(1−β_t) x_{t−1}, β_t I)`. With `α_t = 1 − β_t`, `ᾱ_t = Π_{s≤t} α_s`:
  `q(x_t | x_0) = N(√ᾱ_t x_0, (1 − ᾱ_t) I)`, i.e. `x_t = √ᾱ_t x_0 + √(1−ᾱ_t) ε` (sampled in one shot, any `t`).
* **Training loss** (simplified ELBO): `E_{t, x_0, ε} ‖ε − ε_θ(x_t, t)‖²`. The score is `s_θ(x_t, t) = −ε_θ(x_t, t)/√(1−ᾱ_t)`.
* **SDE view** (Song et al.): forward `dx = f(x,t)dt + g(t)dW`, where `f` is the drift (deterministic push), `g(t)` the noise scale and `dW` an increment of a Wiener process (Brownian motion: independent Gaussian kicks with variance `dt`); reverse-time `dx = [f − g² ∇_x log p_t(x)]dt + g dW̄`, run from `t = T` down to 0 (`dt < 0`, `W̄` a backward-time Brownian motion); the
  **probability-flow ODE** `dx = [f − ½g²∇ log p_t]dt` has the same marginals and is deterministic (DDIM-style fast sampling).
* Classifier-free guidance mixes conditional and unconditional predictions: `ε̃ = (1 + w)ε_θ(x, c) − w ε_θ(x)`. Flow matching / rectified flow learn a velocity field along straight noise-to-data paths.

## Worked example by hand

`ᾱ_t = 0.36`: `x_t = 0.6 x_0 + 0.8 ε`. With `x_0 = 2`, `ε = −0.5`: `x_t = 1.2 − 0.4 = 0.8`. If the network predicts `ε̂ = −0.5` exactly,
`x̂_0 = (x_t − 0.8 ε̂)/0.6 = (0.8 + 0.4)/0.6 = 2` ✓, and the score estimate is `0.5/0.8 = 0.625`.

```python run
import numpy as np
rng = np.random.default_rng(0)
# Langevin sampling from a 1-D mixture using its exact score
w, m, s = np.array([0.3, 0.7]), np.array([-2.0, 2.0]), 0.5
def score(x, sig=0.0):              # exact score of the mixture blurred by N(0, sig^2) noise
    v = s * s + sig * sig
    comp = w * np.exp(-(x[:, None] - m) ** 2 / (2 * v))
    resp = comp / comp.sum(1, keepdims=True)
    return (resp * (-(x[:, None] - m) / v)).sum(1)
def langevin(x, levels, steps=100, base=0.02):
    for sig in levels:
        eta = base * (s * s + sig * sig) / (s * s)          # step size scaled with the noise level
        for _ in range(steps):
            x = x + eta / 2 * score(x, sig) + np.sqrt(eta) * rng.normal(size=x.size)
    return x
x0 = rng.normal(0, 3, 2000)
x = langevin(x0.copy(), [0.0], steps=400)
print("plain Langevin, fraction near +2 (target 0.7):", round(float((x > 0).mean()), 2), " (stuck: each chain stays in its starting mode)")
x = langevin(x0.copy(), [4.0, 2.0, 1.0, 0.5, 0.0])
print("annealed Langevin, fraction near +2 (target 0.7):", round(float((x > 0).mean()), 2), " mean:", round(float(x.mean()), 2), "(target", round(float(w @ m), 2), ")")
# forward diffusion closed form vs step-by-step
betas = np.linspace(1e-4, 0.02, 1000); abar = np.cumprod(1 - betas)
x0, t = 2.0, 500
xs = np.full(5000, x0)
for b in betas[:t]:
    xs = np.sqrt(1 - b) * xs + np.sqrt(b) * rng.normal(size=xs.size)
print(f"step-by-step  mean {xs.mean():.3f}, var {xs.var():.3f}")
print(f"closed form   mean {np.sqrt(abar[t - 1]) * x0:.3f}, var {1 - abar[t - 1]:.3f}")
print("abar at t=1000:", f"{abar[-1]:.2e}", "(almost pure noise)")
# denoising = score: for Gaussian data N(0,1) noised with sigma, Tweedie gives E[x|xt] = xt/(1+sigma^2)
sigma = 0.8
x_clean = rng.normal(size=50_000); x_noisy = x_clean + sigma * rng.normal(size=x_clean.size)
slope = np.polyfit(x_noisy, x_clean, 1)[0]
print("regression slope E[x|x~]:", round(float(slope), 3), " Tweedie:", round(1 / (1 + sigma ** 2), 3))
```

The first line is the classic failure of plain Langevin: the two modes are separated by a region of almost zero density, so a
chain started near −2 essentially never crosses to +2 and the mode weights stay at whatever the start gave (here about 50/50,
not 30/70). **Annealed Langevin** (Song and Ermon's NCSN, and in spirit every diffusion sampler) first follows the score of a
heavily blurred density, where the modes overlap and particles move freely to the right proportions, then lowers the noise level
step by step. That gets close to the 0.7 target (the small remaining gap shrinks with more steps per level). This is exactly why
diffusion models learn the score at *every* noise level `t`, not only at the data.

## Production code

```python
# training step (PyTorch-style pseudocode, as in DDPM)
t = torch.randint(0, T, (B,))
eps = torch.randn_like(x0)
xt = abar[t].sqrt()[:, None, None, None] * x0 + (1 - abar[t]).sqrt()[:, None, None, None] * eps
loss = F.mse_loss(model(xt, t), eps)
# Hugging Face diffusers exposes the same pieces: DDPMScheduler.add_noise(x0, eps, t), scheduler.step(...)
```

## Where it is used in ML/AI

* Image, video, audio and molecule generators (Stable Diffusion runs this in a VAE latent space, module 12).
* Score matching appears in energy-based models; Langevin dynamics in Bayesian sampling (SGLD).
* The ELBO view connects diffusion to VAEs; the ODE view connects it to normalising flows and flow matching.

## Exercise: one forward-noising step and its inverse

With `ᾱ_t = 0.64`, `x_0 = [1.0, −2.0]` and `ε = [0.5, 0.5]`, compute `x_t`, then recover `x̂_0` from `x_t` and the true `ε`. Print both rounded to 4 decimals as lists.

```python exercise id=ddpm-step
import numpy as np
abar = 0.64
x0 = np.array([1.0, -2.0]); eps = np.array([0.5, 0.5])
# TODO
print(0)
print(0)
```

```text expect id=ddpm-step
[1.1, -1.3]
[1.0, -2.0]
```

```python solution id=ddpm-step
import numpy as np
abar = 0.64
x0 = np.array([1.0, -2.0]); eps = np.array([0.5, 0.5])
xt = np.sqrt(abar) * x0 + np.sqrt(1 - abar) * eps
x0_hat = (xt - np.sqrt(1 - abar) * eps) / np.sqrt(abar)
print(np.round(xt, 4).tolist())
print(np.round(x0_hat, 4).tolist())
```

By hand: `0.8·1 + 0.6·0.5 = 1.1`, `0.8·(−2) + 0.3 = −1.3`.

## Interview check

**Q: What is the score function and why is it convenient?**
> `∇_x log p(x)`; the unknown normalising constant disappears under the gradient, so it can be learned and used for sampling without computing partition functions.

**Q: Why can diffusion training sample any timestep directly?**
> The forward Gaussian chain composes into `q(x_t|x_0) = N(√ᾱ_t x_0, (1−ᾱ_t)I)`, so `x_t` is produced in one step from `x_0` and fresh noise.

**Q: Why is predicting the noise equivalent to learning the score?**
> For `x_t = √ᾱ x_0 + √(1−ᾱ) ε`, the conditional score is `−ε/√(1−ᾱ)`; denoising score matching shows that regressing on it recovers the marginal score, so `s_θ = −ε_θ/√(1−ᾱ_t)`.

**Q: What is the probability-flow ODE?**
> A deterministic ODE `dx = [f − ½g²∇ log p_t]dt` sharing the reverse SDE's marginals; it enables fewer-step deterministic sampling (DDIM) and exact likelihoods.

**Q: What does classifier-free guidance do mathematically?**
> It extrapolates from the unconditional to the conditional score, roughly sampling from `p(x) p(c|x)^{1+w}`: sharper, more prompt-faithful samples at the cost of diversity.
