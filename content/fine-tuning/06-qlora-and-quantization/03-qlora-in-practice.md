---
title: QLoRA in practice
description: LoRA on top of a frozen NF4 base simulated on the lab model, paged optimizers and 8-bit optimizers, the real bitsandbytes + PEFT + TRL code, and the memory arithmetic that makes a 7B fine-tune fit a consumer GPU.
minutes: 17
objectives:
  - Explain the three QLoRA ideas (NF4, double quantization, paged optimizers)
  - Simulate LoRA training on a quantized base and measure the quality cost
  - Write a QLoRA training script and estimate its memory
---

## Explain it like I'm 10

QLoRA combines two ideas: keep the big base model in a tiny 4-bit form and frozen, and train only small LoRA adapters on top at normal precision. That lets you fine-tune a large model on a single affordable GPU.

Think of a huge encyclopedia that you shrink into a pocket edition to save space. You never write in it. Instead you stick small notes on the pages (the adapters) at full clarity. When you read, you look at the pocket page and the note together. Because the notes were written while looking at the pocket edition, they even correct some of its small print errors.

Tiny example: a 7 billion parameter model trained fully needs about 112 GB of memory for its numbers and optimizer. With LoRA it needs about 14 GB, and with QLoRA about 4 to 5 GB, before counting activations.

Words to know:
- **QLoRA**: LoRA trained on top of a frozen 4-bit (NF4) base model.
- **Compute dtype**: the precision (bf16) the maths actually runs in after unpacking the 4-bit weights.
- **Paged optimizer**: optimizer memory that can spill to the computer's normal RAM during spikes instead of crashing.
- **8-bit optimizer**: storing the optimizer's running averages in 8 bits to save memory.
- **Activations**: the in-between results saved during the forward pass for use in training.
- **Gradient checkpointing**: saving fewer activations and recomputing them later, trading time for memory.

## The recipe

QLoRA (Dettmers et al., 2023) fine-tuned a 65B model on one 48 GB GPU with three ideas:

1. **NF4** storage of the frozen base weights (previous lesson).
2. **Double quantization** of the quantization constants (0.37 bits per parameter saved).
3. **Paged optimizers**: optimizer state lives in NVIDIA **unified memory**; when a long sequence causes a memory
   spike, pages are evicted to CPU RAM automatically instead of crashing with out-of-memory, and paged back when
   needed. In bitsandbytes / Trainer this is `optim="paged_adamw_8bit"` or `"paged_adamw_32bit"`.

Gradients flow **through** the dequantized frozen weights into the bf16 LoRA matrices; only LoRA parameters have
gradients and optimizer state. The compute dtype (`bnb_4bit_compute_dtype`) is bf16.

**8-bit optimizers** (bitsandbytes `adamw_8bit`) store Adam's two moment tensors blockwise-quantized to 8 bits:
2 bytes per parameter instead of 8. With LoRA the optimizer state is already small, so this matters most for full
fine-tuning.

## Simulation: LoRA on a quantized base

We quantize all of the lab model's matrices with NF4 (block 16, because the matrices are tiny), freeze them, and
train the same LoRA adapter as before on top. The adapter sees the quantized weights during training, so it
learns to compensate for some of the quantization error too.

```python run
from statistics import NormalDist

def nf4_codebook(offset=0.9677083):
    ppf = NormalDist().inv_cdf
    pos = [ppf(q) for q in np.linspace(offset, 0.5, 9)[:-1]]
    neg = [-ppf(q) for q in np.linspace(offset, 0.5, 8)[:-1]]
    v = np.array(sorted(pos + [0.0] + neg)); return v / np.abs(v).max()
NF4 = nf4_codebook()

def nf4_roundtrip(x, block=16):
    xb = x.reshape(-1, block)
    absmax = np.abs(xb).max(axis=1, keepdims=True)
    idx = np.abs((xb / absmax)[..., None] - NF4).argmin(axis=-1)
    return (NF4[idx] * absmax).reshape(x.shape)

base = pretrained()
qbase = copy_model(base)
for k in ["E", "W1", "W2"]:
    qbase[k] = nf4_roundtrip(base[k])
print(f"OLD loss  bf16-like base {evaluate(base, OLD):.3f}   NF4 base {evaluate(qbase, OLD):.3f}")

for name, model in [("LoRA ", base), ("QLoRA", qbase)]:
    rng = np.random.default_rng(1)
    lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, 8)), "B": np.zeros((8, H)), "scale": 2.0}
    train(model, NEW, steps=150, lr=0.01, lora=lora)
    print(f"{name} r=8: NEW {evaluate(model, NEW, lora):.3f}")
```

The NF4 base is slightly worse than the original (quantization error), and the QLoRA adapter ends close to the
LoRA one. The QLoRA paper's headline result was the same at scale: 4-bit QLoRA matched 16-bit LoRA and full
fine-tuning on their benchmarks. Simplifications here: real NF4 uses block 64, double-quantized constants and
custom CUDA kernels.

## The real code

```python
import torch
from transformers import AutoModelForCausalLM, BitsAndBytesConfig
from peft import LoraConfig, prepare_model_for_kbit_training
from trl import SFTConfig, SFTTrainer
from datasets import load_dataset

bnb = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",              # or "fp4"
    bnb_4bit_use_double_quant=True,         # double quantization
    bnb_4bit_compute_dtype=torch.bfloat16,  # dequantize to bf16 for the matmuls
)
model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen3-8B", quantization_config=bnb, device_map="auto")
model = prepare_model_for_kbit_training(model)   # casts norms to fp32, enables input grads for checkpointing

trainer = SFTTrainer(
    model=model,
    train_dataset=load_dataset("trl-lib/Capybara", split="train"),
    peft_config=LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear", task_type="CAUSAL_LM"),
    args=SFTConfig(output_dir="qwen3-8b-qlora", learning_rate=2e-4, per_device_train_batch_size=2,
                   gradient_accumulation_steps=8, optim="paged_adamw_8bit", gradient_checkpointing=True,
                   max_length=2048, bf16=True),
)
trainer.train()
```

TRL's `SFTTrainer` also accepts `quantization_config=bnb` directly when `model` is a string id. In Unsloth the same
thing is `FastLanguageModel.from_pretrained(..., load_in_4bit=True)`; in Axolotl `adapter: qlora` with `load_in_4bit: true`.

## Memory arithmetic (7B model)

| | Weights | Grads | Optimizer | Total before activations |
|---|---|---|---|---|
| Full FT, mixed-precision AdamW | 2 B/param (bf16) + 4 B fp32 master | 2 B | 8 B (m, v in fp32) | 16 B/param → **112 GB** |
| LoRA, bf16 base | 2 B/param → 14 GB | adapter only | adapter only (~0.1 GB) | **~14 GB** |
| QLoRA, NF4 + DQ | ~0.52 B/param → ~3.6 GB (+ unquantized embeddings/norms) | adapter only | adapter only | **~4 to 5 GB** |

Add activations (module 13), CUDA context and fragmentation. In practice a 7B to 8B QLoRA run with gradient
checkpointing at 2k context fits in 12 to 16 GB; the QLoRA paper's 65B run fit in 48 GB.

## Exercise: weight memory

Write `weight_gb(n_params, method)` returning GB (1e9 bytes) of the per-parameter state before activations (for `"full"` that is weights + master copy + grads + Adam state, as in the table; for LoRA/QLoRA it is the frozen base weights, ignoring the tiny adapter):
`"full"` 16 bytes/param, `"lora"` 2 bytes/param, `"qlora"` 4.127 bits/param. Print each for 8e9 and 70e9 params with 1 decimal.

```python exercise id=wgb
def weight_gb(n, method):
    # TODO
    return 0.0

for n in [8e9, 70e9]:
    print(int(n / 1e9), [round(weight_gb(n, m), 1) for m in ["full", "lora", "qlora"]])
```

```text expect id=wgb
8 [128.0, 16.0, 4.1]
70 [1120.0, 140.0, 36.1]
```

```python solution id=wgb
def weight_gb(n, method):
    bytes_per = {"full": 16, "lora": 2, "qlora": 4.127 / 8}[method]
    return n * bytes_per / 1e9

for n in [8e9, 70e9]:
    print(int(n / 1e9), [round(weight_gb(n, m), 1) for m in ["full", "lora", "qlora"]])
```

## Interview check

**Q: What are the three innovations of QLoRA?**
> 4-bit NormalFloat (NF4) storage for the frozen base, double quantization of the quantization constants, and paged optimizers that use unified memory to survive memory spikes. Combined with LoRA adapters in bf16 on all linear layers.

**Q: Does QLoRA train slower than LoRA?**
> Usually yes, somewhat: every forward and backward pass dequantizes weights block by block. You trade speed for memory, which is often the binding constraint. Unsloth-style fused kernels reduce the gap.

**Q: What are paged optimizers?**
> Optimizer state allocated in CUDA unified memory, so the driver can page it to CPU RAM when GPU memory spikes (long sequences, large batches) instead of OOM, and page it back when needed. bitsandbytes provides `paged_adamw_8bit` / `paged_adamw_32bit`.

**Q: What does prepare_model_for_kbit_training do?**
> Prepares a k-bit model for training: freezes base weights, casts layer norms (and some small parameters) to fp32 for stability, and enables input gradients so gradient checkpointing works with frozen embeddings.

**Q: Can you serve the QLoRA model in 4-bit?**
> You can serve the 4-bit base plus the adapter as trained. For best quality and speed, the usual path is merging the adapter into a bf16 copy of the base, then quantizing for inference with a serving-oriented format (AWQ, GPTQ, FP8 or GGUF) and re-evaluating.

```python setup
# --- LearnHub fine-tuning lab: a tiny character language model in numpy ---
# embeddings (V x D) -> concat of CTX chars -> tanh hidden layer W1 -> output W2 -> softmax
import numpy as np
OLD = "the cat sat on the mat. the dog sat on the log. the cat and the dog nap. "
NEW = "a fox ran to a box. a hen ran to a pen. a fox and a hen run. "
VOCAB = sorted(set(OLD + NEW))
stoi = {c: i for i, c in enumerate(VOCAB)}
V, CTX, D, H = len(VOCAB), 3, 8, 32

def make_xy(text):
    ids = [stoi[c] for c in text]
    X = np.array([ids[i:i + CTX] for i in range(len(ids) - CTX)])
    Y = np.array(ids[CTX:])
    return X, Y

def init_model(seed=0):
    r = np.random.default_rng(seed)
    return {"E": r.normal(0, 0.5, (V, D)), "W1": r.normal(0, 0.3, (CTX * D, H)),
            "b1": np.zeros(H), "W2": r.normal(0, 0.3, (H, V)), "b2": np.zeros(V)}

def copy_model(p):
    return {k: v.copy() for k, v in p.items()}

def eff_W1(p, lora=None):
    if lora is None:
        return p["W1"]
    return p["W1"] + lora["scale"] * (lora["A"] @ lora["B"])

def softmax(z):
    z = z - z.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)

def forward(p, X, lora=None):
    x = p["E"][X].reshape(len(X), -1)
    h = np.tanh(x @ eff_W1(p, lora) + p["b1"])
    return x, h, h @ p["W2"] + p["b2"]

def loss_grads(p, X, Y, mask=None, lora=None):
    x, h, logits = forward(p, X, lora)
    P = softmax(logits)
    n = len(Y)
    w = np.ones(n) if mask is None else np.asarray(mask, dtype=float)
    tot = w.sum()
    loss = float(-(w * np.log(P[np.arange(n), Y] + 1e-12)).sum() / tot)
    d = P.copy(); d[np.arange(n), Y] -= 1; d *= (w / tot)[:, None]
    g = {"W2": h.T @ d, "b2": d.sum(0)}
    dh = (d @ p["W2"].T) * (1 - h ** 2)
    g["b1"] = dh.sum(0)
    dW1 = x.T @ dh
    g["W1"] = dW1
    dx = dh @ eff_W1(p, lora).T
    g["E"] = np.eye(V)[X.reshape(-1)].T @ dx.reshape(-1, D)
    if lora is not None:
        g["A"] = lora["scale"] * dW1 @ lora["B"].T
        g["B"] = lora["scale"] * lora["A"].T @ dW1
    return loss, g

def evaluate(p, text, lora=None):
    X, Y = make_xy(text)
    return loss_grads(p, X, Y, lora=lora)[0]

class Adam:
    def __init__(self, lr=0.01, b1=0.9, b2=0.999, eps=1e-8):
        self.lr, self.b1, self.b2, self.eps, self.t, self.m, self.v = lr, b1, b2, eps, 0, {}, {}
    def step(self, params, grads, keys):
        self.t += 1
        for k in keys:
            if k not in self.m:
                self.m[k] = np.zeros_like(params[k]); self.v[k] = np.zeros_like(params[k])
            self.m[k] = self.b1 * self.m[k] + (1 - self.b1) * grads[k]
            self.v[k] = self.b2 * self.v[k] + (1 - self.b2) * grads[k] ** 2
            mh = self.m[k] / (1 - self.b1 ** self.t); vh = self.v[k] / (1 - self.b2 ** self.t)
            params[k] -= self.lr * mh / (np.sqrt(vh) + self.eps)

def train(p, text, steps=300, lr=0.01, keys=("E", "W1", "b1", "W2", "b2"), lora=None, mask=None):
    X, Y = make_xy(text) if isinstance(text, str) else text
    opt = Adam(lr)
    for _ in range(steps):
        loss, g = loss_grads(p, X, Y, mask=mask, lora=lora)
        if lora is None:
            opt.step(p, g, keys)
        else:
            opt.step(lora, g, ("A", "B"))
    return loss

def pretrained():
    p = init_model(0)
    train(p, OLD, steps=150, lr=0.05)
    return p

def n_params(p, keys=None):
    return int(sum(v.size for k, v in p.items() if keys is None or k in keys))
def generate(p, prompt, n=20, lora=None):
    out = prompt
    for _ in range(n):
        X = np.array([[stoi[c] for c in out[-CTX:]]])
        out += VOCAB[int(forward(p, X, lora)[2][0].argmax())]   # greedy decoding
    return out
# --- end lab ---
```
