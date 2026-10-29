# Audit: rag track (2026-10-27)

Independent audit. Every lesson body (shared 487-line setup elided, read once) was read in full by the auditor team, every run cell was executed against its prose, every exercise expect was re-derived by hand.

## Final scores
| Category | Items | Covered | Partial | Missing | % |
|---|---|---|---|---|---|
| Core | 23 | 23 | 0 | 0 | 100% |
| Senior | 17 + 7 additions = 24 | 24 | 0 | 0 | 100% |
| Top-20 questions | 20 (+1 adjacent) | 21 | 0 | 0 | 100% |
| Hands-on tasks | 25 | 25 | 0 | 0 | 100% |

Round history: R1 audit: core 23/23, senior 17/17 on the author list but 6 of 7 auditor additions were Partial (mentioned without exercise or exact facts) and late chunking was Missing; exercise depth 1 per lesson (43). R2 fill: 42 exercises added (85 total), late chunking added, facts fixed. R2 re-grade: all Covered. 2 rounds.

Verify: `43 lessons, 85 exercises, 85 passed, 0 failed, 0 structural problems, 0 run-cell warnings`.

## Per-item grades (evidence)
Author checklist items all Covered at the lesson listed in audit/topics/rag.md, with these carrying sections:
01/01 "The problem", "Closed book vs open book"; 01/02 comparison table, "Run the numbers", cache paragraph; 01/03 "All seven stages", real-tools fence; 02/01 HTML parsing, Tables, PDFs; 02/02 chunkers, size/overlap experiment, tokens not characters; 02/03 semantic, structure-aware, shoot-out; 03/01 from-scratch embeddings, InfoNCE; 03/02 metrics, dimensions, Matryoshka, quantization; 03/03 MTEB, landscape, fine-tuning; 04/01 exact search, IVF; 04/02 implementation, neighbour heuristic, production knobs + defaults table; 04/03 PQ, ADC, rerank depth; 05/01 client snippets, upserts/stale chunks; 05/02 pre/post/filter-aware, iterative scan; 06/01 BM25, k1/b, SPLADE; 06/02 RRF, convex fusion, engine fusion; 06/03 cross-encoder, ColBERT, depth; 07/01 rewriting, multi-query, self-query; 07/02 HyDE, step-back, decomposition; 08/01 small-to-big, sentence window, auto-merge; 08/02 summaries, hypothetical questions, RAPTOR; 08/03 contextual retrieval, cost, late chunking; 09/01 budget, lost-in-the-middle, reorder, packing; 09/02 citations API, grounding, abstention; 09/03 condensation, memory; 10/01 text-to-SQL, guard, execution accuracy; 10/02 graph construction, local/global/DRIFT, LightRAG; 11/01 router, iterative loop, create_agent; 11/02 Self-RAG tokens, CRAG, grader PR; 11/03 captions, CLIP, ColPali MaxSim; 12/01 recall/precision/MRR/MAP/nDCG, bootstrap; 12/02 RAGAS metrics + API; 12/03 golden sets, kappa, position bias; 12/04 tracing, OTel GenAI, percentiles; 13/01 sync, re-index blue/green; 13/02 permission-aware retrieval, tenancy models; 13/03 cost model, semantic cache, prompt caching; 13/04 injection layers, output allowlist; 13/05 seven failure points; 14/01-04 top-20, rapid-fire, 10M design, debugging.

## Exercises added (42)
openbook-misses, cache-breakeven, sentence-vs-doc, dedupe-boilerplate, token-budget, semantic-minmax, infonce-hand, int8-quant, matryoshka-budget, ivf-nlist, hnsw-levels, hnsw-ef-target, pq-adc, pq-rerank-depth, hash-reingest, postfilter-fetch, bm25-idf, bm25-saturation, convex-minmax, colbert-maxsim, rerank-depth, self-query, decompose-parallel, auto-merge, summary-route, ctx-cache-breakeven, late-chunk, pack-budget, cite-spans, exec-accuracy, graph-path, iter-steps, grader-pr, maxsim, ndcg-gain, recall-prec-k, faith-abstain, pair-bias, p95-rank, prompt-cache-cost, output-allowlist, pq-sizes.

## Hand-checked expects (selection)
12/01: recall@3 0.3333, recall@5 0.6667, p@5 0.4, MRR 0.5, AP (1/2+2/4)/3 = 0.3333, nDCG (2^g-1)/log2(i+1) = 4.847/9.393 = 0.5161. 06/02 rrf-impl: d4 = 2/64 > 1/61; k=1 -> 1/2, 1/2, 2/5. 06/01 tf=2 -> 1.429, bm25-idf [3.029, 0.693, 0.016]. 12/03 kappa (0.85-0.55)/0.45 = 0.6667. 12/02 ctx-prec 1.0/0.5833/0.8333/0. 14/02 whiteboard 61.44/3.84/65.28/19.2. 14/03 shards 2.27 -> 3. 04/03 pq-bytes 30.72/0.96/0.48 GB. 08/03 ctx-cost 328M/60M/4M tokens. 09/01 reorder traced. 03/01 InfoNCE log(1+e^-1)=0.3133, log 4=1.3863. 13/03 prompt-cache-cost 6.0 / 0.669. All existing expects were correct; none needed fixing.

## Fact corrections
- 08/03: Contextual Retrieval now quotes Anthropic's post directly: top-20 failure rate 5.7% -> 3.7% (-35%, contextual embeddings) -> 2.9% (-49%, + contextual BM25) -> 1.9% (-67%, + rerank 150 -> 20); Claude 3 Haiku; 50-100 token contexts; $1.02 per M document tokens (800-token chunks, 8k docs). 14/01 Q12 aligned.
- 03/03: Voyage current models voyage-4-large/4/4-lite/4-nano, voyage-code-4 (voyage-3.5 etc. earlier); Cohere embed-v5.0-pro/fast added, v4 1536 d.
- 06/03: Cohere rerank-v3.5 -> rerank-v4.0-pro (v5.0 listed); Voyage rerank-2.5 -> rerank-3.
- 01/02, 13/03: prompt caching exact multipliers (1.25x 5-min write, 2x 1-h write, 0.1x read), TTL refresh, minimum prefix 512-4096 tokens, 4 breakpoints.
- 11/01: create_agent args (model, tools, system_prompt, middleware, response_format, checkpointer), ToolCallLimitMiddleware, create_react_agent deprecated.
- 12/02: RAGAS collections API added; legacy evaluate() marked deprecated in 0.4.
- 07/01, 08/01, 08/02: LangChain 1.x paths langchain_classic.retrievers.*, langchain_core.stores.
- 10/02: graphrag query CLI syntax (positional query, --method local|global|drift|basic).
- 09/02: full Citations API reference (char/page/content_block/search_result locations).
- 06/02: static SQL bug, `lex` CTE LIMIT without ORDER BY.
- 04/01: "recall grows linearly" -> diminishing returns. 04/02: pgvector/Milvus "HNSW default" softened; defaults table. 05/01: misleading dump() comment. 13/04: OWASP LLM08:2025 named.

## sqlite3 in the browser
10/01 uses `import sqlite3` as a top-level statement in every cell that needs it. src/runners/python.ts calls `pyodide.loadPackagesFromImports(setup + code)` before running, and Pyodide 0.27's lockfile maps the `sqlite3` import to its unvendored sqlite3 package, so it loads. No runner change needed. Not exercised in a live browser.

## Not fully verified
OWASP 2025 page, Qdrant/Pinecone tenancy wording, some HNSW default rows (pgvector, Qdrant, FAISS), and the `run_limit` Python arg name were checked from memory or secondary pages, not fetched.


## Follow-up fact checks (2026-10-29)
- 04-vector-search/02-*.md HNSW defaults table. pgvector m=16, ef_construction=64, hnsw.ef_search=40 confirmed (https://github.com/pgvector/pgvector#hnsw). Qdrant m=16, ef_construct=100 confirmed (https://github.com/qdrant/qdrant/blob/master/config/config.yaml); search ef "initialized to ef_construct" confirmed (https://github.com/qdrant/qdrant/blob/master/lib/segment/src/index/hnsw_index/config.rs). FAISS efConstruction=40, efSearch=16 confirmed (https://github.com/facebookresearch/faiss/blob/main/faiss/impl/HNSW.h). Weaviate maxConnections=32, efConstruction=128, ef=-1 with dynamicEfMin 100 / dynamicEfMax 500 confirmed (https://docs.weaviate.io/weaviate/config-refs/schema/vector-index). Chroma 16/100/100 confirmed (https://docs.trychroma.com/docs/collections/configure). Elasticsearch m=16, ef_construction=100 confirmed (https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector); corrected the row from "Elasticsearch / OpenSearch" to Elasticsearch only (OpenSearch defaults not checked). Milvus was missing: added row M=30, efConstruction=360, ef=max(limit,16) (https://milvus.io/docs/hnsw.md).
- 13-production/04-*.md OWASP Top 10 for LLM Applications 2025: LLM01:2025 Prompt Injection and LLM08:2025 Vector and Embedding Weaknesses confirmed. No change. Source: https://genai.owasp.org/llm-top-10/
- 13-production/02-access-control-and-multi-tenancy.md: Pinecone "one namespace per tenant; every operation targets one namespace" confirmed (https://docs.pinecone.io/guides/index-data/implement-multitenancy). Qdrant single collection with `is_tenant: true` payload index (co-located storage) and user-defined shard keys for large tenants confirmed (https://qdrant.tech/documentation/guides/multiple-partitions/). No change.
