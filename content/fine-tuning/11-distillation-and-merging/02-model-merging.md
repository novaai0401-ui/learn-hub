---
title: Model merging
description: Combine fine-tuned models without training, linear interpolation and model soups, task arithmetic, SLERP and TIES implemented in numpy, and a base-to-fine-tune interpolation curve on the lab model.
minutes: 17
objectives:
  - Implement linear merging, SLERP and TIES on weight vectors
  - Use interpolation between base and fine-tuned weights as a forgetting dial
  - Know when merging works (shared base) and the real mergekit config
---

## Explain it like I'm 10

Model merging combines two or more fine-tuned models into one by mixing their numbers, with no extra training. It works when all of them started from the same base model. You can also slide between the base and a fine-tune to trade new skill against old skills.

Think of paint mixed from the same white base. One pot had blue added, another had yellow. Because both started from the same white, mixing them gives a sensible green. Two paints from totally different factories might not mix well at all.

Tiny example: the base is 10, the maths fine-tune is 12, the code fine-tune is 11. The maths "task vector" is +2 and the code one is +1. Adding half of each gives 10 + 1 + 0.5 = 11.5, a model with a bit of both skills.

Where the picture stops working: models are millions of numbers, and when two task vectors pull in opposite directions they can cancel out, which is why methods like TIES exist.

Words to know:
- **Merging**: combining model weights without training.
- **Linear interpolation**: a weighted average between two models.
- **Task vector**: fine-tuned weights minus base weights; the "skill" added.
- **Task arithmetic**: adding or subtracting task vectors to add or remove skills.
- **SLERP**: mixing along a curve instead of a straight line, keeping the size of the vectors.
- **TIES**: trims small changes, picks a winning sign per number, and averages only agreeing values.

## Why merging works at all

Two models fine-tuned **from the same base** stay in the same "basin" of the loss landscape, so averaging their weights
often gives a model that is good at both (Wortsman et al., "Model soups", 2022). Models trained from different random
inits cannot be averaged meaningfully (their neurons are permuted relative to each other).

* **Linear**: `θ = Σ w_k θ_k`. Uniform or greedy "soups" of several fine-tunes of the same config.
* **Task arithmetic** (Ilharco et al., 2023): a **task vector** is `τ = θ_ft − θ_base`. Add vectors to combine skills,
  subtract to remove behaviour, scale with λ: `θ = θ_base + λ Σ τ_k`.
* **SLERP**: spherical interpolation between two weight vectors, which preserves their norm/geometry better than a
  straight line when the vectors point in different directions.
* **TIES** (Yadav et al., 2023): reduce interference between task vectors: **trim** each to its top-k % magnitudes,
  **elect** a sign per parameter (the sign of the summed trimmed values), **disjoint-merge** by averaging only the values
  that agree with the elected sign.
* **DARE**: randomly drop a fraction p of each task vector's entries and rescale the rest by 1/(1−p) before merging.

## Interpolation as a forgetting dial (WiSE-FT)

`θ(λ) = (1 − λ) θ_base + λ θ_ft`. λ = 0 is the base, λ = 1 the fine-tune. Wortsman et al. ("WiSE-FT", 2022) showed
intermediate λ often keeps most of the fine-tune's gain while recovering robustness lost in fine-tuning.

```python run
base = pretrained()
ft = copy_model(base)
train(ft, NEW, steps=150, lr=0.01)
for lam in [0.0, 0.25, 0.5, 0.75, 1.0]:
    m = {k: (1 - lam) * base[k] + lam * ft[k] for k in base}
    print(f"lambda={lam:.2f}  NEW {evaluate(m, NEW):.3f}  OLD {evaluate(m, OLD):.3f}")
```

In this toy, the curve is not linear in loss: part-way interpolation keeps part of both. Real merges are evaluated the
same way, on the task suite and the general suite.

## SLERP

```
Ω = arccos( v0·v1 / (‖v0‖ ‖v1‖) )
slerp(v0, v1, t) = sin((1−t)Ω)/sin Ω · v0  +  sin(tΩ)/sin Ω · v1       (fall back to lerp when Ω ≈ 0)
```

mergekit applies it per tensor (often with different t for attention and MLP layers). SLERP merges exactly two models.

```python run
import numpy as np

def lerp(v0, v1, t):
    return (1 - t) * v0 + t * v1

def slerp(v0, v1, t, eps=1e-8):
    n0, n1 = np.linalg.norm(v0), np.linalg.norm(v1)
    cos = np.clip(np.dot(v0, v1) / (n0 * n1), -1.0, 1.0)
    omega = np.arccos(cos)
    if np.sin(omega) < eps:
        return lerp(v0, v1, t)
    return (np.sin((1 - t) * omega) * v0 + np.sin(t * omega) * v1) / np.sin(omega)

a, b = np.array([1.0, 0.0]), np.array([0.0, 1.0])
for t in [0.0, 0.5, 1.0]:
    print(t, "lerp", np.round(lerp(a, b, t), 4).tolist(), "norm", round(float(np.linalg.norm(lerp(a, b, t))), 4),
          "| slerp", np.round(slerp(a, b, t), 4).tolist(), "norm", round(float(np.linalg.norm(slerp(a, b, t))), 4))
```

The straight-line midpoint of two orthogonal unit vectors has norm 0.707; SLERP's midpoint keeps norm 1.

## TIES

```python run
import numpy as np

def ties(base, finetuned, density=0.5, lam=1.0):
    taus = np.array([f - base for f in finetuned])
    trimmed = np.zeros_like(taus)
    for i, t in enumerate(taus):                         # 1. trim: keep the top-density fraction by magnitude
        k = max(1, int(round(density * t.size)))
        keep = np.argsort(-np.abs(t))[:k]
        trimmed[i, keep] = t[keep]
    sign = np.sign(trimmed.sum(0))                       # 2. elect a sign per parameter
    agree = (np.sign(trimmed) == sign) & (trimmed != 0)  # 3. disjoint merge: average agreeing values only
    merged = np.where(agree, trimmed, 0).sum(0) / np.maximum(agree.sum(0), 1)
    return base + lam * merged

base = np.zeros(6)
ft_a = np.array([0.9, -0.1, 0.5, 0.0, 0.05, -0.7])
ft_b = np.array([0.7, 0.4, -0.6, 0.3, -0.02, -0.5])
print("linear avg of task vectors", np.round((ft_a + ft_b) / 2, 3).tolist())
print("TIES                       ", np.round(ties(base, [ft_a, ft_b]), 3).tolist())
```

Where the two task vectors disagree in sign (index 2), a linear average nearly cancels both; TIES elects the dominant
sign and keeps that value. Small, noisy entries are trimmed instead of averaged in.

## The real tool: mergekit

```yaml
# mergekit-yaml config.yml ./merged
merge_method: slerp
base_model: org/model-a
slices:
  - sources:
      - model: org/model-a
        layer_range: [0, 32]
      - model: org/model-b
        layer_range: [0, 32]
parameters:
  t:
    - filter: self_attn
      value: [0, 0.5, 0.3, 0.7, 1]
    - filter: mlp
      value: [1, 0.5, 0.7, 0.3, 0]
    - value: 0.5
dtype: bfloat16
```

```yaml
merge_method: ties
base_model: meta-llama/Llama-3.1-8B
models:
  - model: org/llama-3.1-8b-math
    parameters: {density: 0.5, weight: 0.5}
  - model: org/llama-3.1-8b-code
    parameters: {density: 0.5, weight: 0.5}
parameters:
  normalize: true
dtype: bfloat16
```

PEFT can merge LoRA adapters too: `model.add_weighted_adapter(adapters=["sft", "dpo"], weights=[0.7, 0.3],
adapter_name="mix", combination_type="ties", density=0.5)` (types include `svd`, `linear`, `cat`, `ties`, `dare_ties`,
`magnitude_prune`, …).

## Exercise: SLERP

Implement `slerp` and print the result for `v0 = [1, 0, 0]`, `v1 = [0, 1, 1] / sqrt(2)` at t = 0.25, rounded to 4 decimals,
plus its norm.

```python exercise id=slerp
import numpy as np

def slerp(v0, v1, t, eps=1e-8):
    # TODO
    return v0

v0 = np.array([1.0, 0.0, 0.0]); v1 = np.array([0.0, 1.0, 1.0]) / np.sqrt(2)
r = slerp(v0, v1, 0.25)
print(np.round(r, 4).tolist(), round(float(np.linalg.norm(r)), 4))
```

```text expect id=slerp
[0.9239, 0.2706, 0.2706] 1.0
```

```python solution id=slerp
import numpy as np

def slerp(v0, v1, t, eps=1e-8):
    n0, n1 = np.linalg.norm(v0), np.linalg.norm(v1)
    omega = np.arccos(np.clip(np.dot(v0, v1) / (n0 * n1), -1.0, 1.0))
    if np.sin(omega) < eps:
        return (1 - t) * v0 + t * v1
    return (np.sin((1 - t) * omega) * v0 + np.sin(t * omega) * v1) / np.sin(omega)

v0 = np.array([1.0, 0.0, 0.0]); v1 = np.array([0.0, 1.0, 1.0]) / np.sqrt(2)
r = slerp(v0, v1, 0.25)
print(np.round(r, 4).tolist(), round(float(np.linalg.norm(r)), 4))
```

By hand: Ω = 90°, so the weights are sin(67.5°) = 0.9239 and sin(22.5°) = 0.3827; the second becomes 0.2706 per
coordinate after dividing by √2.

## Exercise: task arithmetic

Given a base vector and two task vectors, build `base + 0.5 · (τ_math + τ_code)` and `base − 1.0 · τ_toxic`, printing both.

```python exercise id=taskarith
import numpy as np
base = np.array([1.0, 2.0, 3.0])
math_ft = np.array([1.4, 2.0, 2.6]); code_ft = np.array([0.8, 2.6, 3.2]); toxic_ft = np.array([1.0, 1.5, 3.5])
# TODO
print([], [])
```

```text expect id=taskarith
[1.1, 2.3, 2.9] [1.0, 2.5, 2.5]
```

```python solution id=taskarith
import numpy as np
base = np.array([1.0, 2.0, 3.0])
math_ft = np.array([1.4, 2.0, 2.6]); code_ft = np.array([0.8, 2.6, 3.2]); toxic_ft = np.array([1.0, 1.5, 3.5])
combined = base + 0.5 * ((math_ft - base) + (code_ft - base))
detox = base - 1.0 * (toxic_ft - base)
print(np.round(combined, 4).tolist(), np.round(detox, 4).tolist())
```

## Interview check

**Q: Why can you average two fine-tuned models but not two independently pretrained ones?**
> Fine-tunes of the same base stay close in weight space and in one linearly connected low-loss basin, so their average is also low-loss. Independently trained models have permuted, unaligned internal features; averaging mixes unrelated neurons.

**Q: What is a task vector?**
> The weight difference θ_ft − θ_base. Adding task vectors to the base combines skills, subtracting one removes a behaviour (for example toxicity), and scaling controls strength, all without training.

**Q: Explain TIES merging.**
> For each task vector, trim to the largest-magnitude fraction (density), elect a per-parameter sign from the sum of trimmed values, and average only the values that agree with that sign. This reduces interference from noise and sign conflicts compared with plain averaging.

**Q: When use SLERP rather than linear interpolation?**
> When merging two models whose weight vectors point in noticeably different directions: linear interpolation shrinks the norm in between, SLERP follows the arc and preserves geometry. It only merges two models at a time.

**Q: How do you validate a merged model?**
> Exactly like a fine-tune: each source task's eval, the general regression suite, safety tests and chat-template behaviour. Merges can silently break formatting or refusals; sweep the merge weights against these evals.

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
