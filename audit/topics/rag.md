# RAG track: topic checklist (acceptance test)

Sources consulted:
- DataCamp, "Top 30 RAG Interview Questions and Answers for 2026" (https://www.datacamp.com/blog/rag-interview-questions)
- Analytics Vidhya, "40 RAG Interview Questions and Answers" (Feb 2026) (https://www.analyticsvidhya.com/blog/2026/02/rag-interview-questions-and-answers/)
- Anthropic, "Introducing Contextual Retrieval" (Sep 2024) and secondary write-ups of its numbers (https://www.anthropic.com/news/contextual-retrieval, https://gradientflow.com/contextual-retrieval-rag/)
- RAGAS metrics documentation (faithfulness, context precision/recall, response relevancy) (https://docs.ragas.io/en/latest/concepts/metrics/), NVIDIA NeMo RAG metrics docs (https://docs.nvidia.com/nemo-platform/documentation/evaluate-models/metrics/rag-metrics)
- Papers: Lewis et al. 2020 (RAG), Malkov and Yashunin 2016 (HNSW), Jégou et al. 2011 (PQ), Cormack et al. 2009 (RRF), Gao et al. 2022 (HyDE), Zheng et al. 2023 (step-back), Liu et al. 2023 (Lost in the Middle), Asai et al. 2023 (Self-RAG), Yan et al. 2024 (CRAG), Edge et al. 2024 (GraphRAG), Kusupati et al. 2022 (Matryoshka), Barnett et al. 2024 (Seven failure points), Greshake et al. 2023 (indirect prompt injection)
- Vendor docs for API shapes: pgvector README, Qdrant, Weaviate v4 client, Pinecone, Chroma, FAISS wiki, LangChain/LlamaIndex, sentence-transformers, OWASP Top 10 for LLM Applications

Status legend: Covered = explanation that survives follow-ups plus a runnable experiment or exercise. Paths are `content/rag/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Why RAG: knowledge cut-off, hallucination, private data; parametric vs non-parametric | 01/01 | Covered |
| 2 | RAG vs fine-tuning vs long context (cost model, prompt caching, RAFT) | 01/02 | Covered |
| 3 | Naive pipeline end to end: load, chunk, embed, index, retrieve, prompt, generate | 01/03 | Covered |
| 4 | Document loading and parsing: HTML, tables, PDFs, OCR, metadata | 02/01 | Covered |
| 5 | Chunking: fixed, overlap, recursive, sentence, token-based (experiment) | 02/02 | Covered |
| 6 | Semantic and structure-aware chunking, shoot-out | 02/03 | Covered |
| 7 | Embeddings: TF-IDF, hashing, LSA, neural bi-encoders, contrastive training | 03/01 | Covered |
| 8 | Cosine vs dot vs L2, normalization, dimensionality, Matryoshka, quantization | 03/02 | Covered |
| 9 | Choosing a model, MTEB, input types, fine-tuning embeddings | 03/03 | Covered |
| 10 | Brute force and IVF (recall vs work measured) | 04/01 | Covered |
| 11 | HNSW implemented from scratch, M / ef tuning, neighbour heuristic | 04/02 | Covered |
| 12 | Product quantization, re-ranking, index family trade-offs | 04/03 | Covered |
| 13 | Vector databases (Chroma, pgvector, Pinecone, Qdrant, Weaviate, FAISS), upserts/deletes | 05/01 | Covered |
| 14 | Metadata filtering: pre/post/filter-aware, selectivity | 05/02 | Covered |
| 15 | BM25 implemented, k1/b, analyzers, SPLADE | 06/01 | Covered |
| 16 | Hybrid search and reciprocal rank fusion implemented, weighted fusion | 06/02 | Covered |
| 17 | Reranking with cross-encoders (simulated), ColBERT, depth vs latency | 06/03 | Covered |
| 18 | Query rewriting and multi-query | 07/01 | Covered |
| 19 | HyDE, step-back, decomposition | 07/02 | Covered |
| 20 | Prompt construction, token budget, lost in the middle, reordering | 09/01 | Covered |
| 21 | Citations, grounding, abstention | 09/02 | Covered |
| 22 | Retrieval metrics: recall@k, precision@k, MRR, MAP, nDCG implemented | 12/01 | Covered |
| 23 | Generation metrics a la RAGAS: faithfulness, answer relevance, context precision/recall | 12/02 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Parent-document / small-to-big, sentence window, auto-merging | 08/01 | Covered |
| 2 | Multi-vector: hypothetical questions, summary indexes, RAPTOR mention | 08/02 | Covered |
| 3 | Contextual retrieval and contextual chunk headers | 08/03 | Covered |
| 4 | Conversational RAG: query condensation, memory | 09/03 | Covered |
| 5 | Structured data and text-to-SQL RAG, SQL safety | 10/01 | Covered |
| 6 | GraphRAG: graph construction, traversal, communities and summaries | 10/02 | Covered |
| 7 | Agentic RAG: routing and iterative retrieval | 11/01 | Covered |
| 8 | Self-RAG and corrective RAG (LangGraph) | 11/02 | Covered |
| 9 | Multimodal RAG (captions, CLIP, ColPali) | 11/03 | Covered |
| 10 | Golden sets, synthetic generation, LLM-as-judge calibration, kappa | 12/03 | Covered |
| 11 | Observability: tracing, metrics, tools | 12/04 | Covered |
| 12 | Freshness, incremental updates, re-indexing, blue/green | 13/01 | Covered |
| 13 | Permission-aware retrieval and multi-tenancy | 13/02 | Covered |
| 14 | Caching (exact, semantic, prompt), cost and latency | 13/03 | Covered |
| 15 | Prompt injection through documents | 13/04 | Covered |
| 16 | Failure analysis checklist (seven failure points) | 13/05 | Covered |
| 17 | Significance testing of retrieval changes (paired bootstrap) | 12/01 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | What is RAG and why use it? | 01/01, 14/01 | Covered |
| 2 | Walk through a production RAG pipeline | 01/03, 14/01 | Covered |
| 3 | RAG vs fine-tuning vs long context | 01/02 | Covered |
| 4 | How do you choose chunk size and strategy? | 02/02, 02/03 | Covered |
| 5 | How do embeddings work, how do you pick a model? | 03/01, 03/03 | Covered |
| 6 | Cosine vs dot vs Euclidean | 03/02 | Covered |
| 7 | Explain HNSW and its parameters | 04/02 | Covered |
| 8 | IVF, PQ, which index when | 04/01, 04/03 | Covered |
| 9 | Why hybrid search, how to fuse (RRF) | 06/02 | Covered |
| 10 | What does a reranker do? | 06/03 | Covered |
| 11 | How do you fix queries retrieval misses? | 07/01, 07/02, 08/02 | Covered |
| 12 | What is contextual retrieval? | 08/03 | Covered |
| 13 | How do you evaluate a RAG system? | 12/01-12/03 | Covered |
| 14 | How do you reduce hallucinations? | 09/02, 11/02 | Covered |
| 15 | Multi-turn conversations | 09/03 | Covered |
| 16 | Document permissions | 13/02 | Covered |
| 17 | Prompt injection | 13/04 | Covered |
| 18 | Keeping the index fresh | 13/01 | Covered |
| 19 | Reducing latency and cost | 13/03 | Covered |
| 20 | GraphRAG / agentic RAG: when? | 10/02, 11/01, 11/02 | Covered |

## Common hands-on tasks
| # | Task | Lesson | Status |
|---|---|---|---|
| 1 | Build a minimal RAG pipeline from scratch | 01/03 (run + exercise) | Covered |
| 2 | Parse HTML and serialise a table | 02/01 (exercise) | Covered |
| 3 | Implement and compare chunkers | 02/02, 02/03 (exercises) | Covered |
| 4 | Build TF-IDF/hashing/LSA embeddings and evaluate | 03/01 (run + exercise) | Covered |
| 5 | Binary quantization with rescoring | 03/02 (exercise) | Covered |
| 6 | IVF index and nprobe tuning | 04/01 (exercise) | Covered |
| 7 | HNSW from scratch and M tuning | 04/02 (run + exercise) | Covered |
| 8 | Product quantization and memory sizing | 04/03 (run + exercise) | Covered |
| 9 | Upsert with stale-chunk deletion | 05/01 (exercise) | Covered |
| 10 | Filtered search strategies | 05/02 (run + exercise) | Covered |
| 11 | Implement BM25 | 06/01 (exercise) | Covered |
| 12 | Implement RRF | 06/02 (exercise) | Covered |
| 13 | Two-stage retrieval with reranker threshold | 06/03 (exercise) | Covered |
| 14 | Multi-query and HyDE fusion | 07/01, 07/02 (exercises) | Covered |
| 15 | Sentence window, question keys, contextual chunks | 08/01-08/03 (exercises) | Covered |
| 16 | Context reordering and citation verification | 09/01, 09/02 (exercises) | Covered |
| 17 | Query condensation | 09/03 (exercise) | Covered |
| 18 | Text-to-SQL with a guard | 10/01 (exercise) | Covered |
| 19 | Knowledge graph traversal | 10/02 (run + exercise) | Covered |
| 20 | Router and CRAG loop | 11/01, 11/02 (exercises) | Covered |
| 21 | Retrieval metrics, MAP, context precision, Cohen's kappa | 12/01-12/03 (exercises) | Covered |
| 22 | Incremental sync, secure search, safe semantic cache, injection detection | 13/01-13/04 (exercises) | Covered |
| 23 | Capacity math for a 10M-document design | 14/03 (run + exercise) | Covered |
| 24 | Debug a broken pipeline | 14/04 (exercise) | Covered |
| 25 | Real local RAG (sentence-transformers + FAISS + BM25 + cross-encoder + Ollama) | workbench/ai-lab/rag/local_rag.py | Covered (static, runs locally) |

## Auditor additions (2026-10-27)
Sources re-checked: Anthropic "Introducing Contextual Retrieval" (primary, figures confirmed), platform.claude.com docs (citations, search results, prompt caching), docs.ragas.io (metrics, collections API), docs.langchain.com (create_agent, middleware), docs.voyageai.com, docs.cohere.com (embed, rerank), pgvector/Weaviate/Chroma docs, Microsoft GraphRAG CLI docs, Analytics Vidhya 40 RAG questions (Feb 2026), techinterview.org RAG evaluation questions.

| # | Item | Kind | Lesson | Status |
|---|---|---|---|---|
| A1 | Late chunking / contextualized chunk embeddings (voyage-context-3) | Senior | 08/03 (section + `late-chunk`) | Covered |
| A2 | Prompt-caching economics: TTLs, 1.25x/2x write, 0.1x read, minimum prefix | Senior | 01/02, 13/03 (`cache-breakeven`, `prompt-cache-cost`) | Covered |
| A3 | pgvector 0.8 iterative index scans for filtered ANN | Senior | 05/02 | Covered |
| A4 | Engine fusion variants (relativeScoreFusion, DBSF, ES rank_constant) | Senior | 06/02 (`convex-minmax`) | Covered |
| A5 | Execution accuracy for text-to-SQL eval | Senior | 10/01 (`exec-accuracy`) | Covered |
| A6 | Judge position bias in pairwise LLM-as-judge | Senior | 12/03 (`pair-bias`) | Covered |
| A7 | Output-side exfiltration defence (URL/markdown-image allowlist) | Senior | 13/04 (`output-allowlist`) | Covered |
| A8 | Q: "Faithfulness is 73%: diagnose and fix" (retrieval vs generation split) | Top-20 adj. | 01/01 `openbook-misses`, 13/05, 14/04 | Covered |
