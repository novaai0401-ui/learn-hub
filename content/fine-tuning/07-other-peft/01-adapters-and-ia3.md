---
title: Bottleneck adapters and IA3
description: Houlsby-style bottleneck adapters and IA3 activation scaling, their parameter counts and latency, with IA3 implemented and trained on the lab model.
minutes: 14
objectives:
  - Describe bottleneck adapters and where they sit in a block
  - Implement IA3 as learned elementwise scaling and train it
  - Compare parameter counts and inference cost with LoRA
---

## Explain it like I'm 10

LoRA is not the only way to adapt a model cheaply. Bottleneck adapters add a tiny extra layer inside each block. IA3 is even smaller: it learns one volume knob per signal, turning some internal signals up and others down.

Think of a sound system. A bottleneck adapter is an extra effects box plugged into the cable between two speakers: flexible, but the sound must always pass through it, which adds a delay. IA3 is a set of volume knobs on existing channels: very cheap, and it cannot invent a new instrument, only make existing ones louder or quieter.

Tiny example: our toy model has 32 hidden signals. IA3 learns just 32 numbers, one multiplier each. Setting a knob to 2 doubles that signal, 0.5 halves it. That helps on fox sentences a lot, but not as much as LoRA.

Words to know:
- **Bottleneck adapter**: a small down-then-up layer added after a part of each block.
- **Residual connection**: adding a layer's input back to its output, so the adapter can start as "do nothing".
- **Inference latency**: how long the model takes to answer.
- **IA3**: learned vectors that multiply activations element by element.
- **Elementwise**: applied separately to each number in a list.
- **Merge**: folding the add-on into existing weights; possible for IA3 and LoRA, not for bottleneck adapters.

## Bottleneck adapters (Houlsby et al., 2019)

The first popular PEFT method inserts a small MLP **after** sub-layers of each transformer block:

```
adapter(h) = h + W_up · σ(W_down · h)        W_down: d → m,  W_up: m → d,  m ≪ d   (W_up initialised near 0)
```

Parameters per insertion: `2 · d · m`. The residual form and near-zero init make it start as the identity, like
LoRA's `B = 0`. The drawback is **inference latency**: the adapter is an extra sequential layer that cannot be merged
into existing weights (the non-linearity σ prevents it), so every token pays for it, which matters at batch size 1.
LoRA's linear update can be merged, which is a large part of why LoRA won.

## IA3 (Liu et al., 2022, "Few-Shot Parameter-Efficient Fine-Tuning is Better and Cheaper than In-Context Learning")

IA3 ("Infused Adapter by Inhibiting and Amplifying Inner Activations") learns **vectors** that rescale activations
elementwise: keys, values and the MLP's intermediate activation.

```
k' = l_k ⊙ k      v' = l_v ⊙ v      ff' = l_ff ⊙ σ(W₁ x)          (all l initialised to 1)
```

Parameters per layer: `d_k + d_v + d_ff`, about 10,000 times fewer than full fine-tuning and fewer than LoRA. Because a
scaling of a linear layer's output equals scaling the rows of its weight matrix, IA3 on `k`, `v` **can** be merged;
the `ff` scaling is equivalent to scaling the columns of the next layer's weight. Capacity is low: good for few-shot
and light adaptation, weaker on large shifts.

## IA3 on the lab model

Scale the hidden activations, `h' = l ⊙ tanh(x W₁ + b₁)`, freeze everything else, and learn `l` (32 numbers).
Gradient: `∂L/∂l = Σ_n h ⊙ (∂L/∂h')`, with `∂L/∂h' = (∂L/∂logits) W₂ᵀ`.

```python run
def ia3_loss_grad(p, l, X, Y):
    x = p["E"][X].reshape(len(X), -1)
    h = np.tanh(x @ p["W1"] + p["b1"])
    logits = (h * l) @ p["W2"] + p["b2"]
    P = softmax(logits); n = len(Y)
    loss = -np.log(P[np.arange(n), Y]).mean()
    d = P.copy(); d[np.arange(n), Y] -= 1; d /= n
    dl = (h * (d @ p["W2"].T)).sum(0)
    return loss, dl

def train_ia3(p, text, steps=150, lr=0.05):
    X, Y = make_xy(text)
    params = {"l": np.ones(H)}
    opt = Adam(lr)
    for _ in range(steps):
        loss, dl = ia3_loss_grad(p, params["l"], X, Y)
        opt.step(params, {"l": dl}, ("l",))
    return params["l"]

base = pretrained()
l = train_ia3(base, NEW)
X, Y = make_xy(NEW); Xo, Yo = make_xy(OLD)
print("IA3 trainable params:", l.size)
print(f"NEW {ia3_loss_grad(base, l, X, Y)[0]:.3f}  OLD {ia3_loss_grad(base, l, Xo, Yo)[0]:.3f}")
print("largest scalings", np.round(np.sort(np.abs(l))[-4:], 2).tolist())

# merging: scaling h before W2 equals scaling the rows of W2
merged = copy_model(base); merged["W2"] = l[:, None] * base["W2"]
print("merged NEW loss", round(evaluate(merged, NEW), 3))
```

With 32 parameters IA3 improves `NEW` a lot from 10.36 but cannot reach LoRA's quality: it can only re-weight
features the model already computes, not create new ones.

## Exercise: parameter counts

For a model with 32 layers, `d = 4096`, `d_kv = 1024`, `d_ff = 14336`, compute and print (one per line):
bottleneck adapters with `m = 64` inserted twice per layer; IA3 on k, v and ff; LoRA r = 8 on `q_proj` and `v_proj`
(`q`: 4096 → 4096, `v`: 4096 → 1024).

```python exercise id=peft-count
L, d, dkv, dff, m, r = 32, 4096, 1024, 14336, 64, 8
adapters = 0   # TODO
ia3 = 0        # TODO
lora_qv = 0    # TODO
print(adapters); print(ia3); print(lora_qv)
```

```text expect id=peft-count
33554432
524288
3407872
```

```python solution id=peft-count
L, d, dkv, dff, m, r = 32, 4096, 1024, 14336, 64, 8
adapters = L * 2 * (2 * d * m)
ia3 = L * (dkv + dkv + dff)
lora_qv = L * (r * (d + d) + r * (d + dkv))
print(adapters); print(ia3); print(lora_qv)
```

## Interview check

**Q: Why did LoRA largely replace bottleneck adapters?**
> Adapters add sequential layers with a non-linearity that cannot be folded into existing weights, so they add latency at inference, especially at small batch sizes. LoRA's update is linear and mergeable, giving zero extra latency, with similar or better quality per parameter.

**Q: What does IA3 learn?**
> Three vectors per layer that elementwise rescale keys, values and the intermediate MLP activation, initialised to ones. It has very few parameters and can be merged, but limited capacity.

**Q: When would you choose IA3 over LoRA?**
> When you need thousands of tiny per-user or per-tenant adaptations, have very little data (few-shot), or extreme storage constraints. For substantial behaviour changes LoRA (or full fine-tuning) learns much more.

**Q: Can IA3 be merged into the base?**
> Yes for the parts that scale a linear output: scaling k = W_k x elementwise equals scaling rows of W_k. Scaling the MLP activation is equivalent to scaling the corresponding rows of the down-projection (in x@W convention) before it multiplies.

**Q: Where are Houlsby adapters placed?**
> Typically two per transformer block, after the attention sub-layer and after the feed-forward sub-layer, before the residual addition, with layer norms trainable. Variants (Pfeiffer) use one per block.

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
