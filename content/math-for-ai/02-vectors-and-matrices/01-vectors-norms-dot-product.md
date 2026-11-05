---
title: Vectors, norms and the dot product
description: Vectors as arrows and as feature lists, L1/L2/L-infinity norms, unit vectors, the dot product, Cauchy-Schwarz, cosine similarity and the triangle inequality.
minutes: 14
objectives:
  - Compute L1, L2 and max norms and say which regulariser or metric uses each
  - Derive cos θ from the dot product and prove its range with Cauchy-Schwarz
  - Explain why embeddings are compared with cosine similarity
---

## Explain it like I'm 10

A **vector** is a list of numbers that describes something, like directions on a treasure map: "3 steps east,
4 steps north" is the vector `(3, 4)`. You can also draw it as an arrow.

* Its **length** (a **norm**) is how far you end up from the start. Walking straight there: 5 steps (Pythagoras: 3² + 4² = 5²).
  Walking only along streets like a taxi: 3 + 4 = 7 steps. Different ways to measure length are different norms.
* The **dot product** of two arrows asks "how much do they point the same way?" Multiply matching numbers and add:
  `(3,4)·(4,3) = 12 + 12 = 24`. Big and positive: same-ish direction. Zero: at right angles. Negative: opposite ways.
* **Cosine similarity** is the dot product after shrinking both arrows to length 1, so only the direction counts.
  Two songs described by (tempo, loudness) "feel similar" if their arrows point the same way.

The AI 1 track has a quick tour of this material in [vectors, matrices and dot products](/learn/ml-foundations/02-math/01-vectors-matrices-dot-products).
Here we go further: the geometry, the proofs, and the details interviewers follow up on.

## Intuition

A vector `x ∈ ℝ^n` is both an arrow from the origin and a list of `n` numbers (features, an embedding, a gradient).
A **norm** measures its length. The **dot product** measures how much two arrows point the same way.

## Formal statements

* **Norm axioms**: `‖x‖ ≥ 0` with equality iff `x = 0`; `‖αx‖ = |α|‖x‖`; triangle inequality `‖x + y‖ ≤ ‖x‖ + ‖y‖`.
* **p-norms**: `‖x‖_p = (Σ|x_i|^p)^(1/p)`. `‖x‖_1 = Σ|x_i|` (Manhattan), `‖x‖_2 = √(Σx_i²)` (Euclidean), `‖x‖_∞ = max|x_i|`.
  For `x ∈ ℝ^n`: `‖x‖_∞ ≤ ‖x‖_2 ≤ ‖x‖_1 ≤ √n ‖x‖_2`.
* **Dot product**: `x · y = x^T y = Σ x_i y_i = ‖x‖‖y‖cos θ`. `x · x = ‖x‖²`.
* **Cauchy-Schwarz**: `|x · y| ≤ ‖x‖‖y‖`, so `cos θ ∈ [−1, 1]`. Proof sketch: `‖x − ty‖² ≥ 0` for all `t` is a
  quadratic in `t` with at most one root, so its discriminant `4(x·y)² − 4‖x‖²‖y‖² ≤ 0`.
* **Orthogonal**: `x · y = 0`. **Unit vector**: `x/‖x‖`. **Projection** of `x` onto `u`: `(x·u / u·u) u` (more in module 03).

## Worked example by hand

`x = (3, 4)`, `y = (4, 3)`. `‖x‖_2 = 5`, `‖x‖_1 = 7`, `‖x‖_∞ = 4`. `x · y = 12 + 12 = 24`, so
`cos θ = 24/(5·5) = 0.96` (about 16°). Distance `‖x − y‖_2 = √(1 + 1) ≈ 1.4142`. For unit vectors
`‖a − b‖² = 2 − 2cos θ`: Euclidean distance and cosine give the **same ranking** once vectors are normalised.

```python run
import numpy as np
x, y = np.array([3.0, 4.0]), np.array([4.0, 3.0])
for p in [1, 2, np.inf]:
    print("norm", p, "=", float(np.linalg.norm(x, p)))
cos = x @ y / (np.linalg.norm(x) * np.linalg.norm(y))
print("dot:", float(x @ y), " cos:", round(float(cos), 4), " angle deg:", round(float(np.degrees(np.arccos(cos))), 2))
a, b = x / np.linalg.norm(x), y / np.linalg.norm(y)
print("|a-b|^2:", round(float(np.sum((a - b) ** 2)), 4), " 2-2cos:", round(float(2 - 2 * cos), 4))
rng = np.random.default_rng(0)
u, v = rng.normal(size=50), rng.normal(size=50)
print("Cauchy-Schwarz holds:", abs(u @ v) <= np.linalg.norm(u) * np.linalg.norm(v))
# random high-dimensional vectors are nearly orthogonal
U = rng.normal(size=(200, 1000)); U /= np.linalg.norm(U, axis=1, keepdims=True)
C = U @ U.T
print("mean |cos| of random 1000-d pairs:", round(float(np.abs(C[np.triu_indices(200, 1)]).mean()), 3))
```

The last line is the **concentration of measure**: in 1000 dimensions random directions have `|cos| ≈ √(2/(π d)) ≈ 0.025`.
That is why embedding spaces can hold many nearly-independent concepts.

The flip side is the **Johnson-Lindenstrauss lemma**: any `n` points in any dimension can be mapped by a random linear projection
`x ↦ Rx/√k` (`R` a `k×d` matrix of independent `N(0,1)` entries) into `k = O(log n / ε²)` dimensions (`k ≥ 8 ln n / ε²` suffices)
so that every pairwise distance is preserved within a factor `1 ± ε`, with high probability. Note that `k` depends on the number
of points, not on the original dimension. It justifies random projections, sketching and locality-sensitive hashing for
approximate nearest-neighbour search.

```python run
import numpy as np
rng = np.random.default_rng(1)
n, d, k = 50, 5000, 400
X = rng.normal(size=(n, d))
Rm = rng.normal(size=(k, d)) / np.sqrt(k)            # random Gaussian projection
Y = X @ Rm.T
i, j = np.triu_indices(n, 1)
ratio = np.linalg.norm(Y[i] - Y[j], axis=1) / np.linalg.norm(X[i] - X[j], axis=1)
print("pairs:", len(ratio), " distance ratio min/max:", round(float(ratio.min()), 3), round(float(ratio.max()), 3))
print("JL dimension 8 ln(n)/eps^2 for eps = 0.25:", int(np.ceil(8 * np.log(n) / 0.25 ** 2)))
```

With `k = 400` (12× smaller than `d`) every one of the 1225 distances is kept within about ±11% (the JL bound for ±25% asks for 501 dimensions; the guarantee is worst-case and conservative).

## Where it is used in ML/AI

* L2 norm: weight decay `λ‖w‖²`, gradient clipping by global norm, Euclidean k-NN.
* L1 norm: Lasso (sparsity), MAE loss. L∞: adversarial perturbation budgets (`‖δ‖_∞ ≤ ε`).
* Dot product: every neuron (`w·x + b`), attention scores `q·k`, retrieval by cosine over embeddings.

## Exercise: nearest neighbour by cosine and by L2

Print the index of the row of `D` most similar to `q` by cosine, then the index closest by Euclidean distance.

```python exercise id=nn
import numpy as np
D = np.array([[10.0, 0.0], [1.0, 1.0], [0.0, 3.0]])
q = np.array([1.0, 0.2])
# TODO
print(0)
print(0)
```

```text expect id=nn
0
1
```

```python solution id=nn
import numpy as np
D = np.array([[10.0, 0.0], [1.0, 1.0], [0.0, 3.0]])
q = np.array([1.0, 0.2])
cos = D @ q / (np.linalg.norm(D, axis=1) * np.linalg.norm(q))
print(int(cos.argmax()))
print(int(np.linalg.norm(D - q, axis=1).argmin()))
```

Cosine picks row 0 (same direction, any length); L2 picks row 1 (closest point). Magnitude matters only for L2.

## Interview check

**Q: When do cosine similarity and Euclidean distance give the same ranking?**
> When all vectors are L2-normalised, because `‖a−b‖² = 2 − 2 a·b`. Many vector databases normalise and then use inner product.

**Q: Why does L1 regularisation produce sparse weights and L2 does not?**
> The L1 ball has corners on the axes, so the loss contour first touches it where some coordinates are exactly 0; its subgradient pushes small weights all the way to 0. L2 shrinks proportionally and never reaches exactly 0.

**Q: State and prove Cauchy-Schwarz.**
> `|x·y| ≤ ‖x‖‖y‖`. The quadratic `‖x − ty‖² ≥ 0` in `t` has non-positive discriminant `4(x·y)² − 4‖x‖²‖y‖²`.

**Q: Why are random vectors in high dimension almost orthogonal?**
> The cosine is a sum of `d` independent zero-mean terms scaled by `1/d`, so its standard deviation is about `1/√d`.

**Q: What is gradient clipping by norm?**
> If `‖g‖_2 > c`, rescale `g ← g · c/‖g‖_2`. Direction is kept, length is capped, which prevents exploding updates.
