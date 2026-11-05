---
title: Vectors, matrices and dot products
description: "The linear algebra ML actually uses, with numpy: shapes, the dot product as similarity, matrix multiply as a batch of dot products, broadcasting and norms."
minutes: 15
objectives:
  - Compute dot products, norms and cosine similarity
  - Read and predict matrix multiply shapes
  - Use broadcasting and vectorization instead of loops
---

## Explain it like I'm 10

A **vector** is a list of numbers, like a shopping list of amounts. A **matrix** is a table of numbers, like a spreadsheet. Machine learning stores everything this way.

The star operation is the **dot product**: multiply matching items in two lists and add them up. Your basket is 2 apples and 3 pears; prices are 5 and 4 coins. The dot product 2x5 + 3x4 = 22 is your bill. A model's prediction works the same way: features times weights, added up.

The dot product also measures how alike two lists are: lists pointing the same way give a big result, unrelated ones near zero. That is how a computer decides "king" is closer to "queen" than to "apple".

A **matrix multiply** is many dot products at once, like working out bills for a whole queue of shoppers in one go.

Tiny example: [1, 2, 3] dot [4, 5, 6] = 4 + 10 + 18 = 32.

Words to know:

- **Shape**: rows and columns of an array, like (3, 2).
- **Norm**: the length of a vector.
- **Cosine similarity**: the dot product of length-1 vectors; compares direction only.
- **Broadcasting**: numpy stretching a smaller array to match a bigger one.
- **Vectorization**: processing a whole array at once instead of a slow loop.
- **Inverse, rank, eigenvector**: undoing a matrix, counting truly different columns, and directions a matrix only stretches.

## Vectors

A vector is a list of numbers: one data point's features, one word's embedding, one layer's weights.
In numpy it is a 1-D array with shape `(n,)`.

The **dot product** `a · b = Σ aᵢ bᵢ` is the single most important operation in ML. Geometrically
`a · b = |a| |b| cos θ`, so it measures how aligned two vectors are. A linear model's prediction is a
dot product of weights and features. Attention in transformers is dot products of queries and keys.

```python run
import numpy as np
a = np.array([1.0, 2.0, 3.0])
b = np.array([4.0, 5.0, 6.0])
print("dot:", a @ b, "=", 1*4 + 2*5 + 3*6)
print("L2 norm of a:", round(float(np.linalg.norm(a)), 4))   # sqrt(1+4+9)
print("L1 norm of a:", float(np.abs(a).sum()))
cos = a @ b / (np.linalg.norm(a) * np.linalg.norm(b))
print("cosine similarity:", round(float(cos), 4))
print("orthogonal:", np.array([1, 0]) @ np.array([0, 1]))
```

## Matrices and matrix multiply

A matrix with shape `(m, n)` has m rows and n columns. A dataset is usually `X` with shape
`(n_samples, n_features)`: one row per example.

`C = A @ B` needs `A.shape = (m, k)` and `B.shape = (k, n)`, and gives `(m, n)`. Each entry
`C[i, j]` is the dot product of row i of A with column j of B. So `X @ w` computes the prediction
for **every example at once**. A neural layer is `X @ W + b` with `W` of shape `(in, out)`.

```python run
import numpy as np
X = np.array([[1.0, 2.0],
              [3.0, 4.0],
              [5.0, 6.0]])        # 3 samples, 2 features
w = np.array([0.5, -1.0])
print("X @ w =", X @ w, "shape", (X @ w).shape)

W = np.arange(6.0).reshape(2, 3)  # a layer: 2 inputs -> 3 outputs
print("(X @ W).shape =", (X @ W).shape)
print("transpose shape:", X.T.shape)
print("(A @ B).T == B.T @ A.T:", np.allclose((X @ W).T, W.T @ X.T))
```

Matrix multiply is **not commutative** (`A @ B != B @ A` in general) but it is associative, which is
why the order of operations in backprop matters only for efficiency.

## Broadcasting and vectorization

numpy stretches size-1 dimensions to match. `X - X.mean(axis=0)` subtracts each column's mean from
every row: shapes `(3, 2)` and `(2,)` broadcast. Vectorized code is 10 to 100 times faster than Python
loops because the loop runs in C (and on a GPU, in parallel).

```python run
import numpy as np
X = np.array([[1.0, 10.0], [2.0, 20.0], [3.0, 30.0]])
print("column means:", X.mean(axis=0))
print("centered:\n", X - X.mean(axis=0))
# Pairwise squared distances between all rows, no loops: |a-b|^2 = |a|^2 + |b|^2 - 2 a.b
sq = (X ** 2).sum(axis=1)
D = sq[:, None] + sq[None, :] - 2 * X @ X.T
print("pairwise sq distances:\n", D)
```

## Other operations you will meet

* **Identity** `I`: `A @ I = A`. **Inverse** `A⁻¹`: `A @ A⁻¹ = I` (only square, non-singular). In practice use `np.linalg.solve`, never compute the inverse explicitly.
* **Element-wise (Hadamard) product** `A * B`: same shape, multiply entry by entry. Used in gates (LSTM) and masks (dropout).
* **Rank**: number of linearly independent columns. A rank-deficient `XᵀX` means features are redundant (collinear).
* **Eigenvectors** `A v = λ v`: directions a matrix only stretches. PCA (module 09) uses the eigenvectors of the covariance matrix.

## Exercise: cosine similarity search

Given word vectors, print the word most similar (cosine) to `"king"`, excluding `"king"` itself.

```python exercise id=cosine
import numpy as np
words = ["king", "queen", "apple", "man"]
V = np.array([[0.9, 0.8, 0.1],
              [0.85, 0.9, 0.15],
              [0.1, 0.0, 0.95],
              [0.7, 0.2, 0.1]])
# TODO: cosine similarity of row 0 with every row; print the best other word
print("")
```

```text expect id=cosine
queen
```
```python solution id=cosine
import numpy as np
words = ["king", "queen", "apple", "man"]
V = np.array([[0.9, 0.8, 0.1],
              [0.85, 0.9, 0.15],
              [0.1, 0.0, 0.95],
              [0.7, 0.2, 0.1]])
Vn = V / np.linalg.norm(V, axis=1, keepdims=True)
sims = Vn @ Vn[0]
sims[0] = -np.inf
print(words[int(np.argmax(sims))])
```

## Exercise: shapes

A batch of 32 images, each flattened to 784 pixels, goes through a layer with 128 outputs, then a
layer with 10 outputs. Print the shapes of the two weight matrices and the final output, as tuples.

```python exercise id=shapes
import numpy as np
X = np.zeros((32, 784))
# TODO: create W1, W2 of the right shapes (zeros are fine) and compute out = (X @ W1) @ W2
W1 = np.zeros((1, 1))
W2 = np.zeros((1, 1))
print(W1.shape, W2.shape)
```

```text expect id=shapes
(784, 128) (128, 10)
(32, 10)
```
```python solution id=shapes
import numpy as np
X = np.zeros((32, 784))
W1 = np.zeros((784, 128))
W2 = np.zeros((128, 10))
out = (X @ W1) @ W2
print(W1.shape, W2.shape)
print(out.shape)
```

## Interview check

**Q: What does a dot product measure, and why is it everywhere in ML?**
> The projection of one vector onto another: |a||b|cos θ. It is a weighted sum, which is what a linear model, a neuron and an attention score all compute. With normalized vectors it is cosine similarity.

**Q: Shapes of `X @ W` for X (batch, in) and W (in, out)?**
> (batch, out). The inner dimensions must match. PyTorch's `nn.Linear` stores the weight as (out, in) and computes `x @ W.T + b`, a common interview gotcha.

**Q: Why not compute a matrix inverse to solve linear systems?**
> It is slower and numerically less stable than a factorization (LU, Cholesky, QR). Use `np.linalg.solve` or `lstsq`. Ill-conditioned matrices amplify rounding error in the inverse.

**Q: What is broadcasting?**
> numpy's rule for operating on arrays of different shapes: align trailing dimensions, and dimensions of size 1 are stretched. It avoids copies and loops. Bugs happen when shapes like (n,) and (n, 1) broadcast to (n, n) silently.

**Q: Cosine similarity vs Euclidean distance?**
> Cosine ignores magnitude and compares direction; Euclidean includes magnitude. For normalized vectors they are monotonically related: |a-b|² = 2 - 2cos θ. Embeddings are usually compared with cosine or a dot product.
