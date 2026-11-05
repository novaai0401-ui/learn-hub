---
title: torch.compile, mixed precision and checkpoints
description: What torch.compile does (TorchDynamo, graph breaks, Inductor), autocast and GradScaler, and saving resumable training checkpoints.
minutes: 16
objectives:
  - Explain what torch.compile captures and what causes graph breaks and recompiles
  - Use autocast with bf16 and know when fp16 needs GradScaler
  - Save and resume a full training checkpoint
---

## Explain it like I'm 10

**What it is for:** making training faster and cheaper, and making sure you can pick up where you left off.

**Analogy for `torch.compile`:** reading a recipe aloud one step at a time (normal PyTorch, called **eager mode**)
versus reading the whole recipe first and planning: "I'll chop all the onions at once and heat the pan while
chopping". The planning takes a minute the first time (**compilation**), then every later cooking is faster. If the
recipe has a step like "ask your friend what to do next", you cannot plan past it, so the plan is split in two. That
split is a **graph break**.

**Mixed precision:** writing numbers with fewer digits, like using 3.14 instead of 3.14159265, so the maths is faster
and needs less memory, while keeping the important totals in full precision.

**Checkpoint:** a saved game. If the power goes out, you load the save instead of starting from level 1.

## torch.compile

```python
model = torch.compile(model)                 # default mode; also "reduce-overhead" (CUDA graphs), "max-autotune"
out = model(x)                               # first call: capture + compile (seconds to minutes); later calls: fast
```

Three parts:

1. **TorchDynamo** hooks Python bytecode and traces tensor operations into an FX graph, guarded by checks on
   shapes, dtypes and Python values.
2. **AOTAutograd** traces the backward pass ahead of time.
3. **TorchInductor** generates fused kernels (Triton on GPU, C++ on CPU).

* **Graph break**: Dynamo meets something it cannot trace, such as `print`, `.item()` used in Python control flow,
  data-dependent shapes or unsupported libraries. It runs that bit in Python and starts a new graph. Several breaks
  erase the benefit. Inspect them with `TORCH_LOGS="graph_breaks"` or `torch._dynamo.explain(fn)(x)`, or use
  `fullgraph=True` to make a break an error.
* **Recompile**: a guard fails, for example because a new input shape arrives. After a second shape, Dynamo tries
  "dynamic" shapes. Too many recompiles hit `torch._dynamo.config.recompile_limit` and fall back to eager.
* PyTorch 2.9 added controls to choose per region whether graph breaks error or resume.

## Runnable: guards and recompiles

This simulation shows the guard idea: compile once per new "signature" (shape and dtype), cache the result, and
reuse it on later calls.

```python run
import numpy as np

class Compiled:
    def __init__(self, fn, recompile_limit=8):
        self.fn, self.cache, self.compiles, self.limit = fn, {}, 0, recompile_limit
    def __call__(self, x):
        guard = (x.shape, str(x.dtype))
        if guard not in self.cache:
            if self.compiles >= self.limit:
                return self.fn(x)                       # give up: run eagerly
            self.compiles += 1
            self.cache[guard] = self.fn                 # stand-in for a generated kernel
        return self.cache[guard](x)

f = Compiled(lambda x: (x * 2 + 1).sum())
for shape in [(4, 8), (4, 8), (4, 8), (3, 8), (4, 8)]:
    f(np.ones(shape, dtype=np.float32))
f(np.ones((4, 8), dtype=np.float64))
print("compiles:", f.compiles, "cached signatures:", len(f.cache))
```

Simplification: real Dynamo marks a dimension dynamic after it changes once, so the third distinct batch size would
not recompile. The lesson stands: variable shapes (the last small batch, varying sequence lengths) cause recompiles,
so pad to buckets or use `drop_last`.

## Mixed precision

```python
scaler = torch.amp.GradScaler("cuda")                 # only for float16
for xb, yb in loader:
    with torch.autocast(device_type="cuda", dtype=torch.bfloat16):
        loss = loss_fn(model(xb), yb)                 # matmuls in bf16; softmax/norms stay fp32
    loss.backward()                                   # bf16: no scaler needed
    opt.step(); opt.zero_grad()

    # fp16 version:
    # with torch.autocast("cuda", dtype=torch.float16): loss = ...
    # scaler.scale(loss).backward(); scaler.step(opt); scaler.update()
```

float16 has a small exponent range: its smallest positive (subnormal) value is about 6e-8, so gradients below about
3e-8 round to zero (**underflow**). `GradScaler` multiplies
the loss by a large factor before backward and divides the gradients afterwards, skipping steps that overflowed to
inf. bfloat16 has float32's range, so it needs no scaler. Prefer bf16 on GPUs that support it (Ampere and newer).

```python run
import numpy as np
g = np.float32(1e-8)                      # a small, real gradient
print("fp16:", float(np.float16(g)))      # underflows to 0
scale = np.float32(65536.0)
scaled = np.float16(g * scale)            # scaled up before the backward pass
print("scaled fp16 then unscaled:", round(float(np.float32(scaled) / scale) * 1e8, 2), "e-8")
print("fp16 max:", float(np.finfo(np.float16).max))
```

The first line prints `0.0`: the gradient is lost. Scaled by 65536 it survives in fp16, and unscaling gives back
about 1.0e-8. The last line is why the scale cannot grow forever: anything above 65504 becomes `inf`.

### Exercise: GradScaler's dynamic scale

`GradScaler` starts with a scale of 65536 (`init_scale=2**16`). If any gradient is `inf`/`nan` after a step, it skips
`optimizer.step()` and multiplies the scale by `backoff_factor=0.5`. After `growth_interval` consecutive good steps it
multiplies the scale by `growth_factor=2.0`. Write `simulate(overflows, growth_interval)` where `overflows` is a list of
booleans (True means that step overflowed). Return `(final_scale, steps_taken, steps_skipped)`.

```python exercise id=scaler
def simulate(overflows, growth_interval, init_scale=65536.0):
    # TODO
    return None

print(simulate([False, False, True, False, False, False], growth_interval=2))
print(simulate([True, True, True], growth_interval=2000))
```

```text expect id=scaler
(131072.0, 5, 1)
(8192.0, 0, 3)
```

```python solution id=scaler
def simulate(overflows, growth_interval, init_scale=65536.0):
    scale, good, taken, skipped = init_scale, 0, 0, 0
    for bad in overflows:
        if bad:
            scale *= 0.5; good = 0; skipped += 1
        else:
            taken += 1; good += 1
            if good == growth_interval:
                scale *= 2.0; good = 0
    return scale, taken, skipped

print(simulate([False, False, True, False, False, False], growth_interval=2))
print(simulate([True, True, True], growth_interval=2000))
```

By hand, first case: two good steps double the scale to 131072; the overflow halves it back to 65536, skips that
step and resets the counter; steps 4 and 5 double it again to 131072; step 6 leaves the counter at 1. Five steps were
taken and one skipped. Second case: three overflows halve 65536 three times, to 8192, and no step is taken. A real
training log that shows the scale collapsing like this means the loss is producing inf/nan for another reason (a bug or
a too-high learning rate), not just fp16 range.

## Checkpoints that resume exactly

```python
torch.save({
    "model": model.state_dict(), "optimizer": opt.state_dict(), "scheduler": sched.state_dict(),
    "scaler": scaler.state_dict(), "epoch": epoch, "step": step,
    "rng": {"torch": torch.get_rng_state(), "cuda": torch.cuda.get_rng_state_all()},
}, f"ckpt-{step}.pt")

ck = torch.load(path, map_location="cpu", weights_only=False)   # trusted, self-written file
model.load_state_dict(ck["model"]); opt.load_state_dict(ck["optimizer"])
```

The optimizer state (Adam's moments) is about twice the size of the model. Without it, resuming changes the
training dynamics. Save atomically (write to a temporary file, then rename) so a crash mid-write does not destroy the
last good checkpoint. Keep the last N and the best-by-validation. A compiled model's `state_dict` keys carry an
`_orig_mod.` prefix, so save `model._orig_mod.state_dict()` or strip the prefix.

## Exercise: keep the best checkpoints

Write `retain(history, keep_last, keep_best)`: `history` is a list of `(step, val_loss)`. Return the sorted list of
steps to keep: the last `keep_last` steps plus the `keep_best` steps with the lowest validation loss.

```python exercise id=retain
def retain(history, keep_last, keep_best):
    # TODO
    return []

h = [(100, 2.1), (200, 1.7), (300, 1.5), (400, 1.6), (500, 1.65), (600, 1.9)]
print(retain(h, keep_last=2, keep_best=2))
print(retain(h, keep_last=1, keep_best=1))
```

```text expect id=retain
[300, 400, 500, 600]
[300, 600]
```

```python solution id=retain
def retain(history, keep_last, keep_best):
    last = {s for s, _ in sorted(history)[-keep_last:]}
    best = {s for s, _ in sorted(history, key=lambda t: t[1])[:keep_best]}
    return sorted(last | best)

h = [(100, 2.1), (200, 1.7), (300, 1.5), (400, 1.6), (500, 1.65), (600, 1.9)]
print(retain(h, keep_last=2, keep_best=2))
print(retain(h, keep_last=1, keep_best=1))
```

## Interview check

**Q: What is a graph break and why does it matter?**
> Dynamo found code it could not trace (a `print`, data-dependent control flow, an unsupported library), so it ends the current graph, runs that code in Python and starts a new graph. Each break limits fusion and adds overhead. Find them with `TORCH_LOGS=graph_breaks` or `torch._dynamo.explain`, and use `fullgraph=True` to forbid them.

**Q: Why might `torch.compile` make the first steps slower?**
> Compilation happens on first call, and again on each recompile when guards fail, such as a new input shape. The gain shows up over many steps. For serving, warm up with representative shapes, and consider `mode="reduce-overhead"` for small batches.

**Q: bf16 or fp16 for training?**
> bf16 where the hardware supports it. It has float32's exponent range, so gradients do not underflow and no GradScaler is needed. fp16 has more precision but needs dynamic loss scaling. Either way, autocast keeps numerically sensitive ops such as softmax, layer norm and loss in fp32.

**Q: What must a checkpoint contain to resume training exactly?**
> Model weights, optimizer state, LR scheduler state, the grad scaler if used, epoch and step counters, RNG states, and the data loader position or sampler state. Weights alone give a warm start, not a true resume.

**Q: Why is `torch.save(model)` discouraged and why did `torch.load` change its default?**
> Saving the whole module pickles code references, which breaks across refactors and runs arbitrary code when loaded. Since PyTorch 2.6, `torch.load` defaults to `weights_only=True`, which only unpickles tensors and primitive containers. Pass `weights_only=False` only for files you wrote yourself.
