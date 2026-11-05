---
title: Loss functions
description: MSE, MAE, Huber, binary and categorical cross-entropy, hinge loss, what each assumes, how outliers affect them, and their gradients.
minutes: 14
objectives:
  - Choose a loss that matches the problem and the noise
  - Compute the gradient of each common loss
  - Explain why MAE predicts the median and MSE the mean
---

## Explain it like I'm 10

A **loss function** is the scoring rule telling a model how bad its guesses are. Different rules care about different mistakes, so choosing one is choosing what "good" means.

Story: five friends guess the sweets in a jar and you must call out one number. If the penalty is the miss squared (MSE), big misses hurt enormously and the best answer is the average. If the penalty is the plain size of the miss (MAE), the best answer is the middle value, the median. Huber mixes them: squared for small misses, plain for big ones.

Tiny example: values 1, 2, 3, 4, 100. The average is 22, dragged up by the 100; the median is 3, unbothered.

For categories the usual loss is cross-entropy, which punishes confident wrong answers; hinge loss stops caring once an answer is safely right.

A loss is not the score you report. You train on a smooth loss because accuracy jumps in steps and gives no hint which way to improve.

Words to know:

- **MSE / RMSE**: mean squared error, and its square root in normal units.
- **MAE / Huber**: mean absolute error, and the squared-then-absolute mix.
- **Outlier**: an unusually far-off value.
- **Logit**: the raw score before squashing into a probability.
- **Cross-entropy**: minus the log of the probability given to the right answer.
- **Metric**: what you report, like accuracy.
- **Numerically stable**: computed to avoid overflow or log of zero.

## Regression losses

| Loss | Formula (per example, r = ŷ - y) | Gradient wrt ŷ | Optimal constant | Robust to outliers |
|---|---|---|---|---|
| **MSE** | `r²` | `2r` | mean | no (squares big errors) |
| **MAE** | `|r|` | `sign(r)` | median | yes, but not smooth at 0 |
| **Huber(δ)** | `r²/2` if `|r| ≤ δ` else `δ(|r| - δ/2)` | `r` clipped to `[-δ, δ]` | between | yes, and smooth |
| Quantile (pinball) | `max(τr', (τ-1)r')` with r' = y - ŷ | | τ-quantile | for prediction intervals |

The "optimal constant" column is an interview favourite: if you predict one number for everyone,
MSE is minimized by the mean and MAE by the median.

```python run
import numpy as np
y = np.array([1.0, 2.0, 3.0, 4.0, 100.0])      # one outlier
cs = np.linspace(0, 100, 10001)
mse = [np.mean((c - y) ** 2) for c in cs]
mae = [np.mean(np.abs(c - y)) for c in cs]
def huber(r, d=1.0):
    a = np.abs(r); return np.where(a <= d, 0.5 * r**2, d * (a - 0.5 * d))
hub = [np.mean(huber(c - y)) for c in cs]
print("best constant under MSE:  ", round(float(cs[np.argmin(mse)]), 2), " mean:", y.mean())
print("best constant under MAE:  ", round(float(cs[np.argmin(mae)]), 2), " median:", np.median(y))
print("best constant under Huber:", round(float(cs[np.argmin(hub)]), 2))
```

## Classification losses

* **Binary cross-entropy (log loss)**: `-[y log p + (1-y) log(1-p)]`, with `p = σ(z)`. Gradient wrt the logit z: `p - y`.
* **Categorical cross-entropy**: `-log p_correct`, with `p = softmax(z)`. Gradient wrt logits: `p - onehot(y)`.
* **Hinge** (SVM): `max(0, 1 - y·z)` with y in {-1, +1}. Zero once the margin exceeds 1, so it ignores easy examples.
* **Focal loss**: `-(1-p)^γ log p`, down-weights easy examples; used for heavy class imbalance (object detection).

Always compute cross-entropy **from logits** with a fused, numerically stable function
(`BCEWithLogitsLoss`, `F.cross_entropy`). Applying sigmoid then log separately underflows: for a logit
of -800, `sigmoid` returns 0 and `log(0)` is `-inf`.

```python run
import numpy as np
def bce_naive(z, y):
    p = 1 / (1 + np.exp(-z)); return -(y * np.log(p) + (1 - y) * np.log(1 - p))
def bce_stable(z, y):
    # log(1 + e^-|z|) + max(z, 0) - z*y  (the logsumexp trick)
    return np.maximum(z, 0) - z * y + np.log1p(np.exp(-np.abs(z)))
with np.errstate(over="ignore", divide="ignore", invalid="ignore"):
    for z in [2.0, -800.0]:
        print(f"z={z}: naive {float(bce_naive(z, 1.0)):.4f}  stable {float(bce_stable(z, 1.0)):.4f}")
```

## Regression metrics: MAE, MSE, RMSE, R²

* **MAE**: mean absolute error, in the target's units, robust to outliers.
* **MSE**: mean squared error, in squared units, dominated by the largest errors.
* **RMSE** = √MSE: back in the target's units, so it can be compared with MAE. RMSE ≥ MAE always, and
  a large gap means a few large errors.
* **R²** = 1 - SS_res/SS_tot: the share of variance explained, unitless. It can be negative on test data.
* **MAPE** (mean absolute percentage error) is popular with business users. It blows up near y = 0 and
  punishes over-prediction more than under-prediction.

```python run
import numpy as np
y    = np.array([3.0, 5.0, 2.0, 8.0, 4.0])
pred = np.array([2.5, 5.0, 3.0, 7.0, 4.5])
err = y - pred
mae, mse = np.mean(np.abs(err)), np.mean(err ** 2)
r2 = 1 - np.sum(err ** 2) / np.sum((y - y.mean()) ** 2)
print("MAE", round(mae, 4), " MSE", round(mse, 4), " RMSE", round(float(np.sqrt(mse)), 4), " R2", round(float(r2), 4))
pred_out = pred.copy(); pred_out[3] = 2.0                     # one big miss
e2 = y - pred_out
print("with one big miss: MAE", round(np.mean(np.abs(e2)), 4), " RMSE", round(float(np.sqrt(np.mean(e2 ** 2))), 4))
```

By hand: the errors are (0.5, 0, -1, 1, -0.5), so MAE = 3/5 = 0.6 and MSE = 2.5/5 = 0.5. RMSE is
√0.5 = 0.7071. SS_tot = 21.2 around the mean 4.4, so R² = 1 - 2.5/21.2 = 0.8821. Make one prediction
miss by 6 and MAE rises to 1.6 while RMSE jumps to 2.7386: RMSE is the outlier-sensitive one.

## Loss vs metric

The **loss** is what you optimize: it must be differentiable (or at least sub-differentiable). The
**metric** is what you report and care about (accuracy, F1, revenue). Accuracy has zero gradient
almost everywhere, so you train on cross-entropy and evaluate on accuracy.

## Exercise: Huber loss

Implement Huber loss with `delta = 1.0`, and print the mean loss over the residuals, rounded to 4.

```python exercise id=huber
import numpy as np
r = np.array([-3.0, -0.5, 0.0, 0.2, 2.0])
delta = 1.0
# TODO
print(0.0)
```

```text expect id=huber
0.829
```
```python solution id=huber
import numpy as np
r = np.array([-3.0, -0.5, 0.0, 0.2, 2.0])
delta = 1.0
a = np.abs(r)
loss = np.where(a <= delta, 0.5 * r ** 2, delta * (a - 0.5 * delta))
print(round(float(loss.mean()), 4))
```

## Interview check

**Q: MSE vs MAE: when would you choose each?**
> MSE when errors are roughly Gaussian and large errors are especially bad; it is smooth and predicts the conditional mean. MAE when there are outliers or you want the median; its gradient has constant magnitude, which can make convergence near the optimum jumpy. Huber combines both.

**Q: What is the gradient of softmax cross-entropy with respect to the logits?**
> p - y, where p is the softmax output and y the one-hot label. The derivation is in module 13; it is the reason the softmax and the loss are always fused.

**Q: Why not optimize accuracy directly?**
> It is piecewise constant in the parameters, so its gradient is zero almost everywhere. Cross-entropy is a smooth, convex (in the logits) surrogate that also rewards calibrated confidence.

**Q: How would you handle a regression target with heavy outliers?**
> Investigate whether they are errors. Then a robust loss (Huber, MAE), a log transform of the target if it is skewed and positive, or quantile regression if you need intervals.

**Q: Why does hinge loss lead to sparse support vectors?**
> Its gradient is zero for any example with margin at least 1, so only examples on or inside the margin influence the solution. Those are the support vectors.
