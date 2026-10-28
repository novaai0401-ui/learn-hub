# LLM internals track (AI 2): topic checklist (acceptance test)

Sources consulted:
- Vaswani et al., "Attention Is All You Need" (2017) and the Hugging Face LLM Course (tokenizers chapter: BPE, WordPiece, Unigram) (https://arxiv.org/abs/1706.03762, https://huggingface.co/learn/llm-course/chapter6)
- Karpathy, nanoGPT and minbpe repositories; "Let's build GPT" (https://github.com/karpathy/nanoGPT, https://github.com/karpathy/minbpe)
- Hoffmann et al., "Training Compute-Optimal Large Language Models" (Chinchilla, 2022); Kaplan et al., "Scaling Laws for Neural Language Models" (2020); Schaeffer et al., "Are Emergent Abilities of LLMs a Mirage?" (2023)
- Su et al., RoFormer/RoPE (2021); Press et al., ALiBi (2022); Dao et al., FlashAttention 1-3 (2022-2024); Ainslie et al., GQA (2023)
- Kwon et al., vLLM / PagedAttention (2023) and vLLM docs incl. speculative decoding (https://docs.vllm.ai/); Leviathan et al. / Chen et al., speculative sampling (2023)
- Frantar et al., GPTQ (2022); Lin et al., AWQ (2023); Dettmers et al., LLM.int8() and QLoRA; llama.cpp GGUF docs
- Hugging Face Transformers docs: generation strategies, KV cache, perplexity of fixed-length models (https://huggingface.co/docs/transformers/)
- Kalai et al. (OpenAI), "Why Language Models Hallucinate" (2025)
- Interview-question lists: techinterview.org "What LLM interviewers actually ask about transformers" (https://www.techinterview.org/post/3233476821/what-llm-interviewers-ask-about-transformers/), letsdatascience "50 LLM and AI engineer interview questions for 2026" (https://letsdatascience.com/blog/50-llm-and-ai-engineer-interview-questions-for-2026), InfraLens transformer interview notes (https://fusheng-ji.github.io/InfraLens/interview/transformer.html), AIxFunda AI engineer interview prep (https://aixfunda.substack.com/p/ai-engineer-interview-prep-qa-2)

Status legend: Covered = real explanation plus a runnable example or exercise. Paths are `content/llm-internals/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Language modelling as next-token prediction, chain rule, cross-entropy, perplexity | 01/01 | Covered |
| 2 | Teacher forcing vs autoregressive generation | 01/01, 06/01 | Covered |
| 3 | Count-based bigram model, sampling, add-k smoothing | 01/02 | Covered |
| 4 | Neural bigram, softmax-CE gradient, scatter-add for lookups | 01/03 | Covered |
| 5 | N-grams, sparsity, interpolation/backoff, Kneser-Ney idea, Bengio NPLM | 01/04 | Covered |
| 6 | Tokenization trade-offs: chars, words, subwords; OOV; cost of length | 02/01 | Covered |
| 7 | BPE training and encoding implemented | 02/02 | Covered |
| 8 | WordPiece (score, longest-match), Unigram (Viterbi), SentencePiece | 02/03 | Covered |
| 9 | Byte-level BPE, pre-tokenization regex, special tokens, tiktoken | 02/04 | Covered |
| 10 | Token counting and API cost / context implications | 02/04 | Covered |
| 11 | Embeddings, weight tying, permutation equivariance | 03/01 | Covered |
| 12 | Sinusoidal and learned positional encodings | 03/01 | Covered |
| 13 | RoPE implemented and proven relative; ALiBi implemented | 03/02 | Covered |
| 14 | Attention derived: averaging, softmax mask, Q/K/V | 04/01 | Covered |
| 15 | Why sqrt(dk), causal and padding masks, softmax/log-softmax numerics | 04/02 | Covered |
| 16 | Multi-head attention, reshapes, parameter and FLOP counts | 04/03 | Covered |
| 17 | Residual stream, LayerNorm vs RMSNorm, pre-norm vs post-norm | 05/01 | Covered |
| 18 | MLP, GELU, SiLU, SwiGLU | 05/02 | Covered |
| 19 | Full decoder-only forward pass; parameter counting (GPT-2 124M exactly) | 05/03 | Covered |
| 20 | Encoder-only vs decoder-only vs encoder-decoder (BERT, GPT, T5), MLM, span corruption | 05/04 | Covered |
| 21 | Data, splits, batching, packing | 06/01 | Covered |
| 22 | Hand-written backward pass for the whole GPT with gradient check | 06/02 | Covered |
| 23 | AdamW, warmup + cosine, gradient clipping | 06/03 | Covered |
| 24 | Training a tiny GPT end to end: loss down, eval loss, overfitting, early stopping | 06/04 | Covered |
| 25 | Sampling from the trained model, memorisation | 06/05 | Covered |
| 26 | Greedy, temperature, top-k, top-p, min-p implemented | 07/01 | Covered |
| 27 | Beam search, length normalisation, repetition/frequency/presence penalties | 07/02 | Covered |
| 28 | KV cache implemented, speed-up measured in multiply-adds | 08/01 | Covered |
| 29 | Evaluation of base models: perplexity implemented (strided), bits per byte | 12/02 | Covered |

## Senior topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | KV-cache sizing, prefill vs decode, memory-bound decoding and the roofline | 08/02 | Covered |
| 2 | MQA and GQA implemented; MLA implemented (see auditor item 19) | 08/02 | Covered |
| 3 | Pretraining data pipelines, filtering, exact and MinHash dedup, decontamination | 09/01 | Covered |
| 4 | Mixed precision (fp16/bf16/fp8, loss scaling) | 09/02 | Covered |
| 5 | Data/tensor/pipeline/sequence parallelism, ZeRO stages, FSDP | 09/02 | Covered |
| 6 | Scaling laws (Kaplan), Chinchilla compute-optimal, over-training | 09/03 | Covered |
| 7 | Emergent abilities debate (metric artefacts) | 09/03 | Covered |
| 8 | Mixture of Experts: top-k routing, load-balancing loss, capacity, active params | 10/01 | Covered |
| 9 | FlashAttention (online softmax implemented), sliding-window attention | 10/02 | Covered |
| 10 | Long-context toolbox: RoPE scaling (PI/NTK/YaRN), ring attention, lost in the middle | 03/02, 10/02 | Covered |
| 11 | int8/int4 quantization implemented with error measured; outliers | 11/01 | Covered |
| 12 | GPTQ, AWQ (activation-aware experiment), GGUF, bitsandbytes, QLoRA, FP8 | 11/02 | Covered |
| 13 | Continuous batching and PagedAttention (simulated), prefix caching, disaggregation | 11/03 | Covered |
| 14 | Speculative decoding (rejection sampling simulated, losslessness verified) | 11/04 | Covered |
| 15 | Multimodal basics: ViT patches, CLIP, LLaVA-style projector | 12/01 | Covered |
| 16 | Benchmarks (MMLU, HellaSwag, GSM8K, HumanEval), pass@k, contamination | 12/02 | Covered |
| 17 | Hallucination causes, calibration (ECE), mitigations | 12/03 | Covered |
| 18 | PyTorch / Hugging Face equivalents and a real nanoGPT-style training script | throughout (static), workbench/ai-lab/llm-internals/train_gpt.py | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | What does a language model learn? Initial loss? | 01/01, 13/01 | Covered |
| 2 | Explain self-attention step by step; complexity | 04/01, 13/01 | Covered |
| 3 | Why divide by sqrt(dk)? | 04/02 | Covered |
| 4 | Why multi-head attention? | 04/03 | Covered |
| 5 | Positional encodings; explain RoPE | 03/01, 03/02 | Covered |
| 6 | Transformer block; pre-norm vs post-norm; LayerNorm vs RMSNorm | 05/01 | Covered |
| 7 | What does the MLP do; SwiGLU | 05/02 | Covered |
| 8 | Parameter count and training FLOPs | 05/03 | Covered |
| 9 | BERT vs GPT vs T5 | 05/04 | Covered |
| 10 | How does BPE work; why subwords | 02/02 | Covered |
| 11 | How do you train an LLM; key hyperparameters | 06/03, 06/04 | Covered |
| 12 | Explain the KV cache; size it | 08/01, 08/02 | Covered |
| 13 | Why is inference memory-bound | 08/02, 13/02 | Covered |
| 14 | Decoding: greedy, beam, top-k, top-p, temperature | 07/01, 07/02 | Covered |
| 15 | Scaling laws and Chinchilla | 09/03 | Covered |
| 16 | Mixture of Experts | 10/01 | Covered |
| 17 | FlashAttention | 10/02 | Covered |
| 18 | Quantization and why it speeds inference | 11/01, 11/02 | Covered |
| 19 | vLLM PagedAttention, continuous batching, speculative decoding | 11/03, 11/04 | Covered |
| 20 | Why do LLMs hallucinate | 12/03 | Covered |

## Common hands-on tasks
| # | Task | Lesson | Status |
|---|---|---|---|
| 1 | Implement attention on the whiteboard (causal MHA) | 13/02 exercise `whiteboard` | Covered |
| 2 | KV-cache sizing calculation | 08/02 `sizing`, 13/02 `sizing70`, 13/03 `grill` | Covered |
| 3 | Implement BPE | 02/02 run + `firstmerge` | Covered |
| 4 | Implement RoPE and ALiBi | 03/02 `roperel`, `alibi` | Covered |
| 5 | Write a numerically stable softmax / cross-entropy | 04/02 `lse` | Covered |
| 6 | Gradient-check a backward pass | 01/03 `gradcheck`, 06/02 `softmaxbwd`, `lnbwd` | Covered |
| 7 | Train a tiny GPT and show loss decreasing, overfit one batch | 06/04 run + `overfit`, `earlystop` | Covered |
| 8 | Implement top-p sampling / beam search / repetition penalty | 07/01 `nucleus`, 07/02 `beam`, `penalty` | Covered |
| 9 | Implement a KV cache and measure the saving | 08/01 run + `macs` | Covered |
| 10 | Implement MoE routing and load-balancing loss | 10/01 `aux`, `capacity` | Covered |
| 11 | Implement online softmax (FlashAttention core) | 10/02 `online` | Covered |
| 12 | Quantize a weight matrix and measure the error | 11/01 run + `asym` | Covered |
| 13 | Simulate speculative decoding | 11/04 runs (incl. bigram-drafts-for-trigram) + `residual`, `expected`, `verify` | Covered |
| 14 | Compute perplexity, bits per byte, pass@k | 12/02 run + `passk`, `bpb` | Covered |
| 15 | Compute Chinchilla-optimal model and data size | 09/03 `chinchilla`, 13/04 `plan` | Covered |
| 16 | Size a serving deployment (GPUs, concurrency) | 11/03 `concurrency`, 13/04 run | Covered |

## Auditor additions

Added by the independent audit (2026-10-27) after checking against techinterview.org "What LLM interviewers actually ask about transformers", prachub.com interview questions (decoder-only LLM + vLLM serving; KV cache inference design), the vLLM speculative decoding docs (https://docs.vllm.ai/en/latest/features/speculative_decoding/), and the DeepSeek-V3 `config.json` on Hugging Face. Out of scope by roadmap design: SFT, LoRA/QLoRA training, RLHF and DPO belong to the `fine-tuning` track.

### Senior (added)
| # | Topic | Lesson | Status |
|---|---|---|---|
| 19 | MLA: latent KV cache, weight absorption implemented, decoupled RoPE, DeepSeek-V3 per-token sizing | 08/02 "Multi-head latent attention (MLA), implemented" + `mla` | Covered |
| 20 | Ring attention / context parallelism: online softmax across devices, causal load imbalance and zigzag fix | 10/02 "Ring attention" + `ringload` | Covered |
| 21 | GPTQ algorithm implemented (inverse-Hessian error feedback, act-order, lazy batches) | 11/02 "GPTQ implemented" + `gptqstep` | Covered |
| 22 | Speculative decoding with two real models: greedy equivalence, distribution check, current vLLM `speculative_config` keys | 11/04 "Two real models" + `verify` | Covered |

### Hands-on (added)
| # | Task | Lesson | Status |
|---|---|---|---|
| 17 | Run GPTQ on a layer / do one GPTQ step by hand | 11/02 run + `gptqstep` | Covered |
| 18 | Size the MLA cache vs MHA (DeepSeek-V3) | 08/02 run + `mla` | Covered |
| 19 | Implement greedy speculative verification | 11/04 run + `verify` | Covered |
| 20 | Simulate ring attention and its causal load balance | 10/02 run + `ringload` | Covered |
