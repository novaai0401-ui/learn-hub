---
title: Full fine-tuning
description: Update every weight of a pretrained model on a new task, compare with training from scratch and with head-only training, and see the real Hugging Face code.
minutes: 15
objectives:
  - Run a full fine-tune and track loss on the new task
  - Compare fine-tuning with training from scratch and with freezing the body
  - Know the real Trainer / SFTTrainer configuration for full fine-tuning
---

## Explain it like I'm 10

Full fine-tuning means taking a model that already learned a lot and continuing to train every single number inside it on your new task. It is the most powerful way to adapt a model, and also the most expensive.

Think of a trained pianist learning jazz. She does not start from zero: her fingers already know scales and rhythm, so she learns jazz far faster than a beginner. Full fine-tuning lets her change everything, even her posture. The alternatives are a total beginner learning jazz from scratch (training from random numbers), or a pianist who only changes how she ends each song (training only the last layer).

Tiny example: our toy model knows cat-and-dog sentences. We train all its numbers for 60 steps on fox-and-hen sentences and watch its fox score improve, then compare with a fresh model and with a model where only the last layer may change.

Words to know:
- **Parameters**: the numbers inside a model that training adjusts (same as weights).
- **Training from scratch**: starting with random numbers instead of a pretrained model.
- **Freezing**: locking some numbers so training cannot change them.
- **Head**: the last layer that turns the model's internal features into a final guess.
- **Learning rate**: how big a step each update takes.
- **Optimizer state**: extra memory the optimizer keeps for every parameter while training.

## What "full" means

Full fine-tuning continues gradient descent on **all** parameters, starting from the pretrained weights, on
the new data. It has the highest capacity of any adaptation method and the highest cost: you need memory for
gradients and optimizer state for every parameter (16 bytes per parameter with mixed-precision Adam, module 13),
and every fine-tune produces a full copy of the model to store and serve.

The two alternatives at the extremes:

* **From scratch**: random init, same data. Needs far more data and steps; with a small task dataset it
  over-fits and generalises badly.
* **Freeze the body, train a head** ("linear probing"): only the last layer learns. Cheap and safe for the
  old task, but limited capacity.

## Experiment: pretrained start vs scratch vs head-only

Same data (`NEW`), same 60 Adam steps, same learning rate.

```python run
def run(start, keys, label):
    p = copy_model(start)
    X, Y = make_xy(NEW)
    opt = Adam(0.02)
    curve = []
    for step in range(60):
        loss, g = loss_grads(p, X, Y)
        opt.step(p, g, keys)
        if step % 15 == 0:
            curve.append(round(loss, 3))
    print(f"{label:22s} curve {curve}  final NEW {evaluate(p, NEW):.3f}  OLD {evaluate(p, OLD):.3f}")

base = pretrained()
ALL = ("E", "W1", "b1", "W2", "b2")
run(base, ALL, "full fine-tune")
run(init_model(1), ALL, "from scratch")
run(base, ("W2", "b2"), "head only (W2, b2)")
```

What to read from it:

* The pretrained start begins with a **much higher** loss on `NEW` (it is confidently wrong) yet still
  reaches a low loss: the embeddings and hidden features it already has for spaces, `a`, `n`, `.`, `to`
  are reusable.
* Training only the head keeps the body intact, so `OLD` degrades less, but it cannot reach the same `NEW` loss:
  the hidden features were never shaped for `fox` or `hen`.
* In this toy, scratch training converges too, and even ends slightly lower on `NEW` (0.165 vs 0.180), because
  the "task" is a 60-character memorisation problem and the pretrained model first has to unlearn its confident
  mistakes. Be honest about this when you read toy results: transfer pays off when the new task needs
  *general* features (language, code, reasoning) that the small dataset cannot teach. With real models the gap
  between pretrained and scratch is many orders of magnitude of data. Note also that scratch "forgets" nothing:
  it never knew `OLD` (7.6 nats).

## The real code

Full fine-tuning with TRL (v1.x) is SFT without a `peft_config`. Defaults worth knowing for `SFTConfig`:
`learning_rate=2e-5`, `num_train_epochs=3`, `bf16=True` when fp16 is not set, `gradient_checkpointing=True`,
`max_length=1024`.

```python
# pip install "trl>=1.0" transformers datasets accelerate
from datasets import load_dataset
from trl import SFTConfig, SFTTrainer

dataset = load_dataset("trl-lib/Capybara", split="train")

args = SFTConfig(
    output_dir="qwen3-0.6b-full-sft",
    learning_rate=1e-5,                 # full FT: 1e-5 to 2e-5 is typical; LoRA uses ~1e-4 to 2e-4
    num_train_epochs=2,
    per_device_train_batch_size=4,
    gradient_accumulation_steps=8,      # effective batch 32 per device
    lr_scheduler_type="cosine",
    warmup_steps=0.03,                  # a float < 1 is read as a fraction of total steps
    max_length=2048,
    bf16=True,
    logging_steps=10,
    eval_strategy="steps",
    eval_steps=200,
)
trainer = SFTTrainer(model="Qwen/Qwen3-0.6B", args=args, train_dataset=dataset)
trainer.train()
trainer.save_model()
```

For models that do not fit one GPU even in bf16, full fine-tuning uses sharded data parallelism
(FSDP or DeepSpeed ZeRO-3) so that parameters, gradients and optimizer states are split across GPUs.
`accelerate launch --config_file fsdp.yaml train.py` is the usual entry point.

## Exercise: freeze the embeddings

Some recipes freeze the embedding matrix (it is large for real vocabularies and rarely needs to move).
Fine-tune `base` on `NEW` for 60 steps at lr 0.02 updating only `W1, b1, W2, b2`. Print the final `NEW` and `OLD`
losses as `NEW=... OLD=...` with 3 decimals.

```python exercise id=freeze-emb
base = pretrained()
p = copy_model(base)
X, Y = make_xy(NEW)
opt = Adam(0.02)
keys = ("E", "W1", "b1", "W2", "b2")   # TODO: freeze E
for step in range(60):
    loss, g = loss_grads(p, X, Y)
    opt.step(p, g, keys)
print(f"NEW={evaluate(p, NEW):.3f} OLD={evaluate(p, OLD):.3f}")
```

```text expect id=freeze-emb
NEW=0.191 OLD=2.196
```

```python solution id=freeze-emb
base = pretrained()
p = copy_model(base)
X, Y = make_xy(NEW)
opt = Adam(0.02)
keys = ("W1", "b1", "W2", "b2")
for step in range(60):
    loss, g = loss_grads(p, X, Y)
    opt.step(p, g, keys)
print(f"NEW={evaluate(p, NEW):.3f} OLD={evaluate(p, OLD):.3f}")
```

## Interview check

**Q: What are the costs of full fine-tuning compared with LoRA?**
> Memory: gradients plus Adam state for every parameter (about 16 bytes per parameter in mixed precision versus about 2 for frozen bf16 weights). Storage and serving: each task is a full model copy instead of a few-megabyte adapter. Risk: more capacity to forget. Benefit: highest quality ceiling, especially for large distribution shifts or continued pretraining.

**Q: Why does a fine-tune start from a higher loss than random init on the new data, yet end lower?**
> A pretrained model is confident about the wrong continuations (low entropy on shifted data), so its initial cross-entropy can be terrible. But its internal features are reusable, so gradient descent quickly re-routes them; random init has to learn the features from the small dataset alone.

**Q: When would you freeze layers rather than fine-tune everything?**
> When data is very small (to limit over-fitting), when you must preserve general capability, or to save memory. Common choices are freezing embeddings, freezing the bottom layers, or training only the head for classification. LoRA is the more popular modern form of "change little".

**Q: Typical learning rate for full fine-tuning of a 7B model?**
> Around 1e-5 to 2e-5 with warmup and cosine or linear decay, roughly ten times lower than for LoRA. Much higher rates cause loss spikes and forgetting; TRL's SFTConfig defaults to 2e-5.

**Q: How do you full-fine-tune a model that does not fit on one GPU?**
> Shard states across GPUs with FSDP or DeepSpeed ZeRO (stage 2 shards gradients and optimizer state, stage 3 also parameters), use bf16, gradient checkpointing and possibly CPU offload. Launch with accelerate or torchrun.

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
