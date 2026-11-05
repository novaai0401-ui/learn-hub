# AI 11: The Python AI stack and AI UIs (ai-libraries): topic checklist (acceptance test)

Sources consulted:
- Gradio 6 migration guide and "Creating a chatbot fast" (https://gradio.app/guides/gradio-6-migration-guide/, https://gradio.app/guides/creating-a-chatbot-fast)
- Streamlit chat elements API reference and 2026 release notes (https://docs.streamlit.io/develop/api-reference/chat)
- AI SDK 6 migration guide (https://ai-sdk.dev/docs/migration-guides/migration-guide-6-0)
- PyTorch 2.9 release blog (https://pytorch.org/blog/pytorch-2-9/)
- Hugging Face, "Transformers v5: simple model definitions powering the AI ecosystem" (https://huggingface.co/blog/transformers-v5)
- instructor docs and "What's new in instructor v2" (https://github.com/567-labs/instructor)
- Pydantic v2 docs (https://docs.pydantic.dev/latest/), scikit-learn user guide and API design paper (Buitinck et al., 2013), SciPy reference
- Interview question lists: Scikit-Learn interview questions (https://singhsidhukuldeep.github.io/Interview-Questions/Scikit-Learn), Adaface PyTorch interview questions (https://www.adaface.com/blog/pytorch-interview-questions/), Coursera ML interview prep guide (https://www.coursera.org/resources/machine-learning-interview-prep-guide)
- PyPI version index (checked 2026-11-05) for the workbench pins: gradio 6.31.0, streamlit 1.66.1, anthropic 2.5.0

Status legend: Covered = real explanation (with an "Explain it like I'm 10" opener) plus a runnable example or exercise. Paths are `content/ai-libraries/<module>/<lesson>`.
Pydantic basics are linked to the FastAPI track (03-pydantic-v2, 09-structure/02) rather than repeated.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Map of the stack; numpy arrays and JSON as shared currencies | 01/01 | Covered |
| 2 | uv, lockfiles, environments, CUDA driver/runtime/wheel layers | 01/02 | Covered |
| 3 | numpy broadcasting, views vs copies, dtypes, stable softmax | 01/03 | Covered |
| 4 | Pydantic for structured LLM output: schema, model_validate_json, retry with errors | 02/01 | Covered |
| 5 | Tool definitions from models, discriminated unions, semantic validators, validation context | 02/02 | Covered |
| 6 | Settings, SecretStr, schema versioning | 02/03 | Covered |
| 7 | sklearn estimator contract: fit/predict/transform, underscore attributes, clone | 03/01 | Covered |
| 8 | Pipelines and ColumnTransformer, leakage prevention | 03/02 | Covered |
| 9 | Model selection: splitters, GridSearchCV/RandomizedSearchCV, metrics | 03/03 | Covered |
| 10 | Custom transformers, embeddings in pipelines, joblib/skops persistence | 03/04 | Covered |
| 11 | scipy.optimize: minimize methods, curve_fit | 04/01 | Covered |
| 12 | scipy.stats: distributions, paired tests, bootstrap CI, chi-square | 04/02 | Covered |
| 13 | scipy.sparse formats and TF-IDF similarity | 04/03 | Covered |
| 14 | matplotlib Figure/Axes, Agg backend, training plots | 04/04 | Covered |
| 15 | PyTorch tensors, dtypes, devices, sync | 05/01 | Covered |
| 16 | Autograd (rebuilt engine) | 05/02 | Covered |
| 17 | nn.Module, training loop, state_dict | 05/03 | Covered |
| 18 | Dataset, DataLoader, collate, workers | 05/04 | Covered |
| 19 | JAX jit, grad, vmap (numpy re-implementations) | 06/01 | Covered |
| 20 | transformers pipeline, Auto classes, chat templates, generate and decoding | 07/01 | Covered |
| 21 | Tokenizers and BPE | 07/02 | Covered |
| 22 | datasets: map/filter/split, Arrow, streaming | 07/03 | Covered |
| 23 | Ollama: CLI, REST, NDJSON streaming, Modelfile, OpenAI-compatible endpoint | 08/01 | Covered |
| 24 | Anthropic and OpenAI SDKs, tool-use loop | 09/01 | Covered |
| 25 | Gradio Blocks/ChatInterface (Gradio 6) | 11/01 | Covered |
| 26 | Streamlit rerun model, session_state, caching, chat elements | 11/02 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | torch.compile internals, graph breaks, recompiles; AMP and GradScaler; resumable checkpoints | 05/05 | Covered |
| 2 | JAX PRNG keys, functional training with Optax | 06/02 | Covered |
| 3 | PEFT/LoRA maths, QLoRA, merging adapters | 07/04 | Covered |
| 4 | Hub revisions, cache layout, safetensors format, trust_remote_code | 07/05 | Covered |
| 5 | llama.cpp, GGUF, quant types, block quantization, memory and KV cache estimates | 08/02 | Covered |
| 6 | Streaming SSE events, partial tool JSON, cancellation, proxies | 09/02 | Covered |
| 7 | instructor vs native structured outputs vs constrained decoding (outlines) | 09/03 | Covered |
| 8 | Vector DB clients (Chroma, Qdrant, pgvector), metrics, idempotent ingestion, tenancy | 10/01 | Covered |
| 9 | MLflow 3 and W&B: runs, registry aliases, sweeps, LLM tracing | 10/02 | Covered |
| 10 | Chainlit lifecycle, steps, auth, data layer | 11/03 | Covered |
| 11 | Vercel AI SDK 7 (v6 to v7 renames): streamText, useChat parts, tools, Python backend speaking the UI stream protocol | 12/01 | Covered |
| 12 | AI UX: citations, uncertainty, refusals, feedback, confirmation for side effects | 12/02 | Covered |
| 13 | Streaming UI engineering: partial markdown, sanitizing, image exfiltration, throttling, a11y | 12/03 | Covered |
| 14 | Statistical comparison of models and prompts (McNemar, bootstrap, multiple comparisons) | 04/02, 13/01 | Covered |

## Top 20 interview questions
All twenty are answered in 13/01 with follow-ups; each also has its home lesson.
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | Stack for a RAG chatbot | 13/01, 01/01 | Covered |
| 2 | Reliable structured output | 02/01, 09/03 | Covered |
| 3 | fit/transform/predict and constructor rules | 03/01 | Covered |
| 4 | Data leakage and pipelines | 03/02 | Covered |
| 5 | How autograd works | 05/02 | Covered |
| 6 | The training loop | 05/03 | Covered |
| 7 | torch.compile and graph breaks | 05/05 | Covered |
| 8 | bf16 vs fp16, GradScaler | 05/05 | Covered |
| 9 | JAX vs PyTorch | 06/01 | Covered |
| 10 | Tokenizer effects on cost and behaviour | 07/02 | Covered |
| 11 | LoRA and QLoRA with numbers | 07/04 | Covered |
| 12 | safetensors and revision pinning | 07/05 | Covered |
| 13 | Ollama vs llama.cpp vs vLLM | 08/01, 08/02 | Covered |
| 14 | Quantization choice | 08/02 | Covered |
| 15 | Tool-use loop | 09/01 | Covered |
| 16 | Streaming to the browser | 09/02, 12/01 | Covered |
| 17 | Gradio vs Streamlit vs Chainlit vs React | 11/03 | Covered |
| 18 | Trustworthy AI UX | 12/02 | Covered |
| 19 | Comparing prompts/models statistically | 04/02 | Covered |
| 20 | Reproducible AI environments | 01/02 | Covered |

## Common hands-on tasks
| # | Task | Lesson (exercise id) | Status |
|---|---|---|---|
| 1 | Validate LLM JSON and collect errors | 02/01 (invoices) | Covered |
| 2 | Context-aware citation validator | 02/02 (cites) | Covered |
| 3 | Write a custom sklearn estimator / transformer | 03/01 (meanclf), 03/04 (topwords) | Covered |
| 4 | Build a ColumnTransformer pipeline | 03/02 (ctcols) | Covered |
| 5 | Implement k-fold splitting | 03/03 (kfold) | Covered |
| 6 | A/B significance test | 04/02 (chi) | Covered |
| 7 | Build CSR by hand | 04/03 (csr) | Covered |
| 8 | Write autograd backward for a new op | 05/02 (pow) | Covered |
| 9 | Padding collate_fn | 05/04 (collate) | Covered |
| 10 | Estimate GPU memory for a model | 05/01 (mem), 08/02 (fit) | Covered |
| 11 | Train a BPE tokenizer | 07/02 (run cell), offsets exercise | Covered |
| 12 | LoRA parameter budget | 07/04 (lora) | Covered |
| 13 | Parse a streaming response (NDJSON, SSE) | 08/01 (run), 09/02 (run, ttft) | Covered |
| 14 | Tool-use loop against a fake client; convert tool schemas | 09/01 (run, convert) | Covered |
| 15 | Constrained-decoding token mask | 09/03 (mask) | Covered |
| 16 | Vector client with filters, metric equivalence | 10/01 (run, metrics) | Covered |
| 17 | Experiment leaderboard | 10/02 (board) | Covered |
| 18 | Gradio history normalization; Streamlit cache choice | 11/01 (hist), 11/02 (cache) | Covered |
| 19 | Render AI SDK message parts; citations; feedback records; link sanitizer | 12/01 (render), 12/02 (feedback), 12/03 (links) | Covered |
| 20 | Build-a-tool round: triage tool with baseline and eval | 13/03 (run, report) + workbench/ai-lab/ai-libraries | Covered |

## Auditor additions (independent audit, 2026-11-05)

Extra sources: Hugging Face Accelerate, "Gradient synchronization" (https://huggingface.co/docs/accelerate/concept_guides/gradient_synchronization);
Transformers docs, "Caching" and "KV cache strategies" (https://huggingface.co/docs/transformers/cache_explanation, https://huggingface.co/docs/transformers/kv_cache);
scikit-learn imbalance/calibration threads (https://mail.python.org/pipermail/scikit-learn/2020-November/003920.html,
https://pretalx.com/euroscipy-2026/speaker/DDGQHA/); AI SDK "Migrate AI SDK 6.x to 7.0" (https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0);
Anthropic structured outputs (https://platform.claude.com/docs/en/build-with-claude/structured-outputs).

| # | Kind | Item | Lesson | Status |
|---|---|---|---|---|
| C27 | Core | Native structured outputs: Anthropic `output_config.format` / `messages.parse`, OpenAI `responses.parse` | 09/01 | Covered |
| S15 | Senior | Distributed training: DDP all-reduce via hooks, FSDP sharding, `no_sync`, `DistributedSampler.set_epoch` | 05/03 | Covered |
| S16 | Senior | KV cache in `generate()`: cost, DynamicCache vs StaticCache, `use_cache` | 07/01 | Covered |
| S17 | Senior | Class imbalance: class_weight vs calibration vs threshold tuning, PR-AUC | 03/03 | Covered |
| H21 | Hands-on | Gradient accumulation equivalence and effective-batch planning | 05/03 (run, accum) | Covered |
| H22 | Hands-on | Implement a KV cache and check it equals full recompute | 07/01 (kvcache) | Covered |
| H23 | Hands-on | Precision/recall/F1 by hand; reweighting experiment | 03/03 (prf, run) | Covered |
| H24 | Hands-on | GradScaler dynamic scale simulation | 05/05 (scaler) | Covered |

Counts after the audit: core 27/27, senior 17/17, top-20 20/20, hands-on 24/24 Covered.

Simulations (stated in each lesson): PyTorch, JAX, transformers, PEFT, Hub, Ollama, llama.cpp, LLM SDKs, instructor/outlines,
vector DBs, MLflow/W&B, Gradio, Streamlit, Chainlit and the AI SDK are taught with real code in static fences and
faithful numpy/pure-Python re-implementations in runnable cells. matplotlib is static (not in the allowed runtime set).
