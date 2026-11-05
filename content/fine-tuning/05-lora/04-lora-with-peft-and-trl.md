---
title: LoRA with PEFT and TRL
description: The production code for LoRA SFT with Hugging Face PEFT and TRL, saving and loading adapters, Unsloth and Axolotl equivalents, and a calculator for trainable parameters of a real model.
minutes: 15
objectives:
  - Write a LoRA SFT script with LoraConfig, SFTConfig and SFTTrainer
  - Save, load, switch and merge adapters with PEFT
  - Compute trainable parameters for a real architecture
---

## Explain it like I'm 10

So far we built LoRA by hand. Real projects use ready-made libraries that do the same thing in a few lines. This lesson shows the real code: describe the adapter, describe the training, start the trainer, then save, load, swap or merge adapters. It also shows how to count how many numbers you are actually training.

Think of baking. You learned to make bread by hand, so you understand the dough. Now you use a bread machine: you set the recipe card (adapter settings) and the program (training settings), press start, and the machine does the kneading.

Tiny example: a model has 28 layers, and each layer has 7 matrices that get an adapter. Add up the small LoRA pieces for every matrix in every layer, and you get the total you train, usually well under 1% of the model.

Words to know:
- **PEFT**: a Hugging Face library for parameter-efficient methods such as LoRA.
- **TRL**: a Hugging Face library with trainers for SFT, DPO and RL.
- **LoraConfig / SFTConfig**: settings objects for the adapter and for the training run.
- **SFTTrainer**: the class that runs supervised fine-tuning.
- **Unsloth / Axolotl**: alternative tools; one is faster at low memory, the other uses a single settings file.
- **All-linear**: put an adapter on every ordinary matrix layer of the model.

## The code

Versions verified against the docs in October 2026: TRL 1.x (`SFTTrainer`, `SFTConfig`), PEFT 0.21.x (`LoraConfig`; 0.21.2 on PyPI),
transformers 5.x. A runnable version lives in `workbench/ai-lab/fine-tuning/sft_lora.py`.

```python
import torch
from datasets import load_dataset
from peft import LoraConfig
from trl import SFTConfig, SFTTrainer

dataset = load_dataset("trl-lib/Capybara", split="train")      # conversational "messages" rows

peft_config = LoraConfig(
    r=16,
    lora_alpha=32,
    lora_dropout=0.05,
    target_modules="all-linear",       # q,k,v,o,gate,up,down; or an explicit list
    task_type="CAUSAL_LM",
    # use_rslora=True,                 # alpha / sqrt(r) scaling
    # use_dora=True,                   # DoRA (module 7)
)

args = SFTConfig(
    output_dir="qwen3-0.6b-lora",
    learning_rate=2e-4,                # LoRA: ~1e-4 to 2e-4
    num_train_epochs=2,
    per_device_train_batch_size=8,
    gradient_accumulation_steps=2,
    lr_scheduler_type="cosine",
    warmup_steps=0.03,
    max_length=2048,
    assistant_only_loss=True,          # loss on assistant turns only (needs generation markers in the template)
    packing=True,
    bf16=True,
    model_init_kwargs={"dtype": torch.bfloat16},
)

trainer = SFTTrainer(model="Qwen/Qwen3-0.6B", args=args, train_dataset=dataset, peft_config=peft_config)
trainer.model.print_trainable_parameters()   # e.g. "trainable params: ... || all params: ... || trainable%: ..."
trainer.train()
trainer.save_model()                          # saves only adapter_model.safetensors + adapter_config.json
```

Loading, switching and merging adapters:

```python
from transformers import AutoModelForCausalLM
from peft import PeftModel

base = AutoModelForCausalLM.from_pretrained("Qwen/Qwen3-0.6B", dtype=torch.bfloat16)
model = PeftModel.from_pretrained(base, "qwen3-0.6b-lora", adapter_name="support")
model.load_adapter("qwen3-0.6b-lora-legal", adapter_name="legal")
model.set_adapter("legal")                    # switch the active adapter
with model.disable_adapter():                 # temporarily the base model
    ...
merged = model.merge_and_unload()             # not in-place: use the return value
merged.save_pretrained("qwen3-0.6b-legal-merged")
```

The same job in **Unsloth** (faster kernels, lower memory, Hugging Face compatible):

```python
from unsloth import FastLanguageModel
model, tokenizer = FastLanguageModel.from_pretrained("unsloth/Qwen3-0.6B", max_seq_length=2048, load_in_4bit=False)
model = FastLanguageModel.get_peft_model(model, r=16, lora_alpha=32, lora_dropout=0,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    use_gradient_checkpointing="unsloth")
# then a TRL SFTTrainer as above, with processing_class=tokenizer
```

And in **Axolotl**, the whole run is a YAML file (`axolotl train config.yml`):

```yaml
base_model: Qwen/Qwen3-0.6B
adapter: lora
lora_r: 16
lora_alpha: 32
lora_dropout: 0.05
lora_target_linear: true
datasets:
  - path: trl-lib/Capybara
    type: chat_template
sequence_len: 2048
sample_packing: true
micro_batch_size: 8
gradient_accumulation_steps: 2
num_epochs: 2
learning_rate: 0.0002
lr_scheduler: cosine
bf16: auto
output_dir: ./outputs/qwen3-lora
```

## Counting trainable parameters for a real model

```python run
# Llama-3-8B shapes: hidden 4096, MLP 14336, 32 layers, 32 query heads, 8 KV heads of dim 128
cfg = dict(hidden=4096, inter=14336, layers=32, heads=32, kv_heads=8, head_dim=128)

def linear_shapes(c):
    h, kv = c["hidden"], c["kv_heads"] * c["head_dim"]
    return {"q_proj": (h, h), "k_proj": (h, kv), "v_proj": (h, kv), "o_proj": (h, h),
            "gate_proj": (h, c["inter"]), "up_proj": (h, c["inter"]), "down_proj": (c["inter"], h)}

def lora_trainable(c, r, targets):
    shapes = linear_shapes(c)
    return c["layers"] * sum(r * (i + o) for name, (i, o) in shapes.items() if name in targets)

base_params = 8.03e9
for targets, label in [({"q_proj", "v_proj"}, "q,v"), (set(linear_shapes(cfg)), "all-linear")]:
    for r in [8, 16, 64]:
        n = lora_trainable(cfg, r, targets)
        print(f"{label:10s} r={r:2d}: {n / 1e6:7.2f}M trainable ({100 * n / base_params:.3f}%), "
              f"adapter file ~{n * 2 / 2**20:.0f} MiB in bf16")
```

## Exercise: a smaller model

Qwen3-0.6B-like shapes: hidden 1024, MLP 3072, 28 layers, 16 query heads and 8 KV heads of dim 128 (so `q_proj`
is 1024 → 2048 and `o_proj` 2048 → 1024). Compute all-linear LoRA trainable parameters at r = 16 and print the
integer.

```python exercise id=qwen
L, h, inter, qdim, kvdim, r = 28, 1024, 3072, 16 * 128, 8 * 128, 16
shapes = {
    # TODO: fill (in, out) for q_proj, k_proj, v_proj, o_proj, gate_proj, up_proj, down_proj
}
print(L * sum(r * (i + o) for i, o in shapes.values()))
```

```text expect id=qwen
10092544
```

```python solution id=qwen
L, h, inter, qdim, kvdim, r = 28, 1024, 3072, 16 * 128, 8 * 128, 16
shapes = {"q_proj": (h, qdim), "k_proj": (h, kvdim), "v_proj": (h, kvdim), "o_proj": (qdim, h),
          "gate_proj": (h, inter), "up_proj": (h, inter), "down_proj": (inter, h)}
print(L * sum(r * (i + o) for i, o in shapes.values()))
```

## Interview check

**Q: What files does a saved LoRA adapter contain and how big is it?**
> `adapter_config.json` (base model id, r, alpha, target modules) and `adapter_model.safetensors` with the A and B matrices. For an 8B model at r = 16 on all linear layers that is about 42M parameters, roughly 80 MB in bf16, versus 16 GB for the full model.

**Q: Walk me through a LoRA SFT job with TRL.**
> Load a conversational dataset, define LoraConfig (r, alpha, dropout, target_modules, task_type), define SFTConfig (lr ~2e-4, epochs, batch and accumulation, max_length, assistant_only_loss or completion-only loss, packing, bf16), build SFTTrainer with model id, args, dataset and peft_config, train, save the adapter, evaluate, then merge or serve the adapter.

**Q: What does print_trainable_parameters tell you and what would alarm you?**
> Trainable versus total parameters. For LoRA it should be well under 1 to 2 %. A number near 100 % means the base was not frozen (for example the model was not wrapped or modules_to_save included huge layers by mistake).

**Q: Unsloth versus Axolotl versus plain TRL?**
> TRL is the reference library and the most flexible. Unsloth patches models with hand-written kernels for roughly 2x speed and much less memory on a single GPU, with a Hugging Face compatible API. Axolotl wraps the stack in declarative YAML with many dataset formats and multi-GPU (FSDP/DeepSpeed) support, good for reproducible configs.

**Q: How do you serve two LoRA tasks with one base model?**
> Load both adapters on one PeftModel and `set_adapter` per request in simple setups, or use a multi-LoRA server such as vLLM (`--enable-lora`, `--lora-modules name=path`) that batches requests for different adapters together. Do not merge if you need both.
