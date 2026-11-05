---
title: The production training loop
description: A complete training loop in numpy with a Dataset and DataLoader, epochs, validation, early stopping, checkpointing and resuming, structured logging and experiment tracking, plus the PyTorch equivalent.
minutes: 22
objectives:
  - Build a Dataset/DataLoader abstraction with shuffling and batching
  - Checkpoint model and optimizer state and resume exactly
  - Log metrics and track experiments reproducibly
---

## Explain it like I'm 10

Real training runs can take hours or days, so the loop around the model must be sturdy: deliver data in tidy batches, check progress, save its place, and record exactly what was done.

Story: a long video game. A **data loader** hands you the next level, shuffled so you do not memorise the order. **Validation** is checking your score on a test level after each world. A **checkpoint** is a save point: if the power cuts, you continue exactly where you were.

But a save point must store everything. If it forgot your inventory and the level order, reloading would give a different game. In training that means the model's weights, the optimizer's memory (like momentum), the schedule's position, the step count and the random-number state.

**Experiment tracking** is your game diary: settings, code version, data version and scores for every run, so you can repeat a good one.

Tiny example: 10 examples in batches of 4 gives batches of 4, 4 and 2. With "drop last" on, the leftover 2 are skipped: 2 batches.

Words to know:

- **Dataset**: returns one example by its number.
- **DataLoader**: shuffles, batches and delivers examples.
- **Collate**: stacking examples into one batch.
- **state_dict**: a model's or optimizer's saved settings in PyTorch.
- **RNG state**: where the random generator is, so shuffling repeats exactly.
- **Patience**: rounds without improvement before stopping.
- **MLflow / Weights and Biases**: experiment-tracking tools.

## The pieces

| Piece | Job |
|---|---|
| **Dataset** | `__len__` and `__getitem__(i)`: one example, with any preprocessing |
| **DataLoader** | shuffles indices each epoch, groups them into batches, collates, prefetches with workers |
| **Model, loss, optimizer, scheduler** | as in earlier modules |
| **Loop** | epochs of train steps, then validation with no gradient |
| **Checkpointing** | save model + optimizer + scheduler + epoch + RNG state, so a crash resumes exactly |
| **Logging and tracking** | metrics per step/epoch, config, code version, data version, seeds |

```python setup
import numpy as np, json, io

class ArrayDataset:
    def __init__(self, X, y): self.X, self.y = X, y
    def __len__(self): return len(self.y)
    def __getitem__(self, i): return self.X[i], self.y[i]

class DataLoader:
    def __init__(self, ds, batch_size, shuffle, seed=0, drop_last=False):
        self.ds, self.B, self.shuffle, self.drop_last = ds, batch_size, shuffle, drop_last
        self.rng = np.random.default_rng(seed)
    def __iter__(self):
        idx = self.rng.permutation(len(self.ds)) if self.shuffle else np.arange(len(self.ds))
        for s in range(0, len(idx), self.B):
            b = idx[s:s + self.B]
            if self.drop_last and len(b) < self.B:
                break
            xs, ys = zip(*(self.ds[i] for i in b))      # "collate": stack examples into a batch
            yield np.stack(xs), np.array(ys)
    def __len__(self):
        n = len(self.ds)
        return n // self.B if self.drop_last else -(-n // self.B)

class LogReg:                                           # a tiny model with a state_dict, like nn.Module
    def __init__(self, d): self.w = np.zeros(d); self.b = 0.0
    def __call__(self, X): return 1 / (1 + np.exp(-(X @ self.w + self.b)))
    def state_dict(self): return {"w": self.w.tolist(), "b": self.b}
    def load_state_dict(self, s): self.w = np.array(s["w"]); self.b = s["b"]

class SGDMomentum:
    def __init__(self, lr, beta=0.9): self.lr, self.beta, self.v = lr, beta, None
    def step(self, model, gw, gb):
        if self.v is None: self.v = [np.zeros_like(gw), 0.0]
        self.v[0] = self.beta * self.v[0] + gw; self.v[1] = self.beta * self.v[1] + gb
        model.w -= self.lr * self.v[0]; model.b -= self.lr * self.v[1]
    def state_dict(self): return {"lr": self.lr, "v": None if self.v is None else [self.v[0].tolist(), self.v[1]]}
    def load_state_dict(self, s):
        self.lr = s["lr"]; self.v = None if s["v"] is None else [np.array(s["v"][0]), s["v"][1]]

def make_data(seed=0):
    rng = np.random.default_rng(seed)
    X = rng.normal(size=(600, 5)); w = np.array([1.5, -2.0, 0.0, 0.7, 0.0])
    y = (X @ w + 0.5 * rng.normal(size=600) > 0).astype(float)
    return X[:400], y[:400], X[400:], y[400:]

def bce(p, y): return float(-np.mean(y * np.log(p + 1e-12) + (1 - y) * np.log(1 - p + 1e-12)))
```

The hidden `setup` cell defines a numpy `ArrayDataset`, a `DataLoader` that shuffles with its own seeded
RNG, a tiny model and optimizer that both expose `state_dict()` / `load_state_dict()` (the PyTorch
convention), a data generator and a loss.

## A complete loop

```python run
Xtr, ytr, Xva, yva = make_data()
train_dl = DataLoader(ArrayDataset(Xtr, ytr), batch_size=32, shuffle=True, seed=0)
val_dl = DataLoader(ArrayDataset(Xva, yva), batch_size=100, shuffle=False)
config = {"lr": 0.05, "batch_size": 32, "epochs": 20, "patience": 3, "seed": 0}
model, opt = LogReg(5), SGDMomentum(config["lr"])
best, bad, log = (np.inf, None), 0, []
for epoch in range(config["epochs"]):
    for xb, yb in train_dl:                                  # train
        p = model(xb)
        opt.step(model, xb.T @ (p - yb) / len(yb), float((p - yb).mean()))
    val_loss = np.mean([bce(model(xb), yb) for xb, yb in val_dl])   # validate (no updates)
    val_acc = np.mean([np.mean((model(xb) > 0.5) == yb) for xb, yb in val_dl])
    log.append({"epoch": epoch, "val_loss": round(float(val_loss), 4), "val_acc": round(float(val_acc), 3)})
    if val_loss < best[0] - 1e-4:                            # checkpoint the best
        best, bad = (val_loss, {"model": model.state_dict(), "epoch": epoch}), 0
    else:
        bad += 1
        if bad >= config["patience"]:
            break
for row in log[::3] + [log[-1]]:
    print(json.dumps(row))                                   # structured logs: one JSON object per line
print("steps per epoch:", len(train_dl), " stopped after epoch", log[-1]["epoch"], " best epoch", best[1]["epoch"])
```

## Checkpointing and exact resume

A checkpoint must contain **everything** the next step depends on: model weights, optimizer state
(momentum buffers, Adam's m and v), scheduler state, the epoch/step counter, and RNG states (so the
data order continues identically). Saving only the weights and restarting the optimizer from zero gives
a loss spike and a different run.

```python run
Xtr, ytr, _, _ = make_data()
def run(epochs, start=None):
    model, opt = LogReg(5), SGDMomentum(0.05)
    dl = DataLoader(ArrayDataset(Xtr, ytr), 32, shuffle=True, seed=0)
    first = 0
    if start is not None:
        ck = json.loads(start)
        model.load_state_dict(ck["model"]); opt.load_state_dict(ck["opt"])
        dl.rng.bit_generator.state = ck["rng"]; first = ck["epoch"] + 1
    for epoch in range(first, epochs):
        for xb, yb in dl:
            p = model(xb); opt.step(model, xb.T @ (p - yb) / len(yb), float((p - yb).mean()))
        ck = json.dumps({"model": model.state_dict(), "opt": opt.state_dict(),
                         "rng": dl.rng.bit_generator.state, "epoch": epoch})
    return model, ck

straight, _ = run(6)
_, ck_after_3 = run(3)                      # "crash" after epoch index 2
resumed, _ = run(6, start=ck_after_3)
print("resumed run identical to uninterrupted run:", np.allclose(straight.w, resumed.w))
no_opt = json.loads(ck_after_3); no_opt["opt"]["v"] = None
weights_only, _ = run(6, start=json.dumps(no_opt))
print("weights-only resume identical:", np.allclose(straight.w, weights_only.w))
```

## Experiment tracking

Every run should record: the config (all hyperparameters), git commit, data version or hash, seeds,
environment (library versions, GPU type), per-step metrics, and artefacts (best checkpoint, plots).
Tools: **MLflow**, **Weights & Biases**, TensorBoard, Neptune, Aim. A run you cannot reproduce is an anecdote.

```python
# Static: the same loop in PyTorch with MLflow tracking and a full checkpoint
import torch, mlflow
mlflow.set_experiment("spirals")
with mlflow.start_run():
    mlflow.log_params(config)
    for epoch in range(start_epoch, config["epochs"]):
        model.train()
        for xb, yb in train_loader:               # DataLoader(ds, batch_size=32, shuffle=True, num_workers=4, pin_memory=True)
            xb, yb = xb.to(device, non_blocking=True), yb.to(device, non_blocking=True)
            loss = loss_fn(model(xb), yb)
            opt.zero_grad(set_to_none=True); loss.backward(); opt.step(); sched.step()
        model.eval()
        with torch.no_grad():
            val_loss = sum(loss_fn(model(x.to(device)), y.to(device)).item() for x, y in val_loader) / len(val_loader)
        mlflow.log_metric("val_loss", val_loss, step=epoch)
        torch.save({"model": model.state_dict(), "optimizer": opt.state_dict(),
                    "scheduler": sched.state_dict(), "epoch": epoch,
                    "rng": torch.get_rng_state()}, "ckpt.pt")
# Resume: ck = torch.load("ckpt.pt"); model.load_state_dict(ck["model"]); opt.load_state_dict(ck["optimizer"]) ...
```

Reproducibility knobs in PyTorch: `torch.manual_seed`, seeding DataLoader workers (`generator=`,
`worker_init_fn`), `torch.use_deterministic_algorithms(True)` (slower; some GPU kernels are
non-deterministic by default).

## Exercise: a DataLoader with drop_last

Using the setup's `DataLoader`, print the batch sizes for 10 examples, batch size 4, first with
`drop_last=False` then `drop_last=True`, and the `len()` of each loader.

```python exercise id=loader
ds = ArrayDataset(np.arange(10).reshape(10, 1), np.arange(10))
# TODO: build both loaders and print [batch sizes], len(loader) for each
print([], 0)
print([], 0)
```

```text expect id=loader
[4, 4, 2] 3
[4, 4] 2
```
```python solution id=loader
ds = ArrayDataset(np.arange(10).reshape(10, 1), np.arange(10))
for drop in [False, True]:
    dl = DataLoader(ds, 4, shuffle=True, seed=0, drop_last=drop)
    print([len(yb) for _, yb in dl], len(dl))
```

## Exercise: what goes in a checkpoint?

Return the sorted list of keys a resumable checkpoint needs from this candidate list (keep the ones
needed for an exact resume, drop the ones that are not).

```python exercise id=ckpt
candidates = ["model_state", "optimizer_state", "scheduler_state", "epoch", "rng_state",
              "training_loss_plot_png", "python_source_of_the_train_loop", "global_step"]
# TODO
needed = []
print(sorted(needed))
```

```text expect id=ckpt
['epoch', 'global_step', 'model_state', 'optimizer_state', 'rng_state', 'scheduler_state']
```
```python solution id=ckpt
candidates = ["model_state", "optimizer_state", "scheduler_state", "epoch", "rng_state",
              "training_loss_plot_png", "python_source_of_the_train_loop", "global_step"]
needed = [c for c in candidates if c not in ("training_loss_plot_png", "python_source_of_the_train_loop")]
print(sorted(needed))
```

## Interview check

**Q: What must a checkpoint contain to resume training exactly?**
> Model weights, optimizer state (momentum or Adam moments), LR scheduler state, epoch and global step, RNG states (Python, numpy, torch, CUDA, sampler), and the gradient scaler for mixed precision. Weights alone cause a loss spike and a non-identical run.

**Q: What does a DataLoader do beyond batching?**
> Shuffles indices each epoch (via a sampler), collates examples into tensors, loads data in parallel worker processes with prefetching so the GPU never waits, optionally pins memory for faster host-to-GPU copies, and handles distributed sharding with DistributedSampler.

**Q: GPU utilization is 30% during training. What do you check?**
> The input pipeline: too few DataLoader workers, slow decoding or augmentation on the CPU, no prefetching or pinned memory, small batches, synchronizing calls like .item() every step, or logging too often. Profile with the PyTorch profiler.

**Q: How do you make experiments reproducible?**
> Version code (git commit), data (hash or DVC), config and environment; seed every RNG including DataLoader workers; enable deterministic algorithms when exactness matters; and log everything to a tracker (MLflow, W&B). Expect small numeric differences across hardware anyway.

**Q: How often should you validate and checkpoint?**
> Often enough to catch divergence and bound lost work (by time or steps, not only per epoch for long epochs), but not so often it dominates compute. Keep the best and the latest checkpoints, and write atomically (write to a temp file, then rename) so a crash mid-save does not corrupt the only copy.
