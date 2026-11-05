---
title: scipy.sparse for text and graphs
description: COO, CSR and CSC formats, why sparse matrices make TF-IDF and BM25 feasible, and the operations that silently densify.
minutes: 13
objectives:
  - Build and convert COO, CSR and CSC matrices
  - Compute cosine similarity on sparse TF-IDF vectors
  - Avoid accidental densification
---

## Explain it like I'm 10

**What it is for:** storing huge tables that are almost all zeros, without wasting memory on the zeros.

**Analogy:** a class register for a school of 10,000 students listing which of 50,000 library books each one has
borrowed. Most boxes are empty. Instead of a giant grid, you just keep a list: "student 7 has book 312". That list
is a **sparse matrix**. A normal grid that stores every box is a **dense matrix**.

**Tiny example:** a 100,000 by 50,000 grid of float64 would need 40 GB. If each row has about 20 non-zero values,
the sparse version needs about 24 MB.

## Formats

| Format | Stores | Good for |
|---|---|---|
| COO | parallel arrays (row, col, value) | building incrementally |
| CSR | row pointers, column indices, values | fast row slicing and matrix-vector products; sklearn's default |
| CSC | column pointers, row indices, values | fast column slicing |
| LIL / DOK | lists or dict of keys | random element assignment while building |

SciPy is moving to array-style classes (`csr_array`, `coo_array`) that behave like numpy arrays: `*` is
elementwise and `@` is matrix multiply. The older `csr_matrix` uses `*` for matrix multiply. Prefer the `_array` forms
in new code.

```python run
import numpy as np
from scipy import sparse

rows = np.array([0, 0, 1, 2, 2])
cols = np.array([0, 2, 2, 0, 1])
vals = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
coo = sparse.coo_array((vals, (rows, cols)), shape=(3, 3))
csr = coo.tocsr()
print(csr.toarray().tolist())
print("indptr", csr.indptr.tolist(), "indices", csr.indices.tolist(), "data", csr.data.tolist())
print("nnz", csr.nnz, "density", round(csr.nnz / (3 * 3), 4))
print((csr @ np.ones(3)).tolist())
```

Read CSR like this: row `i` is `data[indptr[i]:indptr[i+1]]` at columns `indices[indptr[i]:indptr[i+1]]`.

## TF-IDF cosine search

`TfidfVectorizer` returns CSR. Its rows are L2-normalized, so the cosine similarity is just a sparse dot product.
This is the "sparse" in hybrid search (BM25 or TF-IDF plus dense embeddings).

```python run
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

docs = ["reset your password from the login page",
        "billing invoices are emailed monthly",
        "two factor login codes expire after 30 seconds",
        "update the billing card on file"]
vec = TfidfVectorizer()
D = vec.fit_transform(docs)
print(type(D).__name__, D.shape, D.nnz)
q = vec.transform(["login password help"])
scores = (D @ q.T).toarray().ravel()
print(np.round(scores, 4).tolist(), int(scores.argmax()))
```

## What densifies by accident

* `X.toarray()` or `X.todense()` on a big matrix.
* Adding a scalar: `X + 1` would make every zero a one, so SciPy refuses it.
* `StandardScaler()` with `with_mean=True` (centering destroys zeros); sklearn raises an error for sparse input.
  Use `with_mean=False` or `MaxAbsScaler`.
* Some estimators convert internally. Check the docs for "accepts sparse".

## Exercise: build CSR by hand

Given a list of documents as word lists and a vocabulary, build `indptr`, `indices` and `data` (word counts) by hand,
with column indices sorted inside each row, construct a `csr_array`, and print the three arrays and the dense matrix.

```python exercise id=csr
import numpy as np
from scipy import sparse

vocab = {"cat": 0, "dog": 1, "fish": 2}
docs = [["cat", "cat", "dog"], [], ["fish", "cat"]]

def build(docs):
    indptr, indices, data = [0], [], []
    # TODO
    return indptr, indices, data

indptr, indices, data = build(docs)
print(indptr, indices, data)
m = sparse.csr_array((data, indices, indptr), shape=(len(docs), len(vocab)))
print(m.toarray().tolist())
```

```text expect id=csr
[0, 2, 2, 4] [0, 1, 0, 2] [2, 1, 1, 1]
[[2, 1, 0], [0, 0, 0], [1, 0, 1]]
```

```python solution id=csr
import numpy as np
from scipy import sparse
from collections import Counter

vocab = {"cat": 0, "dog": 1, "fish": 2}
docs = [["cat", "cat", "dog"], [], ["fish", "cat"]]

def build(docs):
    indptr, indices, data = [0], [], []
    for words in docs:
        counts = Counter(vocab[w] for w in words)
        for col in sorted(counts):
            indices.append(col)
            data.append(counts[col])
        indptr.append(len(indices))
    return indptr, indices, data

indptr, indices, data = build(docs)
print(indptr, indices, data)
m = sparse.csr_array((data, indices, indptr), shape=(len(docs), len(vocab)))
print(m.toarray().tolist())
```

The empty document is the row where `indptr` does not advance: `indptr[1] == indptr[2] == 2`.

## Interview check

**Q: Why is CSR the default for text features?**
> Vocabulary sizes reach hundreds of thousands, and each document uses a few dozen words, so density is far below 1%. CSR stores only non-zeros and makes row operations (one document at a time) and matrix-vector products fast, which is what linear models and similarity search need.

**Q: CSR or CSC?**
> CSR for row slicing and `X @ w`; CSC for column slicing, as in some coordinate-descent solvers. Converting between them is O(nnz). Build in COO or LIL, then convert once.

**Q: Why can't you center a sparse matrix?**
> Subtracting the column mean turns almost every zero into a non-zero, destroying sparsity and possibly memory. Scale without centering (`StandardScaler(with_mean=False)`, `MaxAbsScaler`) or use models that do not need centered input.

**Q: `csr_matrix` versus `csr_array`?**
> `csr_matrix` follows the old `np.matrix` semantics, where `*` is matrix multiplication and results stay 2-D. `csr_array` follows numpy array semantics, where `*` is elementwise and `@` is matmul. SciPy recommends the array API for new code.

**Q: How do sparse vectors appear in modern retrieval?**
> As BM25 or TF-IDF vectors in hybrid search, and as learned sparse embeddings (SPLADE). Vector databases such as Qdrant and Milvus store sparse vectors natively next to dense ones and fuse the rankings.
