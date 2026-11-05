---
title: Graph theory for ML
description: Graphs, adjacency and degree matrices, paths via matrix powers, random walks and PageRank as an eigenvector, the graph Laplacian and spectral clustering, message passing in GNNs, and DAGs for computation graphs and causal models.
minutes: 17
objectives:
  - Represent graphs with adjacency, degree and Laplacian matrices
  - Compute PageRank by power iteration and explain it as a stationary distribution
  - Explain GCN message passing and spectral clustering in matrix terms
---

## Explain it like I'm 10

A **graph** is dots joined by lines: friends (dots) and friendships (lines), cities and roads, web pages and links.
The dots are **nodes** and the lines are **edges**. If lines have arrows (one-way streets, "page A links to page B") the graph is **directed**.

* You can store a graph as a table: put a 1 in row A, column B if A connects to B. That table is the **adjacency matrix**.
* **PageRank** imagines a bored surfer clicking random links forever. Pages they land on most often are "important". A page is important if important pages link to it.
* A **graph neural network** lets every node listen to its neighbours, mix what it hears with what it knows, and repeat. After a few rounds each node knows about its neighbourhood.

## Formal statements

* `G = (V, E)`, `n = |V|`. **Adjacency** `A_ij = 1` if `(i, j) ∈ E` (weighted: `w_ij`). Undirected ⇒ `A` symmetric. **Degree** `D = diag(A 1)`.
* `(A^k)_ij` = number of walks of length `k` from `i` to `j`.
* **Random walk** transition matrix `P = D⁻¹A` (row-stochastic). Stationary `π^T P = π^T`: for a connected undirected graph `π_i ∝ deg(i)`.
* **PageRank**: `r = (1−d)/n · 1 + d · P^T r` (damping `d ≈ 0.85`; dangling nodes jump uniformly). The damping makes the chain irreducible and aperiodic, so power iteration converges at rate `d^k`.
* **Laplacian** `L = D − A`: `x^T L x = Σ_{(i,j)∈E} (x_i − x_j)²` ≥ 0 (PSD). Number of zero eigenvalues = number of connected components. The eigenvector of the second-smallest eigenvalue (**Fiedler vector**) gives a balanced cut: **spectral clustering**. Normalised `L_sym = I − D^{−1/2} A D^{−1/2}`.
* **GCN layer** (Kipf & Welling): `H' = σ(D̃^{−1/2} Ã D̃^{−1/2} H W)` with `Ã = A + I` (self loops). Message passing in general: `h_v' = φ(h_v, ⊕_{u∈N(v)} ψ(h_u, h_v))` with a permutation-invariant aggregator `⊕` (sum, mean, max).
* **DAGs** (directed acyclic graphs) have a topological order: autodiff tapes (module 06), Bayesian networks, causal graphs (module 13).
* Attention is message passing on a complete graph whose edge weights are computed from the nodes; a causal mask makes it a DAG.

## Worked example by hand

Path graph 1–2–3: `A = [[0,1,0],[1,0,1],[0,1,0]]`, `D = diag(1, 2, 1)`. `(A²)_{13} = 1` (the single walk 1→2→3).
Stationary random-walk distribution `∝ deg = (1, 2, 1)/4`. `L = [[1,−1,0],[−1,2,−1],[0,−1,1]]`, eigenvalues `0, 1, 3`.

```python run
import numpy as np
A = np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]], dtype=float)
print("walks of length 2:\n", np.linalg.matrix_power(A, 2).astype(int))
L = np.diag(A.sum(1)) - A
print("Laplacian eigenvalues:", np.round(np.linalg.eigvalsh(L), 4))
# PageRank on a small directed web
links = {0: [1, 2], 1: [2], 2: [0], 3: [2]}
n, d = 4, 0.85
P = np.zeros((n, n))
for i, outs in links.items():
    P[i, outs] = 1 / len(outs)
r = np.full(n, 1 / n)
for _ in range(100):
    r = (1 - d) / n + d * P.T @ r
print("PageRank:", np.round(r, 4), " sum:", round(float(r.sum()), 4))
# spectral clustering: two triangles joined by one edge
B = np.zeros((6, 6))
for i, j in [(0, 1), (1, 2), (0, 2), (3, 4), (4, 5), (3, 5), (2, 3)]:
    B[i, j] = B[j, i] = 1
w, V = np.linalg.eigh(np.diag(B.sum(1)) - B)
fiedler = V[:, 1] * np.sign(V[0, 1])
print("Fiedler vector signs -> clusters:", (fiedler > 0).astype(int).tolist())
# one GCN propagation step
At = B + np.eye(6); Dm = np.diag(1 / np.sqrt(At.sum(1)))
H = np.eye(6)[:, :2]          # toy features: node 0 and node 1 indicators
print("GCN-normalised propagation of feature 0:", np.round((Dm @ At @ Dm @ H)[:, 0], 3).tolist())
```

## Where it is used in ML/AI

* GNNs for molecules, recommendation (user-item graphs), fraud rings and knowledge graphs.
* PageRank-style centrality, label propagation (semi-supervised learning), graph-based retrieval (GraphRAG).
* Spectral clustering and Laplacian eigenmaps for embeddings; the Laplacian regulariser `Σ w_ij ‖f_i − f_j‖²` for smoothness.
* Computation graphs and DAG schedulers in every framework.

## Exercise: count triangles

The number of triangles in an undirected graph is `trace(A³)/6`. Print it for the graph below, and print the node with the highest degree.

```python exercise id=triangles
import numpy as np
edges = [(0, 1), (1, 2), (0, 2), (2, 3), (3, 4), (2, 4), (1, 3)]
A = np.zeros((5, 5))
for i, j in edges:
    A[i, j] = A[j, i] = 1
# TODO
print(0)
print(0)
```

```text expect id=triangles
3
2
```

```python solution id=triangles
import numpy as np
edges = [(0, 1), (1, 2), (0, 2), (2, 3), (3, 4), (2, 4), (1, 3)]
A = np.zeros((5, 5))
for i, j in edges:
    A[i, j] = A[j, i] = 1
print(int(round(np.trace(np.linalg.matrix_power(A, 3)) / 6)))
print(int(A.sum(1).argmax()))
```

By hand: triangles `{0,1,2}`, `{1,2,3}`, `{2,3,4}`; node 2 has degree 4.

## Interview check

**Q: How is PageRank an eigenvector problem?**
> `r` is the stationary distribution of the damped random-walk matrix `G = dP^T + (1−d)/n 11^T`, i.e. its eigenvector with eigenvalue 1, found by power iteration.

**Q: What does the graph Laplacian measure?**
> `x^T L x = Σ_{edges}(x_i − x_j)²`, the roughness of a signal on the graph; small eigenvalues correspond to smooth signals, and zero eigenvalues count connected components.

**Q: Why add self-loops and symmetric normalisation in a GCN?**
> Self-loops keep each node's own features; `D^{−1/2}ÃD^{−1/2}` keeps the propagation's eigenvalues in `[−1, 1]` so repeated layers do not explode, and weights neighbours by degree.

**Q: What is over-smoothing in GNNs?**
> Repeated averaging drives node features toward the dominant eigenvector, so deep GNNs make all nodes look alike; residuals, normalisation and fewer layers help.

**Q: How is attention related to graphs?**
> It is message passing on a fully connected graph with data-dependent edge weights `softmax(qk^T/√d)`; masks remove edges.
