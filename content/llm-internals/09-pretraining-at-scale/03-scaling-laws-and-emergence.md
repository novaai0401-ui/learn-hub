---
title: Scaling laws, Chinchilla and emergent abilities
description: Fit a power law, derive compute-optimal model and data sizes from C = 6ND, compare Kaplan and Chinchilla, and reproduce the "emergence is a metric artefact" argument.
minutes: 18
objectives:
  - Fit a power law in log-log space
  - Compute Chinchilla-optimal parameters and tokens for a FLOP budget
  - Explain the emergent abilities debate with a simulation
---

## Explain it like I'm 10

Make a model bigger, give it more text, or spend more computing, and its error shrinks smoothly and predictably. So you can train small models, draw the line, and predict a huge one before building it.

The Chinchilla study asked: with a fixed budget, should you buy a bigger brain or more reading? Answer: grow both together, about 20 tokens (word pieces) of reading for every model number. Earlier giant models were big brains that had not read enough.

Analogy: a student with fixed study hours. Skim a huge textbook, or read a smaller one thoroughly? Chinchilla says balance the two.

But if millions will use the model, train a smaller one on far more text: it is cheaper every time someone uses it.

Tiny example: a 70-billion-number model at 20 tokens each wants about 1.4 trillion tokens of text.

"Emergent abilities" are skills that seem to appear suddenly at a certain size. Some suddenness comes from all-or-nothing scoring: if a 5-step answer only counts when every step is right, steady improvement on each step looks like a sudden jump.

Words to know:
- **Scaling law**: a formula linking size, data and compute to loss.
- **Power law**: a curve that becomes a straight line on log-log graph paper.
- **Compute-optimal**: the best split of model size and data for a fixed budget.
- **Over-training**: training a small model on extra data on purpose to make it cheap to run.
- **Emergence**: a skill appearing abruptly as models grow.

## Power laws

Kaplan et al. (OpenAI, 2020) found test loss follows smooth power laws in parameters N, data D and compute C over
many orders of magnitude, e.g. `L(N) = (N_c / N)^alpha_N` with alpha_N about 0.076. A power law is a straight line
in log-log space, so you can fit small runs and extrapolate: GPT-4's final loss was predicted from runs using
1/10,000 of its compute.

```python run
import numpy as np
N = np.array([1e6, 1e7, 1e8, 1e9])
noise = np.array([1.01, 0.99, 1.005, 1.0])
loss = 1.7 + (8.8e13 / N) ** 0.076 * noise          # synthetic runs: E = 1.7 plus a power law, with noise
y = np.log(loss - 1.7)                                     # subtract the irreducible loss E first
slope, intercept = np.polyfit(np.log(N), y, 1)
print("fitted exponent alpha:", round(-slope, 3))
pred = 1.7 + np.exp(intercept + slope * np.log(1e11))
print("extrapolated loss at 1e11 params:", round(float(pred), 3))
```

## Chinchilla: compute-optimal training

Hoffmann et al. (DeepMind, 2022) fit `L(N, D) = E + A / N^alpha + B / D^beta` (E about 1.69, alpha about 0.34,
beta about 0.28) and asked: for a fixed compute budget `C = 6 N D`, what N and D minimise loss? Answer: scale
them **equally**, N and D both proportional to C^0.5, which works out to about **20 tokens per parameter**.
Kaplan had concluded parameters should grow faster than data (partly because of learning-rate schedules not
matched to run length), so GPT-3 (175B params, 300B tokens, 1.7 tokens/param) was heavily undertrained;
Chinchilla (70B, 1.4T tokens) beat Gopher (280B, 300B tokens) with the same compute.

```text
C = 6 N D,  D = 20 N   =>   N = sqrt(C / 120),  D = 20 N
```

**Beyond Chinchilla**: compute-optimal is optimal for *training* cost only. Models served to millions of users
are deliberately **over-trained** (Llama 3 8B on 15T tokens, about 1,900 tokens per parameter) because a smaller
model is cheaper at inference forever. Data, not compute, is becoming the constraint (repeating data up to ~4
epochs is nearly as good as fresh, per Muennighoff et al. 2023).

## Emergent abilities, and the debate

Wei et al. (2022) reported abilities (multi-digit arithmetic, some BIG-Bench tasks) that are near zero for small
models and jump sharply above some scale. Schaeffer et al. (NeurIPS 2023, "Are Emergent Abilities a Mirage?")
argued many jumps come from **discontinuous metrics**: exact match on a k-token answer is roughly `p^k` for
per-token accuracy p, so a smoothly improving p looks like a sudden jump. Under continuous metrics (token-level
accuracy, log-likelihood) the curves are smooth. The current view: many "emergences" are metric artefacts, but
capability thresholds that matter to users can still appear abruptly.

```python run
import numpy as np
scales = np.array([1e8, 3e8, 1e9, 3e9, 1e10, 3e10, 1e11])
per_token = 1 - 0.5 * (scales / 1e8) ** -0.35        # smooth improvement
exact10 = per_token ** 10                            # all 10 answer tokens must be right
for s, p, e in zip(scales, per_token, exact10):
    print(f"{s:.0e} params: per-token acc {p:.3f} | exact-match (10 tokens) {e:.3f}")
```

## Exercise: compute-optimal sizing

For C = 1e24 FLOPs, print the Chinchilla-optimal N (billions, 1 dp) and D (trillions, 2 dp). Then for a fixed
N = 8e9 and D = 15e12, print the tokens per parameter (int) and the training FLOPs (`.2e`).

```python exercise id=chinchilla
import math
C = 1e24
# TODO
N = D = 0.0
print(round(N / 1e9, 1), round(D / 1e12, 2))
print(0, f"{0.0:.2e}")
```

```text expect id=chinchilla
91.3 1.83
1875 7.20e+23
```

```python solution id=chinchilla
import math
C = 1e24
N = math.sqrt(C / 120); D = 20 * N
print(round(N / 1e9, 1), round(D / 1e12, 2))
print(int(15e12 / 8e9), f"{6 * 8e9 * 15e12:.2e}")
```

## Exercise: the Chinchilla loss surface

Using `L = 1.69 + 406.4 / N**0.34 + 410.7 / D**0.28` (the paper's fitted constants), compare two ways to spend
C = 6e23: (a) N = 70e9 and D = C / (6N); (b) N = 280e9 and D = C / (6N). Print both losses (3 dp) and which is lower.

```python exercise id=surface
C = 6e23
def L(N, D):
    return 0.0  # TODO
a = L(70e9, C / (6 * 70e9)); b = L(280e9, C / (6 * 280e9))
print(round(a, 3), round(b, 3), "a" if a < b else "b")
```

```text expect id=surface
1.936 1.981 a
```

```python solution id=surface
C = 6e23
def L(N, D):
    return 1.69 + 406.4 / N ** 0.34 + 410.7 / D ** 0.28
a = L(70e9, C / (6 * 70e9)); b = L(280e9, C / (6 * 280e9))
print(round(a, 3), round(b, 3), "a" if a < b else "b")
```

This is Chinchilla vs Gopher in one line: same compute, the smaller model trained on 4x the data wins.

## Interview check

**Q: What is a scaling law?**
> An empirical power-law relationship between test loss and model size, data size or compute, L(x) = (x_c / x)^alpha + E, holding over many orders of magnitude. It lets you predict large-run loss from small runs and allocate budget.

**Q: What did Chinchilla change?**
> It showed that for compute-optimal training, parameters and tokens should scale equally (about 20 tokens per parameter), so models of that era such as GPT-3 and Gopher were undertrained; a 70B model on 1.4T tokens beat a 280B model on 300B tokens at equal compute.

**Q: Why train Llama 3 8B on 15T tokens if Chinchilla says about 160B tokens is optimal?**
> Chinchilla minimises training compute for a given loss; deployment cost depends on model size. Over-training a small model costs more once but makes every inference cheaper, and loss keeps improving with more data.

**Q: Are emergent abilities real?**
> Contested. Many sharp jumps disappear under continuous metrics (log-likelihood, partial credit), suggesting they are artefacts of thresholded metrics like exact match. Abrupt-looking practical thresholds still matter for product capabilities and safety evaluation.

**Q: How many FLOPs and GPU-hours to train a 7B model on 2T tokens?**
> 6 x 7e9 x 2e12 = 8.4e22 FLOPs. An H100 at ~40% MFU of 989 TFLOP/s does ~4e14 FLOP/s, so about 2.1e8 s, roughly 58k GPU-hours (about 10 days on 256 GPUs).
