---
title: PEFT and LoRA
description: Parameter-efficient fine-tuning with the peft library, LoRA's low-rank update and its numbers, QLoRA, and merging adapters.
minutes: 15
objectives:
  - Configure LoRA with LoraConfig and get_peft_model
  - Compute trainable parameter counts and explain rank and alpha
  - Merge an adapter and explain when to keep it separate
---

> The full fine-tuning workflow (data formats, SFT, DPO, evaluation) is in the AI fine-tuning track. This lesson is
> about the `peft` library and the LoRA arithmetic.

## Explain it like I'm 10

**What it is for:** teaching a huge model a new skill without retraining all of its billions of numbers.

**Analogy:** a printed encyclopedia you are not allowed to rewrite. Instead you stick small sticky notes on some
pages with corrections. Reading the page plus its notes gives the updated answer. The notes are tiny compared with
the book, you can peel them off, and you can keep different sets of notes for different subjects. **LoRA**
(low-rank adaptation) is that set of sticky notes. An **adapter** is one set of notes.

**Rank** is how big each note is: a rank-8 note is small, a rank-64 note can say more. **Fine-tuning** means
continuing to train an already trained model on your own examples.

**Tiny example:** a 4096 by 4096 weight has 16.8 million numbers. A rank-8 LoRA note for it has only 65,536.

## The real API

```python
from transformers import AutoModelForCausalLM
from peft import LoraConfig, get_peft_model, PeftModel

base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", dtype="auto")
cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, task_type="CAUSAL_LM",
                 target_modules=["q_proj", "k_proj", "v_proj", "o_proj"])   # or "all-linear"
model = get_peft_model(base, cfg)
model.print_trainable_parameters()      # roughly: trainable params ~2.2M || all params ~496M || trainable% ~0.44

# ... train with transformers Trainer or TRL's SFTTrainer ...
model.save_pretrained("my-adapter")     # saves only the adapter: a few MB

base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B")
model = PeftModel.from_pretrained(base, "my-adapter")
merged = model.merge_and_unload()       # bake W + BA into W for zero-overhead serving
```

**QLoRA** loads the frozen base in 4-bit NF4 with `bitsandbytes` (`BitsAndBytesConfig(load_in_4bit=True,
bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16)`) and trains LoRA adapters in bf16 on top. That
lets a 7B to 13B model be fine-tuned on a single 24 GB GPU.

## The maths

For a frozen weight `W` (d_out by d_in), LoRA learns `B` (d_out by r) and `A` (r by d_in) and computes

`h = W x + (alpha / r) * B A x`

`B` starts at zero, so training starts exactly from the base model. `A` is random. The scale `alpha / r` keeps the
update's size steady when you change `r`. Some setups use rsLoRA, `alpha / sqrt(r)`.

```python run
import numpy as np
rng = np.random.default_rng(0)
d_out, d_in, r, alpha = 6, 8, 2, 4
W = rng.normal(size=(d_out, d_in))
A = rng.normal(size=(r, d_in)) * 0.1
B = np.zeros((d_out, r))                      # zero init: no change at step 0
x = rng.normal(size=d_in)
print("same as base at init:", np.allclose(W @ x + (alpha / r) * B @ A @ x, W @ x))

B = rng.normal(size=(d_out, r)) * 0.1         # pretend we trained
lora_out = W @ x + (alpha / r) * B @ (A @ x)  # two thin matmuls at serve time
W_merged = W + (alpha / r) * B @ A            # or merge once
print("merged equals adapter path:", np.allclose(W_merged @ x, lora_out))
print("rank of update:", np.linalg.matrix_rank(B @ A))
print("full params", W.size, "lora params", A.size + B.size)
```

## Exercise: trainable parameter budget

For a transformer with `layers` layers, hidden size `d`, and LoRA on the four square attention projections
(q, k, v, o, each d by d), the LoRA parameters per projection are `r * (d + d)`. Write `lora_params(layers, d, r)`
and print the count and its percentage of a full model with `12 * layers * d**2` parameters (rounded to 3 places),
for a 32-layer, d=4096 model with r=16.

```python exercise id=lora
def lora_params(layers, d, r):
    # TODO
    return 0

L, d, r = 32, 4096, 16
n = lora_params(L, d, r)
print(n, round(100 * n / (12 * L * d * d), 3))
```

```text expect id=lora
16777216 0.260
```

```python solution id=lora
def lora_params(layers, d, r):
    return layers * 4 * r * (d + d)

L, d, r = 32, 4096, 16
n = lora_params(L, d, r)
print(n, f"{100 * n / (12 * L * d * d):.3f}")
```

By hand: 32 * 4 * 16 * 8192 = 16,777,216, and 12 * 32 * 4096^2 = 6,442,450,944, so the ratio is 0.26%. (Real Llama
models use grouped-query attention, so k and v are smaller than d by d, and the true count is a little lower.)

Note the solution prints with `f"{x:.3f}"`, because `round(0.26, 3)` prints `0.26`, not `0.260`.

## Interview check

**Q: Why does LoRA initialize B to zero?**
> So the adapted model is exactly the base model at step 0, and training starts from known-good behaviour. If both A and B were random, the first forward pass would add noise to every adapted layer.

**Q: What do `r` and `lora_alpha` control?**
> `r` is the rank of the update, its capacity. `alpha / r` scales the update. Common settings are r between 8 and 64 with alpha at r or 2r. Raising r without adjusting alpha changes the effective learning rate, which is why rsLoRA uses `alpha / sqrt(r)`.

**Q: Merge the adapter or keep it separate?**
> Merge for a single fine-tune served at maximum speed: no extra matmuls. Keep it separate to serve many adapters on one base model (multi-LoRA serving in vLLM or LoRAX), to swap tasks per request, or when the base is quantized and merging would need dequantizing.

**Q: What does QLoRA add?**
> It stores the frozen base in 4-bit NF4 with double quantization and paged optimizers, while gradients flow through the dequantized weights into bf16 LoRA adapters. Memory drops about fourfold for the base with little quality loss.

**Q: Which modules should you target?**
> At least the attention projections. Targeting all linear layers (`target_modules="all-linear"`), including the MLP, usually gives better quality for a modest parameter increase, which is what the QLoRA paper found.
