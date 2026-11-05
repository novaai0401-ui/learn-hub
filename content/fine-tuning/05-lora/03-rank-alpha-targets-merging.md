---
title: Rank, alpha, target modules and merging
description: How rank and alpha interact, rsLoRA scaling, which transformer matrices to adapt, and merging an adapter back into the base weights (and unmerging it) with exact equivalence.
minutes: 16
objectives:
  - Choose rank, alpha and target modules with reasons
  - Merge and unmerge an adapter and prove the outputs are identical
  - Know the pitfalls of merging into quantized weights
---

## Explain it like I'm 10

LoRA has a few dials. Rank decides how much the adapter can express. Alpha decides how loudly the adapter's change is applied. Target modules decide which parts of the model get an adapter. And merging folds the adapter into the original numbers so serving is as fast as before.

Think of a music mixing desk. Rank is how many instruments the new track has. Alpha is the volume slider for the new track. Target modules are which speakers it plays through. Merging is recording everything into one song file.

Tiny example: rank 16 with alpha 32 gives a scale of 32 divided by 16, which is 2. Double alpha to 64 and the adapter's change is applied twice as strongly.

Where the picture stops working: the recorded song can be "un-mixed" here exactly, because merging is just adding numbers and can be subtracted again, as long as you do it at full precision.

Words to know:
- **Alpha (lora_alpha)**: a constant setting the strength of the update.
- **rsLoRA**: a variant that divides alpha by the square root of the rank, so big ranks still learn.
- **Target modules**: the named layers that get adapters, such as q_proj or down_proj.
- **Merge / unmerge**: adding the adapter into the base weights, or subtracting it back out.
- **bf16 / fp32**: number formats with less and more precision; small changes can round away in bf16.

## Rank and alpha

* The effective update is `s · BA` with `s = α / r`. Doubling α doubles the update scale, roughly like doubling the
  adapter's learning rate (with Adam the relation is not exactly linear, but the direction is right).
* Common recipes: `r = 8 to 64`, `α = r` or `α = 2r`, LoRA dropout `0.0 to 0.1`, learning rate `1e-4 to 2e-4`.
* **rsLoRA** (`use_rslora=True` in PEFT) uses `s = α / √r`. With `α / r`, a high-rank adapter's update is scaled
  down so much that increasing r stops helping; `α / √r` keeps learning stable as r grows.

```python run
for r in [4, 16, 64, 256]:
    alpha = 16
    print(f"r={r:3d} alpha={alpha}: LoRA scale {alpha / r:.4f}   rsLoRA scale {alpha / np.sqrt(r):.4f}")

base = pretrained()
print("\nalpha sweep at r=4 (same lr, same steps):")
for alpha in [1, 4, 16]:
    rng = np.random.default_rng(1)
    lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, 4)), "B": np.zeros((4, H)), "scale": alpha / 4}
    train(base, NEW, steps=150, lr=0.01, lora=lora)
    print(f"alpha={alpha:2d} scale={alpha / 4:.2f}  NEW {evaluate(base, NEW, lora):.3f}  OLD {evaluate(base, OLD, lora):.3f}")
```

## Which matrices to adapt

A decoder block (Llama, Qwen, Mistral style) has these linear layers:

| Module | Shape (Llama-3-8B) | Role |
|---|---|---|
| `q_proj` | 4096 → 4096 | queries |
| `k_proj`, `v_proj` | 4096 → 1024 | keys, values (grouped-query attention: 8 KV heads) |
| `o_proj` | 4096 → 4096 | attention output |
| `gate_proj`, `up_proj` | 4096 → 14336 | SwiGLU MLP in |
| `down_proj` | 14336 → 4096 | MLP out |

The original LoRA paper adapted only `q_proj` and `v_proj`. The QLoRA paper found that adapting **all linear
layers** was needed to match full fine-tuning quality, and that is the modern default (`target_modules="all-linear"`
in PEFT). MLP layers hold much of the "knowledge"; attention layers more of the routing. Embeddings and `lm_head` are
usually left frozen; if you add new tokens, train them fully via `modules_to_save=["embed_tokens", "lm_head"]`
(or `trainable_token_indices` for just the new rows).

## Merging

Serving an unmerged adapter adds two small matmuls per adapted layer. If you serve one task, **merge**:
`W = W₀ + s·BA` (`model.merge_and_unload()` in PEFT returns a plain model; it is not in-place, so assign the result).
`merge_adapter()` / `unmerge_adapter()` do it reversibly.

```python run
base = pretrained()
rng = np.random.default_rng(1)
lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, 8)), "B": np.zeros((8, H)), "scale": 2.0}
train(base, NEW, steps=150, lr=0.01, lora=lora)

X, _ = make_xy(NEW)
adapted_logits = forward(base, X, lora)[2]
merged = copy_model(base)
merged["W1"] = base["W1"] + lora["scale"] * lora["A"] @ lora["B"]          # merge
merged_logits = forward(merged, X)[2]
print("max |adapted - merged| =", f"{np.abs(adapted_logits - merged_logits).max():.2e}")
print("merged params:", n_params(merged), "(same as base:", n_params(base), ")")

unmerged = copy_model(merged)
unmerged["W1"] -= lora["scale"] * lora["A"] @ lora["B"]                    # unmerge
print("unmerge restores base:", np.allclose(unmerged["W1"], base["W1"]))

# merging in low precision is not exact: simulate bf16 rounding (8 significant bits)
def round_bits(x, bits=8):
    m, e = np.frexp(x)
    return np.ldexp(np.round(m * 2 ** bits) / 2 ** bits, e)
W0 = round_bits(base["W1"])                                  # base weights already stored in "bf16"
for size in [1.0, 0.01, 0.001]:                              # shrink the update to mimic small LoRA deltas
    dW = size * lora["scale"] * lora["A"] @ lora["B"]
    kept = round_bits(W0 + dW) - W0                          # what survives the merge
    print(f"update x{size:<5}: relative error of merged update {np.linalg.norm(kept - dW) / np.linalg.norm(dW):.1%}")
```

Pitfalls:

* **QLoRA adapters**: the base is 4-bit. Merging into the 4-bit weights and re-quantizing loses the adapter's small
  changes. The standard approach is to load the base in bf16, merge, then optionally quantize the merged model
  for serving, and evaluate that final artefact.
* **Rounding**: in bf16 an update much smaller than the weight's magnitude can be partly rounded away. Merge in fp32
  when in doubt, then cast.
* **Multi-adapter serving**: once merged you cannot swap adapters; keep adapters separate if you serve many tasks.

## Exercise: merge and verify

Train a rank-2 adapter (alpha 4, A std `1/sqrt(24)` with `default_rng(5)`) on `NEW` for 100 steps at lr 0.01,
merge it into a copy of the model, and print whether the merged and adapted logits agree (`np.allclose`) and the
merged model's `NEW` loss with 3 decimals.

```python exercise id=merge
base = pretrained()
rng = np.random.default_rng(5)
lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, 2)), "B": np.zeros((2, H)), "scale": 4 / 2}
train(base, NEW, steps=100, lr=0.01, lora=lora)
merged = copy_model(base)
# TODO: merge the adapter into merged["W1"]
X, _ = make_xy(NEW)
print(np.allclose(forward(base, X, lora)[2], forward(merged, X)[2]), f"{evaluate(merged, NEW):.3f}")
```

```text expect id=merge
True 1.923
```

```python solution id=merge
base = pretrained()
rng = np.random.default_rng(5)
lora = {"A": rng.normal(0, 1 / np.sqrt(CTX * D), (CTX * D, 2)), "B": np.zeros((2, H)), "scale": 4 / 2}
train(base, NEW, steps=100, lr=0.01, lora=lora)
merged = copy_model(base)
merged["W1"] = merged["W1"] + lora["scale"] * lora["A"] @ lora["B"]
X, _ = make_xy(NEW)
print(np.allclose(forward(base, X, lora)[2], forward(merged, X)[2]), f"{evaluate(merged, NEW):.3f}")
```

## Interview check

**Q: How do you choose LoRA rank?**
> Start around r = 16 with α = 16 or 32 on all linear layers, then sweep (8, 16, 64) against the eval. Increase rank for larger distribution shifts or more data; lower rank for simple format/style tasks or tiny datasets where higher rank over-fits.

**Q: Rank 64 is no better than rank 8 in your run. Why might that be, and what would you try?**
> With α/r scaling, raising r with fixed α shrinks the per-direction scale, so the adapter effectively learns more slowly; or the task genuinely needs little capacity, or data is the bottleneck. Try rsLoRA or raise α with r, tune the learning rate, and check data quality before chasing rank.

**Q: Which modules would you target and why?**
> All linear projections in attention and MLP ("all-linear"), following the QLoRA finding that it matches full fine-tuning better than q/v only. Add embeddings and lm_head only when adding tokens or changing vocabulary use.

**Q: What does merge_and_unload do and when would you not use it?**
> Computes W₀ + (α/r)BA for every adapted layer and returns a plain model without LoRA modules, removing adapter overhead. Do not merge when you need to serve many adapters on one base, swap adapters per request, or keep the ability to roll back cheaply.

**Q: How do you merge a QLoRA adapter?**
> Reload the base in bf16 (not 4-bit), apply the adapter, merge in bf16 or fp32, save, then quantize the merged model for serving if needed, and re-run the eval on the final quantized artefact because each step can shift quality.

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
