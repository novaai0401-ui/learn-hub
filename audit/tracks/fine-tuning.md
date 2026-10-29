# Fine-tuning track audit (2026-10-27)

Auditor: independent pass under `audit-brief.md` and the author brief's runtime rules (Pyodide 0.27 / system CPython, stdlib + numpy + scikit-learn only). I read all 42 lessons, including prose, code, exercises and interview checks. Every `run` cell in every lesson was executed with `python -I -c` (the lesson's `setup` cell prepended), and its output was compared with what the prose claims.

## Final scores

| Area | Items | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| Core | 25 | 25 | 0 | 0 | 100% |
| Senior | 18 (16 + 2 added) | 18 | 0 | 0 | 100% |
| Top-20 questions | 20 | 20 | 0 | 0 | 100% |
| Hands-on | 14 (11 + 3 added) | 14 | 0 | 0 | 100% |

### Round history

| Round | Core | Senior | Top-20 | Hands-on | Verify |
|---|---|---|---|---|---|
| 0, author's list as given | 25/25 C = 100% (fact errors below, none changes a grade) | 16 items: 14 C / 2 P = 87.5% (S3 DoRA: forward pass only, no account of how m and the direction are trained; S12 hosted APIs: OpenAI shown as a live option, its 2026 wind-down not mentioned) | 20/20 = 100% | 11/11 = 100% | 42 lessons, 53 exercises, 53 passed, 0 failed, 0 structural, 0 warnings |
| 1, after checklist additions (before fill) | 25/25 = 100% | 18 items: 14 C / 4 P = 77.8% (S17 ZeRO/FSDP: one paragraph in 02/01 plus one interview answer; S18 RLOO/online DPO/TRL map: only "iterative DPO" named in 10/01) | 100% | 14 items: 12 C / 0 P / 2 M = 85.7% (H12 ZeRO calculation and H13 DoRA training missing) | |
| 2, after fill and re-grade | 25/25 = 100% | 18/18 = 100% | 20/20 = 100% | 14/14 = 100% | 42 lessons, 55 exercises, 55 passed, 0 failed, 0 structural problems, 0 run-cell warnings |

Two rounds. Every item was Covered after round 2.

## Per-item grades (final)

### Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Fine-tune vs prompt vs RAG, cost ladder | C | 01/01 "Three knobs", "The cost ladder", "What fine-tuning cannot fix" |
| 2 | Transfer learning, pipeline stages | C | 01/02 "Transfer learning", stage table, "Why base models need SFT" |
| 3 | Lab model, loss, perplexity, gradient check | C | 01/03 run cells (finite-difference check), "Where the simulation simplifies" |
| 4 | Full FT vs scratch vs head-only | C | 02/01 experiment and an honest reading of the toy result, SFTConfig code, FSDP note |
| 5 | Forgetting measured | C | 02/02 lr and steps experiments, gain/forgetting definitions, exercise forget |
| 6 | Forgetting mitigations | C | 02/03 menu table, replay run cell, L2-SP exercise, EWC/Fisher prose |
| 7 | Chat templates, special tokens | C | 03/01 renderer, apply_chat_template code, bug table |
| 8 | Prompt masking, -100, multi-turn | C | 03/02 shifted-pairs cell, masked CE on the lab, "When not to mask" |
| 9 | Packing, BFD, position ids | C | 03/03 BFD + block-diagonal mask cell, truncation section |
| 10 | Dataset formats, validation, group splits | C | 04/01 format catalogue, validator cell, split exercise |
| 11 | Quality, dedup, MinHash | C | 04/02 filters, exact dedup, MinHash cell, neardup exercise |
| 12 | Synthetic data, contamination, licensing | C | 04/03 table, rejection sampling, n-gram check, licence list |
| 13 | LoRA derived | C | 05/01 hypothesis, init, scaling, SVD-spectrum experiment |
| 14 | LoRA from scratch in numpy | C | 05/02 gradients, checked LoRALinear, rank sweep, adapter-off |
| 15 | Rank, alpha, rsLoRA, targets, merging | C | 05/03 alpha sweep, module table, merge/unmerge + bf16 rounding cell |
| 16 | Real PEFT/TRL/Unsloth/Axolotl code | C | 05/04 static code (checked against TRL 1.16 / transformers 5 names), parameter calculator |
| 17 | Quantization basics | C | 06/01 absmax/blockwise cell, zero-point exercise |
| 18 | NF4, double quantization | C | 06/02 codebook cell (matches the bitsandbytes NF4 table), DQ arithmetic |
| 19 | QLoRA practice | C | 06/03 simulated QLoRA, BitsAndBytesConfig code, memory table |
| 20 | lr, schedules, warmup, batch, accumulation | C | 08/01 schedule cell, accumulation-normalisation cell, steps exercise |
| 21 | Overfitting, early stopping, sweeps | C | 08/02 curves, early exercise, sweep with forgetting column |
| 22 | Reward model, Bradley–Terry | C | 09/01 derivation, numpy RM, failure modes, RewardTrainer code |
| 23 | DPO derived and implemented | C | 10/01 derivation, gradient, bandit training, failure modes |
| 24 | Held-out loss, task metrics, pass@k | C | 12/01 caveats, metric cell, passk exercise |
| 25 | GPU memory estimation | C | 13/01 buckets, activations formula, calculator, KV cache |

### Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Bottleneck adapters, IA3 | C | 07/01 IA3 trained and merged on the lab |
| 2 | Prompt/prefix/P-tuning | C | 07/02 prefix trained on frozen attention, PEFT code |
| 3 | DoRA, PEFT selection, other variants | C (was P) | 07/03 new "Training DoRA on the lab model": magnitude/direction gradients derived and finite-difference checked, DoRA vs LoRA at r = 1/2/4, note on detached norm; exercise dora-mag; decision table |
| 4 | PPO + KL, closed form, reward hacking | C | 09/02 PPO simulation vs closed-form optimum; TRL status corrected |
| 5 | Constitutional AI / RLAIF | C | 09/03 critique-revise and AI-preference simulation |
| 6 | IPO, ORPO, KTO, SimPO | C | 10/02 the four losses side by side, "What each fixes", SimPO exercise |
| 7 | GRPO / RLVR, DAPO, Dr. GRPO | C | 10/03 reward functions, simulation, defaults, TRL code |
| 8 | Distillation | C | 11/01 soft-target experiment, table of LLM distillation kinds (TRL names updated) |
| 9 | Model merging | C | 11/02 WiSE-FT curve, SLERP, TIES, mergekit |
| 10 | LLM-as-judge, kappa, benchmarks | C | 12/02 position-bias simulation, kappa exercise |
| 11 | Regression suites, bootstrap, gates | C | 12/03 paired bootstrap, gate exercise, direction trap |
| 12 | Compute/cost, hosted APIs | C (was P) | 13/02 6ND/4ND, GPU-hours; OpenAI wind-down dates added; lock-in answer updated |
| 13 | Serving, multi-LoRA | C | 13/03 batched multi-LoRA cell, vLLM flags |
| 14 | Safety of fine-tuning | C | 13/04 canary cell, poisoning, pipeline controls |
| 15 | Off-policy limits of DPO | C | 10/01 "Two things to notice" (coverage argument from simulation) |
| 16 | Low-precision merge, QLoRA merges | C | 05/03 bf16 rounding cell, pitfalls |
| 17 | ZeRO / FSDP (added) | C (was P) | 13/01 new "Sharding across GPUs": stage table with bytes/GPU, FSDP strategies/FSDP2, offload, accelerate + DeepSpeed configs, calculator reproducing the ZeRO paper's 120/31.4/16.6/1.9 GB, 70B worked example, exercise zero |
| 18 | RLOO, online DPO, TRL trainer map (added) | C (was P) | 10/03 new section: RLOO leave-one-out derivation, GRPO-vs-RLOO cell showing the std (difficulty) bias, stable/experimental/removed table |

### Top-20 questions
All 20 Covered. Each one is answered in 14/01, with depth in the lesson the checklist cites (01/01, 01/02, 02/02-03, 03/01-03, 05/01-03, 06/02-03, 07/01-03, 09/01-03, 10/01-03, 12/01-03, 13/01, 13/03, 13/04). Q12 (PPO) now carries a "how would you run it today" follow-up that reflects the TRL removal.

### Hands-on
| # | Task | Grade | Evidence |
|---|---|---|---|
| 1 | Pretrain, fine-tune, measure gain and forgetting | C | 01/03, 02/01, 02/02 exercise forget |
| 2 | Prompt masking | C | 03/02 exercises labels, masked-mean |
| 3 | Chat templates | C | 03/01 exercise llama3 |
| 4 | Validate/split/dedup/decontaminate | C | 04/01-03 exercises split, neardup, decon |
| 5 | LoRA train + merge | C | 05/02 lora-grad, 05/03 merge |
| 6 | NF4 + bits per parameter | C | 06/02 bpw, blocksize |
| 7 | BT, DPO, SimPO, GRPO advantages | C | 09/01 bt, 10/01 dpo-hand, 10/02 simpo, 10/03 adv |
| 8 | KD, SLERP, task arithmetic | C | 11/01 kd, 11/02 slerp, taskarith |
| 9 | pass@k, kappa, swap judging, gate | C | 12/01-03 exercises |
| 10 | Memory and cost drills | C | 13/01, 13/02, 14/03 exercises |
| 11 | LoRA/QLoRA SFT, DPO, GRPO end to end | C | runnable simulations in 05/02, 06/03, 10/01, 10/03. The GPU scripts in workbench/ai-lab/fine-tuning/ are static and were not run. |
| 12 | ZeRO stage calculation (added) | C (was M) | 13/01 run cell + exercise zero |
| 13 | DoRA training (added) | C (was M) | 07/03 run cell + exercise dora-mag |
| 14 | PPO clipped surrogate (added) | C | 09/02 run cell |

## Fact corrections made

1. 01/03: the lab model has **1,620** parameters (the run cell prints this), not "about 3,000".
2. 03/03 interview answer: removed the false claim that DPOTrainer requires left padding. Preference trainers pad their own chosen/rejected batches.
3. 06/03 exercise wgb: the text said "weights only", but 16 B/param for `full` is weights + master + grads + Adam. Reworded so it matches.
4. 09/02: PPO was described as "moved under trl.experimental". It was moved to `trl.experimental.ppo` in 0.2x and **removed in TRL v1.13** together with PPOConfig and the value-head models. TRL 1.16 has no PPO trainer.
5. 10/02: ORPO/CPO were "some have moved". They are in `trl.experimental` (`from trl.experimental.orpo import ORPOConfig, ORPOTrainer`, per the v1.16 docs). KTO is stable.
6. 11/01: GKDTrainer is now experimental. TRL 1.x's stable on-policy distillation trainer is `DistillationTrainer` (generalized JSD, `beta` 0 = forward KL, 1 = reverse KL).
7. 13/02 and 04/01: OpenAI self-serve fine-tuning is being wound down (deprecations notice of 2026-05-07). New orgs were blocked on 2026-05-07 and inactive orgs on 2026-07-02. All job creation ends on 2027-01-06. GPT-4o/4o-mini/4.1/4.1-mini fine-tunes shut down on 2027-01-14, and o4-mini fine-tunes (RFT) on 2026-10-23. The code is kept as the pattern every hosted API follows. The comments on model ids and `method` types are updated.
8. 14/01 Q12: added the current-practice follow-up (no PPO in TRL; GRPO/RLOO/DPO, or OpenRLHF/verl).

Checked and found correct: SFTConfig defaults (lr 2e-5, bf16 when fp16 unset, gradient_checkpointing True, max_length 1024), float `warmup_steps` as a fraction (transformers 5), DPOConfig (β 0.1, lr 1e-6), GRPOConfig (num_generations 8, β 0.0, loss_type "dapo", scale_rewards "group"), the PEFT names (use_rslora, use_dora, all-linear, merge_and_unload, add_weighted_adapter), the NF4 codebook (matches the bitsandbytes table −1, −0.6962, …, 0.7230, 1), double-quant 0.127 / 0.373 bits, the 4096/14336 Llama-3-8B and Qwen3-0.6B shapes, and the vLLM LoRA flags.

### Expected outputs checked by hand (more than 10)
diagnose, stage, ppl, pick, labels, masked-mean, ffit, neardup, decon, count, qwen, zeropoint, bpw, wgb, peft-count, soft-count, decompose, steps, sched, bt, optimal, dpo-hand, simpo, adv, kd (independent recomputation), slerp, taskarith, passk, f1, kappa, swap, gate, mem-full, kv, hours, buy, route, scan, numbers, drill, and the new zero and dora-mag. All of them were correct.

### Example cells versus prose
I ran every `run` cell in all 42 lessons. Mismatches fixed: the parameter count in 01/03. My own new cells in 07/03, 10/03 and 13/01 were also corrected before publishing: an early draft of the GRPO/RLOO comparison and of the 70B ZeRO paragraph did not match their output. All other prose numbers match the cells (for example 02/01 0.165 vs 0.180, 03/02 0.11 vs 0.17, 05/01 0.7 vs 0.44, 05/02 3.0 vs 0.9, the DPO β=1 result near the PPO optimum, and 12/03's CI touching zero). One lab subtlety: the lab's `log(P + 1e-12)` guard makes finite-difference checks inexact on `NEW`, where some probabilities underflow. The new DoRA check therefore runs on `OLD`, and the cell comment says why.

## Checklist additions
See `audit/topics/fine-tuning.md` "## Auditor additions": senior S17 (ZeRO/FSDP) and S18 (RLOO / online DPO / TRL trainer map), hands-on H12 (ZeRO calculation), H13 (DoRA training) and H14 (PPO clipped surrogate).

## DoRA decision
Forward-only was not enough for a senior grade. "How do m and the direction get gradients, and what does DoRA detach?" is a standard follow-up. I added the derivation, an exact finite-difference-checked implementation trained on the lab model, an honest comparison with LoRA (mixed result on the toy), and exercise dora-mag.


## Follow-up fact checks (2026-10-29)
- 05-lora/04-lora-with-peft-and-trl.md: "PEFT 0.2x" was vague. Corrected to "PEFT 0.21.x (0.21.2 on PyPI)", the current release. This is the only PEFT version statement in the track. Source: https://pypi.org/project/peft/
