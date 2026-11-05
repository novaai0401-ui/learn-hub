---
title: Support vector machines
description: Maximum-margin intuition, hinge loss and a linear SVM trained by subgradient descent, the C parameter, the kernel trick and the RBF kernel.
minutes: 15
objectives:
  - Explain the maximum-margin idea and support vectors
  - Train a linear SVM with hinge loss from scratch
  - Explain the kernel trick and the effect of C and gamma
---

## Explain it like I'm 10

A support vector machine draws the dividing line between two groups that stays as far as possible from both. Only the points nearest the border matter.

Story: on a playground, the red team stands on one side and blue on the other. Many painted lines would separate them, but the safest leaves the widest empty road between the teams. The children right at the road's edge are the **support vectors**; move anyone else and the line stays put.

If a few children stand on the wrong side, you can allow some mistakes for a wider road. The setting **C** decides how strict: big C, few mistakes, narrow road; small C, a wider road with more mistakes.

**The kernel trick**: if red stands in a circle inside blue, no straight line works. Lift the inner children onto a platform and a flat sheet slides between them. A kernel does that lifting mathematically, without building the extra dimension.

Tiny example: a +1 example scored 0.3 has hinge loss 1 - 0.3 = 0.7; scored 2.0, the loss is 0.

Words to know:

- **Margin**: the road's width.
- **Hinge loss**: zero once a point is past the margin.
- **C**: how heavily violations are punished.
- **Kernel**: a similarity acting like a dot product in a bigger hidden space.
- **RBF / gamma**: a "nearby means similar" kernel; bigger gamma, wigglier boundary.
- **Dual form**: the problem written with one weight per training point.

## Maximum margin

Many lines separate two classes; the SVM picks the one with the **widest margin**, the distance to the
nearest points on either side. Those nearest points are the **support vectors**; the rest of the data
does not affect the solution. The margin for `wᵀx + b = 0` is `2 / |w|`, so maximizing it means
minimizing `|w|²` subject to `yᵢ(wᵀxᵢ + b) ≥ 1`.

**Soft margin**: allow violations with a penalty. Equivalent unconstrained form:

`min  ½|w|² + C Σ max(0, 1 - yᵢ(wᵀxᵢ + b))`

That is L2 regularization plus **hinge loss**. Large C: few violations, narrow margin, low bias, risk of
overfitting. Small C: wide margin, more regularization.

```python run
import numpy as np
rng = np.random.default_rng(0)
X = np.vstack([rng.normal([-2, -2], 1.0, (50, 2)), rng.normal([2, 2], 1.0, (50, 2))])
y = np.r_[-np.ones(50), np.ones(50)]                    # SVM labels are -1 / +1

def train_svm(X, y, C=1.0, lr=0.01, epochs=300):
    w = np.zeros(X.shape[1]); b = 0.0; n = len(y)
    for _ in range(epochs):
        margins = y * (X @ w + b)
        viol = margins < 1                                 # only these contribute hinge gradient
        gw = w - C * (y[viol, None] * X[viol]).sum(0) / n
        gb = -C * y[viol].sum() / n
        w -= lr * gw; b -= lr * gb
    return w, b
w, b = train_svm(X, y, C=10.0)
m = y * (X @ w + b)
print("w:", np.round(w, 3), "b:", round(b, 3))
print("train accuracy:", np.mean(np.sign(X @ w + b) == y))
print("points on or inside the margin (support vectors):", int((m <= 1.0001).sum()))
print("margin width 2/|w|:", round(2 / float(np.linalg.norm(w)), 3))
```

## The kernel trick

The dual form of the SVM uses the data only through dot products `xᵢᵀxⱼ`. Replace them with a
**kernel** `K(xᵢ, xⱼ) = φ(xᵢ)ᵀφ(xⱼ)` and you get a linear SVM in a high (even infinite) dimensional
feature space φ without ever computing φ. Common kernels:

* Polynomial `(xᵀz + c)^d`.
* **RBF (Gaussian)** `exp(-γ |x - z|²)`: γ large means a very local, wiggly boundary (overfit); small γ means smooth.

```python run
import numpy as np
rng = np.random.default_rng(0)                         # two noisy concentric circles (like make_circles)
n = 300; y = np.where(np.arange(n) % 2 == 0, 1.0, -1.0)
ang = rng.uniform(0, 2 * np.pi, n); rad = np.where(y > 0, 0.5, 1.0)
X = np.column_stack([rad * np.cos(ang), rad * np.sin(ang)]) + rng.normal(0, 0.15, (n, 2))
Xtr, ytr, Xte, yte = X[:200], y[:200], X[200:], y[200:]

def kernel(A, B, kind, gamma):
    if kind == "linear": return A @ B.T
    d2 = (A**2).sum(1)[:, None] + (B**2).sum(1)[None, :] - 2 * A @ B.T
    return np.exp(-gamma * d2)                          # RBF

def svm_dual(K, y, C=1.0, epochs=50):
    """Dual coordinate ascent for the soft-margin SVM (bias folded into the kernel as +1)."""
    K = K + 1.0; a = np.zeros(len(y)); Q = K * np.outer(y, y)
    for _ in range(epochs):
        for i in range(len(y)):
            grad = Q[i] @ a - 1.0                       # d(dual objective)/d(alpha_i)
            a[i] = min(max(a[i] - grad / Q[i, i], 0.0), C)   # box constraint 0 <= alpha <= C
    return a

for kind, gamma in [("linear", None), ("rbf", 1.0), ("rbf", 300.0)]:
    a = svm_dual(kernel(Xtr, Xtr, kind, gamma), ytr)
    f = lambda Xq: (kernel(Xq, Xtr, kind, gamma) + 1.0) @ (a * ytr)
    acc = lambda Xq, yq: np.mean(np.sign(f(Xq)) == yq)
    print(f"{kind:<6} gamma={str(gamma):<6} train {acc(Xtr, ytr):.3f}  test {acc(Xte, yte):.3f}  support vectors {int((a > 1e-8).sum())}")

x, z = np.array([1.0, 2.0]), np.array([3.0, -1.0])
phi = lambda v: np.array([v[0]**2, v[1]**2, np.sqrt(2) * v[0] * v[1]])
print("(x.z)^2 =", (x @ z) ** 2, " phi(x).phi(z) =", round(float(phi(x) @ phi(z)), 6))
```

The solver is dual coordinate ascent (the algorithm behind LIBLINEAR): it updates one αᵢ at a time and
clips it to the box `0 ≤ αᵢ ≤ C`. Points with αᵢ > 0 are the support vectors, and the decision function
`f(x) = Σ αᵢ yᵢ K(xᵢ, x)` touches only them. Concentric circles defeat a linear SVM (0.57, chance level,
with almost every point a support vector). RBF with γ = 1 solves them (0.96, with 71 support vectors).
γ = 300 makes each kernel a spike around its own point: train 0.990, test 0.880, and 196 of 200 points
become support vectors, which is the overfitting signature.

scikit-learn's `SVC` uses LIBSVM's SMO solver, which also learns a separate bias b. It is static here
because importing sklearn takes seconds in the browser:

```python
from sklearn.svm import SVC, LinearSVC
m = SVC(kernel="rbf", C=1.0, gamma="scale").fit(Xtr, ytr)   # gamma="scale" = 1 / (d * X.var()) by default
m.n_support_, m.support_vectors_
LinearSVC(C=1.0)        # LIBLINEAR: linear kernel only, scales to millions of rows
```

Kernel SVMs cost O(n²) to O(n³) to train,
so they fit datasets in the tens of thousands, not millions. SVMs output scores, not probabilities
(`probability=True` runs Platt scaling internally).

## Exercise: hinge loss

Print the mean hinge loss `max(0, 1 - y * score)` rounded to 4, and the number of examples with zero loss.

```python exercise id=hinge
import numpy as np
y = np.array([1, -1, 1, -1, 1])
score = np.array([2.0, -0.5, 0.3, 1.2, 1.0])
# TODO
print(0.0, 0)
```

```text expect id=hinge
0.68 2
```
```python solution id=hinge
import numpy as np
y = np.array([1, -1, 1, -1, 1])
score = np.array([2.0, -0.5, 0.3, 1.2, 1.0])
loss = np.maximum(0, 1 - y * score)
print(round(float(loss.mean()), 4), int((loss == 0).sum()))
```

By hand: losses 0, 0.5, 0.7, 2.2, 0, so the mean is 3.4/5 = 0.68 and two examples have zero loss.

## Interview check

**Q: What is a support vector?**
> A training point on or inside the margin (or misclassified). Only these points have non-zero dual coefficients, so the decision function depends only on them; removing other points does not change the model.

**Q: What does C control?**
> The penalty on margin violations. Large C fits training data tightly with a narrow margin (low bias, high variance); small C allows violations for a wider margin (more regularization). It plays the role of 1/λ.

**Q: Explain the kernel trick.**
> Algorithms that use data only through inner products can replace them with a kernel K(x, z) = φ(x)ᵀφ(z), implicitly working in a high-dimensional feature space at the cost of computing K. The RBF kernel corresponds to an infinite-dimensional φ.

**Q: SVM vs logistic regression?**
> Both are linear classifiers with convex losses: hinge vs log loss. Hinge ignores well-classified points (sparse support vectors) and does not give probabilities; log loss uses all points and is calibrated. With kernels, SVMs handle non-linear boundaries; logistic regression needs explicit features.

**Q: Why are kernel SVMs rarely used on large datasets?**
> Training needs the n x n kernel matrix, O(n²) memory and O(n²) to O(n³) time. For big data use linear SVMs (liblinear, SGD), random Fourier feature approximations, or tree ensembles and neural nets.
