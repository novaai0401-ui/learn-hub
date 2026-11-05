---
title: Bias, variance, overfitting and underfitting
description: The bias-variance decomposition measured by simulation, learning curves, diagnosing under- and overfitting, and double descent.
minutes: 16
objectives:
  - Define bias and variance and estimate them by resampling
  - Diagnose under- and overfitting from train vs validation error
  - Pick the right remedy for each
---

## Explain it like I'm 10

The real goal of learning is doing well on new examples, not just the practised ones. This lesson is about the two ways that goes wrong.

Story: two students prepare for a maths test. The first learns one rule, "the answer is about 10", and is wrong in the same way every time: **bias**, or **underfitting**. The second memorises every homework answer, typos included; on slightly different questions her answers are all over the place: **variance**, or **overfitting**. The best student learns the real pattern, neither too simple nor too fussy.

Some error can never be removed, because the data itself is noisy, like a smudged answer key.

To tell which problem you have, compare practice and quiz scores. Both bad means underfitting; practice great but quiz much worse means overfitting.

Tiny example: training error 0.30, validation 0.32: underfitting. Training 0.02, validation 0.25: overfitting. Training 0.05, validation 0.08: good.

Words to know:

- **Bias**: error from a model too simple or with wrong assumptions.
- **Variance**: how much the model changes with a different training sample.
- **Irreducible noise**: label randomness no model can remove.
- **Capacity**: how flexible a model is.
- **Learning curve**: error against amount of training data.
- **Double descent**: very large models getting better again after an error peak.

## The decomposition

For squared error, the expected test error at a point decomposes as

`E[(y - f̂(x))²] = Bias[f̂(x)]² + Var[f̂(x)] + σ²`

* **Bias**: error from wrong assumptions, how far the *average* model (over many training sets) is from the truth. A line fit to a curve.
* **Variance**: how much the model changes when trained on a different sample. A degree-15 polynomial on 20 points.
* **σ²**: irreducible noise in the labels.

More capacity lowers bias and raises variance. We can measure both directly: train the same model on
many resampled datasets and look at the spread of its predictions.

```python run
import numpy as np
rng = np.random.default_rng(0)
true_f = lambda x: np.sin(2 * np.pi * x)
x_test = np.linspace(0.05, 0.95, 50)

def fit_predict(deg, n=30):
    x = rng.uniform(0, 1, n); y = true_f(x) + rng.normal(0, 0.3, n)
    coef = np.polyfit(x, y, deg)
    return np.polyval(coef, x_test)

for deg in [1, 3, 9]:
    preds = np.array([fit_predict(deg) for _ in range(200)])
    bias2 = np.mean((preds.mean(0) - true_f(x_test)) ** 2)
    var = np.mean(preds.var(0))
    print(f"degree {deg}: bias^2 {bias2:.4f}  variance {var:.4f}  total {bias2 + var + 0.09:.4f}")
```

Degree 1 underfits (high bias), degree 9 overfits (high variance), degree 3 balances them.

## Diagnosing with train and validation error

| Train error | Validation error | Diagnosis | Remedies |
|---|---|---|---|
| high | high (close to train) | **underfitting** (bias) | bigger model, more features, train longer, less regularization |
| low | much higher | **overfitting** (variance) | more data, augmentation, regularization, dropout, early stopping, simpler model, ensembling |
| low | low | good | ship it, then monitor |
| validation < train | | suspicious | dropout/augmentation active only at train time, leakage, or a too-easy validation split |

**Learning curves** (error vs training-set size) settle it: if both curves have converged high, more
data will not help (bias); if there is a big gap that shrinks with more data, collect more data
(variance).

```python run
import numpy as np
rng = np.random.default_rng(1)
true_f = lambda x: np.sin(2 * np.pi * x)
x_val = rng.uniform(0, 1, 500); y_val = true_f(x_val) + rng.normal(0, 0.3, 500)
for n in [15, 50, 200, 1000]:
    x = rng.uniform(0, 1, n); y = true_f(x) + rng.normal(0, 0.3, n)
    c = np.polyfit(x, y, 9)
    tr = np.mean((np.polyval(c, x) - y) ** 2); va = np.mean((np.polyval(c, x_val) - y_val) ** 2)
    print(f"n={n:<5} train MSE {tr:.3f}  val MSE {va:.3f}  gap {va - tr:.3f}")
```

The degree-9 model's gap shrinks as n grows: its variance problem is cured by data. The floor is the
noise variance 0.09.

## Double descent

Classical theory says test error is U-shaped in model size. Over-parameterized deep nets show
**double descent**: error peaks near the interpolation threshold (parameters ≈ data points), then falls
again as models grow much larger. Implicit regularization of SGD and minimum-norm solutions explain
part of it. It is why huge models trained on huge data generalize, but the bias-variance diagnosis
above is still the everyday tool.

You can see it with plain least squares. Use 40 training rows and let the model use the first p of 400
random features:

```python run
import numpy as np
rng = np.random.default_rng(0)
n, D = 40, 400                                       # 40 training rows, up to 400 features
beta = rng.normal(0, 1, D) / np.sqrt(D)              # signal spread over all 400 features
X, Xt = rng.normal(size=(n, D)), rng.normal(size=(2000, D))
y = X @ beta + rng.normal(0, 0.2, n); yt = Xt @ beta
for p in [10, 30, 38, 40, 42, 60, 120, 400]:         # the model sees only the first p features
    w = np.linalg.pinv(X[:, :p]) @ y                 # least squares; the minimum-norm interpolator once p > n
    print(f"p={p:>3}  train MSE {np.mean((X[:, :p] @ w - y) ** 2):.3f}  test MSE {np.mean((Xt[:, :p] @ w - yt) ** 2):7.3f}")
```

Why the spike at p = n = 40? With exactly as many parameters as rows, there is one solution that fits
every point, noise included. `X` is square and badly conditioned: its smallest singular value is near
0, so `w = X⁻¹y` divides the noise by that value and the weights explode (test MSE about 8000).
Past the threshold there are infinitely many interpolating solutions, and `pinv` picks the
**minimum-norm** one. As p grows, that norm can shrink and the fit spreads over many directions. The
test error falls again, to 0.95 at p = 400. That is below the 1.5 of the small model, and about the
error of predicting 0, since var(y) ≈ 1 here. Ridge with a tuned λ removes the spike entirely, which is
the practical lesson: the peak is a symptom of **no regularization at the interpolation threshold**.
Gradient descent from zero converges to the same minimum-norm solution, which is one form of SGD's
implicit regularization.

## Exercise: diagnose

Write `diagnose(train_err, val_err)` returning `"underfit"` if train error is above 0.2, `"overfit"` if
the gap val - train is above 0.1, else `"good"`. Print the diagnosis for each pair.

```python exercise id=diagnose
def diagnose(train_err, val_err):
    # TODO
    return ""
for tr, va in [(0.30, 0.32), (0.02, 0.25), (0.05, 0.08)]:
    print(diagnose(tr, va))
```

```text expect id=diagnose
underfit
overfit
good
```
```python solution id=diagnose
def diagnose(train_err, val_err):
    if train_err > 0.2:
        return "underfit"
    if val_err - train_err > 0.1:
        return "overfit"
    return "good"
for tr, va in [(0.30, 0.32), (0.02, 0.25), (0.05, 0.08)]:
    print(diagnose(tr, va))
```

## Interview check

**Q: Explain the bias-variance trade-off.**
> Expected squared error splits into bias² (systematic error of the average model), variance (sensitivity to the particular training sample) and irreducible noise. Increasing capacity typically lowers bias and raises variance; regularization, more data and ensembling reduce variance. The goal is the minimum of their sum.

**Q: Your training accuracy is 99% and validation 75%. What now?**
> Overfitting. First check that the validation set is from the same distribution and there is no leakage or bug. Then more data or augmentation, stronger regularization (weight decay, dropout), early stopping, a smaller model, or ensembling. Use learning curves to decide whether data will help.

**Q: Both training and validation error are high. What now?**
> Underfitting: increase capacity, add features, reduce regularization, train longer, tune the LR. Also check the data: label noise or a missing key feature puts a floor on error.

**Q: How does bagging relate to variance? Boosting to bias?**
> Bagging averages many high-variance models trained on bootstrap samples, cutting variance while keeping bias. Boosting adds weak, high-bias learners sequentially to fit residuals, reducing bias (and can overfit if run too long).

**Q: What is double descent?**
> Test error vs model size rises to a peak near the point where the model can just interpolate the training data, then decreases again as the model becomes heavily over-parameterized. It also happens over training epochs. It shows the classical U-curve is not the whole story for deep nets.
