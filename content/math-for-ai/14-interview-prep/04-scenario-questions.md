---
title: Scenario questions where the maths decides
description: Applied prompts (sizing an eval set, diagnosing a loss spike, choosing a similarity metric for retrieval, budgeting a pretraining run, deciding if an A/B result is real, compressing a model with low rank) answered with the maths from this track.
minutes: 25
objectives:
  - Turn a vague production question into a quantitative argument
  - Combine statistics, linear algebra, optimization and numerics in one answer
  - Back each recommendation with a quick calculation
---

## Explain it like I'm 10

Real jobs rarely ask "what is an eigenvector?". They ask "is the new model really better?" or "why did training blow up?". The
maths is the tool you reach for to answer with numbers instead of guesses, like using a ruler instead of saying "it looks about right".

## Scenario 1: "Is our new model better? It scores 84.6% vs 83.9% on 2,000 test items."

* SE of each accuracy `≈ √(0.84·0.16/2000) ≈ 0.0082`. A 0.7-point gap is within one SE: not convincing from independent intervals.
* Better: a **paired** comparison on the same items (McNemar or paired bootstrap): only items where the models disagree matter.
* If it must be detected reliably, size the eval set: for a 0.5-point difference at this noise level you need tens of thousands of items, or a paired design.

## Scenario 2: "Loss spiked to NaN at step 12k in bf16."

* Check the gradient norm history (clipping threshold?), learning-rate schedule (end of warmup?), and attention-logit growth (`QK^T` magnitude; QK-norm or soft-capping).
* Curvature view: a spike means `η·λ_max` crossed 2 locally; lower the peak LR, lengthen warmup, raise Adam `ε` or lower `β2` (0.95) so `v` adapts faster.
* Numerics: find the first non-finite tensor; look for `exp` overflow, `log(0)`, division by tiny variances in normalisation.

## Scenario 3: "Which similarity should our retrieval use?"

* If the embedding model was trained with cosine (contrastive with normalised vectors), normalise and use inner product: identical ranking to cosine and L2.
* Without normalisation, inner product favours long vectors (popular items); L2 mixes direction and length.
* Dimensionality reduction (PCA) or product quantisation trades recall for memory; measure recall@k against exact search.

## Scenario 4: "We have 1e23 FLOPs. What model size and how many tokens?"

* `C = 6ND`; compute-optimal (Chinchilla) `D ≈ 20N` ⇒ `N ≈ √(C/120) ≈ 2.9e10`, `D ≈ 5.8e11`.
* If inference cost dominates (many users), train a smaller model on more tokens than compute-optimal.

## Scenario 5: "An A/B test shows +2% conversion, p = 0.03, after we checked daily for two weeks."

* Daily peeking inflates false positives well above 5%; re-evaluate with a sequential method or a pre-registered horizon.
* Check sample ratio mismatch, novelty effects, and whether this was one of many metrics (multiple comparisons).

## Scenario 6: "Compress a 4096×4096 layer for edge devices."

* Inspect the singular-value spectrum; keep rank `r` holding e.g. 95% of the energy; factor into `4096×r` and `r×4096` (saving `1 − 2r/4096` of parameters), then fine-tune; or quantise (int8/int4) and compare.

```python run
import math
import numpy as np
# S1: standard errors and a paired view
p1, p2, n = 0.846, 0.839, 2000
se = math.sqrt(p1 * (1 - p1) / n)
print(f"S1 SE per model {se:.4f}; gap/SE = {(p1 - p2) / se:.2f}")
b, c = 70, 56                     # items only model A got right, only model B got right
chi2 = (abs(b - c) - 1) ** 2 / (b + c)
print(f"S1 McNemar chi2 (1 dof) = {chi2:.3f}  (significant at 5% only if > 3.841)")
# S4: compute-optimal sizing
C = 1e23
N = math.sqrt(C / 120)
print(f"S4 N = {N:.2e} params, D = {20 * N:.2e} tokens")
# S6: low-rank compression of a matrix with decaying spectrum
rng = np.random.default_rng(0)
U, _ = np.linalg.qr(rng.normal(size=(256, 256))); V, _ = np.linalg.qr(rng.normal(size=(256, 256)))
s = 1.0 / (1 + np.arange(256)) ** 1.2
W = (U * s) @ V.T
energy = np.cumsum(s ** 2) / np.sum(s ** 2)
r = int(np.searchsorted(energy, 0.95) + 1)
print(f"S6 rank for 95% energy: {r}, parameter fraction {2 * r / 256:.3f}")
```

## Exercise: McNemar's test

Two classifiers on the same 1,000 items: A right and B wrong on 45 items, B right and A wrong on 25. Compute the continuity-corrected McNemar statistic `(|b − c| − 1)²/(b + c)` and print it to 4 decimals, then `True` if it exceeds 3.841.

```python exercise id=mcnemar
b, c = 45, 25
# TODO
print(0)
print(0)
```

```text expect id=mcnemar
5.1571
True
```

```python solution id=mcnemar
b, c = 45, 25
chi2 = (abs(b - c) - 1) ** 2 / (b + c)
print(f"{chi2:.4f}")
print(chi2 > 3.841)
```

By hand: `19² / 70 = 361/70 ≈ 5.1571`: significant at 5%.

## Exercise: LoRA parameter budget

A 4096×4096 weight fine-tuned with LoRA rank `r = 16`. Print the number of trainable LoRA parameters, and the fraction of the full matrix (4 decimals).

```python exercise id=lora
d = 4096; r = 16
# TODO
print(0)
print(0)
```

```text expect id=lora
131072
0.0078
```

```python solution id=lora
d = 4096; r = 16
p = r * (d + d)
print(p)
print(f"{p / (d * d):.4f}")
```

## Interview check

**Q: How do you compare two models evaluated on the same test set?**
> With a paired test (McNemar for accuracy, paired bootstrap for any metric), because shared items make their errors correlated; unpaired intervals are too conservative.

**Q: Your eval has 500 items; what accuracy difference can you detect?**
> SE of a single accuracy near 0.8 is about `√(0.16/500) ≈ 0.018`; unpaired, differences below about 5 points are hard to call; pair the comparison or enlarge the set.

**Q: How do you pick a LoRA rank?**
> Start small (8–16), check validation quality and the singular-value spectrum of full fine-tuning deltas if available; parameters scale as `r(d_in + d_out)`.

**Q: How do you decide between bf16 and fp16 for a new training run?**
> bf16 if the hardware supports it (fp32 range, no loss scaling); fp16 only with dynamic loss scaling and care around softmax and normalisation.

**Q: What would make you distrust an A/B win?**
> Peeking without correction, sample ratio mismatch, many metrics tested, novelty effects, segment-level Simpson's reversals, or a p-value just under 0.05 with an effect smaller than the MDE.
