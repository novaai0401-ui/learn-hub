---
title: nn.Module and the training loop
description: Parameters, submodules, train and eval modes, state_dict, and the five-line training loop every PyTorch job is built on.
minutes: 16
objectives:
  - Write an nn.Module with registered parameters and submodules
  - Write the canonical training and evaluation loop
  - Explain model.train() versus model.eval() versus no_grad
---

## Explain it like I'm 10

**What it is for:** an `nn.Module` is a reusable building block of a neural network, a box with numbers inside
(**parameters**, also called **weights**) and a rule for turning input into output (**forward**). Big networks are
boxes inside boxes.

**Analogy:** learning to throw a ball into a bin. You throw (**forward pass**), see how far you missed (**loss**, a
single number measuring the mistake), work out how to change your arm (**backward pass**, the gradients), and adjust
a little (**optimizer step**). Repeat many times. One trip through all your practice throws is an **epoch**. How big
each adjustment is, is the **learning rate**.

**Tiny example:** a `Linear(1, 1)` module holds one weight `w` and one bias `b` and computes `w * x + b`.

## The real code

```python
import torch
from torch import nn

class MLP(nn.Module):
    def __init__(self, d_in, d_hidden, d_out, p_drop=0.1):
        super().__init__()                      # required: sets up parameter registration
        self.net = nn.Sequential(
            nn.Linear(d_in, d_hidden), nn.GELU(), nn.Dropout(p_drop), nn.Linear(d_hidden, d_out))
    def forward(self, x):                       # call model(x), never model.forward(x): hooks run in __call__
        return self.net(x)

model = MLP(20, 64, 3).to(device)
opt = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.01)
loss_fn = nn.CrossEntropyLoss()                 # takes raw logits and int64 class ids

for epoch in range(epochs):
    model.train()                               # dropout on, batchnorm uses batch stats
    for xb, yb in train_loader:
        xb, yb = xb.to(device), yb.to(device)
        logits = model(xb)
        loss = loss_fn(logits, yb)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
    model.eval()                                # dropout off, batchnorm uses running stats
    with torch.no_grad():
        val_loss = sum(loss_fn(model(x.to(device)), y.to(device)).item() for x, y in val_loader)

torch.save(model.state_dict(), "mlp.pt")        # save weights, not the pickled class
model.load_state_dict(torch.load("mlp.pt", weights_only=True))
```

* Assigning an `nn.Module` or `nn.Parameter` as an attribute **registers** it, so `parameters()`, `.to()` and
  `state_dict()` find it. A plain Python list of layers is invisible; use `nn.ModuleList`.
* `register_buffer` is for state that is not trained but must move with the model and be saved (running means,
  causal masks).
* `model.eval()` does **not** turn off gradients; `no_grad()` does **not** turn off dropout. You usually need both.
* `torch.load(..., weights_only=True)` has been the default since PyTorch 2.6. It refuses arbitrary pickled objects.

## Runnable: the same loop in numpy

A two-layer network on a toy problem, with the module, parameter registry, train/eval switch and the exact loop
structure above. Gradients are written by hand because numpy has no autograd.

```python run
import numpy as np

class Linear:
    def __init__(self, d_in, d_out, rng):
        self.W = rng.normal(0, 1 / np.sqrt(d_in), (d_in, d_out)); self.b = np.zeros(d_out)
    def params(self):
        return {"W": self.W, "b": self.b}

class MLP:
    def __init__(self, rng):
        self.l1, self.l2 = Linear(2, 16, rng), Linear(16, 1, rng)
        self.training = True
    def train(self): self.training = True
    def eval(self): self.training = False
    def state_dict(self):
        return {f"{n}.{k}": v.copy() for n, m in [("l1", self.l1), ("l2", self.l2)] for k, v in m.params().items()}
    def forward(self, x):
        self.x = x; self.h = np.tanh(x @ self.l1.W + self.l1.b)
        return self.h @ self.l2.W + self.l2.b
    def backward(self, dout):
        g2W = self.h.T @ dout; g2b = dout.sum(0)
        dh = dout @ self.l2.W.T * (1 - self.h ** 2)
        return {"l1.W": self.x.T @ dh, "l1.b": dh.sum(0), "l2.W": g2W, "l2.b": g2b}

rng = np.random.default_rng(0)
X = rng.uniform(-1, 1, (256, 2)); y = (X[:, :1] * X[:, 1:] > 0).astype(float)   # XOR-like quadrants
model = MLP(rng); lr = 0.5
for epoch in range(300):
    model.train()
    logits = model.forward(X)
    p = 1 / (1 + np.exp(-logits))
    loss = -np.mean(y * np.log(p + 1e-9) + (1 - y) * np.log(1 - p + 1e-9))
    grads = model.backward((p - y) / len(X))          # d loss / d logits for sigmoid + BCE
    for name, g in grads.items():
        layer, k = name.split(".")
        getattr(getattr(model, layer), k)[...] -= lr * g  # in-place update, like opt.step()
    if epoch % 100 == 0:
        print(epoch, round(float(loss), 4))
model.eval()
acc = ((model.forward(X) > 0) == (y > 0.5)).mean()
print("final acc", round(float(acc), 2) >= 0.9, sorted(model.state_dict()))
```

## Exercise: count parameters

`sum(p.numel() for p in model.parameters())` is asked constantly. A `Linear(d_in, d_out)` has `d_in*d_out + d_out`
parameters; `LayerNorm(d)` has `2d`; `Embedding(V, d)` has `V*d`. Write `count(layers)` for a list of tuples, and print
the count for the GPT-style block list below.

```python exercise id=params
def count(layers):
    total = 0
    # TODO: ("linear", d_in, d_out), ("layernorm", d), ("embedding", V, d)
    return total

d, V = 64, 1000
layers = [("embedding", V, d), ("layernorm", d), ("linear", d, 3 * d), ("linear", d, d),
          ("layernorm", d), ("linear", d, 4 * d), ("linear", 4 * d, d)]
print(count(layers))
```

```text expect id=params
113984
```

```python solution id=params
def count(layers):
    total = 0
    for kind, *dims in layers:
        if kind == "linear":
            total += dims[0] * dims[1] + dims[1]
        elif kind == "layernorm":
            total += 2 * dims[0]
        elif kind == "embedding":
            total += dims[0] * dims[1]
    return total

d, V = 64, 1000
layers = [("embedding", V, d), ("layernorm", d), ("linear", d, 3 * d), ("linear", d, d),
          ("layernorm", d), ("linear", d, 4 * d), ("linear", 4 * d, d)]
print(count(layers))
```

By hand: embedding 64,000; two layernorms 256; qkv 64*192+192 = 12,480; output projection 4,160; MLP up 16,640 and
down 16,448. Total: 64,000 + 256 + 12,480 + 4,160 + 16,640 + 16,448 = 113,984. Note that the embedding
dominates at this size; in a real LLM with many layers, the per-layer `12 d^2` term dominates instead.

## Gradient accumulation and multi-GPU training (DDP, FSDP)

**Explain it like I'm 10:** if your tray only holds 8 cookies but the recipe says "taste 32 cookies, then adjust the
oven", you taste 4 trays of 8, keep a running total of your notes, and adjust the oven once. That is **gradient
accumulation**. With 4 friends in 4 kitchens (4 GPUs), each tastes a different tray at the same time, and they phone
each other to average their notes before everyone adjusts their oven the same way. That is **DDP**. If the recipe book
is too big for any one kitchen, each friend keeps only a quarter of the pages and borrows the others' pages when
needed. That is **FSDP** (sharding).

```python
# gradient accumulation: effective batch = micro_batch * accum_steps (* world_size)
accum = 4
for i, (xb, yb) in enumerate(loader):
    loss = loss_fn(model(xb), yb) / accum           # divide so the summed gradient is a MEAN
    loss.backward()                                 # .grad accumulates across micro-batches
    if (i + 1) % accum == 0:
        opt.step(); opt.zero_grad(set_to_none=True)

# DDP: one process per GPU, launched with `torchrun --nproc_per_node=4 train.py`
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
dist.init_process_group("nccl")
model = DDP(model.to(local_rank), device_ids=[local_rank])
sampler = torch.utils.data.distributed.DistributedSampler(dataset)   # each rank sees a different shard
# sampler.set_epoch(epoch) every epoch, or every epoch shuffles identically
with model.no_sync():                               # skip the all-reduce on non-final micro-batches
    (loss_fn(model(x1), y1) / accum).backward()

# FSDP2: shard parameters, gradients and optimizer state across ranks
from torch.distributed.fsdp import fully_shard
for block in model.layers:
    fully_shard(block)
fully_shard(model)
```

* **DDP** keeps a full copy of the model on every GPU. Autograd hooks fire as each gradient bucket is ready and
  all-reduce (average) it across GPUs, overlapping communication with the rest of backward. Every rank then takes the
  same optimizer step, so the copies stay identical.
* **FSDP** (ZeRO-3 style) shards parameters, gradients and optimizer state. Each layer's parameters are all-gathered just
  before its forward and backward and freed afterwards, and gradients are reduce-scattered. Use it when model plus
  optimizer state does not fit on one GPU (the 18 bytes per parameter from the tensors lesson). It costs more
  communication than DDP.
* `no_sync()` saves communication during accumulation under DDP. Under FSDP it keeps unsharded gradients and can run out
  of memory, so it is often not worth it there.

The numpy check below shows the core claim of accumulation: four micro-batches of 8 with the loss divided by 4 give
exactly the gradient of one batch of 32.

```python run
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(32, 3)); y = rng.normal(size=32); w = np.array([0.5, -0.2, 0.1])

def grad(Xb, yb, w):                                 # gradient of the mean squared error
    return 2 * Xb.T @ (Xb @ w - yb) / len(yb)

full = grad(X, y, w)
acc = np.zeros(3)
for k in range(4):
    acc += grad(X[8 * k: 8 * k + 8], y[8 * k: 8 * k + 8], w) / 4   # loss / accum_steps
print(np.allclose(full, acc), np.round(full, 4).tolist())
```

### Exercise: effective batch and steps

Write `plan(dataset_size, micro_batch, accum_steps, world_size)` that returns `(effective_batch, optimizer_steps_per_epoch)`
for DDP with gradient accumulation and `drop_last=True` everywhere: each rank gets `dataset_size // world_size` samples,
makes `that // micro_batch` micro-batches, and steps the optimizer once per `accum_steps` micro-batches (incomplete
groups at the end are dropped).

```python exercise id=accum
def plan(dataset_size, micro_batch, accum_steps, world_size):
    # TODO
    return None

print(plan(10_000, 8, 4, 4))
print(plan(1_000, 16, 1, 1))
```

```text expect id=accum
(128, 78)
(16, 62)
```

```python solution id=accum
def plan(dataset_size, micro_batch, accum_steps, world_size):
    per_rank = dataset_size // world_size
    micro_batches = per_rank // micro_batch
    return micro_batch * accum_steps * world_size, micro_batches // accum_steps

print(plan(10_000, 8, 4, 4))
print(plan(1_000, 16, 1, 1))
```

By hand: 8 * 4 * 4 = 128 samples per optimizer step. Each rank has 10,000 // 4 = 2,500 samples, which makes
2,500 // 8 = 312 micro-batches and 312 // 4 = 78 optimizer steps. In the second case, 1,000 // 16 = 62 steps. When you
scale from 1 GPU to 4 with the same per-GPU batch, the effective batch grows 4x and the steps per epoch shrink 4x, so
the learning rate and warmup usually need retuning.

## Interview check

**Q: What does `super().__init__()` do in a module, and what if you forget it?**
> It initialises the internal dictionaries for parameters, buffers and submodules. Without it, the first `self.layer = nn.Linear(...)` raises "cannot assign module before Module.__init__() call".

**Q: Why call `model(x)` rather than `model.forward(x)`?**
> `__call__` runs forward and backward hooks and some bookkeeping (used by `torch.compile`, profilers and FSDP) around `forward`. Calling `forward` directly skips them.

**Q: Why save `state_dict()` rather than the whole model?**
> `torch.save(model)` pickles the class by import path, so it breaks when code moves and can execute code on load. A `state_dict` is a plain mapping from names to tensors that you load into freshly constructed code, and `weights_only=True` loading is safe.

**Q: Where does `zero_grad` go in the loop, and does the order matter?**
> Anywhere before `backward()` in each step: commonly first, or just before backward. What matters is that gradients from the previous step are cleared before new ones accumulate. With gradient accumulation, you zero only after the optimizer step.

**Q: DDP or FSDP, and how does gradient accumulation interact with them?**
> DDP replicates the model and all-reduces gradients through autograd hooks, overlapping communication with backward; use it when the model and optimizer state fit on one GPU. FSDP shards parameters, gradients and optimizer state and all-gathers each layer when needed; use it when they do not fit, at the cost of more communication. With accumulation, divide the loss by the number of micro-batches and, under DDP, wrap the non-final micro-batches in `no_sync()` so only the last one all-reduces. Also call `sampler.set_epoch(epoch)` on the `DistributedSampler`. (Validation loss below training loss, a related favourite, is usually dropout being off in eval, not a bug.)
