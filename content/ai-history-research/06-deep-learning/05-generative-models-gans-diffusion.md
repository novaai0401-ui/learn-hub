---
title: Generative models, from VAEs and GANs to diffusion (2013 to 2022)
description: How models learned to make images, the GAN game and its optimal discriminator, the diffusion forward process run in numpy, and why diffusion won image generation.
minutes: 15
objectives:
  - Contrast VAEs, GANs and diffusion models and give their dates
  - Run the diffusion forward (noising) process and read the noise schedule
  - Derive the GAN optimal discriminator
---

## Explain it like I'm 10

So far the models in this track **recognise** things: is this a cat? A **generative model** **makes** new things: a
picture of a cat that never existed.

Three famous ways to do it:

- **GAN**: two players. A forger draws fake pictures, a detective tries to spot fakes. Each gets better by beating the
  other, until the fakes fool the detective.
- **VAE**: squash a picture into a short code, then rebuild it from the code. Once that works, make up new codes and
  rebuild them into new pictures.
- **Diffusion**: take a photo and add a little static, again and again, until it is pure static. Teach a model to undo
  **one** small step of static. Then start from pure static and undo, undo, undo, until a new photo appears.

**Example:** like a sculptor removing a bit of marble at a time until a statue appears, a diffusion model removes a bit
of noise at a time until an image appears.

Now the full adult version.

## The timeline

| Date | Work | Idea |
|---|---|---|
| Dec 2013 | VAE (Kingma and Welling) | Encoder to a latent Gaussian, decoder back; trained on a lower bound of the likelihood (ELBO) |
| Jun 2014 | GAN (Goodfellow et al.) | Generator vs discriminator minimax game |
| 2015 to 2019 | DCGAN, progressive GANs, StyleGAN (NVIDIA, 2018 to 2019) | Photo-realistic faces; but training was unstable and prone to mode collapse |
| 2015 | Sohl-Dickstein et al. | Diffusion probabilistic models, from non-equilibrium thermodynamics |
| 2019 to 2020 | Song and Ermon (score matching); DDPM (Ho, Jain and Abbeel, June 2020) | Simple noise-prediction loss makes diffusion competitive with GANs |
| 2021 | Classifier-free guidance (Ho and Salimans); latent diffusion (Rombach et al., Dec 2021) | Steer samples with text; run diffusion in a compressed latent space |
| 2022 | DALL-E 2 (Apr), Imagen (May), Stable Diffusion (Aug, open weights) | Text-to-image goes mainstream |
| 2022 to 2024 | Flow matching and rectified flow; diffusion Transformers (DiT) | The basis of many 2024 to 2026 image and video models (Stable Diffusion 3, Sora-style video) |

Why diffusion beat GANs: a stable regression-style training loss instead of a two-player game, better coverage of the
data (less mode collapse), and a natural way to trade compute for quality (more denoising steps). The cost was slow
sampling, attacked by distillation and fewer-step samplers.

## The forward process, live

DDPM adds Gaussian noise over T = 1000 steps with a small variance `beta_t` each step. A neat property lets you jump
straight to any step: `x_t = sqrt(alpha_bar_t) x_0 + sqrt(1 - alpha_bar_t) noise`, where `alpha_bar_t` is the product
of `(1 - beta)` so far. Here the "data" are two spikes at -1 and +1.

```python run
import numpy as np
rng = np.random.default_rng(0)
T = 1000
betas = np.linspace(1e-4, 0.02, T)          # DDPM's linear noise schedule (Ho et al., 2020)
alpha_bar = np.cumprod(1 - betas)           # fraction of the original signal's variance left at step t
x0 = rng.choice([-1.0, 1.0], 5000)          # "data": two sharp spikes at -1 and +1
for t in [0, 100, 300, 600, 999]:
    xt = np.sqrt(alpha_bar[t]) * x0 + np.sqrt(1 - alpha_bar[t]) * rng.normal(0, 1, x0.size)   # jump straight to step t
    print(f"t={t:4}  signal kept={alpha_bar[t]:.4f}  mean|x|={np.abs(xt).mean():.3f}  std={xt.std():.3f}")
```

`signal kept` (alpha_bar) falls from about 1 to about 0, while the total spread stays near 1: the schedule is
**variance-preserving**. By t = 999 the two spikes are gone and `mean|x|` is about 0.79, the value for pure standard
normal noise (sqrt(2/pi) = 0.798). The model's job is the reverse: given `x_t` and `t`, predict the noise that was
added. The training loss is just mean squared error on that noise:

```python
# DDPM training step (PyTorch-style sketch)
t = torch.randint(0, T, (batch,))
noise = torch.randn_like(x0)
xt = sqrt_alpha_bar[t] * x0 + sqrt_one_minus_alpha_bar[t] * noise
loss = ((model(xt, t) - noise) ** 2).mean()
```

## Exercise: read the noise schedule

With the same linear schedule (`np.linspace(1e-4, 0.02, 1000)`), print `alpha_bar` at t = 0, 249 and 499 using
scientific notation with 4 significant digits (`.3e`).

```python exercise id=alphabar
import numpy as np
betas = np.linspace(1e-4, 0.02, 1000)
alpha_bar = np.ones(1000)  # TODO: cumulative product of (1 - betas)
for t in [0, 249, 499]:
    print(t, f"{alpha_bar[t]:.3e}")
```

```python solution id=alphabar
import numpy as np
betas = np.linspace(1e-4, 0.02, 1000)
alpha_bar = np.cumprod(1 - betas)
for t in [0, 249, 499]:
    print(t, f"{alpha_bar[t]:.3e}")
```

```text expect id=alphabar
0 9.999e-01
249 5.241e-01
499 7.859e-02
```

Sanity check: at t = 0 it is 1 - 1e-4 = 0.9999. For small betas, `alpha_bar_t` is about `exp(-sum beta)`; the sum of
the first 250 betas is about 0.65, giving roughly 0.52 (exact 0.5241). By t = 499 only about 8% of the signal variance is left.

## Exercise: the GAN's optimal detective

For a fixed generator, the best discriminator is `D*(x) = p_data(x) / (p_data(x) + p_g(x))` (Goodfellow et al., 2014).
Print D* for density pairs (0.5, 0.5), (0.9, 0.1) and (0.2, 0.6), rounded to 4.

```python exercise id=dstar
for p_data, p_g in [(0.5, 0.5), (0.9, 0.1), (0.2, 0.6)]:
    d = 0.0  # TODO
    print(round(d, 4))
```

```python solution id=dstar
for p_data, p_g in [(0.5, 0.5), (0.9, 0.1), (0.2, 0.6)]:
    d = p_data / (p_data + p_g)
    print(round(d, 4))
```

```text expect id=dstar
0.5
0.9
0.25
```

When the generator matches the data everywhere, D* is 0.5 everywhere: the detective can only guess. Plugging D* back in
shows the generator is minimising the Jensen-Shannon divergence between data and model, which is why training stalls
when the two distributions barely overlap (vanishing generator gradients), one motivation for Wasserstein GANs (2017).

## Interview check

**Q: GAN vs VAE vs diffusion in one line each?**
> GAN: a generator trained to fool a discriminator, sharp samples but unstable training and mode collapse. VAE: an encoder-decoder trained on a likelihood bound, stable but blurrier samples. Diffusion: learn to reverse a gradual noising process, stable training and high quality, at the cost of many sampling steps.

**Q: Why did diffusion overtake GANs?**
> A simple, stable denoising loss, better mode coverage, easy conditioning with classifier-free guidance, and quality that scales with compute; DDPM (2020) and latent diffusion (2021) made it practical.

**Q: What is mode collapse?**
> The generator produces only a few kinds of output that fool the discriminator, ignoring much of the data distribution.

**Q: What does the diffusion model actually predict?**
> Typically the noise added at step t (epsilon prediction), trained with mean squared error; equivalent parameterisations predict the clean image, the score, or a velocity, as in flow matching.

**Q: What is latent diffusion and why did it matter?**
> Running diffusion in the compressed latent space of an autoencoder instead of on pixels, which cut compute enough for Stable Diffusion (August 2022) to run on consumer GPUs with open weights.
