---
title: ImageNet, AlexNet and why 2012 happened
description: The three ingredients (data, GPUs, tricks like ReLU and dropout), the 2012 result in numbers, and an experiment showing why ReLU trains deep nets faster.
minutes: 14
objectives:
  - Give the AlexNet result and what made it possible
  - Show experimentally why ReLU beats sigmoid in deep nets
  - Name the follow-ups (VGG, ResNet, GANs, AlphaGo)
---

## Explain it like I'm 10

Imagine a picture-guessing contest with a million photos in a thousand categories: dogs, mushrooms, fire trucks. For
years the best programs used rules people wrote by hand ("look for round shapes, look for fur") and got about one in
four wrong. In 2012 a team used a big neural network that **taught itself** what to look for, trained on video-game
graphics chips (**GPUs**, which do thousands of small sums at once). It got about one in six wrong. Everyone switched.

**Example:** you learn to spot dogs not from a rulebook but from seeing thousands of dogs. AlexNet did that with 1.2
million labelled photos.

Words to know: **ImageNet** is the giant labelled photo collection. **Top-5 error** means the right answer was not among
the model's top five guesses. **ReLU** is a very simple rule a neuron uses: keep positive numbers, turn negatives into
zero.

Now the full adult version.

## The three ingredients

1. **Data.** Fei-Fei Li's ImageNet (2009) labelled millions of images with Amazon Mechanical Turk. The ILSVRC challenge
   used 1.2 million training images in 1,000 classes.
2. **Compute.** NVIDIA GPUs and CUDA (2007) made dense matrix multiplication cheap. AlexNet trained on two GTX 580 GPUs
   with 3 GB each for about a week.
3. **Tricks.** ReLU activations, dropout (randomly zeroing units in training to stop co-adaptation), data augmentation, and
   a deep CNN of 60 million parameters.

In ILSVRC 2012, AlexNet (Krizhevsky, Sutskever and Hinton) scored **15.3% top-5 error** against 26.2% for the runner-up.
A gap that size in a mature benchmark is very rare. Within two years nearly every entrant used deep CNNs.

## Why ReLU

The sigmoid's derivative is at most 0.25. Stack ten sigmoid layers and the gradient shrinks by at least 0.25^10, about
1e-6. ReLU's derivative is exactly 1 for positive inputs.

```python run
import numpy as np
rng = np.random.default_rng(0)
sig = lambda z: 1 / (1 + np.exp(-z))

def grad_norm_at_input(act, depth=10, width=32):
    x = rng.normal(0, 1, width)
    hs, Ws = [], []
    h = x
    for _ in range(depth):                  # forward, He-style scaling
        W = rng.normal(0, np.sqrt(2 / width), (width, width))
        z = W @ h
        Ws.append(W); hs.append(z)
        h = sig(z) if act == "sigmoid" else np.maximum(z, 0)
    g = np.ones(width)                      # backward
    for W, z in zip(reversed(Ws), reversed(hs)):
        d = sig(z) * (1 - sig(z)) if act == "sigmoid" else (z > 0).astype(float)
        g = W.T @ (g * d)
    return float(np.linalg.norm(g))

for act in ["sigmoid", "relu"]:
    print(act, f"{grad_norm_at_input(act):.2e}")
```

The sigmoid network's gradient at the input is orders of magnitude smaller. The deeper version of this is in
[initialisation and vanishing gradients](/learn/ml-foundations/10-neural-networks/05-initialization-vanishing-exploding).

## What followed

| Year | Result |
|---|---|
| 2014 | VGG (deep 3x3 stacks), GoogLeNet (Inception); GANs (Goodfellow et al.); Adam optimiser (Kingma and Ba) |
| 2015 | ResNet (He et al.): residual connections allow 152 layers, 3.6% top-5 error, below the often quoted ~5% human estimate; batch normalisation |
| 2016 | AlphaGo (DeepMind) beats Lee Sedol 4-1 at Go: deep nets plus Monte Carlo tree search plus RL |
| 2018 | Turing Award to Bengio, Hinton and LeCun for deep learning |
| 2024 | Nobel Prize in Physics to Hopfield and Hinton; Chemistry to Hassabis and Jumper (AlphaFold) with Baker |

## Exercise: the sigmoid ceiling

The sigmoid derivative is `s(z)(1 - s(z))`. Print its value at z = 0 and z = 4, and the best case after 10 layers
(`0.25 ** 10`), all formatted with `.4e`.

```python exercise id=sigmoid-ceiling
import math
s = lambda z: 1 / (1 + math.exp(-z))
d = lambda z: 0.0  # TODO: derivative of the sigmoid
print(f"{d(0):.4e}")
print(f"{d(4):.4e}")
print(f"{0.25 ** 10:.4e}")
```

```python solution id=sigmoid-ceiling
import math
s = lambda z: 1 / (1 + math.exp(-z))
d = lambda z: s(z) * (1 - s(z))
print(f"{d(0):.4e}")
print(f"{d(4):.4e}")
print(f"{0.25 ** 10:.4e}")
```

```text expect id=sigmoid-ceiling
2.5000e-01
1.7663e-02
9.5367e-07
```

## Interview check

**Q: Why did deep learning take off in 2012 and not 1990?**
> Three things arrived together: large labelled data (ImageNet), cheap parallel compute (GPUs with CUDA), and training tricks (ReLU, dropout, augmentation, later better initialisation and batch norm). The algorithms were mostly from the 1980s and 1990s.

**Q: What was AlexNet's result?**
> 15.3% top-5 error on ILSVRC 2012 against 26.2% for the next entry, with an 8-layer CNN of about 60M parameters trained on two GPUs.

**Q: Why does ReLU help?**
> Its derivative is 1 for positive inputs, so gradients do not shrink layer by layer as with sigmoid (max 0.25) or tanh; it is also cheap. Its drawback is dead units, which leaky ReLU and GELU address.

**Q: What did ResNet add?**
> Residual connections, y = x + F(x), giving an identity path for gradients, which allowed networks of 100+ layers. Every Transformer uses them.

**Q: Did ImageNet models surpass humans?**
> On that benchmark's top-5 metric, ResNet beat the roughly 5.1% error of one trained human annotator. That says more about the benchmark than about vision: models remained brittle to distribution shift and adversarial noise.
