# LLM internals track audit (2026-10-27)

Auditor: independent pass under `audit-brief.md` and the author brief's runtime rules (Pyodide 0.27 / CPython, stdlib + numpy + scikit-learn only). Every Python `run` cell in all 42 lessons was executed with `python -I -c` (setup cell prepended) and its printed output compared with the prose that follows it.

Reading depth: all 42 lessons were read in full (prose, every code cell, every exercise and expect block, every interview check), and `workbench/ai-lab/llm-internals/train_gpt.py` was read and run. Every grade below rests on that reading.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 29 | 29 | 0 | 0 | 100% |
| Senior | 22 (18 + 4 added) | 22 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 20 (16 + 4 added) | 20 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list re-graded | 29/29 = 100% (06/05 memorisation figures wrong, fixed in round 1) | 15 C / 3 P (2 MLA named only; 10 ring attention named only; 12 GPTQ described, not implemented) = 83.3% | 20/20 = 100% | 16/16 = 100% (07/01 `gen` and 06/05 `memo` had near-vacuous checks) | 42 lessons, 64 exercises, 64 passed, 0 failed, 0 structural, 0 run-cell warnings |
| 1, after checklist additions, before fill | 100% | 22 items: 15 C / 3 P / 4 M = 68.2% | 100% | 20 items: 16 C / 4 M = 80% | |
| 2, after fill and re-grade | 29/29 = 100% | 22/22 = 100% | 20/20 = 100% | 20/20 = 100% | 42 lessons, 68 exercises, 68 passed, 0 failed, 0 structural problems, 0 run-cell warnings |
| 3, full read of every lesson and the workbench script | 29/29 = 100% (05/03 module cross-reference and 06/04 `earlystop` check fixed; no item dropped below Covered) | 22/22 = 100% | 20/20 = 100% | 20/20 = 100% (`earlystop` was vacuous: the stub already printed True; now exact) | 42 lessons, 68 exercises, 68 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Three loop rounds. Round 3 re-read every lesson end to end and re-graded every item from that reading; all stay Covered.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Next-token prediction, CE, perplexity | C | 01/01 run (NLL 1.5351, ppl 4.6416, ln 50257 = 10.8249), interview check |
| 2 | Teacher forcing vs generation | C | 01/01 interview check, 06/01 "Inputs and targets" |
| 3 | Count bigram, smoothing | C | 01/02 run, "The zero-probability problem" |
| 4 | Neural bigram, scatter-add | C | 01/03 run and `np.add.at` paragraph, `gradcheck` |
| 5 | N-grams, sparsity, backoff, KN, NPLM | C | 01/04 context-count run, "Interpolation and backoff" |
| 6 | Tokenization trade-offs | C | 02/01 run and "Consequences" |
| 7 | BPE implemented | C | 02/02 merges run (Sennrich example), rank encoding run |
| 8 | WordPiece, Unigram Viterbi, SentencePiece | C | 02/03 Viterbi run, SentencePiece section |
| 9 | Byte-level BPE, regex, special tokens | C | 02/04 byte run, pre-tokenization run, special-token security Q |
| 10 | Token counting and cost | C | 02/04 cost section |
| 11 | Embeddings, tying, permutation equivariance | C | 03/01 equivariance run, interview check |
| 12 | Sinusoidal / learned positions | C | 03/01 PE run (relative dot product 5.5597 both) |
| 13 | RoPE, ALiBi | C | 03/02 run (offset-3 scores identical), rotate_half note, `roperel`, `alibi` |
| 14 | Attention derived | C | 04/01 three runs |
| 15 | sqrt(dk), masks, numerics | C | 04/02 variance run, mask run, stable softmax run, `lse` |
| 16 | Multi-head attention | C | 04/03 run and reshape-bug paragraph |
| 17 | Residuals, LN vs RMSNorm, pre/post-norm | C | 05/01 runs, post-norm vs pre-norm |
| 18 | MLP, GELU, SwiGLU | C | 05/02 runs, LlamaMLP fence |
| 19 | Forward pass, GPT-2 param count | C | 05/03 runs (124,439,808), `xl` hand-checked |
| 20 | BERT / GPT / T5 | C | 05/04 mask run, MLM 80/10/10 |
| 21 | Data, batching, packing | C | 06/01 runs, "How real pretraining feeds data" |
| 22 | Hand-written backward + gradcheck | C | 06/02 run (15 params, rel err < 1e-4), `softmaxbwd`, `lnbwd` |
| 23 | AdamW, warmup + cosine, clipping | C | 06/03 runs (schedule values, clip 13 -> 1) |
| 24 | Training loop, overfitting | C | 06/04 run (val 1.08 at 150 rising to 1.31), `overfit`, `earlystop` (now exact: best step 90, val 0.94 vs final 1.31) |
| 25 | Sampling, memorisation | C | 06/05 (figures corrected), `memo`, `score` |
| 26 | Greedy, temperature, top-k, top-p, min-p | C | 07/01 run (top-p 0.9 keeps 2), `nucleus` hand-checked, `gen` tightened |
| 27 | Beam search, penalties | C | 07/02 runs (greedy 0.20 vs beam 0.36), penalties section |
| 28 | KV cache implemented | C | 08/01 run (identical logits, 3.79x fewer MACs) |
| 29 | Perplexity, bits per byte | C | 12/02 strided run and explanation of the val anomaly, `bpb` hand-checked |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | KV sizing, prefill/decode, roofline | C | 08/02 sizing run (512/128/320 KiB per token verified), `sizing`, `floor` hand-checked |
| 2 | MQA/GQA; MLA | C | 08/02 GQA run; new MLA section, absorption run, `mla` |
| 3 | Data pipelines, MinHash, decontamination | C | 09/01 MinHash run, interview check |
| 4 | Mixed precision | C | 09/02 fp16 run (underflow, 65504, lost update) |
| 5 | DP/TP/PP/CP, ZeRO, FSDP | C | 09/02 parallelism section, ZeRO Q |
| 6 | Scaling laws, Chinchilla | C | 09/03 runs, `chinchilla`, `surface` hand-checked |
| 7 | Emergence debate | C | 09/03 per-token vs exact-match run |
| 8 | MoE | C | 10/01 run, `aux`, `capacity` hand-checked, Mixtral 46.7B/12.9B |
| 9 | FlashAttention, sliding window | C | 10/02 tiled run, window run, `online` |
| 10 | Long-context toolbox incl. ring attention | C | 03/02 RoPE scaling; 10/02 new ring attention section and run |
| 11 | int8/int4 quantization | C | 11/01 run (per-tensor vs per-channel vs group error) |
| 12 | GPTQ, AWQ, GGUF, bnb, QLoRA, FP8 | C | 11/02 AWQ run, new GPTQ section and run, `gptqstep`, formats table |
| 13 | Continuous batching, PagedAttention | C | 11/03 runs, `concurrency` |
| 14 | Speculative decoding | C | 11/04 runs, new two-model run, `residual`, `expected` hand-checked |
| 15 | ViT, CLIP, LLaVA | C | 12/01 runs |
| 16 | Benchmarks, pass@k, contamination | C | 12/02, `passk` hand-checked |
| 17 | Hallucination, calibration | C | 12/03 ECE run, mitigations table |
| 18 | PyTorch/HF equivalents | C | static fences throughout; `workbench/ai-lab/llm-internals/train_gpt.py` read and run (20 CPU steps, torch 2.11, loss 2.89 -> 1.57) |
| 19 | MLA (added) | C | 08/02 "Multi-head latent attention (MLA), implemented" |
| 20 | Ring attention / CP (added) | C | 10/02 "Ring attention", `ringload` |
| 21 | GPTQ algorithm (added) | C | 11/02 "GPTQ implemented", `gptqstep` |
| 22 | Two-model speculative decoding, vLLM keys (added) | C | 11/04 "Two real models", `verify`, updated vLLM fence |

### Top-20 questions
All 20 C, with the lessons in the checklist: 01/01, 04/01-04/03, 03/01-03/02, 05/01-05/04, 02/02, 06/03-06/04, 08/01-08/02, 07/01-07/02, 09/03, 10/01, 10/02, 11/01-11/04, 12/03, each with a matching interview-check answer; 13/01 answers them again (its numbers run matches: 124,439,808; 512 KiB; 8.4e22; 91.3B; 295 FLOPs/byte).

### Hands-on
Items 1-16 C as in the checklist (exercise ids verified to exist and pass). Added 17-20 C: `gptqstep` (11/02), `mla` (08/02), `verify` (11/04), `ringload` (10/02).

## Exercises checked by hand (49)
`memo`, `nucleus`, `expected`, `residual`, `plan`, `xl`, `chinchilla`, `surface`, `sizing`, `floor`, `drill`, `passk`, `bpb`, `aux`, `capacity`, plus the four new ones (`gptqstep`, `mla`, `verify`, `ringload`); on the full read also `score` (01/01), `firstmerge`, `wordpiece`, `ratio`, `cost`, `tie`, `alibi`, `byhand`, `lse`, `attncost`, `rms`, `mlpparams`, `adamw`, `sched`, `macs`, `zero`, `bubble`, `lsh`, `asym`, `bits`, `blocks`, `concurrency`, `salient`, `attnmem`, `imgtokens`, `ece`, `guess`, `sizing70`, `grill`, `diagnose`. All expects were correct; `earlystop` was correct but vacuous (fixed).

## Fact and content corrections
1. 06/05 "Memorisation": said the model saw "110 characters about 30 times (200 x 16 x 8 / 110)". That arithmetic is 233, not 30, and the corpus is 130 characters, of which 110 are training data. Corrected to about 230 times.
2. 06/05 `score` paragraph: said `f`, `i`, `h` are not in the vocabulary. `h` is (from "the"). Rewritten: only `f` and `i` are missing, and `stoi` would raise `KeyError`.
3. 06/05 `memo`: printed `round(frac, 2) >= 0`, which is always True. It now prints the fraction (0.75, 43 of 57 windows), so a wrong implementation fails.
4. 07/01 `gen`: the check allowed up to 3 non-words, so even the argmax stub passed. It now prints the exact generated string and an all-words check. The 5th/6th logit gap is at least 0.04 at every step, so the result is stable across platforms.
5. 11/04 vLLM fence: `{"model": ..., "num_speculative_tokens": 4}` updated to the current documented keys, `"method": "draft_model"`, `ngram` with `prompt_lookup_min/max`, and `eagle3` (docs.vllm.ai, checked 2026-10). The fence also notes that the method is inferred when omitted, and that `use_heterogeneous_vocab` now exists.
6. 06/04 `earlystop`: printed only `best_step < 199`, which the unfinished stub (`best = (0, 0.0)`) already satisfied, so it checked nothing. It now prints the best step, its val loss and the final val loss (`90 0.94 1.31`, read from the logged history).
7. 05/03: "uses GQA (module 10)" pointed to the wrong module; GQA is taught in module 08.
8. 09/03 interview question: "Chinchilla says 160B is optimal" was ambiguous (it reads as parameters); now "about 160B tokens" (20 x 8B).
9. 11/03 vLLM fence: added that the V1 engine enables automatic prefix caching by default (`--no-enable-prefix-caching` disables it), so the flag is explicit rather than required.
10. 13/03: fixed the garbled sentence "the KV cache is read more bytes than the weights".
11. `workbench/ai-lab/llm-internals/train_gpt.py`: 06/04 calls it "the full runnable version" of a loop that uses gradient accumulation and `torch.compile`, but the script had neither. Added `--grad_accum` (loss divided by the number of micro-batches, one zero_grad per optimiser step) and `--compile`. Its built-in corpus is one paragraph repeated 50 times, so its val split duplicates training text; the docstring and a runtime note now say so. Ran it with torch 2.11 on CPU, with and without `--grad_accum 2`: no errors, loss 2.89 to 1.57 in 20 steps.
12. Checked on the full read and left unchanged: 5-gram contexts 27^4 = 531,441; e^12 > 65,504; ALiBi slopes 2^(-8h/H); Mistral receptive field 32 x 4096; fp8 E4M3/E5M2 max 448/57,344; ZeRO per-GPU numbers; Kwon et al. 20 to 40% KV utilisation; QLoRA 65B on 48 GB; GPT-3 3.2M-token batches; Llama 3 16M; 7B on 2T tokens about 58k H100-hours at 40% MFU; 13/02 312 GB / 4 GPUs.
13. Verified and left unchanged (round 1): Mixtral 46.7B total / 12.9B active; Llama 3 vocab 128,256; RoPE base 500,000; Llama 3 70B 64 query / 8 KV heads; Llama 3 405B on 16k H100s; H100 989 TFLOPs / 3.35 TB/s; DeepSeek-V3 256 routed experts, top-8, 1 shared (config.json).

## Checklist additions
See `audit/topics/llm-internals.md` "## Auditor additions": senior 19-22 (MLA, ring attention/CP, the GPTQ algorithm, two-model speculative decoding with vLLM keys) and hands-on 17-20. Scope note: SFT, LoRA, RLHF and DPO are deliberately left to the `fine-tuning` track.
