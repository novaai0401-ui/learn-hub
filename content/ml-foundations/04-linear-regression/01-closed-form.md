---
title: Linear regression with the normal equation
description: The model, the MSE objective, deriving the closed-form solution, the bias trick, solving it stably in numpy, and comparing with scikit-learn.
minutes: 16
objectives:
  - Write linear regression as y_hat = Xw + b
  - Derive and implement the normal equation
  - Explain when the closed form fails and what to use instead
---

## Explain it like I'm 10

Linear regression draws the best straight line (or flat sheet, with more inputs) through data points, so you can predict a number. It is the simplest learning model and a great baseline.

Picture laying a stiff ruler over dots on paper so that, overall, the dots are as close to it as possible. "Close" means squaring each vertical miss and averaging: the mean squared error. For a line there is a formula that jumps straight to the best ruler position in one calculation, no trial and error. That formula is the **normal equation**.

Tiny example: points (0, 1), (1, 3.1), (2, 4.9), (3, 7.2), (4, 8.8). The best line starts at about 1.06 and rises about 1.97 per step.

The formula has limits: it gets slow with huge numbers of features, it wobbles when two features are near copies, and most models have no such formula, which is why the next lesson uses gradient descent.

Words to know:

- **Weight**: how much the prediction changes per unit of a feature.
- **Intercept (bias)**: the prediction when all features are zero.
- **Bias trick**: a column of ones so the intercept acts like a weight.
- **Closed form**: an answer computed directly, without iterating.
- **Residual**: actual minus predicted.
- **R squared**: share of variation explained; 1 is perfect.
- **Multicollinearity / VIF**: near-copy features, and a score of how badly that inflates weight uncertainty.

## The model

`ŷ = w₁x₁ + ... + w_d x_d + b = Xw + b`. One weight per feature plus an intercept. The **bias trick**:
add a column of ones to X so b becomes just another weight.

Objective: minimize the mean squared error `L(w) = (1/n) |Xw - y|²`. It is a convex quadratic bowl,
so there is a single global minimum (unique if `XᵀX` is invertible).

## Deriving the normal equation

`L(w) = (1/n)(Xw - y)ᵀ(Xw - y)`. Its gradient is `∇L = (2/n) Xᵀ(Xw - y)`. Set it to zero:

`XᵀX w = Xᵀy`  so  `w* = (XᵀX)⁻¹ Xᵀ y`.

Geometrically, `Xw*` is the **orthogonal projection** of y onto the column space of X: the residual
`y - Xw*` is perpendicular to every feature column (that is what `Xᵀ(y - Xw) = 0` says).

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 100
x1 = rng.uniform(0, 10, n); x2 = rng.uniform(-5, 5, n)
y = 4.0 + 2.5 * x1 - 1.5 * x2 + rng.normal(0, 1.0, n)

X = np.column_stack([np.ones(n), x1, x2])           # bias trick
w_inv = np.linalg.inv(X.T @ X) @ X.T @ y             # textbook, do not do this in production
w_solve = np.linalg.solve(X.T @ X, X.T @ y)          # better
w_lstsq, *_ = np.linalg.lstsq(X, y, rcond=None)      # best: QR/SVD, works when rank deficient
print("inv:  ", np.round(w_inv, 3))
print("solve:", np.round(w_solve, 3))
print("lstsq:", np.round(w_lstsq, 3))
resid = y - X @ w_lstsq
print("residual orthogonal to features:", np.allclose(X.T @ resid, 0, atol=1e-8))
```

All three recover roughly (4, 2.5, -1.5): `[3.973, 2.479, -1.496]`, off from the truth only because of the
noise. scikit-learn gives the same numbers; it adds the intercept for you (`fit_intercept=True`) and calls
an `lstsq`-style solver (static here because importing sklearn takes seconds in the browser):

```python
from sklearn.linear_model import LinearRegression
m = LinearRegression().fit(np.column_stack([x1, x2]), y)
m.intercept_, m.coef_        # (3.973, [ 2.479, -1.496])
```

## Measuring fit: R²

`R² = 1 - SS_res / SS_tot`: the share of variance in y explained, 1 is perfect, 0 is "as good as
predicting the mean", negative is worse than the mean (possible on a test set).

## When the closed form is the wrong tool

* **Cost**: forming `XᵀX` is O(nd²) and solving is O(d³). Fine for d in the thousands, hopeless for millions of features or for neural nets.
* **Collinearity**: if two features are (nearly) copies, `XᵀX` is singular or ill-conditioned and the weights explode. Ridge regression (`XᵀX + λI`) fixes it (module 07).
* **No closed form** for logistic regression, neural nets, or most other losses. That is why we need gradient descent (next lesson).

Linear regression assumes a linear relationship, independent errors with constant variance
(homoscedasticity), and for inference, Gaussian errors. You can still model curves by adding
features like `x²` (polynomial regression is linear in its parameters).

## Exercise: fit by the normal equation

Fit `y = b + w x` to the data using `np.linalg.solve` and the bias trick. Print `b` and `w` rounded
to 3 decimals.

```python exercise id=normaleq
import numpy as np
x = np.array([0.0, 1.0, 2.0, 3.0, 4.0])
y = np.array([1.0, 3.1, 4.9, 7.2, 8.8])
# TODO
b, w = 0.0, 0.0
print(round(float(b), 3), round(float(w), 3))
```

```text expect id=normaleq
1.06 1.97
```
```python solution id=normaleq
import numpy as np
x = np.array([0.0, 1.0, 2.0, 3.0, 4.0])
y = np.array([1.0, 3.1, 4.9, 7.2, 8.8])
X = np.column_stack([np.ones_like(x), x])
b, w = np.linalg.solve(X.T @ X, X.T @ y)
print(round(float(b), 3), round(float(w), 3))
```

## Multicollinearity and the variance inflation factor

**Multicollinearity** means one feature is (close to) a linear combination of others. Predictions can stay
fine, but individual coefficients get huge standard errors: the data cannot tell which of two near-copies
deserves the weight, so small changes in the sample move weight between them while their sum stays stable.

The **variance inflation factor** of feature j regresses x_j on all other features and reports
`VIF_j = 1 / (1 - R²_j)`. It is the factor by which collinearity inflates the variance of the coefficient
estimate. 1 means no collinearity; a common rule of thumb flags values above 5 or 10. With two features it
reduces to `1 / (1 - r²)` where r is their correlation.

```python run
import numpy as np
rng = np.random.default_rng(0)
n = 200
x1 = rng.normal(0, 1, n)
x2 = x1 + rng.normal(0, 0.1, n)      # near copy of x1
x3 = rng.normal(0, 1, n)             # independent
X = np.column_stack([x1, x2, x3])

def vif(X, j):
    others = np.column_stack([np.ones(len(X)), np.delete(X, j, axis=1)])
    w, *_ = np.linalg.lstsq(others, X[:, j], rcond=None)
    resid = X[:, j] - others @ w
    r2 = 1 - resid @ resid / ((X[:, j] - X[:, j].mean()) ** 2).sum()
    return 1 / (1 - r2)

for j, name in enumerate(["x1", "x2", "x3"]):
    print(name, "VIF", round(float(vif(X, j)), 1))

# coefficient instability: refit on two bootstrap halves
y = 3 * x1 + 2 * x3 + rng.normal(0, 1, n)
A = np.column_stack([np.ones(n), X])
for seed in (1, 2):
    idx = np.random.default_rng(seed).choice(n, n, replace=True)
    w, *_ = np.linalg.lstsq(A[idx], y[idx], rcond=None)
    print("resample", seed, "w_x1, w_x2 =", np.round(w[1:3], 2), "sum =", round(float(w[1] + w[2]), 2))
```

x1 and x2 have VIF near 88 and their individual weights swing between resamples, while their sum stays
close to the true 3. Fixes: drop or merge one of the features, use ridge (module 07), or use PCA; if you only
care about prediction and not about reading coefficients, collinearity is often harmless.

## Exercise: VIF for two features

For two features, VIF = 1 / (1 - r²). Compute it for `x` and `z` and print it rounded to 1 decimal.

```python exercise id=vif2
import numpy as np
x = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
z = np.array([1.1, 1.9, 3.2, 3.9, 5.1])
# TODO
print(0.0)
```

```text expect id=vif2
139.9
```
```python solution id=vif2
import numpy as np
x = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
z = np.array([1.1, 1.9, 3.2, 3.9, 5.1])
r = np.corrcoef(x, z)[0, 1]
print(round(float(1 / (1 - r ** 2)), 1))
```

## Exercise: R squared

Compute R² of the predictions `y_hat` for `y`. Print it rounded to 4 decimals.

```python exercise id=r2
import numpy as np
y = np.array([3.0, 5.0, 7.0, 9.0])
y_hat = np.array([2.8, 5.3, 6.9, 9.4])
# TODO
print(0.0)
```

```text expect id=r2
0.985
```
```python solution id=r2
import numpy as np
y = np.array([3.0, 5.0, 7.0, 9.0])
y_hat = np.array([2.8, 5.3, 6.9, 9.4])
r2 = 1 - ((y - y_hat) ** 2).sum() / ((y - y.mean()) ** 2).sum()
print(round(float(r2), 4))
```

## Interview check

**Q: Derive the closed-form solution of linear regression.**
> L(w) = |Xw - y|². Expand: wᵀXᵀXw - 2wᵀXᵀy + yᵀy. Gradient: 2XᵀXw - 2Xᵀy. Setting it to zero gives the normal equations XᵀXw = Xᵀy, so w = (XᵀX)⁻¹Xᵀy when XᵀX is invertible. The Hessian 2XᵀX is positive semi-definite, so it is a minimum.

**Q: Why would you use gradient descent if a closed form exists?**
> The closed form costs O(nd² + d³) and needs XᵀX in memory, which fails with many features or streaming data. Gradient descent is O(nd) per epoch, works on mini-batches and generalizes to losses with no closed form.

**Q: What happens with perfectly collinear features?**
> XᵀX is singular, so there is no unique solution: infinitely many weight combinations give the same predictions. lstsq returns the minimum-norm one; ridge adds λI to make it invertible and stable. Coefficients become uninterpretable even with near collinearity.

**Q: What is multicollinearity and how do you detect it?**
> Features that are nearly linear combinations of each other. Coefficients become unstable with inflated standard errors, though predictions may be fine. Detect it with the correlation matrix, VIF_j = 1/(1 - R²_j) (above 5 or 10 is a common flag) or the condition number of X; fix it by dropping or combining features, ridge, or PCA.

**Q: Can R² be negative?**
> Yes, on held-out data or for a model without an intercept: it means predictions are worse than always predicting the mean of y.

**Q: Is polynomial regression a linear model?**
> Yes. It is linear in the parameters; only the features are non-linear transforms of x. The same normal equation applies, but high degree overfits and needs regularization.
