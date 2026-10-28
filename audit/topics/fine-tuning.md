# Fine-tuning track: topic checklist (acceptance test)

Sources consulted (October 2026):
- Hugging Face TRL docs v1.16: SFT Trainer (dataset formats, completion_only_loss, assistant_only_loss, packing, SFTConfig defaults) (https://huggingface.co/docs/trl/sft_trainer)
- Hugging Face TRL docs: DPO Trainer (loss, loss_type list incl. ipo / sigmoid_norm, beta=0.1, lr 1e-6, precompute_ref_log_probs, logged reward metrics) (https://huggingface.co/docs/trl/dpo_trainer)
- Hugging Face TRL docs: GRPO Trainer (reward function signature, num_generations=8, beta=0.0, loss_type="dapo") (https://huggingface.co/docs/trl/grpo_trainer)
- Hugging Face TRL docs: Reward Trainer (Bradley-Terry loss, center_rewards_coefficient) (https://huggingface.co/docs/trl/reward_trainer)
- Hugging Face PEFT v0.21 LoRA developer guide (init, use_rslora, use_dora, all-linear, merge_and_unload, add_weighted_adapter) (https://huggingface.co/docs/peft/developer_guides/lora)
- vLLM LoRA adapters docs (--enable-lora, --lora-modules, max_loras, max_lora_rank, max_cpu_loras, LoRARequest) (https://docs.vllm.ai/en/v0.11.1/features/lora/)
- Interview question lists: cloudsoftsol "Fine-tuning LLM interview questions" (https://cloudsoftsol.com/blog/fine-tuning-llm-interview-questions/), techinterview.org "Fine-tuning LLMs vs training from scratch" (https://www.techinterview.org/post/3233460056/fine-tuning-llms-vs-training-from-scratch-when-and-how/), sharpbyte "Fine-tuning model lifecycle" design section (https://sharpbyte-site.pages.dev/learn/interview-ready/design/section-11-fine-tuning-model-lifecycle), tracker-7ex interview bank "fine-tuning adaptation" (https://tracker-7ex.pages.dev/10_interview_bank/conceptual/fine-tuning-adaptation/)
- Papers referenced in lessons: LoRA (Hu et al. 2021), QLoRA (Dettmers et al. 2023), DoRA (Liu et al. 2024), DPO (Rafailov et al. 2023), IPO, ORPO, KTO, SimPO, DeepSeekMath/GRPO, DeepSeek-R1, InstructGPT, Constitutional AI, Model soups / WiSE-FT, TIES, Qi et al. 2023 (fine-tuning compromises safety), LoRA Learns Less and Forgets Less (Biderman et al. 2024).

Status legend: Covered = real explanation plus a runnable example or checked exercise. Paths are `content/fine-tuning/<module>/<lesson>`.

## Core topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Fine-tune vs prompt vs RAG decision framework, cost ladder | 01/01 | Covered |
| 2 | Transfer learning; base → SFT → preference → RLVR pipeline | 01/02 | Covered |
| 3 | Lab model: loss, perplexity, gradient check | 01/03 | Covered |
| 4 | Full fine-tuning (vs scratch, head-only, freezing) | 02/01 | Covered |
| 5 | Catastrophic forgetting measured (lr, steps) | 02/02 | Covered |
| 6 | Forgetting mitigations: replay, L2-SP, EWC, freezing, PEFT, merging | 02/03 | Covered |
| 7 | Chat templates, special tokens, add_generation_prompt, EOS bugs | 03/01 | Covered |
| 8 | Prompt-token masking (-100 labels) implemented, multi-turn assistant-only loss | 03/02 | Covered |
| 9 | Packing (BFD), padding, position ids, padding-free attention, max_length | 03/03 | Covered |
| 10 | Dataset formats (text, messages, prompt-completion, preference, KTO, tool calls), validation, group splits | 04/01 | Covered |
| 11 | Quality over quantity, heuristic filters, exact and MinHash dedup | 04/02 | Covered |
| 12 | Synthetic data, rejection sampling, contamination checks, licensing and PII | 04/03 | Covered |
| 13 | LoRA derived (low-rank hypothesis, init, scaling, param count) | 05/01 | Covered |
| 14 | LoRA implemented from scratch in numpy (gradients, rank sweep, adapter off) | 05/02 | Covered |
| 15 | Rank, alpha, rsLoRA, target modules, merging and unmerging | 05/03 | Covered |
| 16 | Real PEFT / TRL / Unsloth / Axolotl LoRA code | 05/04 | Covered |
| 17 | Quantization basics: absmax, zero-point, blockwise | 06/01 | Covered |
| 18 | NF4 codebook, double quantization | 06/02 | Covered |
| 19 | QLoRA: paged optimizers, 8-bit Adam, simulated QLoRA, BitsAndBytesConfig code | 06/03 | Covered |
| 20 | Hyperparameters: lr, schedules, warmup, batch, gradient accumulation | 08/01 | Covered |
| 21 | Overfitting, early stopping, sweeps | 08/02 | Covered |
| 22 | Reward model with Bradley–Terry loss implemented | 09/01 | Covered |
| 23 | DPO derived and implemented | 10/01 | Covered |
| 24 | Evaluation: held-out loss, task metrics, pass@k | 12/01 | Covered |
| 25 | GPU memory estimation (weights, grads, Adam, activations, KV cache) | 13/01 | Covered |

## Senior / advanced topics
| # | Topic | Lesson | Status |
|---|---|---|---|
| 1 | Bottleneck adapters and IA3 (IA3 implemented) | 07/01 | Covered |
| 2 | Prompt tuning, prefix tuning, P-tuning (prefix trained on frozen attention) | 07/02 | Covered |
| 3 | DoRA (decomposition implemented), PEFT selection, AdaLoRA/LoRA+/PiSSA/LoftQ/GaLore | 07/03 | Covered |
| 4 | PPO with KL penalty simulated, closed-form optimum, reward hacking | 09/02 | Covered |
| 5 | Constitutional AI / RLAIF simulated | 09/03 | Covered |
| 6 | IPO, ORPO, KTO, SimPO losses implemented | 10/02 | Covered |
| 7 | GRPO and RLVR (rewards, advantages, simulation, DAPO / Dr. GRPO, TRL code) | 10/03 | Covered |
| 8 | Distillation with temperature (implemented), sequence-level / logit / on-policy GKD | 11/01 | Covered |
| 9 | Model merging: linear, task arithmetic, SLERP, TIES implemented; mergekit | 11/02 | Covered |
| 10 | LLM-as-judge and biases (position simulated), Cohen's kappa, benchmarks | 12/02 | Covered |
| 11 | Regression suites, paired bootstrap, release gates | 12/03 | Covered |
| 12 | Compute and cost estimation (6ND / 4ND), hosted fine-tuning APIs | 13/02 | Covered |
| 13 | Serving: merged vs adapters, multi-LoRA batching implemented, vLLM config | 13/03 | Covered |
| 14 | Safety of fine-tuning: alignment erosion, memorisation canary, poisoning, controls | 13/04 | Covered |
| 15 | Off-policy limits of DPO vs online RL (shown in simulation) | 10/01 | Covered |
| 16 | Low-precision merge error, merging QLoRA adapters | 05/03 | Covered |

## Top 20 interview questions
| # | Question | Lesson | Status |
|---|---|---|---|
| 1 | When fine-tune vs prompt vs RAG? | 01/01, 14/01, 14/03 | Covered |
| 2 | Describe the post-training pipeline | 01/02, 14/01 | Covered |
| 3 | What is catastrophic forgetting, how to prevent it? | 02/02, 02/03 | Covered |
| 4 | Why and how mask prompt tokens? | 03/02 | Covered |
| 5 | What is a chat template; what breaks? | 03/01 | Covered |
| 6 | What is packing and its pitfall? | 03/03 | Covered |
| 7 | Explain LoRA mathematically (whiteboard) | 05/01, 05/02, 14/03 | Covered |
| 8 | How to choose rank, alpha, target modules? | 05/03 | Covered |
| 9 | What is QLoRA (NF4, double quant, paged optimizers)? | 06/02, 06/03 | Covered |
| 10 | Compare PEFT methods (adapters, prefix, IA3, DoRA) | 07/01-03 | Covered |
| 11 | How is a reward model trained? | 09/01 | Covered |
| 12 | Explain RLHF/PPO and the KL term | 09/02 | Covered |
| 13 | Derive DPO | 10/01 | Covered |
| 14 | DPO vs PPO; IPO/ORPO/KTO/SimPO | 10/01, 10/02 | Covered |
| 15 | What are GRPO and RLVR? | 10/03 | Covered |
| 16 | What is Constitutional AI / RLAIF? | 09/03 | Covered |
| 17 | How do you evaluate a fine-tuned model (incl. LLM judge biases)? | 12/01-03 | Covered |
| 18 | GPU memory to fine-tune a 7B model? | 13/01, 14/03 | Covered |
| 19 | How do you serve many fine-tuned variants? | 13/03 | Covered |
| 20 | Safety risks of fine-tuning? | 13/04 | Covered |

## Common hands-on tasks
| # | Task | Where | Status |
|---|---|---|---|
| 1 | Pretrain a tiny model, fine-tune it, measure gain and forgetting | 01/03, 02/01, 02/02 (exercise forget) | Covered |
| 2 | Implement prompt masking / multi-turn labels | 03/02 (exercises labels, masked-mean) | Covered |
| 3 | Render chat templates (ChatML, Llama 3) | 03/01 (exercise llama3) | Covered |
| 4 | Validate and split a JSONL dataset; dedup; decontaminate | 04/01-03 (exercises split, neardup, decon) | Covered |
| 5 | Implement and train LoRA, merge it back | 05/02, 05/03 (exercises lora-grad, merge) | Covered |
| 6 | Simulate NF4 quantization and compute bits per parameter | 06/02 (exercises bpw, blocksize) | Covered |
| 7 | Implement Bradley–Terry, DPO, SimPO, GRPO advantages | 09/01, 10/01-03 (exercises bt, dpo-hand, simpo, adv) | Covered |
| 8 | Distillation loss, SLERP, task arithmetic | 11/01-02 (exercises kd, slerp, taskarith) | Covered |
| 9 | pass@k, kappa, swap-debiased judging, release gate | 12/01-03 | Covered |
| 10 | GPU memory and cost calculation drills | 13/01, 13/02, 14/03 (exercises mem-full, kv, hours, drill) | Covered |
| 11 | Real LoRA/QLoRA SFT, DPO and GRPO scripts for GPU/Colab | workbench/ai-lab/fine-tuning/ (static, not run in verifier) | Covered |

Counts: 25 core, 16 senior, 20 interview questions, 11 hands-on tasks; all Covered.

## Auditor additions

Added by the independent audit (2026-10-27), from TRL v1.16 docs (index/taxonomy, ORPO, Distillation trainer pages), the TRL v1.13 release notes (PPO removal), OpenAI's deprecations page (fine-tuning wind-down notice of 2026-05-07), the ZeRO paper (Rajbhandari et al., 2020) and interview lists: techinterview.org "RLHF and Post-Training Interview Topics: A 2026 Specialist Track" (https://www.techinterview.org/post/3233475333/rlhf-post-training-interview-topics-2026/), mshojaei77 LLM interview questions (https://mshojaei77.github.io/interview.html), nishchalnishant LLM interview questions (https://nishchalnishant.gitbook.io/artificial-intelligence/llms/interview-questions).

### Senior / advanced (added)
| # | Topic | Lesson | Status |
|---|---|---|---|
| 17 | Distributed fine-tuning: DDP vs ZeRO-1/2/3 memory per GPU, FSDP sharding strategies / FSDP2, offload, accelerate and DeepSpeed configs | 13/01 "Sharding across GPUs" | Covered |
| 18 | Critic-free and online alternatives (RLOO leave-one-out baseline, online DPO) and the current TRL trainer map (stable vs experimental vs removed PPO) | 10/03 "RLOO, online DPO and the current TRL trainer map" | Covered |

### Common hands-on tasks (added)
| # | Task | Where | Status |
|---|---|---|---|
| 12 | Compute per-GPU memory under each ZeRO stage and pick a stage | 13/01 (run cell, exercise zero) | Covered |
| 13 | Train DoRA: derive and gradient-check magnitude/direction gradients, compare with LoRA | 07/03 (run cell, exercise dora-mag) | Covered |
| 14 | Implement PPO's clipped surrogate with a KL penalty (common coding-round task) | 09/02 (run cell) | Covered |

Senior item 3 (DoRA) is now taught with training, not only the forward pass. Senior item 12 now states OpenAI's 2026 fine-tuning wind-down.

Counts after additions: 25 core, 18 senior, 20 interview questions, 14 hands-on tasks.
