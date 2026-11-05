---
title: Vector database clients
description: The client APIs of Chroma, Qdrant, pgvector, LanceDB and FAISS, collections and payload filters, distance metrics, batching and idempotent upserts, with a mini client you can run.
minutes: 16
objectives:
  - Create a collection, upsert vectors with metadata and query with a filter in Chroma, Qdrant and pgvector
  - Choose a distance metric and explain normalization
  - Make ingestion idempotent and batched
---

> How retrieval works (chunking, embeddings, HNSW, hybrid search, reranking, RAG evaluation) is taught in the AI RAG
> track. This lesson is about the **client libraries** you use to talk to vector stores.

## Explain it like I'm 10

**What it is for:** finding things by meaning, not by exact words. An **embedding** is a list of numbers that
describes the meaning of a piece of text, so texts with similar meanings get similar lists. A **vector database**
stores millions of these lists and finds the closest ones to a question very quickly.

**Analogy:** a library where books are shelved by topic instead of by title, so books about dogs sit near books about
puppies. To find books like your question, you walk to the spot where your question would be shelved and look at the
neighbours. **Metadata** is the label on each book (author, year, language), and a **filter** is "only show books in
English from after 2020".

**Words:** a **collection** is one shelf area for one kind of item; **upsert** means "insert, or update if it already
exists"; **distance** (or similarity) is how close two embeddings are.

## The real clients

```python
# Chroma (embedded or client/server)
import chromadb
client = chromadb.PersistentClient(path="./chroma")
col = client.get_or_create_collection("docs", metadata={"hnsw:space": "cosine"})
col.upsert(ids=["d1", "d2"], documents=["reset password", "billing cycle"],
           embeddings=[[0.1, 0.9], [0.8, 0.2]], metadatas=[{"lang": "en"}, {"lang": "de"}])
res = col.query(query_embeddings=[[0.2, 0.8]], n_results=3, where={"lang": "en"})

# Qdrant
from qdrant_client import QdrantClient, models
q = QdrantClient(url="http://localhost:6333")            # or QdrantClient(":memory:") for tests
q.create_collection("docs", vectors_config=models.VectorParams(size=1536, distance=models.Distance.COSINE))
q.upsert("docs", points=[models.PointStruct(id=1, vector=vec, payload={"lang": "en", "tenant": "acme"})])
hits = q.query_points("docs", query=qvec, limit=5,
                      query_filter=models.Filter(must=[models.FieldCondition(key="tenant",
                                                       match=models.MatchValue(value="acme"))])).points
```

```sql
-- pgvector: vectors next to your relational data, with SQL filters and transactions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (id bigserial PRIMARY KEY, tenant text, body text, embedding vector(1536));
CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops);
SELECT id, body, embedding <=> $1 AS distance       -- <=> cosine distance, <-> L2, <#> negative inner product
FROM chunks WHERE tenant = 'acme' ORDER BY embedding <=> $1 LIMIT 5;
```

LanceDB (embedded, columnar files on disk or object storage) and FAISS (a library of indexes, with no storage layer,
metadata or filters of its own) round out the common choices. Managed options include Pinecone, Weaviate Cloud,
Qdrant Cloud and Milvus/Zilliz.

## Client concerns that matter in production

* **Metric must match the embedding model.** Most text embedding models are trained for cosine. If vectors are
  normalized to length 1, cosine, dot product and L2 give the same ranking.
* **Idempotent ids.** Derive ids from content (for example a hash of `doc_id + chunk_index + text`) so re-running
  ingestion updates rather than duplicates.
* **Batch upserts** (hundreds to thousands per call) and retry failed batches.
* **Filters and tenancy.** Filter by tenant in the query (payload index in Qdrant, a `WHERE` in pgvector). With HNSW,
  very selective filters can return fewer than k results unless the engine handles filtered search well.
* **Re-embedding.** Changing the embedding model invalidates every vector. Store the model name with the collection
  and build a new collection, then switch over.

## Runnable: a mini vector client

```python run
import hashlib
import numpy as np

class Collection:
    def __init__(self, dim, metric="cosine"):
        self.dim, self.metric = dim, metric
        self.ids, self.vecs, self.meta = [], np.zeros((0, dim)), []
    def upsert(self, ids, vectors, metadatas):
        for i, v, m in zip(ids, vectors, metadatas):
            v = np.asarray(v, dtype=float)
            if self.metric == "cosine":
                v = v / np.linalg.norm(v)
            if i in self.ids:
                k = self.ids.index(i); self.vecs[k] = v; self.meta[k] = m
            else:
                self.ids.append(i); self.vecs = np.vstack([self.vecs, v]); self.meta.append(m)
    def query(self, vector, k=3, where=None):
        q = np.asarray(vector, dtype=float)
        q = q / np.linalg.norm(q) if self.metric == "cosine" else q
        scores = self.vecs @ q
        keep = [j for j in range(len(self.ids)) if not where or all(self.meta[j].get(a) == b for a, b in where.items())]
        keep.sort(key=lambda j: -scores[j])
        return [(self.ids[j], round(float(scores[j]), 4)) for j in keep[:k]]

def chunk_id(doc, idx, text):
    return hashlib.sha256(f"{doc}:{idx}:{text}".encode()).hexdigest()[:12]

col = Collection(dim=3)
docs = [("faq", 0, "reset your password", [1, 0.2, 0], {"tenant": "acme"}),
        ("faq", 1, "update billing card", [0, 1, 0.1], {"tenant": "acme"}),
        ("faq", 0, "reset your password", [1, 0.2, 0], {"tenant": "globex"})]
for _ in range(2):                                   # run ingestion twice: no duplicates
    for d, i, t, v, m in docs:
        col.upsert([chunk_id(d + m["tenant"], i, t)], [v], [m])
print(len(col.ids))
print(col.query([0.9, 0.3, 0], k=2, where={"tenant": "acme"}))
```

## Exercise: metric equivalence

Show that for unit-length vectors, ranking by cosine similarity, by dot product, and by (ascending) Euclidean
distance gives the same order. Write `rank(q, X, how)` returning the list of row indices from best to worst for
`how` in `"cos"`, `"dot"`, `"l2"`, then print the three rankings for normalized vectors, and the dot ranking for the
unnormalized ones.

```python exercise id=metrics
import numpy as np

X = np.array([[3.0, 0.0], [1.0, 1.0], [0.0, 2.0], [-1.0, 0.5]])
q = np.array([1.0, 0.8])

def rank(q, X, how):
    # TODO
    return []

Xn = X / np.linalg.norm(X, axis=1, keepdims=True); qn = q / np.linalg.norm(q)
print(rank(qn, Xn, "cos"), rank(qn, Xn, "dot"), rank(qn, Xn, "l2"))
print(rank(q, X, "dot"))
```

```text expect id=metrics
[1, 0, 2, 3] [1, 0, 2, 3] [1, 0, 2, 3]
[0, 1, 2, 3]
```

```python solution id=metrics
import numpy as np

X = np.array([[3.0, 0.0], [1.0, 1.0], [0.0, 2.0], [-1.0, 0.5]])
q = np.array([1.0, 0.8])

def rank(q, X, how):
    if how == "dot":
        s = X @ q
    elif how == "cos":
        s = (X @ q) / (np.linalg.norm(X, axis=1) * np.linalg.norm(q))
    else:
        s = -np.linalg.norm(X - q, axis=1)          # smaller distance = better
    return np.argsort(-s, kind="stable").tolist()

Xn = X / np.linalg.norm(X, axis=1, keepdims=True); qn = q / np.linalg.norm(q)
print(rank(qn, Xn, "cos"), rank(qn, Xn, "dot"), rank(qn, Xn, "l2"))
print(rank(q, X, "dot"))
```

The last line differs: without normalization, the long vector `[3, 0]` wins on dot product because of its length,
not its direction. For unit vectors, `||a - b||^2 = 2 - 2 a.b`, so all three metrics agree.

## Interview check

**Q: pgvector or a dedicated vector database?**
> pgvector when you already run Postgres, data is in the millions of vectors rather than billions, and you want joins, transactions, row-level security and one system to operate. A dedicated engine (Qdrant, Milvus, Weaviate) for very large scale, heavy filtered search, built-in hybrid and sparse vectors, quantization and horizontal sharding.

**Q: How do you make ingestion idempotent?**
> Deterministic ids from the source document and chunk position (or a content hash), and upsert rather than insert. Re-running a pipeline then overwrites the same points, and deleting a document deletes its known ids.

**Q: Why might a filtered query return fewer than k results?**
> With approximate indexes like HNSW, a post-filter removes candidates after the graph search. If the filter is very selective, few candidates survive. Engines handle this with filter-aware traversal or by falling back to exact search, and you can add payload indexes or partition by tenant.

**Q: What happens when you upgrade the embedding model?**
> Old and new vectors live in different spaces, so mixing them gives meaningless similarities. Re-embed everything into a new collection (store the model id as metadata), run retrieval evals, then switch reads over.

**Q: How do you isolate tenants?**
> A mandatory tenant filter in every query enforced in a data-access layer (not left to callers), payload indexes on the tenant key, or a collection or namespace per tenant for strong isolation. In pgvector, row-level security works too.
