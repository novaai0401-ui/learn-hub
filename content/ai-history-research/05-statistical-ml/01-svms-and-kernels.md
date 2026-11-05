---
title: SVMs, margins and the kernel trick (1992 to 1995)
description: Why support vector machines beat neural nets in the 1990s, the maximum-margin idea, and the kernel trick solving XOR with a dual SVM written in numpy.
minutes: 14
objectives:
  - Explain the maximum-margin classifier and support vectors
  - Use the kernel trick to separate XOR
  - Say why convex training won the 1990s
---

## Explain it like I'm 10

Imagine red and blue marbles on a table, and you want to lay a stick between them. Lots of positions work, but the best
one leaves the **widest gap** on both sides, so a new marble that rolls in a bit off still lands on the right side. A
**support vector machine** (SVM) finds that widest-gap stick. The few marbles touching the edges of the gap are the
**support vectors**: they alone decide where the stick goes.

If the marbles are mixed so no straight stick works (like XOR), imagine smacking the table so the red ones jump up into
the air. Now you can slide a flat sheet between the floating red ones and the blue ones still on the table. Lifting the
data into a higher space is what a **kernel** does, without ever computing the lifted points directly.

**Example:** XOR has no separating line in 2D, but add a third coordinate x1 times x2 and a flat plane separates it.

Now the full adult version.

## The margin

Boser, Guyon and Vapnik (1992) and Cortes and Vapnik (1995) at Bell Labs gave the **support vector machine**. It finds the
hyperplane `w.x + b = 0` that maximises the margin `2 / ||w||` subject to every point being on the right side. That is a
**convex** quadratic program: one global optimum, no local minima, no learning-rate tuning. Soft margins (`C`) allow some
violations for noisy data.

Vapnik's statistical learning theory (VC dimension) gave generalisation bounds that depend on the margin, not the number
of dimensions. For a 1990s reviewer, SVMs had theory, a unique optimum and state-of-the-art results. Neural nets had local
minima and folklore. That is why SVMs won the decade.

## The kernel trick

The dual form of the SVM only uses dot products `x_i . x_j`. Replace them with a kernel `K(x_i, x_j)` that equals a dot
product in some feature space, and you get a non-linear classifier for free. The RBF kernel
`exp(-gamma ||x - z||^2)` corresponds to an infinite-dimensional space.

```python run
import numpy as np

X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([-1, 1, 1, -1], dtype=float)           # SVMs use labels -1 / +1

kernels = {
    "linear": lambda A, B: A @ B.T,
    "rbf": lambda A, B: np.exp(-2.0 * ((A[:, None, :] - B[None, :, :]) ** 2).sum(-1)),
}

def fit_dual_svm(K, y, C=10.0, steps=5000, lr=0.01):
    # maximise sum(a) - 1/2 sum_ij a_i a_j y_i y_j K_ij  subject to 0 <= a_i <= C
    # (the bias is absorbed by adding 1 to every kernel entry, a common simplification)
    Q = (y[:, None] * y[None, :]) * (K + 1.0)
    a = np.zeros(len(y))
    for _ in range(steps):
        a = np.clip(a + lr * (1 - Q @ a), 0, C)       # projected gradient ascent
    return a

for name, k in kernels.items():
    K = k(X, X)
    a = fit_dual_svm(K, y)
    scores = (a * y) @ (K + 1.0)                      # decision uses only kernel values
    preds = (scores > 0).astype(int).tolist()
    print(f"{name:6} predictions: {preds}  support vectors: {int((a > 1e-6).sum())}")
```

The linear kernel cannot separate XOR (it ends up predicting one class everywhere), exactly like the perceptron. The RBF
kernel solves it, and notice that neither the training loop nor the prediction ever touches a feature vector: only kernel
values `K(x_i, x_j)`. That is the kernel trick in running code. The solver is a simplified one (projected gradient ascent
on the dual, bias folded into the kernel); real libraries use SMO (Platt, 1998) or coordinate descent. In production:

```python
from sklearn.svm import SVC          # libsvm under the hood (SMO-style solver)
clf = SVC(kernel="rbf", C=10, gamma=2.0).fit(X, y)
clf.support_                          # indices of the support vectors
```

## Exercise: one RBF kernel value

The RBF kernel is `exp(-gamma * ||x - z||^2)`. For gamma = 2, print `K` rounded to 4 for the pairs (0,0)-(0,0),
(0,0)-(0,1) and (0,0)-(1,1). Notice how fast similarity decays with distance.

```python exercise id=rbf-value
import math
gamma = 2.0
for x, z in [((0, 0), (0, 0)), ((0, 0), (0, 1)), ((0, 0), (1, 1))]:
    k = 0.0  # TODO: exp(-gamma * squared distance)
    print(x, z, round(k, 4))
```

```python solution id=rbf-value
import math
gamma = 2.0
for x, z in [((0, 0), (0, 0)), ((0, 0), (0, 1)), ((0, 0), (1, 1))]:
    k = math.exp(-gamma * sum((a - b) ** 2 for a, b in zip(x, z)))
    print(x, z, round(k, 4))
```

```text expect id=rbf-value
(0, 0) (0, 0) 1.0
(0, 0) (0, 1) 0.1353
(0, 0) (1, 1) 0.0183
```

By hand: distance squared 1 gives e^-2 = 0.1353; distance squared 2 gives e^-4 = 0.0183.

## Exercise: the feature map by hand

Add the feature `x1 * x2` and check that the plane `x1 + x2 - 2*x1*x2 - 0.5 > 0` separates XOR. Print the score for each
point and the predictions.

```python exercise id=feature-map
import numpy as np
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
scores = []
for x1, x2 in X:
    s = 0.0  # TODO: x1 + x2 - 2*x1*x2 - 0.5
    scores.append(s)
print(scores)
print([int(s > 0) for s in scores])
```

```python solution id=feature-map
import numpy as np
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
scores = []
for x1, x2 in X:
    s = float(x1 + x2 - 2 * x1 * x2 - 0.5)
    scores.append(s)
print(scores)
print([int(s > 0) for s in scores])
```

```text expect id=feature-map
[-0.5, 0.5, 0.5, -0.5]
[0, 1, 1, 0]
```

## What SVMs could not do

Kernel methods scale badly: the kernel matrix is n by n, so training is roughly O(n^2) to O(n^3). With millions of images
that is hopeless. And you still had to **choose** the features or kernel. Deep nets, which scale linearly in data with
SGD and learn their own features, overtook them once data got big (module 06). SVMs are still a fine baseline for small
tabular or text problems.

## Interview check

**Q: What does an SVM optimise?**
> The margin 2/||w|| between the separating hyperplane and the nearest points, subject to classifying them correctly; soft-margin adds slack weighted by C. It is a convex quadratic program.

**Q: What is the kernel trick?**
> The dual SVM uses only dot products, so replacing them with a kernel K(x, z) equal to a dot product in a feature space gives a non-linear classifier without computing that space explicitly.

**Q: Why did SVMs beat neural nets in the 1990s?**
> Convex training with a unique optimum, strong generalisation theory, few hyperparameters, and top results on the small datasets of the time, while nets had local minima and vanishing gradients.

**Q: Why did SVMs lose to deep learning?**
> Kernel methods scale roughly quadratically or worse in the number of examples and depend on hand-chosen features or kernels, while deep nets train with SGD linearly in data and learn features.

**Q: What are support vectors?**
> The training points on or inside the margin. Only they have non-zero dual weights, so the decision boundary depends only on them.
