---
title: Scaling laws (Kaplan 2020, Chinchilla 2022)
description: Loss falls as a power law in parameters, data and compute; fit one yourself; and the Chinchilla correction of about 20 tokens per parameter.
minutes: 15
objectives:
  - Fit a power law on a log-log plot
  - Compute a compute-optimal model size with C = 6ND
  - Explain the Kaplan vs Chinchilla disagreement and what came after
---

## Explain it like I'm 10

Imagine studying for a test. Studying 1 hour helps a lot, 2 hours helps a bit more, 10 hours helps a little more still.
The gains get smaller but keep coming, and they follow a smooth, predictable curve. Researchers found the same for
language models: make the model bigger, give it more text and more computer time, and its mistakes shrink along a smooth
curve called a **power law**. Because the curve is predictable, labs could test small models and **predict** how good a
giant one would be before paying for it.

**Example:** if doubling the model always cuts the error by about 5%, you can predict the error of a model 100 times
bigger without building it.

**Compute** means the total number of calculations used to train. The big question: for a fixed budget, should you build a
bigger brain or let a smaller one read more? In 2022 the answer became "about 20 words of reading per brain cell".

Now the full adult version.

## The laws

Kaplan et al. (OpenAI, January 2020) found test loss is a power law in non-embedding parameters N, data D and compute C
across seven orders of magnitude, for example `L(N) = (N_c / N)^alpha_N` with `alpha_N` about 0.076. On a log-log plot,
a power law is a straight line. They concluded that, for a fixed compute budget, you should grow N faster than D.

Hoffmann et al. (DeepMind, March 2022, "Chinchilla") redid it with learning-rate schedules matched to each run's length
and found N and D should grow **equally**: about **20 tokens per parameter**. Their 70B Chinchilla, trained on 1.4T
tokens, beat the 280B Gopher with the same compute. GPT-3 (175B on 300B tokens, about 1.7 tokens per parameter) was
heavily undertrained by that standard.

Training compute is approximately `C = 6 N D` FLOPs (2 for the forward pass, 4 for backward, per parameter per token).

```python run
import numpy as np
# Synthetic losses following L = 2.0 + 400 / N^0.3 plus noise, for 6 model sizes
rng = np.random.default_rng(0)
N = np.array([1e6, 3e6, 1e7, 3e7, 1e8, 3e8])
L = 2.0 + 400 / N ** 0.3 + rng.normal(0, 0.005, N.size)
irreducible = 2.0
slope, intercept = np.polyfit(np.log(N), np.log(L - irreducible), 1)
print("fitted exponent:", round(-slope, 3))
pred = irreducible + np.exp(intercept) * (1e10) ** slope
print("predicted loss at 10B params:", round(float(pred), 4))
print("true value                  :", round(2.0 + 400 / 1e10 ** 0.3, 4))
```

Subtract the irreducible loss (the entropy of text itself), take logs, fit a line, extrapolate. This is how labs
de-risk a training run.

## After Chinchilla

- **Inference changes the optimum.** If a model will serve trillions of tokens, a smaller model trained far past 20
  tokens per parameter is cheaper overall. Llama 3 8B (2024) was trained on about 15T tokens, roughly 1,900 tokens per
  parameter, and kept improving. **Level: established** practice.
- **Data limits.** Epoch AI estimated (2024) the stock of quality public human text at roughly a few hundred trillion
  tokens, which frontier runs could exhaust around 2026 to 2032. **Level: emerging** estimate with wide error bars.
- **Test-time scaling.** Since 2024, a second axis: spending more compute at inference (module 09).
- "Emergent abilities" and whether gains are smooth or sudden: see [scaling laws and emergence](/learn/llm-internals/09-pretraining-at-scale/03-scaling-laws-and-emergence).

## Exercise: Chinchilla-optimal size

With `C = 6 N D` and `D = 20 N`, solve for `N = sqrt(C / 120)`. For budgets of 1e21, 1e23 and 5.76e23 FLOPs, print N in
billions and D in billions of tokens, rounded to 1.

```python exercise id=chinchilla
import math
for C in [1e21, 1e23, 5.76e23]:
    N = 0.0  # TODO
    D = 20 * N
    print(f"{C:.2e}", round(N / 1e9, 1), round(D / 1e9, 1))
```

```python solution id=chinchilla
import math
for C in [1e21, 1e23, 5.76e23]:
    N = math.sqrt(C / 120)
    D = 20 * N
    print(f"{C:.2e}", round(N / 1e9, 1), round(D / 1e9, 1))
```

```text expect id=chinchilla
1.00e+21 2.9 57.7
1.00e+23 28.9 577.4
5.76e+23 69.3 1385.6
```

Check: 5.76e23 FLOPs (Chinchilla's budget) gives about 69B parameters and 1.4T tokens, matching the paper's 70B model.

## Interview check

**Q: What is a scaling law?**
> An empirical power-law relation between loss and model size, data or compute, holding over many orders of magnitude, so small runs predict large ones.

**Q: Kaplan vs Chinchilla?**
> Kaplan (2020) said grow parameters faster than data; Chinchilla (2022), with properly tuned learning-rate schedules, found equal scaling, about 20 tokens per parameter, and showed many models were undertrained.

**Q: Why train past Chinchilla-optimal?**
> Chinchilla minimises training compute only. When inference cost dominates, a smaller model trained on far more tokens gives the same quality at lower serving cost.

**Q: What is C = 6ND?**
> Approximate training FLOPs: about 2 per parameter per token forward and 4 backward, times parameters N and tokens D.

**Q: Is scaling hitting a wall?**
> Pretraining-only gains per dollar are reported to be slowing and quality data is finite, but labs have added new axes such as RL post-training and test-time compute. Treat claims either way as claims; look at measured results on held-out evals.
