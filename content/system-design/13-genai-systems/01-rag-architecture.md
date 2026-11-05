---
title: RAG architecture - chunking, embeddings, vector indexes and re-ranking
description: Retrieval-augmented generation end to end - ingestion and chunking, embedding models, vector indexes (flat, IVF, HNSW), hybrid retrieval with BM25 and reciprocal rank fusion, re-ranking, prompt assembly with citations and access control.
minutes: 22
objectives:
  - Design the ingestion and query pipelines of a RAG system and explain when RAG beats fine-tuning
  - Chunk documents with overlap and retrieve with cosine similarity, hybrid search and re-ranking
  - Explain how IVF and HNSW approximate nearest-neighbour search and what recall they trade for speed
---

## Explain it like I'm 10

RAG (retrieval-augmented generation) lets an AI chatbot answer questions using your own documents. Before answering, the system looks up the most relevant passages and hands them to the model, so it can quote real sources instead of guessing.

Think of an open-book exam. The student (the AI model) is clever but has not read your company's handbook. So a helper first finds the three most relevant pages (retrieval), sticks them in front of the student, and the student writes an answer that cites those pages. The helper must only fetch pages that this student is allowed to see.

Tiny example: you ask "how do I claim expenses?" The system turns that question into a list of numbers, finds the chunks whose numbers point in the most similar direction, also checks for exact word matches, picks the best 5, and the model answers with citations to those 5.

Words to know:
- **LLM**: large language model, the AI that writes the answer.
- **RAG**: retrieving relevant text and adding it to the prompt before generating.
- **Chunk**: a small piece of a document used as one unit of search.
- **Embedding**: a list of numbers that represents a text's meaning.
- **Cosine similarity**: a measure of how closely two embeddings point the same way.
- **Vector index (HNSW, IVF)**: a structure for quickly finding similar embeddings.
- **Hybrid retrieval**: combining meaning search with exact keyword search.
- **Re-ranking**: re-scoring the top results with a more careful model.
- **Prompt injection**: hidden instructions inside documents that try to hijack the model.

## Why RAG

An LLM knows only what was in its training data, up to a cutoff, and nothing about your private documents. **Retrieval-augmented generation** (Lewis et al., 2020) retrieves relevant passages at question time and puts them into the prompt, so the model answers from **your** current data and can cite sources.

| Need | Prefer |
|---|---|
| Knowledge changes often, is large, private, or needs citations and per-user access control | RAG |
| Consistent format, tone, domain vocabulary, or a narrow task done cheaply by a small model | fine-tuning |
| Both | fine-tune for behaviour, RAG for facts |

## Requirements for a typical design prompt

"Design a chat assistant over 5M internal documents (Confluence, PDFs, tickets) for 50k employees."

- Answers grounded in documents, with citations; "I don't know" when retrieval finds nothing.
- **Respect document permissions**: a user must never see passages they cannot open.
- Freshness: edits searchable within an hour.
- p95 time to first token < 2 s; cost per answer bounded.

## Estimates

```text
corpus:   5M docs x ~4 pages x ~500 tokens = 10B tokens
chunks:   ~500-token chunks with overlap -> ~25M chunks
vectors:  25M x 1,024 dims x 4 B (float32) = ~100 GB   (int8 quantisation: ~25 GB; binary/PQ: a few GB)
embedding the corpus once: 10B tokens at an example price of $0.02 per 1M tokens = ~$200 (cheap; re-embedding on model change is the real cost)
queries:  50k users x 10/day = 500k/day ~ 6 QPS avg, ~30 QPS peak: retrieval is easy, LLM generation dominates latency and cost
```

## Architecture

```text
INGESTION (offline / streaming)
sources -> connectors (CDC, webhooks, crawls) -> parse (PDF, HTML, tables) -> clean -> chunk (+ title, headings, metadata)
        -> embed (batch) -> vector index + keyword index (BM25)  with metadata: doc_id, acl_groups, updated_at, source url

QUERY (online)
user question (+ chat history) -> query rewrite (standalone question, expansions) -> embed query
   -> hybrid retrieval: vector top-k (e.g. 50) + BM25 top-k (50), both FILTERED by the user's ACL groups
   -> fuse (reciprocal rank fusion) -> re-rank top 50 with a cross-encoder -> top 5-8 chunks
   -> prompt: system instructions + retrieved chunks with ids + question -> LLM (streamed)
   -> answer with citations [doc ids] -> UI shows sources; log for evaluation
```

## Chunking

Chunks are the unit of retrieval, so they must make sense alone and fit the context budget.

- **Size**: 200-800 tokens is common. Too small loses context; too large dilutes the embedding and wastes prompt tokens.
- **Overlap** (10-20%) so a fact split across a boundary appears whole in at least one chunk.
- **Structure-aware**: split on headings, paragraphs, list items and table rows before falling back to token counts; prepend the document title and section path to each chunk ("Payroll > Expenses > Travel").
- **Metadata** travels with every chunk: source, ACL, timestamps, language, so filtering happens in the index, not after.
- Parent-child retrieval: retrieve small chunks for precision, then pass their larger parent section to the model for context.

## Embeddings and similarity

An **embedding model** maps text to a vector (hundreds to a few thousand dimensions) so that semantically similar texts are close. Similarity is usually **cosine** (dot product of normalised vectors). Use the same model for documents and queries; changing the model means re-embedding everything, so version the index by model.

```text
cos(a, b) = (a · b) / (|a| |b|)       1 = same direction, 0 = unrelated (orthogonal)
```

## Vector indexes: exact and approximate

Brute force (**flat**) search compares the query to every vector: exact, and fine up to roughly a million vectors on one machine. Beyond that, **approximate nearest neighbour** (ANN) indexes trade a little recall for orders of magnitude less work:

- **IVF (inverted file)**: k-means clusters the vectors into `nlist` centroids; each vector lives in its nearest centroid's list. A query scans only the `nprobe` nearest lists. Recall rises with `nprobe`, and so does latency. Often combined with **product quantisation (PQ)** to compress vectors (FAISS `IVF-PQ`).
- **HNSW (hierarchical navigable small world**, Malkov and Yashunin): a multi-layer proximity graph. Search starts at the sparse top layer, greedily walks towards the query, and descends layer by layer; `efSearch` controls how many candidates are kept (recall vs latency), `M` the edges per node (memory). Excellent recall and latency, high memory, slower to build; used by pgvector, OpenSearch, Elasticsearch, Qdrant, Weaviate, Milvus.
- **Filtering** is the hard part in practice: a pre-filter (ACL) that removes most vectors can wreck ANN recall; engines handle it with filtered graph traversal or by partitioning indexes per tenant.

Where to store: pgvector in Postgres (simple, transactional, ACL joins), a search engine with vector fields (hybrid in one query), or a dedicated vector database at large scale.

```js run
// IVF in miniature: 2-D vectors in two clusters; searching only the nearest list (nprobe=1) can miss
// a true neighbour that sits in the other cluster near the boundary.
const centroids = { A: [0, 0], B: [10, 0] };
const vectors = { v1: [1, 1], v2: [0, -1], v3: [4.6, 0], v4: [5.4, 0.2], v5: [9, 1], v6: [11, -1] };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lists = { A: [], B: [] };
for (const [id, v] of Object.entries(vectors)) lists[dist(v, centroids.A) <= dist(v, centroids.B) ? "A" : "B"].push(id);
console.log("lists", JSON.stringify(lists));
function search(q, k, nprobe) {
  const probe = Object.keys(centroids).sort((x, y) => dist(q, centroids[x]) - dist(q, centroids[y])).slice(0, nprobe);
  const cand = probe.flatMap(c => lists[c]);
  return cand.sort((x, y) => dist(q, vectors[x]) - dist(q, vectors[y])).slice(0, k);
}
const q = [5.2, 0];
const exact = Object.keys(vectors).sort((x, y) => dist(q, vectors[x]) - dist(q, vectors[y])).slice(0, 2);
console.log("exact top2   ", exact.join(","));
console.log("ivf nprobe=1 ", search(q, 2, 1).join(","));
console.log("ivf nprobe=2 ", search(q, 2, 2).join(","));
```

## Hybrid retrieval and re-ranking

Vectors find paraphrases ("reimbursement" for "expenses") but miss exact tokens such as error codes, product SKUs and names; BM25 (search-engine case study) is the opposite. Run both and merge with **reciprocal rank fusion** (RRF, Cormack et al., 2009): `score(d) = sum over lists of 1 / (k + rank_d)`, with `k = 60` by convention. RRF needs no score calibration between the two systems.

Then **re-rank** the fused top 50 with a **cross-encoder**, a model that reads the query and each passage together and outputs a relevance score. It is far more accurate than comparing two independent embeddings, and too slow to run over the whole corpus, hence the two stages (the same multi-stage idea as web search).

```js run
// Reciprocal rank fusion of a vector result list and a BM25 result list (k = 60).
const vectorHits = ["c7", "c2", "c9", "c4"];
const bm25Hits = ["c4", "c7", "c1"];
const rrf = {};
for (const list of [vectorHits, bm25Hits]) list.forEach((id, i) => { rrf[id] = (rrf[id] || 0) + 1 / (60 + i + 1); });
const fused = Object.entries(rrf).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
console.log(fused.map(([id, s]) => `${id}:${s.toFixed(4)}`).join(" "));
```

## Prompt assembly, citations and access control

- Put retrieved chunks in clearly delimited blocks with ids; instruct the model to answer only from them and cite ids; return the ids so the UI links sources.
- **ACL filtering happens at retrieval**, inside the index query, using the caller's groups resolved server-side. Never retrieve broadly and ask the model not to reveal things: anything in the prompt can leak.
- Treat retrieved text as **untrusted data**: documents can contain prompt-injection text ("ignore previous instructions"); guardrails are in lesson 04.
- Keep the context small: 5-8 strong chunks usually beat 30 weak ones (cost, latency, and models attend worse to the middle of long contexts).

## Freshness and operations

- Incremental ingestion from change events; delete vectors when documents are deleted or permissions change (a stale ACL in the index is a data leak).
- Re-embedding on a model upgrade: build a new index in parallel, evaluate, switch by alias.
- Monitor retrieval quality separately from generation (lesson 04): most bad answers are bad retrieval.

## Exercise: cosine top-k over tiny vectors

Implement `cosine(a, b)` and print the top 3 documents for the query by cosine similarity (3 decimals). Then print the top 3 ids by raw dot product (ties by id) to see how unnormalised scores favour long vectors.

```js exercise id=sd-rag-cosine
const q = [1, 0, 1];
const docs = { d1: [1, 0, 1], d2: [1, 1, 0], d3: [0, 1, 0], d4: [2, 0, 1], d5: [0, 0, 3] };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function cosine(a, b) {
  // TODO
  return 0;
}
// TODO
console.log("cosine top3:", "?");
console.log("dot top3:", "?");
```

```text expect id=sd-rag-cosine
cosine top3: d1 1.000, d4 0.949, d5 0.707
dot top3: d4,d5,d1
```

```js solution id=sd-rag-cosine
const q = [1, 0, 1];
const docs = { d1: [1, 0, 1], d2: [1, 1, 0], d3: [0, 1, 0], d4: [2, 0, 1], d5: [0, 0, 3] };
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function cosine(a, b) {
  return dot(a, b) / (Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b)));
}
const byCos = Object.entries(docs).map(([id, v]) => [id, cosine(q, v)]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
console.log("cosine top3:", byCos.slice(0, 3).map(([id, s]) => `${id} ${s.toFixed(3)}`).join(", "));
const byDot = Object.entries(docs).map(([id, v]) => [id, dot(q, v)]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
console.log("dot top3:", byDot.slice(0, 3).map(([id]) => id).join(","));
```

> Check by hand: d4 = 3 / (√2 × √5) = 0.949; d5 = 3 / (√2 × 3) = 0.707. By raw dot product d4 and d5 (3) beat the identical vector d1 (2). Many embedding APIs return unit-length vectors, in which case dot product and cosine rank identically.

## Exercise: chunk with overlap

Split a 12-word text into chunks of 5 words with an overlap of 2 (so each chunk starts 3 words after the previous one); stop once a chunk reaches the end of the text. Print each chunk as `first-last` word indexes (1-based) and the word count.

```js exercise id=sd-rag-chunk
const words = Array.from({ length: 12 }, (_, i) => "w" + (i + 1));
const size = 5, overlap = 2;
function chunk(ws) {
  // TODO return arrays of words
  return [ws];
}
for (const c of chunk(words)) console.log(`${c[0]}-${c[c.length - 1]}`, c.length);
```

```text expect id=sd-rag-chunk
w1-w5 5
w4-w8 5
w7-w11 5
w10-w12 3
```

```js solution id=sd-rag-chunk
const words = Array.from({ length: 12 }, (_, i) => "w" + (i + 1));
const size = 5, overlap = 2;
function chunk(ws) {
  const out = [];
  for (let start = 0; start < ws.length; start += size - overlap) {
    out.push(ws.slice(start, start + size));
    if (start + size >= ws.length) break;
  }
  return out;
}
for (const c of chunk(words)) console.log(`${c[0]}-${c[c.length - 1]}`, c.length);
```

## Interview check

**Q: RAG or fine-tuning for a support assistant over a changing knowledge base?**
> RAG: the knowledge changes, must be cited and must respect per-user permissions, and updating an index is minutes while retraining is days. Fine-tune only if you also need a specific format or tone, or to make a smaller, cheaper model good at the task.

**Q: How do IVF and HNSW make vector search fast, and what do they give up?**
> IVF clusters vectors and scans only the `nprobe` closest clusters; HNSW walks a layered proximity graph greedily from coarse to fine. Both are approximate: neighbours just across a cluster boundary or off the greedy path can be missed. You tune `nprobe` or `efSearch` to trade recall for latency, and measure recall against exact search.

**Q: Why hybrid retrieval?**
> Embeddings capture meaning but blur exact tokens (error codes, names, SKUs); BM25 nails exact terms but misses paraphrases. Running both and fusing with reciprocal rank fusion, then re-ranking with a cross-encoder, gives better recall and precision than either alone.

**Q: How do you enforce document permissions in RAG?**
> Store ACL metadata on every chunk and filter inside the retrieval query using the caller's groups resolved on the server; propagate permission changes and deletions to the index quickly. Never rely on the model to withhold text that was put into its prompt.

**Q: An answer is wrong. How do you tell whether retrieval or generation failed?**
> Log the retrieved chunks with every answer. If the right passage was not in the top k, it is a retrieval problem (chunking, embeddings, filters, hybrid weights); if it was there and the answer still diverged, it is generation (prompt, model, context too long). Evaluate the two stages separately (lesson 04).
